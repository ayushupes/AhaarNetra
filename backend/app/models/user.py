from datetime import datetime
from sqlalchemy import Boolean, DateTime, Float, ForeignKey, Integer, JSON, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, TimestampMixin


class User(Base, TimestampMixin):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    supabase_uid: Mapped[str | None] = mapped_column(String(64), unique=True, index=True, nullable=True)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True, nullable=False)
    full_name: Mapped[str] = mapped_column(String(120), nullable=False)
    password_hash: Mapped[str] = mapped_column(String(255), default="!otp-only", nullable=False)
    role: Mapped[str] = mapped_column(String(32), default="user", nullable=False, index=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    preferred_language: Mapped[str] = mapped_column(String(16), default="en", nullable=False)
    preferred_jurisdiction: Mapped[str] = mapped_column(String(32), default="FSSAI", nullable=False)
    theme_preference: Mapped[str] = mapped_column(String(16), default="dark", nullable=False)
    text_size: Mapped[str] = mapped_column(String(16), default="normal", nullable=False)
    reduced_motion: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    onboarding_completed: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)

    preferences: Mapped["UserPreference | None"] = relationship(
        "UserPreference", back_populates="user", uselist=False, cascade="all, delete-orphan"
    )
    nutrition_goal: Mapped["NutritionGoal | None"] = relationship(
        "NutritionGoal", back_populates="user", uselist=False, cascade="all, delete-orphan"
    )


class UserPreference(Base, TimestampMixin):
    __tablename__ = "user_preferences"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False, index=True
    )

    age_group: Mapped[str | None] = mapped_column(String(32), nullable=True)
    dietary_preference: Mapped[str | None] = mapped_column(String(64), nullable=True)
    is_vegetarian: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    is_vegan: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    lactose_intolerant: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    gluten_restricted: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)

    allergies_json: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    fitness_goals_json: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    weight_goal: Mapped[str | None] = mapped_column(String(64), nullable=True)
    sugar_reduction: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    sodium_reduction: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    health_considerations_json: Mapped[list] = mapped_column(JSON, default=list, nullable=False)

    health_consent_given: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    health_consent_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    scan_history_ai_consent: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)

    user: Mapped["User"] = relationship("User", back_populates="preferences")


class NutritionGoal(Base, TimestampMixin):
    __tablename__ = "nutrition_goals"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False, index=True
    )
    goal_type: Mapped[str] = mapped_column(String(32), default="stay_healthy", nullable=False)
    daily_calories_kcal: Mapped[int] = mapped_column(Integer, default=2000, nullable=False)
    daily_protein_g: Mapped[float] = mapped_column(Float, default=65.0, nullable=False)
    daily_sugar_g: Mapped[float] = mapped_column(Float, default=25.0, nullable=False)
    daily_sodium_mg: Mapped[float] = mapped_column(Float, default=2000.0, nullable=False)
    daily_fiber_g: Mapped[float] = mapped_column(Float, default=30.0, nullable=False)
    daily_water_ml: Mapped[int] = mapped_column(Integer, default=2500, nullable=False)
    diet_type: Mapped[str] = mapped_column(String(32), default="standard", nullable=False)

    user: Mapped["User"] = relationship("User", back_populates="nutrition_goal")
