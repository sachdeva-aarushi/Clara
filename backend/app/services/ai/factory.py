"""Factory and health reporting helpers for Clara's AI provider adapter."""

from app.core.config import Settings, get_settings
from app.core.exceptions import ConfigurationError
from app.services.ai.base import AIHealthStatus, AIProvider
from app.services.ai.groq_provider import GroqAIProvider


def get_ai_health_status(settings: Settings | None = None) -> AIHealthStatus:
    """Return AI provider/model configuration status without external API calls."""
    active_settings = settings or get_settings()
    provider = active_settings.ai_provider.strip().lower() or "groq"
    configured = provider == "groq" and active_settings.is_groq_configured
    return AIHealthStatus(
        provider=active_settings.ai_provider,
        model=active_settings.groq_model,
        configured=configured,
    )


def get_ai_provider(settings: Settings | None = None) -> AIProvider:
    """Construct the configured AIProvider adapter or raise ConfigurationError."""
    active_settings = settings or get_settings()
    provider_name = active_settings.ai_provider.strip().lower()

    if provider_name != "groq":
        raise ConfigurationError(
            f"Unsupported AI_PROVIDER '{active_settings.ai_provider}'. Expected 'groq'.",
            details={"ai_provider": active_settings.ai_provider},
        )

    if not active_settings.is_groq_configured:
        raise ConfigurationError(
            "GROQ_API_KEY is missing or configured with a placeholder value."
        )

    return GroqAIProvider(
        api_key=active_settings.groq_api_key,
        model=active_settings.groq_model,
        base_url=active_settings.groq_base_url,
    )
