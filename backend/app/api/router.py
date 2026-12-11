"""Top-level API router mounted at /api."""

from fastapi import APIRouter

from app.api.v1.endpoints.findings import router as findings_router
from app.api.v1.endpoints.health import router as health_router
from app.api.v1.endpoints.roles import router as roles_router

api_router = APIRouter()
api_router.include_router(health_router)
api_router.include_router(roles_router)
api_router.include_router(findings_router)
