"""Talk to Clara contextual assistant API route."""

from fastapi import APIRouter, Depends, Request, status
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.db.session import get_db
from app.schemas.assistant import AssistantChatRequest, AssistantChatResponse
from app.services.ai.base import AIProvider
from app.services.ai.factory import get_ai_provider
from app.services.assistant import chat_with_clara

router = APIRouter(prefix="/assistant", tags=["assistant"])


def get_active_ai_provider(settings: Settings = Depends(get_settings)) -> AIProvider:
    return get_ai_provider(settings)


@router.post(
    "/chat",
    response_model=AssistantChatResponse,
    status_code=status.HTTP_200_OK,
    summary="Ask Clara a contextual question grounded in persisted records",
)
def assistant_chat_endpoint(
    payload: AssistantChatRequest,
    request: Request,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> AssistantChatResponse:
    override = request.app.dependency_overrides.get(get_active_ai_provider)
    provider_resolver = (
        override if override is not None else lambda: get_active_ai_provider(settings)
    )
    return chat_with_clara(
        db,
        request=payload,
        settings=settings,
        ai_provider_resolver=provider_resolver,
    )
