"""Application configuration loaded from environment variables."""

from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict

_DATABASE_PLACEHOLDER_MARKERS = (
    "your_db_password",
    "your_host",
    "replace_me",
    "changeme",
    "placeholder",
)

_GROQ_PLACEHOLDER_MARKERS = (
    "your_gro",
    "your_groq_api_key_here",
    "replace_me",
    "changeme",
    "placeholder",
)


class Settings(BaseSettings):
    """Runtime settings for the Clara FastAPI backend."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "clara-backend"
    app_version: str = "0.1.0"
    app_env: str = "development"
    demo_mode: bool = True
    cors_origins: str = "http://localhost:3000"
    allowed_origins: str = ""

    database_url: str = ""

    supabase_url: str = ""
    supabase_secret_key: str = ""
    supabase_storage_bucket: str = "clara-demo-assets"

    ai_provider: str = "groq"
    ai_api_key: str = ""
    ai_model: str = ""
    ai_base_url: str = ""
    groq_api_key: str = ""
    groq_api_key_fallback: str = ""
    groq_model: str = "openai/gpt-oss-120b"
    groq_transcription_model: str = "whisper-large-v3-turbo"
    groq_base_url: str = "https://api.groq.com/openai/v1"

    transcription_provider: str = "groq"
    transcription_api_key: str = ""
    transcription_model: str = ""
    transcription_base_url: str = ""
    transcription_mode: str = "verified_transcript"
    max_upload_mb: int = 15
    min_cohort_size: int = 10

    @property
    def cors_origin_list(self) -> list[str]:
        """Return normalized list of allowed CORS origins.

        Supports both CORS_ORIGINS and ALLOWED_ORIGINS, strips trailing slashes,
        and excludes wildcard '*' in production.
        """
        raw_sources = [self.cors_origins]
        if self.allowed_origins.strip():
            raw_sources.append(self.allowed_origins)

        is_prod = self.app_env.strip().lower() == "production"
        seen: set[str] = set()
        origins: list[str] = []
        for source in raw_sources:
            for item in source.split(","):
                cleaned = item.strip()
                if not cleaned:
                    continue
                if cleaned != "*":
                    cleaned = cleaned.rstrip("/")
                if is_prod and cleaned == "*":
                    continue
                if cleaned not in seen:
                    seen.add(cleaned)
                    origins.append(cleaned)
        return origins

    @property
    def is_database_configured(self) -> bool:
        """Return True when DATABASE_URL is non-empty and not a template placeholder."""
        value = self.database_url.strip()
        if not value:
            return False
        lowered = value.lower()
        return not any(marker in lowered for marker in _DATABASE_PLACEHOLDER_MARKERS)

    @property
    def is_groq_configured(self) -> bool:
        """Return True when GROQ_API_KEY is non-empty and not a template placeholder."""
        value = self.groq_api_key.strip()
        if not value:
            return False
        lowered = value.lower()
        return not any(marker in lowered for marker in _GROQ_PLACEHOLDER_MARKERS)


@lru_cache
def get_settings() -> Settings:
    """Return cached backend Settings instance."""
    return Settings()
