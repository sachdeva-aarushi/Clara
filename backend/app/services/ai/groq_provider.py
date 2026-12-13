"""Official Groq Python SDK adapter for Clara."""

from typing import Any, TypeVar
from urllib.parse import urlparse

from groq import Groq, GroqError
from pydantic import BaseModel, ValidationError as PydanticValidationError

from app.core.exceptions import AIProviderError, ConfigurationError
from app.services.ai.base import AIProvider

TModel = TypeVar("TModel", bound=BaseModel)

DEFAULT_GROQ_ROOT_URL = "https://api.groq.com"
DEFAULT_STRUCTURED_MAX_TOKENS = 2500
_STRIPPED_SCHEMA_KEYS = {"default", "title"}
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


def _token_limit_parameter(model_name: str) -> str:
    return (
        "max_completion_tokens"
        if "gpt-oss" in model_name.lower()
        else "max_tokens"
    )


def _set_token_limit(
    kwargs: dict[str, Any], model_name: str, token_limit: int
) -> None:
    parameter = _token_limit_parameter(model_name)
    if parameter == "max_completion_tokens":
        extra_body = dict(kwargs.get("extra_body") or {})
        extra_body[parameter] = token_limit
        kwargs["extra_body"] = extra_body
    else:
        kwargs[parameter] = token_limit


def _get_token_limit(kwargs: dict[str, Any], model_name: str) -> int:
    parameter = _token_limit_parameter(model_name)
    if parameter == "max_completion_tokens":
        return int((kwargs.get("extra_body") or {}).get(parameter) or 0)
    return int(kwargs.get(parameter) or 0)


def _is_structured_output_unsupported(exc: GroqError) -> bool:
    body = getattr(exc, "body", None)
    if not isinstance(body, dict):
        return False
    error = body.get("error")
    if not isinstance(error, dict):
        error = body
    code = str(error.get("code") or "").lower()
    param = str(error.get("param") or "").lower()
    message = str(error.get("message") or "").lower()
    return code == "response_format_not_supported" or (
        param == "response_format"
        and ("unsupported" in message or "not support" in message)
    )


def _enforce_strict_object_schema(schema: Any, *, inside_properties_map: bool = False) -> Any:
    """Normalize JSON schema for Groq strict structured outputs.

    Groq strict ``json_schema`` requires every object node to set
    ``additionalProperties: False`` and list every property key in ``required``.
    Stripping redundant ``default`` and ``title`` metadata also trims prompt tokens.
    """
    if isinstance(schema, dict):
        updated: dict[str, Any] = {}
        for key, value in schema.items():
            if not inside_properties_map and key in _STRIPPED_SCHEMA_KEYS:
                continue
            updated[key] = _enforce_strict_object_schema(
                value,
                inside_properties_map=(not inside_properties_map and key == "properties"),
            )
        if not inside_properties_map and updated.get("type") == "object":
            updated["additionalProperties"] = False
            props = updated.get("properties")
            if isinstance(props, dict):
                updated["required"] = list(props.keys())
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
        fallback_api_key: str | None = None,
    ) -> None:
        self._api_key = (api_key or "").strip()
        self._fallback_api_key = (fallback_api_key or "").strip()
        self.model_name = (model or "").strip()
        self.base_url = normalize_groq_base_url(base_url)
        self.timeout = timeout
        self._client = client
        self._fallback_client: Groq | None = None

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

    def _get_fallback_client(self) -> Groq | None:
        if not _is_valid_api_key(self._fallback_api_key) or self._fallback_api_key == self._api_key:
            return None
        if self._fallback_client is None:
            self._fallback_client = Groq(
                api_key=self._fallback_api_key,
                base_url=self.base_url,
                timeout=self.timeout,
            )
        return self._fallback_client

    def _call_with_fallback(self, fn: Any) -> Any:
        client = self._get_client()
        try:
            return fn(client)
        except GroqError as exc:
            fb_client = self._get_fallback_client()
            if fb_client is not None:
                return fn(fb_client)
            raise exc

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
            _set_token_limit(kwargs, self.model_name, max_tokens)

        try:
            response = self._call_with_fallback(lambda c: c.chat.completions.create(**kwargs))
        except GroqError as exc:
            status_code = getattr(exc, "status_code", None)
            raise AIProviderError(
                f"Groq request failed: {exc.__class__.__name__}.",
                details={
                    "provider": self.provider_name,
                    "model": self.model_name,
                    "status_code": status_code,
                },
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

        if "gpt-oss" in self.model_name.lower():
            kwargs["extra_body"] = {"reasoning_effort": "low"}
        _set_token_limit(
            kwargs,
            self.model_name,
            max_tokens if max_tokens is not None else DEFAULT_STRUCTURED_MAX_TOKENS,
        )

        try:
            response = self._call_with_fallback(lambda c: c.chat.completions.create(**kwargs))
        except GroqError as exc:
            status_code = getattr(exc, "status_code", None)
            if status_code == 413 and _get_token_limit(kwargs, self.model_name) > 1200:
                compact_kwargs = dict(kwargs)
                _set_token_limit(compact_kwargs, self.model_name, 1200)
                try:
                    response = self._call_with_fallback(
                        lambda c: c.chat.completions.create(**compact_kwargs)
                    )
                except GroqError as retry_exc:
                    exc = retry_exc
                    status_code = getattr(retry_exc, "status_code", None)
                else:
                    exc = None  # type: ignore[assignment]
            if exc is not None:
                if status_code == 413 or "rate_limit_exceeded" in str(exc):
                    message = "Groq token or rate limit reached; please wait a moment and retry."
                else:
                    message = f"Groq structured request failed: {exc.__class__.__name__}."
                error_details = {
                    "provider": self.provider_name,
                    "model": self.model_name,
                    "status_code": status_code,
                }
                if _is_structured_output_unsupported(exc):
                    error_details["structured_output_unsupported"] = True
                raise AIProviderError(
                    message,
                    details=error_details,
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

    def transcribe_audio(
        self,
        *,
        file_bytes: bytes,
        filename: str,
        model: str | None = None,
    ) -> dict[str, Any]:
        """Transcribe MP3/WAV/M4A audio via Groq's Whisper speech-to-text API."""
        client = self._get_client()
        stt_model = (model or "whisper-large-v3-turbo").strip()
        try:
            transcription = self._call_with_fallback(
                lambda c: c.audio.transcriptions.create(
                    file=(filename, file_bytes),
                    model=stt_model,
                    response_format="verbose_json",
                )
            )
        except GroqError as exc:
            status_code = getattr(exc, "status_code", None)
            raise AIProviderError(
                f"Groq audio transcription failed: {exc.__class__.__name__}.",
                details={
                    "provider": self.provider_name,
                    "model": stt_model,
                    "status_code": status_code,
                },
            ) from exc

        text = getattr(transcription, "text", None) or ""
        if not text.strip() and isinstance(transcription, dict):
            text = str(transcription.get("text") or "")

        raw_segments = getattr(transcription, "segments", None)
        if raw_segments is None and isinstance(transcription, dict):
            raw_segments = transcription.get("segments")

        segments: list[dict[str, Any]] = []
        if isinstance(raw_segments, list):
            for seg in raw_segments:
                if isinstance(seg, dict):
                    seg_text = str(seg.get("text") or "").strip()
                    start = float(seg.get("start") or 0.0)
                    end = float(seg.get("end") or start)
                else:
                    seg_text = str(getattr(seg, "text", "") or "").strip()
                    start = float(getattr(seg, "start", 0.0) or 0.0)
                    end = float(getattr(seg, "end", start) or start)
                if seg_text:
                    segments.append({"start": start, "end": end, "text": seg_text})

        if not text.strip():
            raise AIProviderError(
                "Groq transcription returned empty text.",
                details={"provider": self.provider_name, "model": stt_model},
            )

        return {
            "text": text.strip(),
            "segments": segments,
            "model": stt_model,
        }
