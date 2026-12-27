from datetime import date, timedelta
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.security import get_current_user, get_optional_user, sanitize_untrusted_text
from app.db.session import get_db
from app.models import (
    AwarenessPost,
    CommunityReview,
    DailyIntakeLog,
    Favorite,
    Notification,
    Product,
    ProductRecall,
    ProductReport,
    SavedComparison,
    ScanHistory,
    ShoppingListItem,
    User,
    WatchlistItem,
)
from app.services.product_presenter import serialize_product

router = APIRouter(tags=["User Data, Tracking & Awareness"])


class WatchlistInput(BaseModel):
    keyword: str = Field(min_length=2, max_length=120)
    ingredient_id: int | None = None
    reason: str | None = Field(default=None, max_length=255)


class IntakeLogInput(BaseModel):
    product_id: int
    quantity_g_or_ml: float = Field(gt=0, le=5000)
    unit: str = "g"
    meal_type: str = Field(default="snacks", pattern="^(breakfast|lunch|snacks|dinner)$")
    logged_date: date | None = None


class IntakeLogUpdateInput(BaseModel):
    quantity_g_or_ml: float | None = Field(default=None, gt=0, le=5000)
    unit: str | None = None
    meal_type: str | None = Field(default=None, pattern="^(breakfast|lunch|snacks|dinner)$")


class AnalyticsEventInput(BaseModel):
    event: str = Field(min_length=2, max_length=64)
    props: dict = Field(default_factory=dict)
    utm_source: str | None = Field(default=None, max_length=64)
    utm_campaign: str | None = Field(default=None, max_length=64)


class ShoppingItemInput(BaseModel):
    item_name: str = Field(min_length=1, max_length=180)
    product_id: int | None = None
    quantity_label: str = "1 unit"


class ReportInput(BaseModel):
    product_id: int | None = None
    barcode: str | None = None
    report_type: str = "correction"
    payload: dict = Field(default_factory=dict)


class ReviewInput(BaseModel):
    rating: int = Field(ge=1, le=5)
    comment: str = Field(min_length=3, max_length=1000)


class ComparisonSaveInput(BaseModel):
    title: str = Field(min_length=2, max_length=160)
    product_ids: list[int] = Field(min_length=2, max_length=4)
    notes: str | None = None


@router.get("/history")
def get_scan_history(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    rows = (
        db.query(ScanHistory)
        .filter(ScanHistory.user_id == current_user.id)
        .order_by(ScanHistory.scanned_at.desc())
        .limit(50)
        .all()
    )
    out = []
    for r in rows:
        p = db.query(Product).filter(Product.id == r.product_id).first()
        if p:
            out.append(
                {
                    "id": r.id,
                    "scan_method": r.scan_method,
                    "barcode": r.barcode_scanned,
                    "scanned_at": r.scanned_at,
                    "product": serialize_product(p),
                }
            )
    return out


@router.get("/favorites")
def get_favorites(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    rows = db.query(Favorite).filter(Favorite.user_id == current_user.id).order_by(Favorite.id.desc()).all()
    out = []
    for f in rows:
        p = db.query(Product).filter(Product.id == f.product_id).first()
        if p:
            out.append({"id": f.id, "notes": f.notes, "product": serialize_product(p)})
    return out


@router.post("/favorites/{product_id}")
def add_favorite(
    product_id: int,
    notes: str | None = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if not db.query(Product).filter(Product.id == product_id).first():
        raise HTTPException(status_code=404, detail="Product not found.")
    existing = db.query(Favorite).filter_by(user_id=current_user.id, product_id=product_id).first()
    if existing:
        return {"status": "already_saved", "id": existing.id}
    fav = Favorite(user_id=current_user.id, product_id=product_id, notes=notes)
    db.add(fav)
    db.commit()
    return {"status": "saved", "id": fav.id}


@router.delete("/favorites/{product_id}")
def remove_favorite(
    product_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    db.query(Favorite).filter_by(user_id=current_user.id, product_id=product_id).delete()
    db.commit()
    return {"status": "removed"}


@router.get("/watchlist")
def get_watchlist(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    items = db.query(WatchlistItem).filter(WatchlistItem.user_id == current_user.id).all()
    return [{"id": w.id, "keyword": w.keyword, "reason": w.reason} for w in items]


@router.post("/watchlist")
def add_watchlist(
    payload: WatchlistInput,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    item = WatchlistItem(
        user_id=current_user.id,
        ingredient_id=payload.ingredient_id,
        keyword=payload.keyword.strip(),
        reason=payload.reason,
    )
    db.add(item)
    db.commit()
    return {"id": item.id, "keyword": item.keyword, "reason": item.reason}


@router.delete("/watchlist/{item_id}")
def delete_watchlist(
    item_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    db.query(WatchlistItem).filter_by(id=item_id, user_id=current_user.id).delete()
    db.commit()
    return {"status": "deleted"}


@router.get("/comparisons")
def list_saved_comparisons(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    rows = db.query(SavedComparison).filter_by(user_id=current_user.id).order_by(SavedComparison.id.desc()).all()
    return [{"id": r.id, "title": r.title, "product_ids": r.product_ids_json, "notes": r.notes} for r in rows]


@router.post("/comparisons")
def save_comparison(
    payload: ComparisonSaveInput,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    row = SavedComparison(
        user_id=current_user.id,
        title=payload.title,
        product_ids_json=payload.product_ids,
        notes=payload.notes,
    )
    db.add(row)
    db.commit()
    return {"id": row.id, "title": row.title}


@router.get("/intake")
def get_intake_logs(
    days: int = Query(default=7, ge=1, le=30),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    since = date.today() - timedelta(days=days - 1)
    logs = (
        db.query(DailyIntakeLog)
        .filter(DailyIntakeLog.user_id == current_user.id, DailyIntakeLog.logged_date >= since)
        .order_by(DailyIntakeLog.logged_date.desc(), DailyIntakeLog.id.desc())
        .all()
    )
    items = []
    totals = {"calories": 0.0, "sugar_g": 0.0, "sodium_mg": 0.0, "protein_g": 0.0, "saturated_fat_g": 0.0}
    today_totals = {"calories": 0.0, "sugar_g": 0.0, "sodium_mg": 0.0, "protein_g": 0.0}

    for l in logs:
        p = db.query(Product).filter(Product.id == l.product_id).first()
        items.append(
            {
                "id": l.id,
                "product_id": l.product_id,
                "product_name": p.name if p else "Product",
                "quantity": l.quantity_g_or_ml,
                "unit": l.unit,
                "meal_type": getattr(l, "meal_type", "snacks") or "snacks",
                "calories": l.calories,
                "sugar_g": l.sugar_g,
                "sodium_mg": l.sodium_mg,
                "protein_g": l.protein_g,
                "saturated_fat_g": l.saturated_fat_g,
                "logged_date": l.logged_date.isoformat(),
            }
        )
        totals["calories"] += l.calories or 0.0
        totals["sugar_g"] += l.sugar_g or 0.0
        totals["sodium_mg"] += l.sodium_mg or 0.0
        totals["protein_g"] += l.protein_g or 0.0
        totals["saturated_fat_g"] += l.saturated_fat_g or 0.0
        if l.logged_date == date.today():
            today_totals["calories"] += l.calories or 0.0
            today_totals["sugar_g"] += l.sugar_g or 0.0
            today_totals["sodium_mg"] += l.sodium_mg or 0.0
            today_totals["protein_g"] += l.protein_g or 0.0

    return {
        "logs": items,
        "today_totals": {k: round(v, 1) for k, v in today_totals.items()},
        "period_totals": {k: round(v, 1) for k, v in totals.items()},
    }


@router.post("/intake")
def add_intake_log(
    payload: IntakeLogInput,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    prod = db.query(Product).filter(Product.id == payload.product_id).first()
    if not prod:
        raise HTTPException(status_code=404, detail="Product not found.")
    if not prod.category.is_consumable:
        raise HTTPException(status_code=400, detail="Non-food products cannot be logged in the nutrition tracker.")

    unit_grams = {
        "g": 1.0,
        "ml": 1.0,
        "tsp": 5.0,
        "tbsp": 15.0,
        "piece": 25.0,
        "biscuit": 10.0,
        "slice": 30.0,
        "roti": 40.0,
        "katori": 150.0,
        "bowl": 250.0,
        "glass": 250.0,
        "cup": 240.0,
        "plate": 350.0,
    }
    grams = payload.quantity_g_or_ml
    if payload.unit == "serving":
        grams *= (prod.serving_size_g or 30.0)
    elif payload.unit == "packet":
        grams *= (prod.package_quantity_g or prod.serving_size_g or 50.0)
    elif payload.unit in unit_grams:
        grams *= unit_grams[payload.unit]
    factor = grams / 100.0
    n = prod.nutrition
    sugar_100 = (n.added_sugar_g if n and n.added_sugar_g is not None else (n.total_sugar_g if n else None))

    log = DailyIntakeLog(
        user_id=current_user.id,
        product_id=prod.id,
        quantity_g_or_ml=round(grams, 2),
        unit=payload.unit,
        meal_type=payload.meal_type,
        calories=round(n.energy_kcal * factor, 1) if n and n.energy_kcal is not None else None,
        sugar_g=round(sugar_100 * factor, 1) if sugar_100 is not None else None,
        sodium_mg=round(n.sodium_mg * factor, 1) if n and n.sodium_mg is not None else None,
        protein_g=round(n.protein_g * factor, 1) if n and n.protein_g is not None else None,
        saturated_fat_g=round(n.saturated_fat_g * factor, 1) if n and n.saturated_fat_g is not None else None,
        logged_date=payload.logged_date or date.today(),
    )
    db.add(log)
    db.commit()
    return {"id": log.id, "logged_date": log.logged_date.isoformat(), "meal_type": log.meal_type}


@router.patch("/intake/{log_id}")
def update_intake_log(
    log_id: int,
    payload: IntakeLogUpdateInput,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    log = db.query(DailyIntakeLog).filter_by(id=log_id, user_id=current_user.id).first()
    if not log:
        raise HTTPException(status_code=404, detail="Intake log not found.")
    if payload.meal_type:
        log.meal_type = payload.meal_type
    if payload.quantity_g_or_ml is not None:
        prod = db.query(Product).filter(Product.id == log.product_id).first()
        n = prod.nutrition if prod else None
        grams = payload.quantity_g_or_ml
        log.quantity_g_or_ml = round(grams, 2)
        if payload.unit:
            log.unit = payload.unit
        if n:
            factor = grams / 100.0
            sugar_100 = n.added_sugar_g if n.added_sugar_g is not None else n.total_sugar_g
            log.calories = round(n.energy_kcal * factor, 1) if n.energy_kcal is not None else None
            log.sugar_g = round(sugar_100 * factor, 1) if sugar_100 is not None else None
            log.sodium_mg = round(n.sodium_mg * factor, 1) if n.sodium_mg is not None else None
            log.protein_g = round(n.protein_g * factor, 1) if n.protein_g is not None else None
            log.saturated_fat_g = round(n.saturated_fat_g * factor, 1) if n.saturated_fat_g is not None else None
    db.commit()
    return {"status": "updated", "id": log.id}


@router.post("/analytics/event")
def record_analytics_event(payload: AnalyticsEventInput):
    # Accept sanitized anonymous funnel events without storing personal health data
    return {"recorded": True, "event": sanitize_untrusted_text(payload.event, 64)}


@router.delete("/intake/{log_id}")
def delete_intake_log(
    log_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    db.query(DailyIntakeLog).filter_by(id=log_id, user_id=current_user.id).delete()
    db.commit()
    return {"status": "deleted"}


@router.get("/shopping-list")
def get_shopping_list(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    rows = db.query(ShoppingListItem).filter_by(user_id=current_user.id).order_by(ShoppingListItem.id.desc()).all()
    return [
        {
            "id": r.id,
            "product_id": r.product_id,
            "item_name": r.item_name,
            "quantity_label": r.quantity_label,
            "is_checked": r.is_checked,
        }
        for r in rows
    ]


@router.post("/shopping-list")
def add_shopping_item(
    payload: ShoppingItemInput,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    row = ShoppingListItem(
        user_id=current_user.id,
        product_id=payload.product_id,
        item_name=payload.item_name.strip(),
        quantity_label=payload.quantity_label,
    )
    db.add(row)
    db.commit()
    return {"id": row.id, "item_name": row.item_name, "is_checked": row.is_checked}


@router.patch("/shopping-list/{item_id}")
def toggle_shopping_item(
    item_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    row = db.query(ShoppingListItem).filter_by(id=item_id, user_id=current_user.id).first()
    if not row:
        raise HTTPException(status_code=404, detail="Item not found.")
    row.is_checked = not row.is_checked
    db.commit()
    return {"id": row.id, "is_checked": row.is_checked}


@router.delete("/shopping-list/{item_id}")
def delete_shopping_item(
    item_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    db.query(ShoppingListItem).filter_by(id=item_id, user_id=current_user.id).delete()
    db.commit()
    return {"status": "deleted"}


@router.get("/recalls")
def get_recalls(
    jurisdiction: str | None = None,
    db: Session = Depends(get_db),
):
    q = db.query(ProductRecall).filter(ProductRecall.is_active.is_(True))
    if jurisdiction:
        q = q.filter(ProductRecall.jurisdiction.in_([jurisdiction.upper(), "GLOBAL"]))
    rows = q.order_by(ProductRecall.issued_at.desc()).all()
    return [
        {
            "id": r.id,
            "title": r.title,
            "brand_name": r.brand_name,
            "barcode": r.barcode,
            "category_slug": r.category_slug,
            "jurisdiction": r.jurisdiction,
            "authority": r.authority,
            "severity": r.severity,
            "reason": r.reason,
            "source_url": r.source_url,
            "issued_at": r.issued_at,
        }
        for r in rows
    ]


@router.get("/awareness")
def get_awareness_posts(db: Session = Depends(get_db)):
    posts = db.query(AwarenessPost).filter(AwarenessPost.is_published.is_(True)).order_by(AwarenessPost.id.asc()).all()
    return [
        {
            "id": p.id,
            "slug": p.slug,
            "title": p.title,
            "title_hi": p.title_hi,
            "category": p.category,
            "summary": p.summary,
            "summary_hi": p.summary_hi,
            "content_md": p.content_md,
            "content_md_hi": p.content_md_hi,
            "references": p.references_json,
        }
        for p in posts
    ]


@router.post("/reports")
def submit_product_report(
    payload: ReportInput,
    db: Session = Depends(get_db),
    current_user: User | None = Depends(get_optional_user),
):
    rep = ProductReport(
        user_id=current_user.id if current_user else None,
        product_id=payload.product_id,
        barcode=payload.barcode,
        report_type=payload.report_type,
        payload_json=payload.payload,
        status="pending",
    )
    db.add(rep)
    db.commit()
    return {"id": rep.id, "status": rep.status}


@router.get("/reviews/{product_id}")
def get_product_reviews(product_id: int, db: Session = Depends(get_db)):
    rows = (
        db.query(CommunityReview)
        .filter(CommunityReview.product_id == product_id, CommunityReview.moderation_status == "approved")
        .order_by(CommunityReview.created_at.desc())
        .all()
    )
    return [
        {"id": r.id, "rating": r.rating, "comment": r.comment, "created_at": r.created_at}
        for r in rows
    ]


@router.post("/reviews/{product_id}")
def submit_product_review(
    product_id: int,
    payload: ReviewInput,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if not db.query(Product).filter(Product.id == product_id).first():
        raise HTTPException(status_code=404, detail="Product not found.")
    rev = CommunityReview(
        user_id=current_user.id,
        product_id=product_id,
        rating=payload.rating,
        comment=sanitize_untrusted_text(payload.comment, 1000),
        moderation_status="pending",
    )
    db.add(rev)
    db.commit()
    return {"id": rev.id, "moderation_status": rev.moderation_status}


@router.get("/notifications")
def get_notifications(
    db: Session = Depends(get_db),
    current_user: User | None = Depends(get_optional_user),
):
    q = db.query(Notification)
    if current_user:
        q = q.filter((Notification.user_id == current_user.id) | (Notification.user_id.is_(None)))
    else:
        q = q.filter(Notification.user_id.is_(None))
    rows = q.order_by(Notification.created_at.desc()).limit(20).all()
    return [
        {"id": n.id, "title": n.title, "message": n.message, "kind": n.kind, "is_read": n.is_read, "link": n.link}
        for n in rows
    ]
