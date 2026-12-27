from datetime import datetime
from pydantic import BaseModel, Field


class NutritionFactOut(BaseModel):
    basis: str = "per_100g"
    energy_kcal: float | None = None
    protein_g: float | None = None
    carbohydrates_g: float | None = None
    total_sugar_g: float | None = None
    added_sugar_g: float | None = None
    fiber_g: float | None = None
    total_fat_g: float | None = None
    saturated_fat_g: float | None = None
    trans_fat_g: float | None = None
    sodium_mg: float | None = None
    salt_g: float | None = None
    cholesterol_mg: float | None = None
    potassium_mg: float | None = None
    calcium_mg: float | None = None
    iron_mg: float | None = None
    vitamin_c_mg: float | None = None
    source_name: str = "Product Label"
    last_verified_at: datetime | None = None


class ScoreBreakdownItem(BaseModel):
    factor: str
    score: float
    max_score: float
    weight: float
    note: str


class HealthScoreOut(BaseModel):
    rule_version: str
    overall_score: float | None = None
    band: str
    band_disclaimer: str
    data_confidence_label: str
    data_confidence_score: int
    is_sufficient_data: bool
    missing_fields: list[str] = Field(default_factory=list)
    breakdown: list[ScoreBreakdownItem] = Field(default_factory=list)
    warnings: list[str] = Field(default_factory=list)
    computed_at: datetime


class RegulatoryStatusOut(BaseModel):
    jurisdiction: str
    status: str
    max_limit_text: str | None = None
    notes: str = ""
    last_verified_at: datetime | None = None


class IngredientAnalysisOut(BaseModel):
    raw_name: str
    matched_slug: str | None = None
    name: str
    name_hi: str | None = None
    scientific_name: str | None = None
    ins_number: str | None = None
    e_number: str | None = None
    cas_number: str | None = None
    category: str
    purpose: str
    common_uses: str
    simple_explanation: str
    simple_explanation_hi: str | None = None
    scientific_explanation: str
    potential_benefits: str
    potential_adverse_effects: str
    exposure_route: str
    dose_dependent_risks: str
    vulnerable_populations: list[str] = Field(default_factory=list)
    regulatory_statuses: list[RegulatoryStatusOut] = Field(default_factory=list)
    evidence_quality: str
    inherent_hazard: str
    risk_classification: str
    classification_rationale: str
    concentration_known: bool = False
    is_allergen: bool = False
    references: list[dict] = Field(default_factory=list)
    last_verified_at: datetime | None = None


class PersonalizedNoticeOut(BaseModel):
    severity: str
    title: str
    detail: str
    basis: str


class ProductOut(BaseModel):
    id: int
    barcode: str | None = None
    slug: str
    name: str
    name_hi: str | None = None
    brand_name: str | None = None
    category_slug: str
    category_name: str
    is_consumable: bool
    country_market: str
    jurisdiction: str
    serving_size_g: float | None = None
    serving_size_label: str | None = None
    package_quantity_g: float | None = None
    verified_price_inr: float | None = None
    price_currency: str = "INR"
    availability_note: str | None = None
    image_url: str | None = None
    ingredients_raw: str | None = None
    allergens: list[str] = Field(default_factory=list)
    additives_tags: list[str] = Field(default_factory=list)
    processing_level: str | None = None
    nova_group: int | None = None
    source_name: str
    source_url: str | None = None
    source_license: str | None = None
    data_confidence: str
    is_verified: bool
    is_homemade_alternative: bool = False
    last_verified_at: datetime | None = None
    nutrition: NutritionFactOut | None = None


class ProductAnalysisResponse(BaseModel):
    product: ProductOut
    health_score: HealthScoreOut
    ingredients_analysis: list[IngredientAnalysisOut] = Field(default_factory=list)
    personalized_notices: list[PersonalizedNoticeOut] = Field(default_factory=list)
    quantity_guidance: dict = Field(default_factory=dict)
    recall_alerts: list[dict] = Field(default_factory=list)
    data_provenance: dict = Field(default_factory=dict)


class ProductAnalyzeRequest(BaseModel):
    barcode: str | None = None
    name: str | None = Field(default=None, max_length=255)
    brand: str | None = Field(default=None, max_length=160)
    category_slug: str = "packaged-foods"
    country_market: str = "India"
    jurisdiction: str = "FSSAI"
    ingredients_raw: str | None = Field(default=None, max_length=5000)
    serving_size_g: float | None = Field(default=None, gt=0, le=5000)
    nutrition: NutritionFactOut | None = None
    source_name: str = "User Verified Submission"
    save_to_db: bool = False


class QuantityCalculateRequest(BaseModel):
    product_id: int | None = None
    barcode: str | None = None
    amount: float = Field(gt=0, le=5000)
    unit: str = Field(
        default="g",
        pattern="^(g|ml|tsp|tbsp|serving|packet|piece|biscuit|slice|roti|katori|bowl|glass|cup|plate)$",
    )
    nutrition: NutritionFactOut | None = None
    category_slug: str | None = None
    serving_size_g: float | None = None


class CompareRequest(BaseModel):
    barcodes_or_ids: list[str] = Field(min_length=2, max_length=4)
    jurisdiction: str = "FSSAI"


class RecommendationRequest(BaseModel):
    barcode: str | None = None
    product_id: int | None = None
    category_slug: str | None = None
    jurisdiction: str = "FSSAI"
    limit: int = Field(default=5, ge=1, le=12)
