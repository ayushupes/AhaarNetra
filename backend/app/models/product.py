from datetime import datetime
from sqlalchemy import Boolean, DateTime, Float, ForeignKey, Integer, JSON, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, TimestampMixin


class ProductCategory(Base, TimestampMixin):
    __tablename__ = "product_categories"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    slug: Mapped[str] = mapped_column(String(64), unique=True, index=True, nullable=False)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    name_hi: Mapped[str] = mapped_column(String(120), nullable=False)
    group_type: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    scoring_profile: Mapped[str] = mapped_column(String(64), nullable=False)
    is_consumable: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    description: Mapped[str] = mapped_column(Text, default="", nullable=False)


class Brand(Base, TimestampMixin):
    __tablename__ = "brands"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    slug: Mapped[str] = mapped_column(String(120), unique=True, index=True, nullable=False)
    name: Mapped[str] = mapped_column(String(160), nullable=False, index=True)
    country: Mapped[str] = mapped_column(String(64), default="India", nullable=False)
    is_indian_brand: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    website: Mapped[str | None] = mapped_column(String(255), nullable=True)


class Product(Base, TimestampMixin):
    __tablename__ = "products"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    barcode: Mapped[str | None] = mapped_column(String(64), unique=True, index=True, nullable=True)
    slug: Mapped[str] = mapped_column(String(180), unique=True, index=True, nullable=False)
    name: Mapped[str] = mapped_column(String(255), nullable=False, index=True)
    name_hi: Mapped[str | None] = mapped_column(String(255), nullable=True)

    brand_id: Mapped[int | None] = mapped_column(ForeignKey("brands.id"), nullable=True, index=True)
    category_id: Mapped[int] = mapped_column(
        ForeignKey("product_categories.id"), nullable=False, index=True
    )

    country_market: Mapped[str] = mapped_column(String(64), default="India", nullable=False)
    jurisdiction: Mapped[str] = mapped_column(String(32), default="FSSAI", nullable=False)
    serving_size_g: Mapped[float | None] = mapped_column(Float, nullable=True)
    serving_size_label: Mapped[str | None] = mapped_column(String(120), nullable=True)
    package_quantity_g: Mapped[float | None] = mapped_column(Float, nullable=True)
    verified_price_inr: Mapped[float | None] = mapped_column(Float, nullable=True)
    price_currency: Mapped[str] = mapped_column(String(8), default="INR", nullable=False)
    availability_note: Mapped[str | None] = mapped_column(String(160), nullable=True)

    image_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    ingredients_raw: Mapped[str | None] = mapped_column(Text, nullable=True)
    allergens_json: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    additives_tags_json: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    processing_level: Mapped[str | None] = mapped_column(String(64), nullable=True)
    nova_group: Mapped[int | None] = mapped_column(Integer, nullable=True)

    source_name: Mapped[str] = mapped_column(String(120), default="Aahar_Netra Curated", nullable=False)
    source_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    source_license: Mapped[str | None] = mapped_column(String(160), nullable=True)
    data_confidence: Mapped[str] = mapped_column(String(32), default="medium", nullable=False)
    is_verified: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    is_homemade_alternative: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    last_verified_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    cached_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_by_user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True)

    brand: Mapped["Brand | None"] = relationship("Brand")
    category: Mapped["ProductCategory"] = relationship("ProductCategory")
    nutrition: Mapped["NutritionFact | None"] = relationship(
        "NutritionFact", back_populates="product", uselist=False, cascade="all, delete-orphan"
    )
    scores: Mapped[list["HealthScore"]] = relationship(
        "HealthScore", back_populates="product", cascade="all, delete-orphan"
    )


class NutritionFact(Base, TimestampMixin):
    __tablename__ = "nutrition_facts"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    product_id: Mapped[int] = mapped_column(
        ForeignKey("products.id", ondelete="CASCADE"), unique=True, nullable=False, index=True
    )
    basis: Mapped[str] = mapped_column(String(32), default="per_100g", nullable=False)
    energy_kcal: Mapped[float | None] = mapped_column(Float, nullable=True)
    protein_g: Mapped[float | None] = mapped_column(Float, nullable=True)
    carbohydrates_g: Mapped[float | None] = mapped_column(Float, nullable=True)
    total_sugar_g: Mapped[float | None] = mapped_column(Float, nullable=True)
    added_sugar_g: Mapped[float | None] = mapped_column(Float, nullable=True)
    fiber_g: Mapped[float | None] = mapped_column(Float, nullable=True)
    total_fat_g: Mapped[float | None] = mapped_column(Float, nullable=True)
    saturated_fat_g: Mapped[float | None] = mapped_column(Float, nullable=True)
    trans_fat_g: Mapped[float | None] = mapped_column(Float, nullable=True)
    sodium_mg: Mapped[float | None] = mapped_column(Float, nullable=True)
    salt_g: Mapped[float | None] = mapped_column(Float, nullable=True)
    cholesterol_mg: Mapped[float | None] = mapped_column(Float, nullable=True)
    potassium_mg: Mapped[float | None] = mapped_column(Float, nullable=True)
    calcium_mg: Mapped[float | None] = mapped_column(Float, nullable=True)
    iron_mg: Mapped[float | None] = mapped_column(Float, nullable=True)
    vitamin_c_mg: Mapped[float | None] = mapped_column(Float, nullable=True)
    extras_json: Mapped[dict] = mapped_column(JSON, default=dict, nullable=False)
    source_name: Mapped[str] = mapped_column(String(120), default="Product Label", nullable=False)
    last_verified_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    product: Mapped["Product"] = relationship("Product", back_populates="nutrition")


class HealthScore(Base, TimestampMixin):
    __tablename__ = "health_scores"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    product_id: Mapped[int] = mapped_column(
        ForeignKey("products.id", ondelete="CASCADE"), nullable=False, index=True
    )
    rule_version: Mapped[str] = mapped_column(String(32), default="v1.0.0", nullable=False)
    overall_score: Mapped[float | None] = mapped_column(Float, nullable=True)
    band: Mapped[str] = mapped_column(String(64), nullable=False)
    data_confidence_label: Mapped[str] = mapped_column(String(32), nullable=False)
    data_confidence_score: Mapped[int] = mapped_column(Integer, nullable=False)
    breakdown_json: Mapped[dict] = mapped_column(JSON, default=dict, nullable=False)
    warnings_json: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    is_sufficient_data: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    computed_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)

    product: Mapped["Product"] = relationship("Product", back_populates="scores")
