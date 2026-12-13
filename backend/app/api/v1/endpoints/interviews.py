"""Stage 2 Interview, transcript fallback, and competency evidence API routes."""

import uuid

from fastapi import APIRouter, Body, Depends, File, Form, Query, Request, UploadFile, status
from fastapi.responses import FileResponse, Response
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.db.session import get_db
from app.schemas.evaluation_integrity import (
    HeroDemoRequest,
    HeroDemoResponse,
    InterviewArchiveRequest,
    InterviewCreateRequest,
    InterviewDetailResponse,
    InterviewListResponse,
    InterviewMetadataUpdateRequest,
    TranscribeRequest,
    TranscriptUpdateRequest,
)
from app.services.ai.base import AIProvider
from app.services.ai.factory import get_ai_provider, get_transcription_provider
from app.services.evaluation_integrity.analyzer import (
    analyze_interview,
    archive_interview,
    create_interview,
    delete_interview,
    list_interviews,
    load_or_create_hero_demo,
    resolve_interview_audio_file,
    transcribe_interview,
    transcribe_uploaded_audio,
    update_interview_metadata,
    update_verified_transcript,
    upload_interview_audio,
)

router = APIRouter(prefix="/interviews", tags=["interviews"])


def get_active_ai_provider(settings: Settings = Depends(get_settings)) -> AIProvider:
    """FastAPI dependency returning the configured AIProvider (overridable in tests)."""
    return get_ai_provider(settings)


@router.get(
    "",
    response_model=InterviewListResponse,
    status_code=status.HTTP_200_OK,
    summary="List candidate interviews and evaluation comparisons",
)
def list_interviews_endpoint(
    role_id: uuid.UUID | None = Query(default=None),
    candidate_id: uuid.UUID | None = Query(default=None),
    include_archived: bool = Query(default=False),
    db: Session = Depends(get_db),
) -> InterviewListResponse:
    """List persisted interviews and comparisons for Northstar Technologies."""
    return list_interviews(
        db,
        role_id=role_id,
        candidate_id=candidate_id,
        include_archived=include_archived,
    )


@router.post(
    "",
    response_model=InterviewDetailResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create a candidate interview and optional evaluator assessment",
)
def create_interview_endpoint(
    payload: InterviewCreateRequest,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> InterviewDetailResponse:
    """Create a synthetic/demo candidate interview linked to an existing role."""
    return create_interview(db, payload=payload, settings=settings)


@router.post(
    "/hero-demo",
    response_model=HeroDemoResponse,
    status_code=status.HTTP_200_OK,
    summary="Idempotently load or seed the Daniel vs. Maya hero scenario",
)
def hero_demo_endpoint(
    payload: HeroDemoRequest | None = Body(default=None),
    db: Session = Depends(get_db),
) -> HeroDemoResponse:
    """Ensure Northstar Senior Software Engineer hero interviews (Daniel & Maya) exist."""
    return load_or_create_hero_demo(db, role_id=payload.role_id if payload else None)


@router.post(
    "/{interview_id}/transcribe",
    response_model=InterviewDetailResponse,
    status_code=status.HTTP_200_OK,
    summary="Load verified reference transcript fallback (transcript-first MVP)",
)
def transcribe_interview_endpoint(
    interview_id: uuid.UUID,
    payload: TranscribeRequest | None = Body(default=None),
    db: Session = Depends(get_db),
) -> InterviewDetailResponse:
    """Populate verified_transcript from reference_transcript and parse transcript turns."""
    use_fallback = payload.use_reference_fallback if payload is not None else True
    return transcribe_interview(
        db,
        interview_id=interview_id,
        use_reference_fallback=use_fallback,
    )


@router.patch(
    "/{interview_id}/transcript",
    response_model=InterviewDetailResponse,
    status_code=status.HTTP_200_OK,
    summary="Save edits to the verified reference transcript",
)
def update_transcript_endpoint(
    interview_id: uuid.UUID,
    payload: TranscriptUpdateRequest,
    db: Session = Depends(get_db),
) -> InterviewDetailResponse:
    """Persist reviewer edits to verified_transcript and reset status to 'transcribed'."""
    return update_verified_transcript(db, interview_id=interview_id, payload=payload)


@router.post(
    "/{interview_id}/analyze",
    response_model=InterviewDetailResponse,
    status_code=status.HTTP_200_OK,
    summary="Extract rubric-mapped competency evidence from verified transcript",
)
def analyze_interview_endpoint(
    interview_id: uuid.UUID,
    request: Request,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> InterviewDetailResponse:
    """Analyze verified_transcript against the approved rubric using Groq."""
    override = request.app.dependency_overrides.get(get_active_ai_provider)
    provider_resolver = override if override is not None else lambda: get_active_ai_provider(settings)
    return analyze_interview(db, interview_id=interview_id, ai_provider_resolver=provider_resolver)


@router.post(
    "/{interview_id}/audio",
    response_model=InterviewDetailResponse,
    status_code=status.HTTP_200_OK,
    summary="Upload an MP3, WAV, or M4A recording for an interview",
)
async def upload_interview_audio_endpoint(
    interview_id: uuid.UUID,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> InterviewDetailResponse:
    """Validate and persist an interview audio recording while retaining transcript fallback."""
    return await upload_interview_audio(
        db,
        interview_id=interview_id,
        file=file,
        max_upload_mb=settings.max_upload_mb,
    )


@router.get(
    "/{interview_id}/audio-file",
    status_code=status.HTTP_200_OK,
    summary="Stream an uploaded interview recording",
)
def stream_interview_audio_endpoint(
    interview_id: uuid.UUID,
    db: Session = Depends(get_db),
) -> FileResponse:
    path, media_type = resolve_interview_audio_file(db, interview_id=interview_id)
    return FileResponse(path=path, media_type=media_type)


@router.post(
    "/{interview_id}/transcribe-audio",
    response_model=InterviewDetailResponse,
    status_code=status.HTTP_200_OK,
    summary="Transcribe uploaded audio via Groq Whisper speech-to-text",
)
def transcribe_uploaded_audio_endpoint(
    interview_id: uuid.UUID,
    request: Request,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> InterviewDetailResponse:
    override = request.app.dependency_overrides.get(get_active_ai_provider)
    provider_resolver = (
        override if override is not None else lambda: get_transcription_provider(settings)
    )
    return transcribe_uploaded_audio(
        db,
        interview_id=interview_id,
        settings=settings,
        ai_provider_resolver=provider_resolver,
    )


@router.patch(
    "/{interview_id}",
    response_model=InterviewDetailResponse,
    status_code=status.HTTP_200_OK,
    summary="Update candidate and interview metadata",
)
def update_interview_metadata_endpoint(
    interview_id: uuid.UUID,
    payload: InterviewMetadataUpdateRequest,
    db: Session = Depends(get_db),
) -> InterviewDetailResponse:
    return update_interview_metadata(db, interview_id=interview_id, payload=payload)


@router.post(
    "/{interview_id}/archive",
    response_model=InterviewDetailResponse,
    status_code=status.HTTP_200_OK,
    summary="Archive or restore an interview while preserving audit history",
)
def archive_interview_endpoint(
    interview_id: uuid.UUID,
    payload: InterviewArchiveRequest,
    db: Session = Depends(get_db),
) -> InterviewDetailResponse:
    return archive_interview(db, interview_id=interview_id, archived=payload.archived)


@router.delete(
    "/{interview_id}",
    status_code=status.HTTP_200_OK,
    summary="Delete an interview if not locked by an approved Decision Record",
)
def delete_interview_endpoint(
    interview_id: uuid.UUID,
    db: Session = Depends(get_db),
) -> dict[str, str]:
    return delete_interview(db, interview_id=interview_id)


@router.post(
    "/{interview_id}/resume",
    response_model=InterviewDetailResponse,
    status_code=status.HTTP_200_OK,
    summary="Upload and store a candidate resume (PDF, DOCX, TXT, MD) on the interview record",
)
async def upload_interview_resume_endpoint(
    interview_id: uuid.UUID,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
) -> InterviewDetailResponse:
    from app.services.evaluation_integrity.analyzer import _load_interview, _serialize_interview
    from app.services.evaluation_integrity.full_comparison import extract_resume_text_from_bytes

    content = await file.read()
    extracted = extract_resume_text_from_bytes(file.filename or "resume.txt", content)
    interview = _load_interview(db, interview_id)
    from app.core.config import get_settings
    from app.services.storage.supabase_storage import upload_private_object

    settings = get_settings()
    stored = upload_private_object(
        object_path=f"orgs/{interview.organization_id}/interviews/{interview.id}/resume_{extracted.filename}",
        data=content,
        content_type=file.content_type or "application/pdf",
        settings=settings,
    )
    interview.resume_filename = extracted.filename
    interview.resume_storage_path = stored["storage_path"]
    interview.resume_text = extracted.text
    db.commit()
    db.refresh(interview)
    return _serialize_interview(interview)


@router.post(
    "/intake",
    status_code=status.HTTP_201_CREATED,
    summary="Unified interview intake supporting candidate matching, resume, audio, and PDF/DOCX feedback reports",
)
async def unified_interview_intake_endpoint(
    role_id: uuid.UUID = Form(...),
    candidate_id: uuid.UUID | None = Form(default=None),
    candidate_code: str | None = Form(default=None),
    display_name: str | None = Form(default=None),
    qualifications_summary: str | None = Form(default=None),
    match_strategy: str = Form(default="auto"),
    interviewer_name: str | None = Form(default=None),
    interviewer_designation: str | None = Form(default=None),
    department: str | None = Form(default=None),
    interview_round: str | None = Form(default=None),
    remarks: str | None = Form(default=None),
    transcript_text: str | None = Form(default=None),
    feedback_report: UploadFile | None = File(default=None),
    resume: UploadFile | None = File(default=None),
    audio: UploadFile | None = File(default=None),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> dict:
    from app.services.evaluation_integrity.intake import process_unified_interview_intake

    strategy = match_strategy if match_strategy in ("auto", "create_new", "require_existing") else "auto"
    return await process_unified_interview_intake(
        db,
        settings=settings,
        role_id=role_id,
        candidate_id=candidate_id,
        candidate_code=candidate_code,
        display_name=display_name,
        qualifications_summary=qualifications_summary,
        match_strategy=strategy,  # type: ignore[arg-type]
        interviewer_name=interviewer_name,
        interviewer_designation=interviewer_designation,
        department=department,
        interview_round=interview_round,
        remarks=remarks,
        transcript_text=transcript_text,
        feedback_report=feedback_report,
        resume=resume,
        audio=audio,
    )


@router.get(
    "/intake/scorecard-template",
    status_code=status.HTTP_200_OK,
    summary="Download role-rubric-aligned CSV or XLSX scorecard template",
)
def download_scorecard_template_endpoint(
    role_id: uuid.UUID = Query(...),
    format: str = Query(default="csv"),
    db: Session = Depends(get_db),
) -> Response:
    from app.services.evaluation_integrity.intake import generate_scorecard_template

    fmt = "xlsx" if format.strip().lower() == "xlsx" else "csv"
    data, media_type, fname = generate_scorecard_template(db, role_id=role_id, fmt=fmt)
    return Response(
        content=data,
        media_type=media_type,
        headers={"Content-Disposition": f'attachment; filename="{fname}"'},
    )


@router.post(
    "/intake/bulk-scorecard",
    status_code=status.HTTP_200_OK,
    summary="Bulk import CSV/XLSX interview scorecards with candidate matching",
)
async def bulk_scorecard_import_endpoint(
    role_id: uuid.UUID = Form(...),
    match_strategy: str = Form(default="auto"),
    dry_run: bool = Form(default=False),
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
) -> dict:
    from app.services.evaluation_integrity.intake import process_bulk_scorecard_import

    strategy = match_strategy if match_strategy in ("auto", "create_new", "require_existing") else "auto"
    content = await file.read()
    return process_bulk_scorecard_import(
        db,
        role_id=role_id,
        filename=file.filename or "scorecards.csv",
        content=content,
        match_strategy=strategy,  # type: ignore[arg-type]
        dry_run=dry_run,
    )


@router.get(
    "/{interview_id}/attachments/{asset_type}/signed-url",
    status_code=status.HTTP_200_OK,
    summary="Get signed URL and attachment verification for audio, resume, or feedback report",
)
def get_signed_attachment_url_endpoint(
    interview_id: uuid.UUID,
    asset_type: str,
    expires_in: int = Query(default=3600, ge=60, le=86400),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> dict:
    from app.core.exceptions import ValidationError
    from app.services.evaluation_integrity.intake import get_signed_asset_url

    if asset_type not in ("audio", "resume", "feedback_report"):
        raise ValidationError("asset_type must be audio, resume, or feedback_report.")
    return get_signed_asset_url(
        db,
        interview_id=interview_id,
        asset_type=asset_type,  # type: ignore[arg-type]
        settings=settings,
        expires_in=expires_in,
    )


@router.post(
    "/northstar-seed",
    status_code=status.HTTP_200_OK,
    summary="Idempotently seed 6 synthetic Northstar candidates across comparable pairs",
)
def seed_northstar_interviews_endpoint(
    reset: bool = Query(default=False),
    db: Session = Depends(get_db),
) -> dict:
    from app.services.evaluation_integrity.intake import seed_northstar_interviews

    return seed_northstar_interviews(db, reset=reset)
