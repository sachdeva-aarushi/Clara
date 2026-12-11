"""Health check Pydantic response schemas aligned with docs/api-contracts.md."""

from datetime import datetime, timezone
from typing import Literal

from pydantic import BaseModel, field_serializer


class DatabaseHealthSchema(BaseModel):
    """Database connectivity status block."""

    status: Literal["connected", "disconnected", "unconfigured"]
    detail: str | None = None


class AIHealthSchema(BaseModel):
    """AI provider configuration status block."""

    provider: str
    model: str
    configured: bool


class HealthResponse(BaseModel):
    """Response schema for GET /api/health."""

    status: Literal["ok", "degraded"]
    service: str = "clara-backend"
    version: str = "0.1.0"
    environment: str
    demo_mode: bool
    timestamp: datetime
    database: DatabaseHealthSchema
    ai: AIHealthSchema

    @field_serializer("timestamp")
    def serialize_timestamp(self, value: datetime) -> str:
        """Serialize timestamp as an ISO 8601 UTC string ending with Z."""
        utc_value = (
            value.replace(tzinfo=timezone.utc)
            if value.tzinfo is None
            else value.astimezone(timezone.utc)
        )
        return utc_value.isoformat().replace("+00:00", "Z")
