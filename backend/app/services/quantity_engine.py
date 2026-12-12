from typing import Any

# WHO / ICMR-NIN 2024 Reference Daily Limits (Adult 2000 kcal benchmark)
DAILY_LIMITS = {
    "energy_kcal": 2000.0,
    "total_sugar_g": 50.0,   # WHO 10% energy threshold
    "added_sugar_g": 25.0,   # WHO conditional 5% ideal threshold
    "sodium_mg": 2000.0,     # WHO <2000 mg sodium / 5 g salt
    "saturated_fat_g": 20.0, # <10% of 2000 kcal
    "trans_fat_g": 2.0,      # <1% of 2000 kcal
    "protein_g": 54.0,       # ICMR-NIN reference adult (~0.83 g/kg)
    "fiber_g": 30.0,         # ICMR-NIN 25-40 g/day
}

UNIT_TO_GRAMS = {
    "g": 1.0,
    "ml": 1.0,  # Approx 1:1 density for aqueous beverages/dairy when specific gravity unavailable
    "tsp": 5.0, # Standard metric teaspoon ~5 g/ml
}


def compute_quantity_guidance(
    *,
    is_consumable: bool,
    category_slug: str,
    nutrition: dict[str, Any] | None,
    serving_size_g: float | None,
    serving_size_label: str | None,
    amount: float | None = None,
    unit: str = "g",
    score: float | None = None,
    concentration_known: bool = False,
) -> dict[str, Any]:
    if not is_consumable:
        return {
            "mode": "non_food_exposure_guidance",
            "is_consumable": False,
            "intended_use_note": (
                f"This product belongs to '{category_slug}' and is NOT intended for oral consumption. "
                "Food serving limits and daily sugar/sodium calculations do not apply."
            ),
            "suggested_usage": serving_size_label or "Follow manufacturer label directions on intact skin or surfaces.",
            "precautions": [
                "Perform a 24-hour patch test for new leave-on skincare/cosmetic products.",
                "For household cleaners, use ventilation, avoid skin/eye contact, and never mix bleach with acids or ammonia.",
                "Chemical-specific safe exposure dose cannot be computed when exact ingredient concentrations are undisclosed.",
            ],
            "chemical_safe_quantity_calculated": False,
        }

    default_serving = serving_size_g or 30.0
    if unit == "serving":
        grams = (amount or 1.0) * default_serving
    elif unit in UNIT_TO_GRAMS:
        grams = (amount if amount is not None else default_serving) * UNIT_TO_GRAMS[unit]
    else:
        grams = default_serving

    if not nutrition:
        return {
            "mode": "insufficient_nutrition_data",
            "is_consumable": True,
            "suggested_serving_g": default_serving,
            "suggested_serving_label": serving_size_label or f"{default_serving:.0f} g",
            "frequency_guidance": "Insufficient nutrition data to establish consumption frequency.",
            "intake_breakdown": None,
            "precautions": [
                "Nutrition panel values are missing; upload or verify the nutrition label to unlock the interactive quantity calculator.",
                "Chemical-specific safe quantity is not computed because exact additive concentrations are undisclosed.",
            ],
            "chemical_safe_quantity_calculated": False,
        }

    factor = grams / 100.0

    def _calc(key: str) -> float | None:
        val = nutrition.get(key)
        return round(float(val) * factor, 2) if val is not None else None

    calories = _calc("energy_kcal")
    total_sugar = _calc("total_sugar_g")
    added_sugar = _calc("added_sugar_g")
    sugar_for_pct = added_sugar if added_sugar is not None else total_sugar
    sodium = _calc("sodium_mg")
    sat_fat = _calc("saturated_fat_g")
    trans_fat = _calc("trans_fat_g")
    protein = _calc("protein_g")
    fiber = _calc("fiber_g")

    def _pct(val: float | None, limit_key: str) -> float | None:
        if val is None:
            return None
        return round((val / DAILY_LIMITS[limit_key]) * 100.0, 1)

    if score is None:
        freq = "Occasional consumption suggested until full label data is verified."
        cadence = "unknown"
    elif score >= 80:
        freq = "Suitable for regular inclusion as part of a balanced diet."
        cadence = "regular"
    elif score >= 60:
        freq = "Generally acceptable in moderate portions a few times per week."
        cadence = "moderate"
    elif score >= 40:
        freq = "Best kept as an occasional treat rather than a daily staple."
        cadence = "occasional"
    else:
        freq = "Limit to infrequent occasional servings; watch added sugar, sodium, or saturated fat."
        cadence = "infrequent"

    precautions = [
        "Daily % values use WHO / ICMR-NIN 2000 kcal adult reference thresholds and are not personalized medical advice.",
    ]
    if not concentration_known:
        precautions.append(
            "Chemical-specific ADI safe quantity is not calculated because exact additive concentrations are not disclosed on packaging."
        )
    if sugar_for_pct is not None and sugar_for_pct >= 12.5:
        precautions.append(
            f"This portion provides ~{sugar_for_pct / 4.0:.1f} teaspoons of sugar."
        )

    return {
        "mode": "food_nutrition_guidance",
        "is_consumable": True,
        "evaluated_amount": round(amount if amount is not None else default_serving, 2),
        "evaluated_unit": unit if amount is not None else "g",
        "equivalent_grams_or_ml": round(grams, 2),
        "suggested_serving_g": default_serving,
        "suggested_serving_label": serving_size_label or f"{default_serving:.0f} g",
        "cadence": cadence,
        "frequency_guidance": freq,
        "intake_breakdown": {
            "calories_kcal": calories,
            "calories_pct_daily": _pct(calories, "energy_kcal"),
            "total_sugar_g": total_sugar,
            "added_sugar_g": added_sugar,
            "sugar_teaspoons_approx": round(sugar_for_pct / 4.0, 2) if sugar_for_pct is not None else None,
            "sugar_pct_daily_50g": _pct(total_sugar, "total_sugar_g"),
            "added_sugar_pct_daily_25g": _pct(added_sugar, "added_sugar_g"),
            "sodium_mg": sodium,
            "sodium_pct_daily": _pct(sodium, "sodium_mg"),
            "saturated_fat_g": sat_fat,
            "saturated_fat_pct_daily": _pct(sat_fat, "saturated_fat_g"),
            "trans_fat_g": trans_fat,
            "trans_fat_pct_daily": _pct(trans_fat, "trans_fat_g"),
            "protein_g": protein,
            "protein_pct_daily": _pct(protein, "protein_g"),
            "fiber_g": fiber,
            "fiber_pct_daily": _pct(fiber, "fiber_g"),
        },
        "precautions": precautions,
        "chemical_safe_quantity_calculated": False,
    }
