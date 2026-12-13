"""Factory and health reporting helpers for Clara's AI provider adapter."""

from app.core.config import Settings, get_settings
from app.core.exceptions import ConfigurationError
from app.services.ai.base import AIHealthStatus, AIProvider
from app.services.ai.groq_provider import GroqAIProvider


def get_ai_health_status(settings: Settings | None = None) -> AIHealthStatus:
    """Return AI provider/model configuration status without external API calls."""
    active_settings = settings or get_settings()
    provider = active_settings.ai_provider.strip().lower() or "groq"
    effective_model = (active_settings.ai_model or active_settings.groq_model).strip()
    effective_key = (active_settings.ai_api_key or active_settings.groq_api_key).strip()
    configured = provider in {"groq", "openai_compatible"} and (
        active_settings.is_groq_configured if not active_settings.ai_api_key.strip() else bool(effective_key)
    )
    return AIHealthStatus(
        provider=active_settings.ai_provider,
        model=effective_model,
        configured=configured,
    )


def get_ai_provider(settings: Settings | None = None) -> AIProvider:
    """Construct the configured AIProvider adapter or raise ConfigurationError."""
    active_settings = settings or get_settings()
    provider_name = active_settings.ai_provider.strip().lower()

    if provider_name not in {"groq", "openai_compatible"}:
        raise ConfigurationError(
            f"Unsupported AI_PROVIDER '{active_settings.ai_provider}'. Expected 'groq' or 'openai_compatible'.",
            details={"ai_provider": active_settings.ai_provider},
        )

    api_key = (active_settings.ai_api_key or active_settings.groq_api_key).strip()
    if not api_key or (not active_settings.ai_api_key.strip() and not active_settings.is_groq_configured):
        raise ConfigurationError(
            "AI provider API key (AI_API_KEY / GROQ_API_KEY) is missing or configured with a placeholder value."
        )

    return GroqAIProvider(
        api_key=api_key,
        model=(active_settings.ai_model or active_settings.groq_model).strip(),
        base_url=(active_settings.ai_base_url or active_settings.groq_base_url).strip(),
        fallback_api_key=active_settings.groq_api_key_fallback,
    )


def get_transcription_provider(settings: Settings | None = None) -> AIProvider:
    """Construct an independently configurable speech-to-text provider."""
    active_settings = settings or get_settings()
    provider_name = (active_settings.transcription_provider or "groq").strip().lower()
    if provider_name not in {"groq", "openai_compatible"}:
        raise ConfigurationError(
            f"Unsupported TRANSCRIPTION_PROVIDER '{active_settings.transcription_provider}'.",
            details={"transcription_provider": active_settings.transcription_provider},
        )

    api_key = (active_settings.transcription_api_key or active_settings.groq_api_key).strip()
    if not api_key or (
        not active_settings.transcription_api_key.strip() and not active_settings.is_groq_configured
    ):
        raise ConfigurationError(
            "Transcription provider API key (TRANSCRIPTION_API_KEY / GROQ_API_KEY) is missing or invalid."
        )

    model = (active_settings.transcription_model or active_settings.groq_transcription_model).strip()
    base_url = (active_settings.transcription_base_url or active_settings.groq_base_url).strip()
    return GroqAIProvider(
        api_key=api_key,
        model=model,
        base_url=base_url,
        fallback_api_key=active_settings.groq_api_key_fallback,
    )
