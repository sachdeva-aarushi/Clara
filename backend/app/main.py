"""FastAPI application factory and ASGI entrypoint."""

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.router import api_router
from app.core.config import Settings, get_settings
from app.core.exceptions import register_exception_handlers


def create_app(settings: Settings | None = None) -> FastAPI:
    """Create and configure the Clara FastAPI application instance."""
    active_settings = settings or get_settings()

    application = FastAPI(
        title="Clara API",
        description="AI Hiring-Integrity Agent backend API for Northstar Technologies.",
        version=active_settings.app_version,
    )

    allowed_origins = active_settings.cors_origin_list
    allow_credentials = "*" not in allowed_origins and bool(allowed_origins)
    allow_local_dev_origins = active_settings.app_env.strip().lower() in {
        "development",
        "test",
    }

    application.add_middleware(
        CORSMiddleware,
        allow_origins=allowed_origins,
        allow_origin_regex=(
            r"^https?://(?:localhost|127\.0\.0\.1)(?::\d+)?$"
            if allow_local_dev_origins
            else None
        ),
        allow_credentials=allow_credentials,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    register_exception_handlers(application)
    application.include_router(api_router, prefix="/api")

    return application


app = create_app()
