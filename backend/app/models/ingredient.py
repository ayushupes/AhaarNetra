from datetime import datetime
from sqlalchemy import Boolean, DateTime, Float, ForeignKey, Integer, JSON, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, TimestampMixin


class ScientificReference(Base, TimestampMixin):
    __tablename__ = "scientific_references"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    title: Mapped[str] = mapped_column(String(300), nullable=False)
    authority: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    publication_year: Mapped[int | None] = mapped_column(Integer, nullable=True)
    url: Mapped[str] = mapped_column(String(500), nullable=False)
    doi_or_id: Mapped[str | None] = mapped_column(String(120), nullable=True)
    summary: Mapped[str] = mapped_column(Text, default="", nullable=False)
    evidence_grade: Mapped[str] = mapped_column(String(32), default="High", nullable=False)


class Ingredient(Base, TimestampMixin):
    __tablename__ = "ingredients"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    slug: Mapped[str] = mapped_column(String(160), unique=True, index=True, nullable=False)
    name: Mapped[str] = mapped_column(String(180), nullable=False, index=True)
    name_hi: Mapped[str | None] = mapped_column(String(180), nullable=True)
    scientific_name: Mapped[str | None] = mapped_column(String(200), nullable=True)
    ins_number: Mapped[str | None] = mapped_column(String(32), index=True, nullable=True)
    e_number: Mapped[str | None] = mapped_column(String(32), index=True, nullable=True)
    cas_number: Mapped[str | None] = mapped_column(String(64), index=True, nullable=True)
    aliases_json: Mapped[list] = mapped_column(JSON, default=list, nullable=False)

    category: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    purpose: Mapped[str] = mapped_column(String(255), default="", nullable=False)
    common_uses: Mapped[str] = mapped_column(Text, default="", nullable=False)
    simple_explanation: Mapped[str] = mapped_column(Text, default="", nullable=False)
    simple_explanation_hi: Mapped[str | None] = mapped_column(Text, nullable=True)
    scientific_explanation: Mapped[str] = mapped_column(Text, default="", nullable=False)

    potential_benefits: Mapped[str] = mapped_column(Text, default="None established", nullable=False)
    potential_adverse_effects: Mapped[str] = mapped_column(Text, default="", nullable=False)
    exposure_route: Mapped[str] = mapped_column(String(120), default="Oral ingestion", nullable=False)
    dose_dependent_risks: Mapped[str] = mapped_column(Text, default="", nullable=False)
    vulnerable_populations_json: Mapped[list] = mapped_column(JSON, default=list, nullable=False)

    evidence_quality: Mapped[str] = mapped_column(String(64), default="Moderate", nullable=False)
    hazard_level: Mapped[str] = mapped_column(String(120), default="Low", nullable=False)
    risk_classification: Mapped[str] = mapped_column(String(120), default="Low concern", nullable=False)
    classification_rationale: Mapped[str] = mapped_column(Text, default="", nullable=False)
    adi_mg_per_kg_bw: Mapped[str | None] = mapped_column(String(120), nullable=True)
    is_allergen: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    references_json: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    last_verified_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    regulatory_statuses: Mapped[list["RegulatoryStatus"]] = relationship(
        "RegulatoryStatus", back_populates="ingredient", cascade="all, delete-orphan"
    )


class Chemical(Base, TimestampMixin):
    __tablename__ = "chemicals"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    slug: Mapped[str] = mapped_column(String(160), unique=True, index=True, nullable=False)
    name: Mapped[str] = mapped_column(String(180), nullable=False, index=True)
    iupac_name: Mapped[str | None] = mapped_column(String(300), nullable=True)
    cas_number: Mapped[str | None] = mapped_column(String(64), index=True, nullable=True)
    pubchem_cid: Mapped[int | None] = mapped_column(Integer, nullable=True)
    molecular_formula: Mapped[str | None] = mapped_column(String(64), nullable=True)
    molecular_weight: Mapped[str | None] = mapped_column(String(64), nullable=True)
    chemical_class: Mapped[str] = mapped_column(String(120), default="", nullable=False)
    exposure_routes_json: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    hazard_summary: Mapped[str] = mapped_column(Text, default="", nullable=False)
    safety_notes: Mapped[str] = mapped_column(Text, default="", nullable=False)
    ingredient_id: Mapped[int | None] = mapped_column(
        ForeignKey("ingredients.id", ondelete="SET NULL"), nullable=True
    )


class RegulatoryStatus(Base, TimestampMixin):
    __tablename__ = "regulatory_statuses"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    ingredient_id: Mapped[int] = mapped_column(
        ForeignKey("ingredients.id", ondelete="CASCADE"), nullable=False, index=True
    )
    jurisdiction: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    status: Mapped[str] = mapped_column(String(64), nullable=False)
    max_limit_text: Mapped[str | None] = mapped_column(String(160), nullable=True)
    notes: Mapped[str] = mapped_column(Text, default="", nullable=False)
    reference_id: Mapped[int | None] = mapped_column(
        ForeignKey("scientific_references.id", ondelete="SET NULL"), nullable=True
    )
    last_verified_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    ingredient: Mapped["Ingredient"] = relationship("Ingredient", back_populates="regulatory_statuses")


class ProductIngredient(Base, TimestampMixin):
    __tablename__ = "product_ingredients"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    product_id: Mapped[int] = mapped_column(
        ForeignKey("products.id", ondelete="CASCADE"), nullable=False, index=True
    )
    ingredient_id: Mapped[int | None] = mapped_column(
        ForeignKey("ingredients.id", ondelete="SET NULL"), nullable=True, index=True
    )
    raw_name: Mapped[str] = mapped_column(String(200), nullable=False)
    order_index: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    estimated_percent: Mapped[float | None] = mapped_column(Float, nullable=True)
    concentration_known: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    role_in_product: Mapped[str | None] = mapped_column(String(120), nullable=True)


class RiskAssessment(Base, TimestampMixin):
    __tablename__ = "risk_assessments"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    product_id: Mapped[int] = mapped_column(
        ForeignKey("products.id", ondelete="CASCADE"), nullable=False, index=True
    )
    ingredient_id: Mapped[int | None] = mapped_column(
        ForeignKey("ingredients.id", ondelete="SET NULL"), nullable=True
    )
    risk_classification: Mapped[str] = mapped_column(String(120), nullable=False)
    hazard_vs_exposure_note: Mapped[str] = mapped_column(Text, default="", nullable=False)
    evidence_quality: Mapped[str] = mapped_column(String(64), default="Moderate", nullable=False)
    citations_json: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    assessed_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
