"""Interview ORM model for Stage 2 transcript-first evidence extraction."""

from datetime import datetime, timezone
from typing import TYPE_CHECKING, Any
import uuid

from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, JSON, String, Text, Uuid, func, text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base

if TYPE_CHECKING:
    from app.models.candidate import Candidate
    from app.models.evaluation import Evaluation
    from app.models.finding import Finding
    from app.models.organization import Organization
    from app.models.role import Role


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


class Interview(Base):
    """Structured interview with optional audio reference, verified transcript, and evidence."""

    __tablename__ = "interviews"

    id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
    )
    organization_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("organizations.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    role_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("roles.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    candidate_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("candidates.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    rubric_version: Mapped[int] = mapped_column(
        Integer,
        nullable=False,
        default=1,
        server_default=text("1"),
    )
    status: Mapped[str] = mapped_column(
        String(40),
        nullable=False,
        default="scheduled",
        server_default=text("'scheduled'"),
        index=True,
    )
    audio_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    audio_storage_path: Mapped[str | None] = mapped_column(String(500), nullable=True)
    resume_filename: Mapped[str | None] = mapped_column(String(255), nullable=True)
    resume_storage_path: Mapped[str | None] = mapped_column(String(500), nullable=True)
    resume_text: Mapped[str | None] = mapped_column(Text, nullable=True)
    feedback_report_filename: Mapped[str | None] = mapped_column(String(255), nullable=True)
    feedback_report_storage_path: Mapped[str | None] = mapped_column(String(500), nullable=True)
    feedback_report_text: Mapped[str | None] = mapped_column(Text, nullable=True)
    interviewer_name: Mapped[str | None] = mapped_column(String(120), nullable=True)
    interviewer_designation: Mapped[str | None] = mapped_column(String(120), nullable=True)
    department: Mapped[str | None] = mapped_column(String(120), nullable=True)
    interview_round: Mapped[str | None] = mapped_column(String(80), nullable=True)
    scheduled_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    remarks: Mapped[str | None] = mapped_column(Text, nullable=True)
    processing_stage: Mapped[str] = mapped_column(
        String(40),
        nullable=False,
        default="scheduled",
        server_default=text("'scheduled'"),
    )
    processing_error: Mapped[str | None] = mapped_column(Text, nullable=True)
    is_archived: Mapped[bool] = mapped_column(
        Boolean,
        nullable=False,
        default=False,
        server_default=text("false"),
        index=True,
    )
    transcription_mode: Mapped[str] = mapped_column(
        String(40),
        nullable=False,
        default="verified_transcript",
        server_default=text("'verified_transcript'"),
    )
    question_set: Mapped[list[dict[str, Any]]] = mapped_column(
        JSON().with_variant(JSONB(), "postgresql"),
        nullable=False,
        default=list,
    )
    reference_transcript: Mapped[str] = mapped_column(Text, nullable=False)
    verified_transcript: Mapped[str | None] = mapped_column(Text, nullable=True)
    transcript_turns: Mapped[list[dict[str, Any]]] = mapped_column(
        JSON().with_variant(JSONB(), "postgresql"),
        nullable=False,
        default=list,
    )
    extracted_evidence: Mapped[list[dict[str, Any]]] = mapped_column(
        JSON().with_variant(JSONB(), "postgresql"),
        nullable=False,
        default=list,
    )
    ai_provider: Mapped[str | None] = mapped_column(String(40), nullable=True)
    ai_model: Mapped[str | None] = mapped_column(String(120), nullable=True)
    transcribed_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    analyzed_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=_utc_now,
        server_default=func.now(),
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=_utc_now,
        onupdate=_utc_now,
        server_default=func.now(),
    )

    organization: Mapped["Organization"] = relationship(back_populates="interviews")
    role: Mapped["Role"] = relationship()
    candidate: Mapped["Candidate"] = relationship(back_populates="interviews")
    evaluations: Mapped[list["Evaluation"]] = relationship(
        back_populates="interview",
        cascade="all, delete-orphan",
        order_by="Evaluation.created_at.asc()",
    )
    findings: Mapped[list["Finding"]] = relationship(
        back_populates="interview",
        cascade="all, delete-orphan",
        order_by="Finding.created_at.asc()",
    )
