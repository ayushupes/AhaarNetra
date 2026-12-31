from functools import lru_cache
from typing import Literal
from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


DEV_INSECURE_SECRET = "dev-only-change-me-in-production-aahar-netra-secret-key"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
    )

    app_name: str = "Aahar_Netra API"
    app_version: str = "1.0.0"
    environment: Literal["development", "staging", "production", "test"] = "development"
    debug: bool = False

    database_url: str = "sqlite:///./aahar_netra.db"
    redis_url: str | None = None

    # Supabase Backend & Auth (optional; never expose service_role in frontend!)
    supabase_url: str | None = None
    supabase_anon_key: str | None = None
    supabase_jwt_secret: str | None = None

    # Optional free SMTP or Brevo HTTP API for server-side OTP fallback when Supabase Auth is not active
    smtp_host: str | None = None
    smtp_port: int = 587
    smtp_user: str | None = None
    smtp_password: str | None = None
    smtp_from_email: str | None = None
    brevo_api_key: str | None = None

    secret_key: str = DEV_INSECURE_SECRET
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 60 * 24

    allowed_origins: str = "http://localhost:5173,http://127.0.0.1:5173,http://localhost:4173"

    # AI & External Providers (Server-side only)
    ai_provider: Literal["auto", "gemini", "groq", "openai", "ollama", "offline"] = "auto"
    gemini_api_key: str | None = None
    gemini_model: str = "gemini-2.5-flash"
    groq_api_key: str | None = None
    groq_model: str = "llama-3.3-70b-versatile"
    openai_api_key: str | None = None
    openai_model: str = "gpt-4o-mini"
    ollama_base_url: str | None = None
    ollama_model: str = "llama3.1"
    ai_timeout_seconds: float = 20.0
    ai_max_tokens: int = 1200

    # External Data Sources
    usda_api_key: str | None = None
    external_api_timeout_seconds: float = 8.0
    product_cache_ttl_hours: int = 24
    user_agent: str = "AaharNetra/1.0 (+https://instagram.com/trinetra_tandav)"

    # Security & Uploads
    max_upload_bytes: int = 8 * 1024 * 1024
    rate_limit_requests_per_minute: int = 120
    ai_rate_limit_per_minute: int = 20
    enable_seed_demo_users: bool = True

    # Feature Flags
    feature_ocr: bool = True
    feature_netra_ai: bool = True
    feature_community_reviews: bool = True
    feature_usda_adapter: bool = True
    feature_pubchem_adapter: bool = True

    @field_validator("secret_key")
    @classmethod
    def validate_secret_key(cls, v: str, info) -> str:
        env = info.data.get("environment", "development")
        if env in {"production", "staging"} and (v == DEV_INSECURE_SECRET or len(v) < 32):
            raise ValueError(
                "SECRET_KEY must be set to a strong random secret (>= 32 chars) in staging/production."
            )
        return v

    @property
    def normalized_database_url(self) -> str:
        url = self.database_url
        if url.startswith("postgres://"):
            return url.replace("postgres://", "postgresql+psycopg://", 1)
        if url.startswith("postgresql://") and "+psycopg" not in url and "+asyncpg" not in url:
            return url.replace("postgresql://", "postgresql+psycopg://", 1)
        return url

    @property
    def cors_origins(self) -> list[str]:
        origins = [o.strip() for o in self.allowed_origins.split(",") if o.strip()]
        if self.environment == "production" and "*" in origins:
            raise ValueError("Wildcard CORS origin '*' is not permitted in production.")
        return origins


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()
