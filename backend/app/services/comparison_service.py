from typing import Any
from sqlalchemy.orm import Session

from app.models import Product
from app.services.ingredient_intelligence import analyze_ingredients
from app.services.scoring_engine import compute_health_score


def compare_products(
    db: Session,
    products: list[Product],
    jurisdiction: str = "FSSAI",
) -> dict[str, Any]:
    rows: list[dict[str, Any]] = []

    for p in products:
        nutri_dict = None
        if p.nutrition:
            nutri_dict = {
                "basis": p.nutrition.basis,
                "energy_kcal": p.nutrition.energy_kcal,
                "protein_g": p.nutrition.protein_g,
                "carbohydrates_g": p.nutrition.carbohydrates_g,
                "total_sugar_g": p.nutrition.total_sugar_g,
                "added_sugar_g": p.nutrition.added_sugar_g,
                "fiber_g": p.nutrition.fiber_g,
                "total_fat_g": p.nutrition.total_fat_g,
                "saturated_fat_g": p.nutrition.saturated_fat_g,
                "trans_fat_g": p.nutrition.trans_fat_g,
                "sodium_mg": p.nutrition.sodium_mg,
            }

        ing_analysis = analyze_ingredients(
            db, p.ingredients_raw, jurisdiction=jurisdiction, is_consumable=p.category.is_consumable
        )
        score = compute_health_score(
            category_slug=p.category.slug,
            scoring_profile=p.category.scoring_profile,
            is_consumable=p.category.is_consumable,
            nutrition=nutri_dict,
            ingredients_raw=p.ingredients_raw,
            ingredients_analysis=ing_analysis,
            nova_group=p.nova_group,
            processing_level=p.processing_level,
            allergens=p.allergens_json,
        )

        price_per_100 = None
        if p.verified_price_inr and p.package_quantity_g and p.package_quantity_g > 0:
            price_per_100 = round((p.verified_price_inr / p.package_quantity_g) * 100.0, 2)

        concerns = [
            f"{i.name} ({i.risk_classification})"
            for i in ing_analysis
            if i.risk_classification in {
                "Moderate concern",
                "High concern",
                "Restricted or prohibited in the selected jurisdiction",
            }
        ]

        rows.append(
            {
                "product_id": p.id,
                "barcode": p.barcode,
                "name": p.name,
                "brand_name": p.brand.name if p.brand else None,
                "category_name": p.category.name,
                "is_consumable": p.category.is_consumable,
                "normalized_basis": p.nutrition.basis if p.nutrition else ("per_100g" if p.category.is_consumable else "formulation"),
                "health_score": score.overall_score,
                "band": score.band,
                "data_confidence": score.data_confidence_label,
                "energy_kcal": p.nutrition.energy_kcal if p.nutrition else None,
                "sugar_g": (p.nutrition.added_sugar_g if p.nutrition and p.nutrition.added_sugar_g is not None else (p.nutrition.total_sugar_g if p.nutrition else None)),
                "sodium_mg": p.nutrition.sodium_mg if p.nutrition else None,
                "saturated_fat_g": p.nutrition.saturated_fat_g if p.nutrition else None,
                "protein_g": p.nutrition.protein_g if p.nutrition else None,
                "fiber_g": p.nutrition.fiber_g if p.nutrition else None,
                "ingredients_count": len(ing_analysis),
                "additives": p.additives_tags_json or [],
                "allergens": p.allergens_json or [],
                "concerns": concerns,
                "verified_price_inr": p.verified_price_inr,
                "price_per_100g_or_ml_inr": price_per_100,
            }
        )

    highlights: list[str] = []
    scored = [r for r in rows if r["health_score"] is not None]
    if len(scored) >= 2:
        best = max(scored, key=lambda r: r["health_score"])
        highlights.append(
            f"Highest Aahar Health Score: {best['name']} ({best['health_score']}/100 — {best['band']})."
        )
    with_sugar = [r for r in rows if r["sugar_g"] is not None]
    if len(with_sugar) >= 2:
        low_s = min(with_sugar, key=lambda r: r["sugar_g"])
        high_s = max(with_sugar, key=lambda r: r["sugar_g"])
        if high_s["sugar_g"] > low_s["sugar_g"]:
            highlights.append(
                f"Lowest sugar per 100 g/ml: {low_s['name']} ({low_s['sugar_g']} g vs {high_s['sugar_g']} g in {high_s['name']})."
            )
    with_sodium = [r for r in rows if r["sodium_mg"] is not None]
    if len(with_sodium) >= 2:
        low_na = min(with_sodium, key=lambda r: r["sodium_mg"])
        highlights.append(
            f"Lowest sodium per 100 g/ml: {low_na['name']} ({low_na['sodium_mg']} mg)."
        )

    return {
        "products": rows,
        "highlights": highlights,
        "normalization_note": "Consumable values are normalized per 100 g or 100 ml where available.",
    }
