"""Official Groq Python SDK adapter for Clara."""

from typing import Any, TypeVar
from urllib.parse import urlparse

from groq import Groq, GroqError
from pydantic import BaseModel, ValidationError as PydanticValidationError

from app.core.exceptions import AIProviderError, ConfigurationError
from app.services.ai.base import AIProvider

TModel = TypeVar("TModel", bound=BaseModel)

DEFAULT_GROQ_ROOT_URL = "https://api.groq.com"
_GROQ_PLACEHOLDER_MARKERS = (
    "your_gro",
    "your_groq_api_key_here",
    "replace_me",
    "changeme",
    "placeholder",
)


def normalize_groq_base_url(base_url: str | None) -> str:
    """Normalize GROQ_BASE_URL for groq.Groq so /openai/v1 is never duplicated.

    The official ``groq.Groq`` client appends ``/openai/v1/...`` to ``base_url``
    (for example ``/openai/v1/chat/completions``). When configuration supplies
    ``https://api.groq.com/openai/v1``, passing it verbatim would produce
    ``/openai/v1/openai/v1/chat/completions``.
    """
    if not base_url:
        return DEFAULT_GROQ_ROOT_URL

    cleaned = base_url.strip().rstrip("/")
    if not cleaned:
        return DEFAULT_GROQ_ROOT_URL

    parsed = urlparse(cleaned)
    if not parsed.scheme or not parsed.netloc:
        raise ConfigurationError(
            "GROQ_BASE_URL must be a valid HTTP or HTTPS URL.",
            details={"base_url": cleaned},
        )

    if cleaned.endswith("/openai/v1"):
        cleaned = cleaned[: -len("/openai/v1")].rstrip("/")

    return cleaned or DEFAULT_GROQ_ROOT_URL


def _is_valid_api_key(api_key: str | None) -> bool:
    if not api_key:
        return False
    value = api_key.strip()
    if not value:
        return False
    lowered = value.lower()
    return not any(marker in lowered for marker in _GROQ_PLACEHOLDER_MARKERS)


def _enforce_strict_object_schema(schema: Any) -> Any:
    """Recursively set additionalProperties=False on JSON schema object nodes."""
    if isinstance(schema, dict):
        updated = {k: _enforce_strict_object_schema(v) for k, v in schema.items()}
        if updated.get("type") == "object" and "additionalProperties" not in updated:
            updated["additionalProperties"] = False
        return updated
    if isinstance(schema, list):
        return [_enforce_strict_object_schema(item) for item in schema]
    return schema


class GroqAIProvider(AIProvider):
    """Groq-backed AIProvider using the official groq.Groq Python client."""

    provider_name = "groq"

    def __init__(
        self,
        *,
        api_key: str,
        model: str,
        base_url: str | None = None,
        timeout: float = 30.0,
        client: Groq | None = None,
    ) -> None:
        self._api_key = (api_key or "").strip()
        self.model_name = (model or "").strip()
        self.base_url = normalize_groq_base_url(base_url)
        self.timeout = timeout
        self._client = client

        if not self.model_name:
            raise ConfigurationError("GROQ_MODEL must be configured.")

    def is_configured(self) -> bool:
        """Return True when a non-placeholder Groq API key is configured."""
        return _is_valid_api_key(self._api_key)

    def _get_client(self) -> Groq:
        if self._client is not None:
            return self._client
        if not self.is_configured():
            raise ConfigurationError(
                "GROQ_API_KEY is missing or configured with a placeholder value."
            )
        self._client = Groq(
            api_key=self._api_key,
            base_url=self.base_url,
            timeout=self.timeout,
        )
        return self._client

    def generate_text(
        self,
        system_prompt: str,
        user_prompt: str,
        *,
        temperature: float = 0.2,
        max_tokens: int | None = None,
    ) -> str:
        """Execute a chat completion and return text content."""
        client = self._get_client()
        kwargs: dict[str, Any] = {
            "model": self.model_name,
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
            "temperature": temperature,
        }
        if max_tokens is not None:
            kwargs["max_tokens"] = max_tokens

        try:
            response = client.chat.completions.create(**kwargs)
        except GroqError as exc:
            raise AIProviderError(
                f"Groq request failed: {exc.__class__.__name__}.",
                details={"provider": self.provider_name, "model": self.model_name},
            ) from exc

        content = response.choices[0].message.content if response.choices else None
        if not content or not content.strip():
            raise AIProviderError(
                "Groq returned an empty completion response.",
                details={"provider": self.provider_name, "model": self.model_name},
            )
        return content

    def generate_structured(
        self,
        system_prompt: str,
        user_prompt: str,
        response_model: type[TModel],
        *,
        temperature: float = 0.1,
        max_tokens: int | None = None,
    ) -> TModel:
        """Execute a schema-constrained completion and validate with Pydantic."""
        client = self._get_client()
        json_schema = _enforce_strict_object_schema(response_model.model_json_schema())
        kwargs: dict[str, Any] = {
            "model": self.model_name,
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
            "temperature": temperature,
            "response_format": {
                "type": "json_schema",
                "json_schema": {
                    "name": response_model.__name__,
                    "strict": True,
                    "schema": json_schema,
                },
            },
        }
        if max_tokens is not None:
            kwargs["max_tokens"] = max_tokens

        try:
            response = client.chat.completions.create(**kwargs)
        except GroqError as exc:
            raise AIProviderError(
                f"Groq structured request failed: {exc.__class__.__name__}.",
                details={"provider": self.provider_name, "model": self.model_name},
            ) from exc

        raw_content = response.choices[0].message.content if response.choices else None
        if not raw_content or not raw_content.strip():
            raise AIProviderError(
                "Groq returned an empty structured response.",
                details={"provider": self.provider_name, "model": self.model_name},
            )

        try:
            return response_model.model_validate_json(raw_content)
        except PydanticValidationError as exc:
            raise AIProviderError(
                "Groq structured output failed schema validation.",
                details={
                    "provider": self.provider_name,
                    "model": self.model_name,
                    "validation_errors": exc.errors(),
                },
            ) from exc
