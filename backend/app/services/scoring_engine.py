from datetime import datetime, timezone
from typing import Any

from app.schemas.product import HealthScoreOut, IngredientAnalysisOut, ScoreBreakdownItem

RULE_VERSION = "v1.0.0"
BAND_DISCLAIMER = (
    "Aahar Health Score bands are application-specific informational indicators based on "
    "nutrition, ingredient evidence, processing, and data completeness — not official medical "
    "diagnoses or regulatory approvals."
)

CATEGORY_WEIGHTS: dict[str, dict[str, float]] = {
    "food_general": {"nutrition": 45.0, "ingredients": 25.0, "processing": 15.0, "compliance": 15.0},
    "beverage": {"nutrition": 50.0, "ingredients": 25.0, "processing": 15.0, "compliance": 10.0},
    "snack": {"nutrition": 45.0, "ingredients": 25.0, "processing": 15.0, "compliance": 15.0},
    "dairy": {"nutrition": 50.0, "ingredients": 20.0, "processing": 15.0, "compliance": 15.0},
    "cooking_oil": {"nutrition": 45.0, "ingredients": 25.0, "processing": 15.0, "compliance": 15.0},
    "confectionery": {"nutrition": 45.0, "ingredients": 25.0, "processing": 15.0, "compliance": 15.0},
    "supplement": {"nutrition": 30.0, "ingredients": 40.0, "processing": 15.0, "compliance": 15.0},
    "cosmetic_leave_on": {"nutrition": 0.0, "ingredients": 60.0, "processing": 15.0, "compliance": 25.0},
    "skincare": {"nutrition": 0.0, "ingredients": 60.0, "processing": 15.0, "compliance": 25.0},
    "haircare": {"nutrition": 0.0, "ingredients": 60.0, "processing": 15.0, "compliance": 25.0},
    "hygiene": {"nutrition": 0.0, "ingredients": 60.0, "processing": 15.0, "compliance": 25.0},
    "household_chemical": {"nutrition": 0.0, "ingredients": 55.0, "processing": 10.0, "compliance": 35.0},
    "other_general": {"nutrition": 0.0, "ingredients": 55.0, "processing": 15.0, "compliance": 30.0},
}


def get_band(score: float | None) -> str:
    if score is None:
        return "Insufficient data"
    if score >= 80:
        return "Favorable"
    if score >= 60:
        return "Generally acceptable"
    if score >= 40:
        return "Moderate concerns"
    if score >= 20:
        return "Significant concerns"
    return "High concerns"


def _clamp(val: float, low: float = 0.0, high: float = 100.0) -> float:
    return max(low, min(high, val))


def _score_consumable_nutrition(
    nutrition: dict[str, Any] | None,
    scoring_profile: str,
) -> tuple[float | None, list[str], list[str]]:
    if not nutrition:
        return None, ["nutrition_facts"], []

    warnings: list[str] = []
    missing: list[str] = []

    sugar = nutrition.get("added_sugar_g")
    if sugar is None:
        sugar = nutrition.get("total_sugar_g")
    sat_fat = nutrition.get("saturated_fat_g")
    trans_fat = nutrition.get("trans_fat_g")
    sodium_mg = nutrition.get("sodium_mg")
    if sodium_mg is None and nutrition.get("salt_g") is not None:
        sodium_mg = float(nutrition["salt_g"]) * 400.0
    protein = nutrition.get("protein_g")
    fiber = nutrition.get("fiber_g")
    kcal = nutrition.get("energy_kcal")

    present_core = sum(1 for v in [sugar, sat_fat, sodium_mg, kcal] if v is not None)
    if present_core < 2:
        missing.append("core_nutrients")
        return None, missing, warnings

    pts = 100.0

    # Sugar penalty (stricter for beverages where liquid free sugars absorb rapidly)
    if sugar is not None:
        if scoring_profile == "beverage":
            if sugar >= 10.0:
                pts -= min(65.0, 42.0 + (sugar - 10.0) * 3.0)
                warnings.append(f"High liquid sugar ({sugar:.1f} g per 100 ml)")
            elif sugar > 4.0:
                pts -= (sugar - 4.0) * 5.0
                warnings.append(f"Moderate liquid sugar ({sugar:.1f} g per 100 ml)")
        elif scoring_profile == "cooking_oil":
            if sugar > 1:
                pts -= 10.0
        else:
            if sugar > 22.5:
                pts -= min(38.0, 18.0 + (sugar - 22.5) * 0.7)
                warnings.append(f"High sugar content ({sugar:.1f} g per 100 g)")
            elif sugar > 5.0:
                pts -= (sugar - 5.0) * 0.9

    # Sodium penalty
    if sodium_mg is not None:
        if sodium_mg > 600:
            pts -= min(30.0, 12.0 + (sodium_mg - 600.0) / 50.0)
            warnings.append(f"High sodium ({sodium_mg:.0f} mg per 100 g)")
        elif sodium_mg > 120:
            pts -= (sodium_mg - 120.0) / 40.0

    # Saturated fat penalty (cooking oil allows higher total fat; assesses saturated fraction)
    if sat_fat is not None:
        if scoring_profile == "cooking_oil":
            if sat_fat > 35:
                pts -= min(30.0, (sat_fat - 35.0) * 0.8)
                warnings.append(f"High saturated fat fraction ({sat_fat:.1f} g per 100 g)")
            elif sat_fat < 15:
                pts += 5.0
        else:
            if sat_fat > 10:
                pts -= min(24.0, 10.0 + (sat_fat - 10.0) * 0.9)
                warnings.append(f"Elevated saturated fat ({sat_fat:.1f} g per 100 g)")
            elif sat_fat > 3:
                pts -= (sat_fat - 3.0) * 1.1

    # Trans fat penalty (WHO / FSSAI strictness)
    if trans_fat is not None and trans_fat > 0.2:
        pts -= min(30.0, trans_fat * 15.0)
        warnings.append(f"Contains trans fat ({trans_fat:.2f} g per 100 g)")

    # Positive credits: protein & fiber
    if protein is not None and protein >= 5.0:
        pts += min(12.0, (protein - 4.0) * 0.8)
    if fiber is not None and fiber >= 3.0:
        pts += min(12.0, (fiber - 2.0) * 1.3)

    if sugar is None:
        missing.append("sugar")
    if sodium_mg is None:
        missing.append("sodium")
    if sat_fat is None:
        missing.append("saturated_fat")

    return _clamp(pts), missing, warnings


def _score_ingredients(
    ingredients_analysis: list[IngredientAnalysisOut],
    ingredients_raw: str | None,
    is_consumable: bool,
) -> tuple[float | None, list[str], list[str]]:
    if not ingredients_raw or not ingredients_raw.strip():
        return None, ["ingredients_list"], []

    if not ingredients_analysis:
        return 60.0, ["unparsed_ingredients"], []

    pts = 92.0
    warnings: list[str] = []
    unknown_count = 0

    for item in ingredients_analysis:
        rc = item.risk_classification
        if rc == "Restricted or prohibited in the selected jurisdiction":
            pts -= 30.0
            warnings.append(f"Restricted/prohibited in selected jurisdiction: {item.name}")
        elif rc == "High concern":
            pts -= 22.0
            warnings.append(f"High concern ingredient: {item.name}")
        elif rc == "Moderate concern":
            pts -= 8.0
        elif rc in {"Insufficient evidence", "Unknown concentration or exposure"}:
            unknown_count += 1
            pts -= 2.5

    if unknown_count >= max(3, len(ingredients_analysis) // 2):
        warnings.append("Several ingredients lack detailed evidence or disclosed concentration.")

    # Household chemical caution floor if corrosive/hazardous
    if not is_consumable and any(i.risk_classification == "High concern" for i in ingredients_analysis):
        pts = min(pts, 38.0)

    return _clamp(pts), [], warnings


def _score_processing(nova_group: int | None, processing_level: str | None) -> float:
    if nova_group == 1:
        return 96.0
    if nova_group == 2:
        return 82.0
    if nova_group == 3:
        return 68.0
    if nova_group == 4:
        return 35.0
    if processing_level:
        low = processing_level.lower()
        if "minimally" in low or "homemade" in low:
            return 94.0
        if "ultra" in low:
            return 35.0
    return 65.0


def compute_health_score(
    *,
    category_slug: str,
    scoring_profile: str,
    is_consumable: bool,
    nutrition: dict[str, Any] | None,
    ingredients_raw: str | None,
    ingredients_analysis: list[IngredientAnalysisOut],
    nova_group: int | None = None,
    processing_level: str | None = None,
    allergens: list[str] | None = None,
    recall_alerts: list[dict] | None = None,
) -> HealthScoreOut:
    weights = CATEGORY_WEIGHTS.get(scoring_profile, CATEGORY_WEIGHTS["food_general"])
    missing_fields: list[str] = []
    warnings: list[str] = []

    nutri_pct, nutri_missing, nutri_warnings = (
        _score_consumable_nutrition(nutrition, scoring_profile)
        if is_consumable
        else (None, [], [])
    )
    ing_pct, ing_missing, ing_warnings = _score_ingredients(
        ingredients_analysis, ingredients_raw, is_consumable
    )

    missing_fields.extend(nutri_missing)
    missing_fields.extend(ing_missing)
    warnings.extend(nutri_warnings)
    warnings.extend(ing_warnings)

    if recall_alerts:
        for alert in recall_alerts:
            if alert.get("severity") == "High":
                warnings.append(f"Safety alert: {alert.get('title')}")

    # Essential data check: never invent a definitive score when essential data is missing
    if is_consumable and nutri_pct is None and ing_pct is None:
        return HealthScoreOut(
            rule_version=RULE_VERSION,
            overall_score=None,
            band="Insufficient data",
            band_disclaimer=BAND_DISCLAIMER,
            data_confidence_label="low",
            data_confidence_score=15,
            is_sufficient_data=False,
            missing_fields=sorted(set(missing_fields)),
            breakdown=[],
            warnings=["Essential nutrition and ingredient information is missing. Upload a label photo to calculate a score."],
            computed_at=datetime.now(timezone.utc),
        )

    if not is_consumable and ing_pct is None:
        return HealthScoreOut(
            rule_version=RULE_VERSION,
            overall_score=None,
            band="Insufficient data",
            band_disclaimer=BAND_DISCLAIMER,
            data_confidence_label="low",
            data_confidence_score=20,
            is_sufficient_data=False,
            missing_fields=sorted(set(missing_fields)),
            breakdown=[],
            warnings=["Ingredient list is missing for this non-food product. Scan the ingredient panel to assess exposure."],
            computed_at=datetime.now(timezone.utc),
        )

    proc_pct = _score_processing(nova_group, processing_level)
    compliance_pct = 90.0
    if any(
        i.risk_classification == "Restricted or prohibited in the selected jurisdiction"
        for i in ingredients_analysis
    ):
        compliance_pct = 25.0
    if recall_alerts and any(a.get("severity") == "High" for a in recall_alerts):
        compliance_pct = min(compliance_pct, 30.0)

    breakdown: list[ScoreBreakdownItem] = []
    weighted_sum = 0.0
    total_active_weight = 0.0

    if is_consumable and nutri_pct is not None and weights["nutrition"] > 0:
        w = weights["nutrition"]
        weighted_sum += (nutri_pct / 100.0) * w
        total_active_weight += w
        breakdown.append(
            ScoreBreakdownItem(
                factor="Nutritional Quality",
                score=round(nutri_pct * w / 100.0, 1),
                max_score=w,
                weight=w,
                note="Sugar, sodium, saturated/trans fat, protein, and fiber balance.",
            )
        )

    if ing_pct is not None and weights["ingredients"] > 0:
        w = weights["ingredients"]
        weighted_sum += (ing_pct / 100.0) * w
        total_active_weight += w
        breakdown.append(
            ScoreBreakdownItem(
                factor="Ingredient Evidence",
                score=round(ing_pct * w / 100.0, 1),
                max_score=w,
                weight=w,
                note="Evidence-based risk classifications distinguishing hazard from exposure.",
            )
        )

    if weights["processing"] > 0:
        w = weights["processing"]
        weighted_sum += (proc_pct / 100.0) * w
        total_active_weight += w
        breakdown.append(
            ScoreBreakdownItem(
                factor="Processing Level",
                score=round(proc_pct * w / 100.0, 1),
                max_score=w,
                weight=w,
                note="NOVA / formulation complexity indicator.",
            )
        )

    if weights["compliance"] > 0:
        w = weights["compliance"]
        weighted_sum += (compliance_pct / 100.0) * w
        total_active_weight += w
        breakdown.append(
            ScoreBreakdownItem(
                factor="Regulatory & Safety Transparency",
                score=round(compliance_pct * w / 100.0, 1),
                max_score=w,
                weight=w,
                note="Jurisdiction regulatory status, allergen clarity, and active safety alerts.",
            )
        )

    # Data completeness & confidence calculation
    completeness = 100
    if is_consumable and nutri_pct is None:
        completeness -= 40
    if ing_pct is None:
        completeness -= 35
    completeness -= min(25, len(missing_fields) * 6)
    completeness = max(15, completeness)

    if completeness >= 80:
        conf_label = "high"
    elif completeness >= 50:
        conf_label = "medium"
    else:
        conf_label = "low"

    # If essential nutrition is missing on a food item, refuse definitive score unless both exist or non-food
    if is_consumable and nutri_pct is None:
        return HealthScoreOut(
            rule_version=RULE_VERSION,
            overall_score=None,
            band="Insufficient data",
            band_disclaimer=BAND_DISCLAIMER,
            data_confidence_label=conf_label,
            data_confidence_score=completeness,
            is_sufficient_data=False,
            missing_fields=sorted(set(missing_fields)),
            breakdown=breakdown,
            warnings=warnings + ["Nutrition panel is missing; definitive health score withheld to avoid estimation bias."],
            computed_at=datetime.now(timezone.utc),
        )

    overall = round((weighted_sum / total_active_weight) * 100.0, 1) if total_active_weight > 0 else None
    if overall is not None:
        overall = _clamp(overall, 0.0, 100.0)

    return HealthScoreOut(
        rule_version=RULE_VERSION,
        overall_score=overall,
        band=get_band(overall),
        band_disclaimer=BAND_DISCLAIMER,
        data_confidence_label=conf_label,
        data_confidence_score=completeness,
        is_sufficient_data=overall is not None,
        missing_fields=sorted(set(missing_fields)),
        breakdown=breakdown,
        warnings=list(dict.fromkeys(warnings)),
        computed_at=datetime.now(timezone.utc),
    )
