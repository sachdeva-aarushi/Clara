"""Top-level API router mounted at /api."""

from fastapi import APIRouter

from app.api.v1.endpoints.assistant import router as assistant_router
from app.api.v1.endpoints.decision_records import router as decision_records_router
from app.api.v1.endpoints.evaluations import router as evaluations_router
from app.api.v1.endpoints.findings import router as findings_router
from app.api.v1.endpoints.health import router as health_router
from app.api.v1.endpoints.interviews import router as interviews_router
from app.api.v1.endpoints.knowledge_base import router as knowledge_base_router
from app.api.v1.endpoints.notifications import router as notifications_router
from app.api.v1.endpoints.overview import router as overview_router
from app.api.v1.endpoints.roles import router as roles_router
from app.api.v1.endpoints.workforce import router as workforce_router

api_router = APIRouter()
api_router.include_router(health_router)
api_router.include_router(overview_router)
api_router.include_router(assistant_router)
api_router.include_router(notifications_router)
api_router.include_router(roles_router)
api_router.include_router(interviews_router)
api_router.include_router(evaluations_router)
api_router.include_router(decision_records_router)
api_router.include_router(findings_router)
api_router.include_router(workforce_router)
api_router.include_router(knowledge_base_router)
