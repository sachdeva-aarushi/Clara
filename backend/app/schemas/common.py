"""Shared Pydantic response and error envelope schemas."""

from typing import Any

from pydantic import BaseModel


class ErrorDetail(BaseModel):
    """Structured error payload inside the global error envelope."""

    code: str
    message: str
    details: dict[str, Any] | list[Any] | None = None


class ErrorResponse(BaseModel):
    """Global error response envelope returned for all 4xx and 5xx responses."""

    error: ErrorDetail
