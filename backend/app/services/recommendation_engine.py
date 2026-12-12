from typing import Any
from sqlalchemy.orm import Session

from app.models import HealthScore, Product, ProductCategory, UserPreference
from app.services.ingredient_intelligence import analyze_ingredients
from app.services.scoring_engine import compute_health_score


def _latest_score(db: Session, product: Product) -> HealthScore | None:
    score_row = (
        db.query(HealthScore)
        .filter(HealthScore.product_id == product.id)
        .order_by(HealthScore.computed_at.desc())
        .first()
    )
    if score_row:
        return score_row

    cat = product.category
    nutri = None
    if product.nutrition:
        nutri = {
            "energy_kcal": product.nutrition.energy_kcal,
            "protein_g": product.nutrition.protein_g,
            "total_sugar_g": product.nutrition.total_sugar_g,
            "added_sugar_g": product.nutrition.added_sugar_g,
            "fiber_g": product.nutrition.fiber_g,
            "saturated_fat_g": product.nutrition.saturated_fat_g,
            "trans_fat_g": product.nutrition.trans_fat_g,
            "sodium_mg": product.nutrition.sodium_mg,
            "salt_g": product.nutrition.salt_g,
        }
    ing_analysis = analyze_ingredients(
        db, product.ingredients_raw, jurisdiction=product.jurisdiction, is_consumable=cat.is_consumable
    )
    computed = compute_health_score(
        category_slug=cat.slug,
        scoring_profile=cat.scoring_profile,
        is_consumable=cat.is_consumable,
        nutrition=nutri,
        ingredients_raw=product.ingredients_raw,
        ingredients_analysis=ing_analysis,
        nova_group=product.nova_group,
        processing_level=product.processing_level,
        allergens=product.allergens_json,
    )
    row = HealthScore(
        product_id=product.id,
        rule_version=computed.rule_version,
        overall_score=computed.overall_score,
        band=computed.band,
        data_confidence_label=computed.data_confidence_label,
        data_confidence_score=computed.data_confidence_score,
        breakdown_json=[b.model_dump() for b in computed.breakdown],
        warnings_json=computed.warnings,
        is_sufficient_data=computed.is_sufficient_data,
        computed_at=computed.computed_at,
    )
    db.add(row)
    db.commit()
    return row


def _matches_user_restrictions(product: Product, pref: UserPreference | None) -> bool:
    if not pref:
        return True
    haystack = f"{product.ingredients_raw or ''} {' '.join(product.allergens_json or [])}".lower()
    for allergy in pref.allergies_json or []:
        if str(allergy).strip().lower() in haystack:
            return False
    if pref.lactose_intolerant and any(w in haystack for w in ["milk", "lactose", "whey"]):
        return False
    if pref.gluten_restricted and any(w in haystack for w in ["wheat", "gluten", "maida", "atta"]):
        return False
    if pref.is_vegan and any(w in haystack for w in ["milk", "ghee", "butter", "whey", "honey"]):
        return False
    return True


def recommend_alternatives(
    db: Session,
    *,
    source_product: Product | None = None,
    category_slug: str | None = None,
    pref: UserPreference | None = None,
    limit: int = 5,
) -> list[dict[str, Any]]:
    target_cat_slug = category_slug or (source_product.category.slug if source_product else "packaged-foods")
    cat = db.query(ProductCategory).filter_by(slug=target_cat_slug).first()
    if not cat:
        return []

    candidates = db.query(Product).filter(Product.category_id == cat.id).all()
    source_score_row = _latest_score(db, source_product) if source_product else None
    source_score = source_score_row.overall_score if source_score_row else None
    source_nutri = source_product.nutrition if source_product else None

    ranked: list[dict[str, Any]] = []
    for cand in candidates:
        if source_product and cand.id == source_product.id:
            continue
        if not _matches_user_restrictions(cand, pref):
            continue

        cand_score_row = _latest_score(db, cand)
        cand_score = cand_score_row.overall_score
        if source_score is not None and cand_score is not None and cand_score <= source_score and not cand.is_homemade_alternative:
            continue

        advantages: list[str] = []
        disadvantages: list[str] = []
        diff_nutrients: dict[str, Any] = {}

        if cand.is_homemade_alternative:
            advantages.append("Minimally processed / homemade benchmark with transparent ingredients")
        if source_nutri and cand.nutrition:
            if (
                source_nutri.total_sugar_g is not None
                and cand.nutrition.total_sugar_g is not None
                and cand.nutrition.total_sugar_g < source_nutri.total_sugar_g
            ):
                delta = round(source_nutri.total_sugar_g - cand.nutrition.total_sugar_g, 1)
                advantages.append(f"{delta} g less sugar per 100 g/ml")
                diff_nutrients["sugar_delta_g"] = -delta
            if (
                source_nutri.sodium_mg is not None
                and cand.nutrition.sodium_mg is not None
                and cand.nutrition.sodium_mg < source_nutri.sodium_mg
            ):
                delta = round(source_nutri.sodium_mg - cand.nutrition.sodium_mg, 0)
                advantages.append(f"{delta:.0f} mg less sodium per 100 g/ml")
                diff_nutrients["sodium_delta_mg"] = -delta
            if (
                source_nutri.fiber_g is not None
                and cand.nutrition.fiber_g is not None
                and cand.nutrition.fiber_g > source_nutri.fiber_g
            ):
                delta = round(cand.nutrition.fiber_g - source_nutri.fiber_g, 1)
                advantages.append(f"+{delta} g more dietary fiber per 100 g/ml")
                diff_nutrients["fiber_delta_g"] = delta
            if (
                source_nutri.protein_g is not None
                and cand.nutrition.protein_g is not None
                and cand.nutrition.protein_g > source_nutri.protein_g
            ):
                delta = round(cand.nutrition.protein_g - source_nutri.protein_g, 1)
                advantages.append(f"+{delta} g more protein per 100 g/ml")
                diff_nutrients["protein_delta_g"] = delta

        if cand.allergens_json:
            disadvantages.append(f"Contains allergens: {', '.join(cand.allergens_json)}")
        if cand.verified_price_inr and source_product and source_product.verified_price_inr:
            if cand.verified_price_inr > source_product.verified_price_inr * 1.5:
                disadvantages.append("Higher verified retail price per pack")

        if not advantages and cand_score is not None:
            advantages.append(f"Higher Aahar Health Score ({cand_score:.0f}/100)")

        rank_val = (cand_score or 0.0) + (10.0 if cand.is_verified else 0.0) + (5.0 if cand.is_homemade_alternative else 0.0)
        ranked.append(
            {
                "rank_key": rank_val,
                "product_id": cand.id,
                "barcode": cand.barcode,
                "name": cand.name,
                "brand_name": cand.brand.name if cand.brand else None,
                "category_slug": cat.slug,
                "is_homemade_alternative": cand.is_homemade_alternative,
                "health_score": cand_score,
                "band": cand_score_row.band,
                "data_confidence": cand_score_row.data_confidence_label,
                "verified_price_inr": cand.verified_price_inr,
                "availability_note": cand.availability_note,
                "why_better": "; ".join(advantages[:2]) if advantages else "Cleaner nutritional & additive profile.",
                "differing_nutrients": diff_nutrients,
                "advantages": advantages,
                "disadvantages": disadvantages or ["Check serving size & personal allergen tolerance."],
            }
        )

    ranked.sort(key=lambda x: x["rank_key"], reverse=True)
    for item in ranked:
        item.pop("rank_key", None)
    return ranked[:limit]
