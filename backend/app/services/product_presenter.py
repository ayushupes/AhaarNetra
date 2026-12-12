from sqlalchemy.orm import Session

from app.models import Product, ProductRecall, User
from app.schemas.product import (
    NutritionFactOut,
    ProductAnalysisResponse,
    ProductOut,
)
from app.services.ingredient_intelligence import analyze_ingredients, build_personalized_notices
from app.services.quantity_engine import compute_quantity_guidance
from app.services.scoring_engine import compute_health_score


def serialize_product(p: Product) -> ProductOut:
    nutri_out = None
    if p.nutrition:
        n = p.nutrition
        nutri_out = NutritionFactOut(
            basis=n.basis,
            energy_kcal=n.energy_kcal,
            protein_g=n.protein_g,
            carbohydrates_g=n.carbohydrates_g,
            total_sugar_g=n.total_sugar_g,
            added_sugar_g=n.added_sugar_g,
            fiber_g=n.fiber_g,
            total_fat_g=n.total_fat_g,
            saturated_fat_g=n.saturated_fat_g,
            trans_fat_g=n.trans_fat_g,
            sodium_mg=n.sodium_mg,
            salt_g=n.salt_g,
            cholesterol_mg=n.cholesterol_mg,
            potassium_mg=n.potassium_mg,
            calcium_mg=n.calcium_mg,
            iron_mg=n.iron_mg,
            vitamin_c_mg=n.vitamin_c_mg,
            source_name=n.source_name,
            last_verified_at=n.last_verified_at,
        )

    return ProductOut(
        id=p.id,
        barcode=p.barcode,
        slug=p.slug,
        name=p.name,
        name_hi=p.name_hi,
        brand_name=p.brand.name if p.brand else None,
        category_slug=p.category.slug,
        category_name=p.category.name,
        is_consumable=p.category.is_consumable,
        country_market=p.country_market,
        jurisdiction=p.jurisdiction,
        serving_size_g=p.serving_size_g,
        serving_size_label=p.serving_size_label,
        package_quantity_g=p.package_quantity_g,
        verified_price_inr=p.verified_price_inr,
        price_currency=p.price_currency or "INR",
        availability_note=p.availability_note,
        image_url=p.image_url,
        ingredients_raw=p.ingredients_raw,
        allergens=p.allergens_json or [],
        additives_tags=p.additives_tags_json or [],
        processing_level=p.processing_level,
        nova_group=p.nova_group,
        source_name=p.source_name,
        source_url=p.source_url,
        source_license=p.source_license,
        data_confidence=p.data_confidence or "medium",
        is_verified=bool(p.is_verified),
        is_homemade_alternative=bool(p.is_homemade_alternative),
        last_verified_at=p.last_verified_at,
        nutrition=nutri_out,
    )


def build_product_analysis(
    db: Session,
    product: Product,
    *,
    jurisdiction: str = "FSSAI",
    user: User | None = None,
) -> ProductAnalysisResponse:
    prod_out = serialize_product(product)
    nutri_dict = prod_out.nutrition.model_dump() if prod_out.nutrition else None

    ing_analysis = analyze_ingredients(
        db,
        product.ingredients_raw,
        jurisdiction=jurisdiction,
        is_consumable=product.category.is_consumable,
    )

    recalls_q = db.query(ProductRecall).filter(ProductRecall.is_active.is_(True)).all()
    recall_alerts = []
    for rec in recalls_q:
        if rec.barcode and product.barcode and rec.barcode == product.barcode:
            recall_alerts.append(
                {
                    "id": rec.id,
                    "title": rec.title,
                    "authority": rec.authority,
                    "severity": rec.severity,
                    "reason": rec.reason,
                    "source_url": rec.source_url,
                }
            )
        elif rec.category_slug == product.category.slug and rec.barcode is None:
            recall_alerts.append(
                {
                    "id": rec.id,
                    "title": rec.title,
                    "authority": rec.authority,
                    "severity": rec.severity,
                    "reason": rec.reason,
                    "source_url": rec.source_url,
                }
            )

    score = compute_health_score(
        category_slug=product.category.slug,
        scoring_profile=product.category.scoring_profile,
        is_consumable=product.category.is_consumable,
        nutrition=nutri_dict,
        ingredients_raw=product.ingredients_raw,
        ingredients_analysis=ing_analysis,
        nova_group=product.nova_group,
        processing_level=product.processing_level,
        allergens=product.allergens_json,
        recall_alerts=recall_alerts,
    )

    user_pref = (
        user.preferences
        if user and user.preferences and user.preferences.health_consent_given
        else None
    )
    personalized = build_personalized_notices(
        user_pref,
        ingredients_raw=product.ingredients_raw,
        allergens=product.allergens_json,
        nutrition=nutri_dict,
        ingredients_analysis=ing_analysis,
    )

    quantity_guidance = compute_quantity_guidance(
        is_consumable=product.category.is_consumable,
        category_slug=product.category.slug,
        nutrition=nutri_dict,
        serving_size_g=product.serving_size_g,
        serving_size_label=product.serving_size_label,
        score=score.overall_score,
        concentration_known=any(i.concentration_known for i in ing_analysis),
    )

    return ProductAnalysisResponse(
        product=prod_out,
        health_score=score,
        ingredients_analysis=ing_analysis,
        personalized_notices=personalized,
        quantity_guidance=quantity_guidance,
        recall_alerts=recall_alerts,
        data_provenance={
            "source_name": product.source_name,
            "source_url": product.source_url,
            "source_license": product.source_license,
            "is_verified": product.is_verified,
            "last_verified_at": product.last_verified_at.isoformat() if product.last_verified_at else None,
            "cached_at": product.cached_at.isoformat() if product.cached_at else None,
            "selected_jurisdiction": jurisdiction,
        },
    )
