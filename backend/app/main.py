import logging
import time
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text

from app.api.v1 import admin, auth, chat, ingredients, products, recommendations, user_data
from app.core.config import get_settings
from app.db.base import Base
from app.db.seed import seed_database
from app.db.session import SessionLocal, engine

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s [%(name)s] %(message)s",
)
logger = logging.getLogger("aahar_netra")


@asynccontextmanager
async def lifespan(_app: FastAPI):
    # Ensure schema exists in dev/test and seed initial reference data idempotently
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        seed_database(db)
    finally:
        db.close()
    yield


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(
        title=settings.app_name,
        version=settings.app_version,
        description=(
            "Aahar_Netra — The Third Eye for What You Consume (Powered by Trinetra Tandav). "
            "Evidence-based product, nutrition, chemical intelligence, and Netra AI API."
        ),
        docs_url="/docs",
        redoc_url="/redoc",
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["Authorization", "Content-Type"],
    )

    @app.middleware("http")
    async def security_and_latency_middleware(request: Request, call_next):
        start = time.perf_counter()
        response = await call_next(request)
        elapsed_ms = round((time.perf_counter() - start) * 1000, 1)
        response.headers["X-Response-Time-Ms"] = str(elapsed_ms)
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
        return response

    @app.get("/health", tags=["Health"])
    @app.get("/api/v1/health", tags=["Health"])
    def health_check():
        db_ok = True
        try:
            with engine.connect() as conn:
                conn.execute(text("SELECT 1"))
        except Exception:
            db_ok = False
        email_mode = "not_configured"
        if settings.supabase_url and settings.supabase_anon_key:
            email_mode = "supabase"
        elif settings.brevo_api_key or (settings.smtp_password or "").strip().startswith("xkeysib-"):
            email_mode = "brevo_api"
        elif settings.smtp_host and (settings.smtp_from_email or settings.smtp_user):
            email_mode = "smtp"

        ai_providers_configured = [
            name
            for name, present in [
                ("groq", bool((settings.groq_api_key or "").strip())),
                ("gemini", bool((settings.gemini_api_key or "").strip())),
                ("openai", bool((settings.openai_api_key or "").strip())),
                ("ollama", bool((settings.ollama_base_url or "").strip())),
            ]
            if present
        ]
        voice_stt_ready = bool(ai_providers_configured)

        return {
            "status": "ok" if db_ok else "degraded",
            "app": settings.app_name,
            "version": settings.app_version,
            "environment": settings.environment,
            "database": "connected" if db_ok else "error",
            "ai_provider_mode": settings.ai_provider,
            "ai_providers_configured": ai_providers_configured,
            "email_mode": email_mode,
            "voice_stt_ready": voice_stt_ready,
        }

    api_prefix = "/api/v1"
    app.include_router(auth.router, prefix=api_prefix)
    app.include_router(products.router, prefix=api_prefix)
    app.include_router(ingredients.router, prefix=api_prefix)
    app.include_router(recommendations.router, prefix=api_prefix)
    app.include_router(chat.router, prefix=api_prefix)
    app.include_router(user_data.router, prefix=api_prefix)
    app.include_router(admin.router, prefix=api_prefix)

    return app


app = create_app()
