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
    "ml": 1.0,      # Approx 1:1 density for aqueous beverages/dairy when specific gravity unavailable
    "tsp": 5.0,     # Standard metric teaspoon ~5 g/ml
    "tbsp": 15.0,   # Standard tablespoon ~15 g/ml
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


def _evaluate_nutrient_flags(
    *,
    calories: float | None,
    total_sugar: float | None,
    added_sugar: float | None,
    sodium: float | None,
    sat_fat: float | None,
    trans_fat: float | None,
    protein: float | None,
    fiber: float | None,
    nutrition_per_100: dict[str, Any],
    pct_fn,
) -> list[dict[str, Any]]:
    flags: list[dict[str, Any]] = []

    # Added Sugar
    if added_sugar is not None:
        pct = pct_fn(added_sugar, "added_sugar_g")
        per100 = nutrition_per_100.get("added_sugar_g") or 0
        if added_sugar >= 10.0 or (pct is not None and pct >= 40.0) or per100 >= 15.0:
            sev = "danger"
            reason = f"High added sugar at this quantity ({added_sugar} g, {pct}% of WHO 25 g ideal daily limit)."
        elif added_sugar >= 5.0 or (pct is not None and pct >= 20.0):
            sev = "warning"
            reason = f"Moderate added sugar ({added_sugar} g, {pct}% of 25 g limit)."
        else:
            sev = "safe"
            reason = f"Low added sugar ({added_sugar} g, {pct}% of 25 g limit)."
        flags.append({
            "key": "added_sugar",
            "label": "Added Sugar",
            "value_text": f"{added_sugar} g",
            "daily_pct": pct,
            "severity": sev,
            "reason": reason,
        })

    # Total Sugar (highlight danger especially when added sugar isn't declared or total sugar is excessive)
    if total_sugar is not None:
        pct = pct_fn(total_sugar, "total_sugar_g")
        per100 = nutrition_per_100.get("total_sugar_g") or 0
        if total_sugar >= 15.0 or (pct is not None and pct >= 30.0) or per100 >= 22.5:
            sev = "danger"
            reason = f"Excess total sugar ({total_sugar} g ≈ {total_sugar / 4.0:.1f} tsp, {pct}% of 50 g daily limit)."
        elif total_sugar >= 7.5 or (pct is not None and pct >= 15.0):
            sev = "warning"
            reason = f"Moderate total sugar ({total_sugar} g, {pct}% of 50 g daily limit)."
        else:
            sev = "safe"
            reason = f"Low total sugar ({total_sugar} g)."
        flags.append({
            "key": "total_sugar",
            "label": "Total Sugar",
            "value_text": f"{total_sugar} g",
            "daily_pct": pct,
            "severity": sev,
            "reason": reason,
        })

    # Sodium
    if sodium is not None:
        pct = pct_fn(sodium, "sodium_mg")
        per100 = nutrition_per_100.get("sodium_mg") or 0
        if sodium >= 500.0 or (pct is not None and pct >= 25.0) or per100 >= 600.0:
            sev = "danger"
            reason = f"High sodium load ({sodium:.0f} mg, {pct}% of WHO 2,000 mg daily limit) — watch blood pressure."
        elif sodium >= 250.0 or (pct is not None and pct >= 12.5):
            sev = "warning"
            reason = f"Moderate sodium ({sodium:.0f} mg, {pct}% of daily limit)."
        else:
            sev = "safe"
            reason = f"Low sodium ({sodium:.0f} mg)."
        flags.append({
            "key": "sodium",
            "label": "Sodium",
            "value_text": f"{sodium:.0f} mg",
            "daily_pct": pct,
            "severity": sev,
            "reason": reason,
        })

    # Saturated Fat
    if sat_fat is not None:
        pct = pct_fn(sat_fat, "saturated_fat_g")
        per100 = nutrition_per_100.get("saturated_fat_g") or 0
        if sat_fat >= 5.0 or (pct is not None and pct >= 25.0) or per100 >= 5.0:
            sev = "danger"
            reason = f"High saturated fat ({sat_fat} g, {pct}% of 20 g daily limit) — can raise LDL cholesterol."
        elif sat_fat >= 2.5 or (pct is not None and pct >= 12.5):
            sev = "warning"
            reason = f"Moderate saturated fat ({sat_fat} g, {pct}% of daily limit)."
        else:
            sev = "safe"
            reason = f"Low saturated fat ({sat_fat} g)."
        flags.append({
            "key": "saturated_fat",
            "label": "Saturated Fat",
            "value_text": f"{sat_fat} g",
            "daily_pct": pct,
            "severity": sev,
            "reason": reason,
        })

    # Trans Fat
    if trans_fat is not None:
        pct = pct_fn(trans_fat, "trans_fat_g")
        per100 = nutrition_per_100.get("trans_fat_g") or 0
        if trans_fat >= 0.5 or per100 >= 1.0:
            sev = "danger"
            reason = f"Harmful trans fat detected ({trans_fat} g, {pct}% of WHO <2 g limit) — avoid frequent intake."
        elif trans_fat > 0.1:
            sev = "warning"
            reason = f"Trace trans fat ({trans_fat} g)."
        else:
            sev = "safe"
            reason = "Virtually trans-fat free."
        flags.append({
            "key": "trans_fat",
            "label": "Trans Fat",
            "value_text": f"{trans_fat} g",
            "daily_pct": pct,
            "severity": sev,
            "reason": reason,
        })

    # Calories
    if calories is not None:
        pct = pct_fn(calories, "energy_kcal")
        if calories >= 650.0:
            sev = "danger"
            reason = f"Very calorie-dense portion ({calories:.0f} kcal, {pct}% of 2,000 kcal day)."
        elif calories >= 350.0:
            sev = "warning"
            reason = f"Substantial calories ({calories:.0f} kcal, {pct}% of 2,000 kcal day)."
        else:
            sev = "neutral"
            reason = f"{calories:.0f} kcal ({pct}% of 2,000 kcal day)."
        flags.append({
            "key": "calories",
            "label": "Calories",
            "value_text": f"{calories:.0f} kcal",
            "daily_pct": pct,
            "severity": sev,
            "reason": reason,
        })

    # Beneficial Protein & Fiber
    if protein is not None:
        pct = pct_fn(protein, "protein_g")
        flags.append({
            "key": "protein",
            "label": "Protein",
            "value_text": f"{protein} g",
            "daily_pct": pct,
            "severity": "safe" if protein >= 6.0 else "neutral",
            "reason": f"Provides {protein} g protein ({pct}% of 54 g ref.).",
        })

    if fiber is not None:
        pct = pct_fn(fiber, "fiber_g")
        flags.append({
            "key": "fiber",
            "label": "Dietary Fiber",
            "value_text": f"{fiber} g",
            "daily_pct": pct,
            "severity": "safe" if fiber >= 3.0 else "neutral",
            "reason": f"Provides {fiber} g fiber ({pct}% of 30 g ref.).",
        })

    return flags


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
            "serving_recommendation": {
                "recommended_serving_text": serving_size_label or "External / household use only as directed on pack.",
                "max_daily_servings_note": "Not an edible food item.",
                "frequency_badge": "External use",
                "badge_severity": "neutral",
            },
            "nutrient_flags": [],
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
    elif unit == "packet":
        grams = (amount or 1.0) * (max(default_serving, 50.0))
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
            "serving_recommendation": {
                "recommended_serving_text": f"Standard label serving: {serving_size_label or f'{default_serving:.0f} g'} (full nutrition panel needed for exact limit check).",
                "max_daily_servings_note": "Upload nutrition facts photo to calculate exact daily limits.",
                "frequency_badge": "Verify label",
                "badge_severity": "warning",
            },
            "nutrient_flags": [],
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

    nutrient_flags = _evaluate_nutrient_flags(
        calories=calories,
        total_sugar=total_sugar,
        added_sugar=added_sugar,
        sodium=sodium,
        sat_fat=sat_fat,
        trans_fat=trans_fat,
        protein=protein,
        fiber=fiber,
        nutrition_per_100=nutrition,
        pct_fn=_pct,
    )
    danger_flags = [f for f in nutrient_flags if f["severity"] == "danger"]

    srv_label = serving_size_label or f"{default_serving:.0f} g"
    if score is None:
        freq = "Occasional consumption suggested until full label data is verified."
        cadence = "unknown"
        freq_badge = "Occasional"
        badge_sev = "warning"
        rec_text = f"Keep portion around 1 serving ({srv_label}) while verifying complete label data."
        cap_note = "Verify nutrition panel before eating daily."
    elif score >= 80 and not danger_flags:
        freq = "Suitable for regular inclusion as part of a balanced diet."
        cadence = "regular"
        freq_badge = "Daily friendly"
        badge_sev = "safe"
        rec_text = f"Recommended portion: 1–2 servings ({srv_label} each) fits comfortably in a balanced day."
        cap_note = "Balanced nutrient profile at standard serving sizes."
    elif score >= 60 and len(danger_flags) <= 1:
        freq = "Generally acceptable in moderate portions a few times per week."
        cadence = "moderate"
        freq_badge = "Eat moderately"
        badge_sev = "warning" if danger_flags else "safe"
        top_concern = danger_flags[0]["label"].lower() if danger_flags else "calories"
        rec_text = f"Recommended cap: 1 serving ({srv_label}) occasionally or 2–3 times/week — watch {top_concern}."
        cap_note = "Avoid doubling servings if pairing with salty or sugary meals that day."
    elif score >= 40 or danger_flags:
        freq = "Best kept as an occasional treat rather than a daily staple."
        cadence = "occasional"
        freq_badge = "Limit / Occasional"
        badge_sev = "danger"
        concern_names = ", ".join(f["label"].lower() for f in danger_flags[:2]) or "sugar, sodium, or saturated fat"
        rec_text = f"Suggested limit: max ½ to 1 small serving ({srv_label}) occasionally due to high {concern_names}."
        cap_note = f"Exceeding 1 serving concentrates {concern_names} rapidly against daily WHO/ICMR-NIN limits."
    else:
        freq = "Limit to infrequent small servings; high harmful excess of sugar, sodium, or saturated fat."
        cadence = "infrequent"
        freq_badge = "Rarely / High Caution"
        badge_sev = "danger"
        concern_names = ", ".join(f["label"].lower() for f in danger_flags[:2]) or "sugar, sodium, or saturated fat"
        rec_text = f"Strict portion advice: share pack or keep to ≤½ serving (~{default_serving * 0.5:.0f} g) rarely because of {concern_names}."
        cap_note = "Daily consumption strongly discouraged."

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
        "suggested_serving_label": srv_label,
        "cadence": cadence,
        "frequency_guidance": freq,
        "serving_recommendation": {
            "recommended_serving_text": rec_text,
            "max_daily_servings_note": cap_note,
            "frequency_badge": freq_badge,
            "badge_severity": badge_sev,
        },
        "nutrient_flags": nutrient_flags,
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
