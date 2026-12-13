"""Structured application exceptions and FastAPI error envelope handlers."""

import logging
from typing import Any

from fastapi import FastAPI, Request, status
from fastapi.encoders import jsonable_encoder
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

logger = logging.getLogger(__name__)


class ClaraError(Exception):
    """Base application error serialized into Clara's standard error envelope."""

    default_code = "INTERNAL_ERROR"
    default_status_code = status.HTTP_500_INTERNAL_SERVER_ERROR

    def __init__(
        self,
        message: str,
        *,
        code: str | None = None,
        status_code: int | None = None,
        details: dict[str, Any] | list[Any] | None = None,
    ) -> None:
        super().__init__(message)
        self.message = message
        self.code = code or self.default_code
        self.status_code = status_code or self.default_status_code
        self.details = details


class ValidationError(ClaraError):
    """Raised when input data or uploaded files fail domain validation."""

    default_code = "VALIDATION_ERROR"
    default_status_code = status.HTTP_400_BAD_REQUEST


class NotFoundError(ClaraError):
    """Raised when a requested domain entity does not exist."""

    default_code = "NOT_FOUND"
    default_status_code = status.HTTP_404_NOT_FOUND


class ConfigurationError(ClaraError):
    """Raised when required server configuration is missing or invalid."""

    default_code = "CONFIGURATION_ERROR"
    default_status_code = status.HTTP_503_SERVICE_UNAVAILABLE


class AIProviderError(ClaraError):
    """Raised when an upstream AI provider call or output validation fails."""

    default_code = "AI_PROVIDER_ERROR"
    default_status_code = status.HTTP_502_BAD_GATEWAY


class DatabaseError(ClaraError):
    """Raised when database connectivity or persistence fails."""

    default_code = "DATABASE_ERROR"
    default_status_code = status.HTTP_503_SERVICE_UNAVAILABLE


def error_envelope(
    *,
    code: str,
    message: str,
    details: dict[str, Any] | list[Any] | None = None,
) -> dict[str, Any]:
    """Build the standard JSON error envelope specified in docs/api-contracts.md."""
    return {
        "error": {
            "code": code,
            "message": message,
            "details": details,
        }
    }


def _http_status_to_error_code(status_code: int) -> str:
    if status_code == status.HTTP_404_NOT_FOUND:
        return "NOT_FOUND"
    if status_code in (status.HTTP_400_BAD_REQUEST, status.HTTP_422_UNPROCESSABLE_ENTITY):
        return "VALIDATION_ERROR"
    if status_code == status.HTTP_503_SERVICE_UNAVAILABLE:
        return "CONFIGURATION_ERROR"
    if status_code >= 500:
        return "INTERNAL_ERROR"
    return f"HTTP_{status_code}"


def register_exception_handlers(app: FastAPI) -> None:
    """Register global exception handlers producing Clara's error envelope."""

    @app.exception_handler(ClaraError)
    async def handle_clara_error(_request: Request, exc: ClaraError) -> JSONResponse:
        message = exc.message
        details = exc.details
        status_code = exc.status_code

        if isinstance(exc, AIProviderError):
            logger.error(
                "Clara AI request failed.",
                exc_info=(type(exc), exc, exc.__traceback__),
            )
            provider_details = exc.details if isinstance(exc.details, dict) else {}
            rate_limited = (
                exc.status_code == status.HTTP_429_TOO_MANY_REQUESTS
                or provider_details.get("status_code") == status.HTTP_429_TOO_MANY_REQUESTS
                or provider_details.get("code") == "rate_limit_exceeded"
            )
            if rate_limited:
                status_code = status.HTTP_429_TOO_MANY_REQUESTS
                message = "Clara is temporarily busy. Please try again shortly."
            else:
                status_code = status.HTTP_502_BAD_GATEWAY
                message = "Clara couldn't complete that request. Please try again."
            details = None
        elif isinstance(exc, ConfigurationError):
            logger.error("Clara configuration error: %s", exc.message)
            message = "Clara is not configured for this operation. Please contact your administrator."
            details = None

        return JSONResponse(
            status_code=status_code,
            content=error_envelope(
                code=exc.code,
                message=message,
                details=jsonable_encoder(details),
            ),
        )

    @app.exception_handler(RequestValidationError)
    async def handle_validation_error(
        _request: Request, exc: RequestValidationError
    ) -> JSONResponse:
        return JSONResponse(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            content=error_envelope(
                code="VALIDATION_ERROR",
                message="Request validation failed.",
                details=jsonable_encoder(exc.errors()),
            ),
        )

    @app.exception_handler(StarletteHTTPException)
    async def handle_http_exception(
        _request: Request, exc: StarletteHTTPException
    ) -> JSONResponse:
        if isinstance(exc.detail, str):
            message = exc.detail
            details = None
        else:
            message = "HTTP request failed."
            details = jsonable_encoder(exc.detail)

        return JSONResponse(
            status_code=exc.status_code,
            content=error_envelope(
                code=_http_status_to_error_code(exc.status_code),
                message=message,
                details=details,
            ),
        )

    @app.exception_handler(Exception)
    async def handle_unexpected_exception(_request: Request, _exc: Exception) -> JSONResponse:
        return JSONResponse(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            content=error_envelope(
                code="INTERNAL_ERROR",
                message="An unexpected internal error occurred.",
                details=None,
            ),
        )
