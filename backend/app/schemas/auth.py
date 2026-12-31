from datetime import datetime
from typing import Literal
from pydantic import BaseModel, EmailStr, Field


class NutritionGoalOut(BaseModel):
    goal_type: str = "stay_healthy"
    daily_calories_kcal: int = 2000
    daily_protein_g: float = 65.0
    daily_sugar_g: float = 25.0
    daily_sodium_mg: float = 2000.0
    daily_fiber_g: float = 30.0
    daily_water_ml: int = 2500
    diet_type: str = "standard"


class NutritionGoalInput(BaseModel):
    goal_type: Literal["lose_fat", "build_muscle", "eat_better", "stay_healthy"] | None = None
    daily_calories_kcal: int | None = Field(default=None, ge=900, le=6000)
    daily_protein_g: float | None = Field(default=None, ge=20, le=350)
    daily_sugar_g: float | None = Field(default=None, ge=5, le=120)
    daily_sodium_mg: float | None = Field(default=None, ge=500, le=5000)
    daily_fiber_g: float | None = Field(default=None, ge=10, le=100)
    daily_water_ml: int | None = Field(default=None, ge=500, le=6000)
    diet_type: str | None = Field(default=None, max_length=32)


class UserPreferenceInput(BaseModel):
    age_group: str | None = None
    dietary_preference: str | None = None
    is_vegetarian: bool = False
    is_vegan: bool = False
    lactose_intolerant: bool = False
    gluten_restricted: bool = False
    allergies: list[str] = Field(default_factory=list)
    fitness_goals: list[str] = Field(default_factory=list)
    weight_goal: str | None = None
    sugar_reduction: bool = False
    sodium_reduction: bool = False
    health_considerations: list[str] = Field(default_factory=list)
    health_consent_given: bool = False
    scan_history_ai_consent: bool = False


class UserPreferenceOut(UserPreferenceInput):
    health_consent_at: datetime | None = None


class EmailOtpSendRequest(BaseModel):
    email: EmailStr


class EmailOtpVerifyRequest(BaseModel):
    email: EmailStr
    otp: str = Field(min_length=6, max_length=6, pattern=r"^\d{6}$")
    preferred_language: Literal["en", "hi", "es", "fr", "de", "ar", "ja"] = "en"
    preferred_jurisdiction: str = "FSSAI"


class SupabaseExchangeRequest(BaseModel):
    supabase_access_token: str = Field(min_length=16, max_length=4096)
    preferred_language: Literal["en", "hi", "es", "fr", "de", "ar", "ja"] = "en"
    preferred_jurisdiction: str = "FSSAI"


class UserRegisterRequest(BaseModel):
    email: EmailStr
    full_name: str = Field(min_length=2, max_length=120)
    password: str = Field(min_length=8, max_length=128)
    preferred_language: Literal["en", "hi", "es", "fr", "de", "ar", "ja"] = "en"
    preferred_jurisdiction: str = "FSSAI"


class UserLoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class UserProfileUpdate(BaseModel):
    full_name: str | None = Field(default=None, min_length=1, max_length=120)
    preferred_language: str | None = None
    preferred_jurisdiction: str | None = None
    theme_preference: Literal["system", "dark", "light"] | None = None
    text_size: Literal["normal", "large", "xl"] | None = None
    reduced_motion: bool | None = None
    onboarding_completed: bool | None = None
    preferences: UserPreferenceInput | None = None
    nutrition_goal: NutritionGoalInput | None = None


class UserOut(BaseModel):
    id: int
    email: str
    full_name: str
    role: str
    preferred_language: str
    preferred_jurisdiction: str
    theme_preference: str
    text_size: str
    reduced_motion: bool
    onboarding_completed: bool
    created_at: datetime
    preferences: UserPreferenceOut | None = None
    nutrition_goal: NutritionGoalOut | None = None


class AuthResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    requires_onboarding: bool = False
    user: UserOut
