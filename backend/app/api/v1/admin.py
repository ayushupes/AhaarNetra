from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.security import require_admin, require_strict_admin
from app.db.session import get_db
from app.models import (
    AIFeedback,
    AuditLog,
    ChatMessage,
    CommunityReview,
    Ingredient,
    Product,
    ProductRecall,
    ProductReport,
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
