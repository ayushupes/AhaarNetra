from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.security import require_admin, require_strict_admin
from app.db.session import get_db
from app.models import (
    AIFeedback,
    AuditLog,
    Brand,
    ChatMessage,
    CommunityReview,
    Ingredient,
    NutritionFact,
    Product,
    ProductCategory,
    ProductRecall,
    ProductReport,
    Recipe,
    Recommendation,
    ScanHistory,
    ScoringRuleVersion,
    User,
)

router = APIRouter(prefix="/admin", tags=["Administration"])


class StatusUpdateInput(BaseModel):
    status: str
    notes: str | None = None


class UserRoleUpdate(BaseModel):
    role: str
    is_active: bool


class RecallInput(BaseModel):
    title: str
    brand_name: str
    barcode: str | None = None
    category_slug: str = "packaged-foods"
    jurisdiction: str = "FSSAI"
    authority: str
    severity: str = "High"
    reason: str
    source_url: str


class ScoringRuleInput(BaseModel):
    version: str
    description: str
    weights_json: dict
    assumptions_json: list[str]


def _audit(db: Session, actor: User, action: str, rtype: str, rid: str, details: dict | None = None):
    db.add(
        AuditLog(
            actor_user_id=actor.id,
            action=action,
            resource_type=rtype,
            resource_id=rid,
            details_json=details or {},
        )
    )


@router.get("/overview")
def admin_overview(db: Session = Depends(get_db), admin: User = Depends(require_admin)):
    total_users = db.query(func.count(User.id)).scalar() or 0
    total_products = db.query(func.count(Product.id)).scalar() or 0
    total_ingredients = db.query(func.count(Ingredient.id)).scalar() or 0
    total_scans = db.query(func.count(ScanHistory.id)).scalar() or 0
    pending_reports = db.query(func.count(ProductReport.id)).filter(ProductReport.status == "pending").scalar() or 0
    pending_reviews = (
        db.query(func.count(CommunityReview.id)).filter(CommunityReview.moderation_status == "pending").scalar() or 0
    )
    ai_tokens = db.query(func.sum(ChatMessage.tokens_used)).scalar() or 0
    avg_latency = db.query(func.avg(ChatMessage.latency_ms)).filter(ChatMessage.role == "assistant").scalar() or 0

    return {
        "counts": {
            "users": total_users,
            "products": total_products,
            "ingredients": total_ingredients,
            "scans": total_scans,
            "pending_reports": pending_reports,
            "pending_reviews": pending_reviews,
        },
        "ai_telemetry": {
            "total_tokens": int(ai_tokens),
            "avg_latency_ms": round(float(avg_latency), 1),
        },
    }


@router.get("/users")
def list_users(db: Session = Depends(get_db), admin: User = Depends(require_strict_admin)):
    users = db.query(User).order_by(User.id.asc()).limit(100).all()
    return [
        {
            "id": u.id,
            "email": u.email,
            "full_name": u.full_name,
            "role": u.role,
            "is_active": u.is_active,
            "created_at": u.created_at,
        }
        for u in users
    ]


@router.patch("/users/{user_id}")
def update_user_role(
    user_id: int,
    payload: UserRoleUpdate,
    db: Session = Depends(get_db),
    admin: User = Depends(require_strict_admin),
):
    u = db.query(User).filter(User.id == user_id).first()
    if not u:
        raise HTTPException(status_code=404, detail="User not found.")
    if payload.role not in {"user", "moderator", "admin"}:
        raise HTTPException(status_code=400, detail="Invalid role.")
    u.role = payload.role
    u.is_active = payload.is_active
    _audit(db, admin, "admin.update_user", "user", str(user_id), payload.model_dump())
    db.commit()
    return {"status": "updated"}


@router.get("/reports")
def list_reports(db: Session = Depends(get_db), admin: User = Depends(require_admin)):
    rows = db.query(ProductReport).order_by(ProductReport.created_at.desc()).limit(50).all()
    return [
        {
            "id": r.id,
            "barcode": r.barcode,
            "report_type": r.report_type,
            "payload": r.payload_json,
            "status": r.status,
            "created_at": r.created_at,
        }
        for r in rows
    ]


@router.patch("/reports/{report_id}")
def review_report(
    report_id: int,
    payload: StatusUpdateInput,
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
):
    r = db.query(ProductReport).filter(ProductReport.id == report_id).first()
    if not r:
        raise HTTPException(status_code=404, detail="Report not found.")
    if payload.status not in {"approved", "rejected", "pending"}:
        raise HTTPException(status_code=400, detail="Invalid status.")
    r.status = payload.status
    r.reviewer_notes = payload.notes
    r.reviewed_by = admin.id
    _audit(db, admin, "admin.review_report", "product_report", str(report_id), payload.model_dump())
    db.commit()
    return {"status": r.status}


@router.get("/reviews")
def list_reviews(db: Session = Depends(get_db), admin: User = Depends(require_admin)):
    rows = db.query(CommunityReview).order_by(CommunityReview.created_at.desc()).limit(50).all()
    return [
        {
            "id": r.id,
            "product_id": r.product_id,
            "rating": r.rating,
            "comment": r.comment,
            "moderation_status": r.moderation_status,
        }
        for r in rows
    ]


@router.patch("/reviews/{review_id}")
def moderate_review(
    review_id: int,
    payload: StatusUpdateInput,
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
):
    r = db.query(CommunityReview).filter(CommunityReview.id == review_id).first()
    if not r:
        raise HTTPException(status_code=404, detail="Review not found.")
    if payload.status not in {"approved", "rejected", "pending"}:
        raise HTTPException(status_code=400, detail="Invalid status.")
    r.moderation_status = payload.status
    r.moderated_by = admin.id
    _audit(db, admin, "admin.moderate_review", "community_review", str(review_id), payload.model_dump())
    db.commit()
    return {"moderation_status": r.moderation_status}


@router.post("/recalls")
def create_recall(
    payload: RecallInput,
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
):
    rec = ProductRecall(**payload.model_dump())
    db.add(rec)
    db.flush()
    _audit(db, admin, "admin.create_recall", "product_recall", str(rec.id), {"title": rec.title})
    db.commit()
    return {"id": rec.id, "title": rec.title}


@router.get("/scoring-rules")
def list_scoring_rules(db: Session = Depends(get_db), admin: User = Depends(require_admin)):
    rules = db.query(ScoringRuleVersion).order_by(ScoringRuleVersion.id.desc()).all()
    return [
        {
            "id": r.id,
            "version": r.version,
            "description": r.description,
            "weights": r.weights_json,
            "assumptions": r.assumptions_json,
            "is_active": r.is_active,
        }
        for r in rules
    ]


@router.post("/scoring-rules")
def create_scoring_rule(
    payload: ScoringRuleInput,
    db: Session = Depends(get_db),
    admin: User = Depends(require_strict_admin),
):
    rule = ScoringRuleVersion(
        version=payload.version,
        description=payload.description,
        weights_json=payload.weights_json,
        assumptions_json=payload.assumptions_json,
        is_active=True,
        created_by=admin.id,
    )
    db.add(rule)
    db.flush()
    _audit(db, admin, "admin.create_scoring_rule", "scoring_rule", str(rule.id), {"version": rule.version})
    db.commit()
    return {"id": rule.id, "version": rule.version}


@router.get("/ai-feedback")
def list_ai_feedback(db: Session = Depends(get_db), admin: User = Depends(require_admin)):
    rows = db.query(AIFeedback).order_by(AIFeedback.created_at.desc()).limit(50).all()
    return [
        {"id": r.id, "rating": r.rating, "comment": r.comment, "category": r.category, "created_at": r.created_at}
        for r in rows
    ]


@router.get("/audit-logs")
def list_audit_logs(db: Session = Depends(get_db), admin: User = Depends(require_strict_admin)):
    rows = db.query(AuditLog).order_by(AuditLog.created_at.desc()).limit(100).all()
    return [
        {
            "id": r.id,
            "actor_user_id": r.actor_user_id,
            "action": r.action,
            "resource_type": r.resource_type,
            "resource_id": r.resource_id,
            "details": r.details_json,
            "created_at": r.created_at,
        }
        for r in rows
    ]


class AdminRecipeInput(BaseModel):
    slug: str
    title: str
    title_hi: str | None = None
    category_slug: str = "packaged-foods"
    goal_fit: str = "stay_healthy"
    diet_tag: str = "vegetarian"
    prep_time_minutes: int = 10
    serving_label: str = "1 bowl"
    ingredients: list[str] = []
    steps: list[str] = []
    calories_per_serving: float | None = None
    protein_g: float | None = None
    sugar_g: float | None = None
    sodium_mg: float | None = None
    fiber_g: float | None = None


class AdminProductUpsertInput(BaseModel):
    barcode: str | None = None
    slug: str
    name: str
    name_hi: str | None = None
    brand_name: str = "Verified Brand"
    category_slug: str = "packaged-foods"
    serving_size_g: float | None = 30.0
    serving_size_label: str | None = None
    ingredients_raw: str | None = None
    energy_kcal: float | None = None
    protein_g: float | None = None
    total_sugar_g: float | None = None
    added_sugar_g: float | None = None
    fiber_g: float | None = None
    saturated_fat_g: float | None = None
    sodium_mg: float | None = None


@router.post("/recipes")
def upsert_recipe(
    payload: AdminRecipeInput,
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
):
    rec = db.query(Recipe).filter(Recipe.slug == payload.slug).first()
    if not rec:
        rec = Recipe(slug=payload.slug, title=payload.title)
        db.add(rec)
    rec.title = payload.title
    rec.title_hi = payload.title_hi
    rec.category_slug = payload.category_slug
    rec.goal_fit = payload.goal_fit
    rec.diet_tag = payload.diet_tag
    rec.prep_time_minutes = payload.prep_time_minutes
    rec.serving_label = payload.serving_label
    rec.ingredients_json = payload.ingredients
    rec.steps_json = payload.steps
    rec.calories_per_serving = payload.calories_per_serving
    rec.protein_g = payload.protein_g
    rec.sugar_g = payload.sugar_g
    rec.sodium_mg = payload.sodium_mg
    rec.fiber_g = payload.fiber_g
    db.flush()
    _audit(db, admin, "admin.upsert_recipe", "recipe", str(rec.id), {"slug": rec.slug})
    db.commit()
    return {"id": rec.id, "slug": rec.slug}


@router.post("/products")
def upsert_product_catalog(
    payload: AdminProductUpsertInput,
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
):
    cat = db.query(ProductCategory).filter_by(slug=payload.category_slug).first()
    if not cat:
        raise HTTPException(status_code=400, detail="Unknown category_slug.")
    brand = db.query(Brand).filter(Brand.name == payload.brand_name).first()
    if not brand:
        brand = Brand(slug=payload.brand_name.lower().replace(" ", "-"), name=payload.brand_name)
        db.add(brand)
        db.flush()

    prod = db.query(Product).filter(Product.slug == payload.slug).first()
    if not prod:
        prod = Product(slug=payload.slug, name=payload.name, category_id=cat.id, brand_id=brand.id)
        db.add(prod)
    prod.barcode = payload.barcode
    prod.name = payload.name
    prod.name_hi = payload.name_hi
    prod.category_id = cat.id
    prod.brand_id = brand.id
    prod.serving_size_g = payload.serving_size_g
    prod.serving_size_label = payload.serving_size_label
    prod.ingredients_raw = payload.ingredients_raw
    prod.is_verified = True
    db.flush()

    if any(
        v is not None
        for v in [payload.energy_kcal, payload.protein_g, payload.total_sugar_g, payload.sodium_mg]
    ):
        nutri = db.query(NutritionFact).filter_by(product_id=prod.id).first()
        if not nutri:
            nutri = NutritionFact(product_id=prod.id)
            db.add(nutri)
        nutri.energy_kcal = payload.energy_kcal
        nutri.protein_g = payload.protein_g
        nutri.total_sugar_g = payload.total_sugar_g
        nutri.added_sugar_g = payload.added_sugar_g
        nutri.fiber_g = payload.fiber_g
        nutri.saturated_fat_g = payload.saturated_fat_g
        nutri.sodium_mg = payload.sodium_mg

    _audit(db, admin, "admin.upsert_product", "product", str(prod.id), {"slug": prod.slug})
    db.commit()
    return {"id": prod.id, "slug": prod.slug}
