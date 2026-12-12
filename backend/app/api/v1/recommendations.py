from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.core.security import get_optional_user
from app.db.session import get_db
from app.models import Product, ProductCategory, User
from app.schemas.product import QuantityCalculateRequest, RecommendationRequest
from app.services.quantity_engine import compute_quantity_guidance
from app.services.recommendation_engine import recommend_alternatives

router = APIRouter(tags=["Recommendations & Quantity Guidance"])


@router.post("/recommendations")
def get_recommendations(
    payload: RecommendationRequest,
    db: Session = Depends(get_db),
    current_user: User | None = Depends(get_optional_user),
):
    source_prod = None
    if payload.product_id:
        source_prod = db.query(Product).filter(Product.id == payload.product_id).first()
    elif payload.barcode:
        source_prod = db.query(Product).filter(Product.barcode == payload.barcode).first()

    pref = (
        current_user.preferences
        if current_user and current_user.preferences and current_user.preferences.health_consent_given
        else None
    )
    recs = recommend_alternatives(
        db,
        source_product=source_prod,
        category_slug=payload.category_slug,
        pref=pref,
        limit=payload.limit,
    )
    return {"recommendations": recs, "count": len(recs)}


@router.post("/quantity/calculate")
def calculate_quantity(
    payload: QuantityCalculateRequest,
    db: Session = Depends(get_db),
):
    product = None
    if payload.product_id:
        product = db.query(Product).filter(Product.id == payload.product_id).first()
    elif payload.barcode:
        product = db.query(Product).filter(Product.barcode == payload.barcode).first()

    if product:
        cat = product.category
        nutri_dict = (
            {
                "energy_kcal": product.nutrition.energy_kcal,
                "total_sugar_g": product.nutrition.total_sugar_g,
                "added_sugar_g": product.nutrition.added_sugar_g,
                "sodium_mg": product.nutrition.sodium_mg,
                "saturated_fat_g": product.nutrition.saturated_fat_g,
                "trans_fat_g": product.nutrition.trans_fat_g,
                "protein_g": product.nutrition.protein_g,
                "fiber_g": product.nutrition.fiber_g,
            }
            if product.nutrition
            else None
        )
        return compute_quantity_guidance(
            is_consumable=cat.is_consumable,
            category_slug=cat.slug,
            nutrition=nutri_dict,
            serving_size_g=product.serving_size_g,
            serving_size_label=product.serving_size_label,
            amount=payload.amount,
            unit=payload.unit,
        )

    if payload.nutrition or payload.category_slug:
        cat = (
            db.query(ProductCategory).filter_by(slug=payload.category_slug).first()
            if payload.category_slug
            else None
        )
        is_cons = cat.is_consumable if cat else True
        return compute_quantity_guidance(
            is_consumable=is_cons,
            category_slug=payload.category_slug or "packaged-foods",
            nutrition=payload.nutrition.model_dump() if payload.nutrition else None,
            serving_size_g=payload.serving_size_g,
            serving_size_label=None,
            amount=payload.amount,
            unit=payload.unit,
        )

    raise HTTPException(status_code=404, detail="Product or nutrition data required for quantity calculation.")
