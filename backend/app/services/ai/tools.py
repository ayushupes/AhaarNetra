from __future__ import annotations

from datetime import date, timedelta
from typing import Any

from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.models.engagement import DailyIntakeLog, DailyNutritionSummary, Recipe
from app.models.product import Product, ProductCategory
from app.models.user import NutritionGoal, User, UserPreference
from app.services.product_presenter import build_product_analysis, serialize_product
from app.services.quantity_engine import UNIT_TO_GRAMS, compute_quantity_guidance
from app.services.recommendation_engine import recommend_alternatives

DEFAULT_GOAL_TARGETS: dict[str, dict[str, float]] = {
    "lose_fat": {
        "daily_calories_kcal": 1750.0,
        "daily_protein_g": 70.0,
        "daily_sugar_g": 22.0,
        "daily_sodium_mg": 1800.0,
        "daily_fiber_g": 30.0,
        "daily_water_ml": 2500.0,
    },
    "build_muscle": {
        "daily_calories_kcal": 2400.0,
        "daily_protein_g": 110.0,
        "daily_sugar_g": 30.0,
        "daily_sodium_mg": 2300.0,
        "daily_fiber_g": 32.0,
        "daily_water_ml": 3000.0,
    },
    "eat_better": {
        "daily_calories_kcal": 2000.0,
        "daily_protein_g": 65.0,
        "daily_sugar_g": 25.0,
        "daily_sodium_mg": 2000.0,
        "daily_fiber_g": 28.0,
        "daily_water_ml": 2500.0,
    },
    "stay_healthy": {
        "daily_calories_kcal": 2000.0,
        "daily_protein_g": 60.0,
        "daily_sugar_g": 25.0,
        "daily_sodium_mg": 2000.0,
        "daily_fiber_g": 25.0,
        "daily_water_ml": 2500.0,
    },
}

UNIT_GRAMS_LOOKUP = {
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


def _resolve_product(db: Session, barcode_or_id: str | int) -> Product | None:
    if isinstance(barcode_or_id, int):
        return db.query(Product).filter(Product.id == barcode_or_id).first()
    raw = str(barcode_or_id).strip()
    if not raw:
        return None
    if raw.isdigit():
        by_barcode = db.query(Product).filter(Product.barcode == raw).first()
        if by_barcode:
            return by_barcode
        if len(raw) < 7:
            by_id = db.query(Product).filter(Product.id == int(raw)).first()
            if by_id:
                return by_id
    return db.query(Product).filter(Product.name.ilike(f"%{raw}%")).first()


def get_user_profile(db: Session, user: User | None) -> dict[str, Any]:
    if not user:
        return {"authenticated": False, "message": "Guest session"}
    pref = db.query(UserPreference).filter(UserPreference.user_id == user.id).first()
    return {
        "authenticated": True,
        "name": user.full_name,
        "preferred_language": user.preferred_language or "en",
        "jurisdiction": user.preferred_jurisdiction or "FSSAI",
        "is_vegetarian": bool(pref.is_vegetarian) if pref else False,
        "is_vegan": bool(pref.is_vegan) if pref else False,
        "lactose_intolerant": bool(pref.lactose_intolerant) if pref else False,
        "gluten_restricted": bool(pref.gluten_restricted) if pref else False,
        "reduce_sugar": bool(pref.sugar_reduction) if pref else False,
        "reduce_sodium": bool(pref.sodium_reduction) if pref else False,
        "allergies": (pref.allergies_json if pref and pref.health_consent_given else []) or [],
        "fitness_goal": (pref.weight_goal or (pref.fitness_goals_json[0] if pref.fitness_goals_json else None)) if pref else "stay_healthy",
    }


def get_user_goal(db: Session, user: User | None) -> dict[str, Any]:
    if not user:
        return {
            "authenticated": False,
            "goal_type": "stay_healthy",
            **DEFAULT_GOAL_TARGETS["stay_healthy"],
            "diet_type": "balanced",
        }
    goal = db.query(NutritionGoal).filter(NutritionGoal.user_id == user.id).first()
    pref = db.query(UserPreference).filter(UserPreference.user_id == user.id).first()
    goal_type = (goal.goal_type if goal else None) or (pref.weight_goal if pref else None) or "stay_healthy"
    defaults = DEFAULT_GOAL_TARGETS.get(goal_type, DEFAULT_GOAL_TARGETS["stay_healthy"])
    return {
        "authenticated": True,
        "goal_type": goal_type,
        "diet_type": goal.diet_type if goal else ("vegan" if pref and pref.is_vegan else "vegetarian" if pref and pref.is_vegetarian else "balanced"),
        "daily_calories_kcal": round(goal.daily_calories_kcal if goal else defaults["daily_calories_kcal"], 1),
        "daily_protein_g": round(goal.daily_protein_g if goal else defaults["daily_protein_g"], 1),
        "daily_sugar_g": round(goal.daily_sugar_g if goal else defaults["daily_sugar_g"], 1),
        "daily_sodium_mg": round(goal.daily_sodium_mg if goal else defaults["daily_sodium_mg"], 1),
        "daily_fiber_g": round(goal.daily_fiber_g if goal else defaults["daily_fiber_g"], 1),
        "daily_water_ml": int(goal.daily_water_ml if goal else defaults["daily_water_ml"]),
    }


def get_today_food_log(db: Session, user: User | None) -> dict[str, Any]:
    if not user:
        return {"authenticated": False, "meals": [], "totals": {"calories_kcal": 0.0, "protein_g": 0.0, "sugar_g": 0.0, "sodium_mg": 0.0, "fiber_g": 0.0, "water_ml": 0}}
    today = date.today()
    rows = (
        db.query(DailyIntakeLog)
        .filter(DailyIntakeLog.user_id == user.id, DailyIntakeLog.logged_date == today)
        .order_by(DailyIntakeLog.created_at.desc())
        .all()
    )
    summary = (
        db.query(DailyNutritionSummary)
        .filter(DailyNutritionSummary.user_id == user.id, DailyNutritionSummary.summary_date == today)
        .first()
    )
    prod_ids = [r.product_id for r in rows if r.product_id]
    products_by_id = (
        {p.id: p.name for p in db.query(Product).filter(Product.id.in_(prod_ids)).all()}
        if prod_ids
        else {}
    )
    meals = [
        {
            "id": r.id,
            "product_id": r.product_id,
            "product_name": products_by_id.get(r.product_id, "Logged food"),
            "meal_type": r.meal_type,
            "serving_amount": getattr(r, "serving_amount", 1.0) or 1.0,
            "unit": r.unit,
            "quantity_g_or_ml": r.quantity_g_or_ml,
            "calories": round(r.calories or 0.0, 1),
            "protein_g": round(r.protein_g or 0.0, 1),
            "sugar_g": round(r.sugar_g or 0.0, 1),
            "sodium_mg": round(r.sodium_mg or 0.0, 1),
        }
        for r in rows
    ]
    totals = {
        "calories_kcal": round(summary.calories_kcal if summary else sum(r.calories or 0.0 for r in rows), 1),
        "protein_g": round(summary.protein_g if summary else sum(r.protein_g or 0.0 for r in rows), 1),
        "sugar_g": round(summary.sugar_g if summary else sum(r.sugar_g or 0.0 for r in rows), 1),
        "sodium_mg": round(summary.sodium_mg if summary else sum(r.sodium_mg or 0.0 for r in rows), 1),
        "fiber_g": round(summary.fiber_g if summary else sum((getattr(r, "fiber_g", None) or 0.0) for r in rows), 1),
        "water_ml": int(summary.water_ml if summary else 0),
        "meals_count": len(rows),
    }
    return {"authenticated": True, "date": today.isoformat(), "meals": meals, "totals": totals}


def get_remaining_nutrition(db: Session, user: User | None) -> dict[str, Any]:
    goal = get_user_goal(db, user)
    today_data = get_today_food_log(db, user)
    totals = today_data["totals"]
    return {
        "authenticated": bool(user),
        "goal_type": goal["goal_type"],
        "targets": {
            "calories_kcal": goal["daily_calories_kcal"],
            "protein_g": goal["daily_protein_g"],
            "sugar_g": goal["daily_sugar_g"],
            "sodium_mg": goal["daily_sodium_mg"],
            "fiber_g": goal["daily_fiber_g"],
            "water_ml": goal["daily_water_ml"],
        },
        "consumed": totals,
        "remaining": {
            "calories_kcal": round(max(0.0, goal["daily_calories_kcal"] - totals["calories_kcal"]), 1),
            "protein_g": round(max(0.0, goal["daily_protein_g"] - totals["protein_g"]), 1),
            "sugar_budget_left_g": round(max(0.0, goal["daily_sugar_g"] - totals["sugar_g"]), 1),
            "sodium_budget_left_mg": round(max(0.0, goal["daily_sodium_mg"] - totals["sodium_mg"]), 1),
            "fiber_g": round(max(0.0, goal["daily_fiber_g"] - totals["fiber_g"]), 1),
            "water_ml": max(0, goal["daily_water_ml"] - totals["water_ml"]),
        },
    }


def search_food(
    db: Session,
    query: str,
    category_slug: str | None = None,
    limit: int = 5,
) -> list[dict[str, Any]]:
    clean = (query or "").strip()
    if not clean:
        return []
    q = db.query(Product).filter(
        or_(Product.name.ilike(f"%{clean}%"), Product.ingredients_raw.ilike(f"%{clean}%"), Product.barcode == clean)
    )
    if category_slug:
        cat = db.query(ProductCategory).filter(ProductCategory.slug == category_slug).first()
        if cat:
            q = q.filter(Product.category_id == cat.id)
    products = q.limit(max(1, min(10, limit))).all()
    results = []
    for p in products:
        serialized = serialize_product(p)
        nutri = serialized.nutrition.model_dump() if serialized.nutrition else None
        results.append(
            {
                "id": p.id,
                "barcode": p.barcode,
                "name": p.name,
                "brand": serialized.brand_name,
                "category": serialized.category_name,
                "serving_size_label": p.serving_size_label,
                "serving_size_g": p.serving_size_g,
                "nutrition_per_100g": nutri,
            }
        )
    return results


def get_food_details(
    db: Session,
    barcode_or_id: str | int,
    jurisdiction: str = "FSSAI",
    user: User | None = None,
) -> dict[str, Any] | None:
    prod = _resolve_product(db, barcode_or_id)
    if not prod:
        return None
    analysis = build_product_analysis(db, prod, jurisdiction=jurisdiction, user=user)
    return {
        "product": analysis.product.model_dump(mode="json"),
        "health_score": analysis.health_score.model_dump(mode="json"),
        "ingredient_summary": analysis.ingredient_summary.model_dump(mode="json"),
        "quantity_guidance": analysis.quantity_guidance,
        "allergens": analysis.allergens,
        "personalized_notices": analysis.personalized_notices,
    }


def calculate_serving_nutrition(
    db: Session,
    barcode_or_id: str | int,
    amount: float = 1.0,
    unit: str = "serving",
) -> dict[str, Any] | None:
    prod = _resolve_product(db, barcode_or_id)
    if not prod:
        return None
    safe_amount = max(0.25, min(2000.0, float(amount or 1.0)))
    safe_unit = unit if unit in UNIT_GRAMS_LOOKUP or unit in {"serving", "packet"} else "serving"
    serialized = serialize_product(prod)
    nutri = serialized.nutrition.model_dump() if serialized.nutrition else None
    guidance = compute_quantity_guidance(
        is_consumable=prod.category.is_consumable,
        category_slug=prod.category.slug,
        nutrition=nutri,
        serving_size_g=prod.serving_size_g,
        serving_size_label=prod.serving_size_label,
        amount=safe_amount,
        unit=safe_unit,
    )
    return {"product_id": prod.id, "barcode": prod.barcode, "name": prod.name, **guidance}


def log_food(
    db: Session,
    user: User | None,
    product_id: int,
    amount: float = 1.0,
    unit: str = "serving",
    meal_type: str = "snacks",
) -> dict[str, Any]:
    if not user:
        return {"ok": False, "error": "Sign in required to save food logs."}
    prod = db.query(Product).filter(Product.id == product_id).first()
    if not prod:
        return {"ok": False, "error": "Product not found."}
    if not prod.category.is_consumable:
        return {"ok": False, "error": "Non-food items cannot be logged as meals."}

    safe_amount = max(0.1, min(2000.0, float(amount or 1.0)))
    safe_meal = meal_type if meal_type in {"breakfast", "lunch", "snacks", "dinner"} else "snacks"
    grams = safe_amount
    if unit == "serving":
        grams *= prod.serving_size_g or 30.0
    elif unit == "packet":
        grams *= prod.package_quantity_g or prod.serving_size_g or 50.0
    elif unit in UNIT_GRAMS_LOOKUP:
        grams *= UNIT_GRAMS_LOOKUP[unit]
    else:
        grams *= UNIT_TO_GRAMS.get(unit, 1.0)

    factor = grams / 100.0
    n = prod.nutrition
    sugar_100 = n.added_sugar_g if n and n.added_sugar_g is not None else (n.total_sugar_g if n else None)
    today = date.today()
    log = DailyIntakeLog(
        user_id=user.id,
        product_id=prod.id,
        quantity_g_or_ml=round(grams, 2),
        serving_amount=round(safe_amount, 2),
        unit=unit[:16],
        meal_type=safe_meal,
        calories=round(n.energy_kcal * factor, 1) if n and n.energy_kcal is not None else None,
        sugar_g=round(sugar_100 * factor, 1) if sugar_100 is not None else None,
        sodium_mg=round(n.sodium_mg * factor, 1) if n and n.sodium_mg is not None else None,
        protein_g=round(n.protein_g * factor, 1) if n and n.protein_g is not None else None,
        fiber_g=round(n.fiber_g * factor, 1) if n and n.fiber_g is not None else None,
        saturated_fat_g=round(n.saturated_fat_g * factor, 1) if n and n.saturated_fat_g is not None else None,
        logged_date=today,
    )
    db.add(log)
    db.flush()

    day_logs = (
        db.query(DailyIntakeLog)
        .filter(DailyIntakeLog.user_id == user.id, DailyIntakeLog.logged_date == today)
        .all()
    )
    summary = (
        db.query(DailyNutritionSummary)
        .filter(DailyNutritionSummary.user_id == user.id, DailyNutritionSummary.summary_date == today)
        .first()
    )
    if not summary:
        summary = DailyNutritionSummary(user_id=user.id, summary_date=today, water_ml=0)
        db.add(summary)
    summary.calories_kcal = round(sum(l.calories or 0.0 for l in day_logs), 1)
    summary.protein_g = round(sum(l.protein_g or 0.0 for l in day_logs), 1)
    summary.sugar_g = round(sum(l.sugar_g or 0.0 for l in day_logs), 1)
    summary.sodium_mg = round(sum(l.sodium_mg or 0.0 for l in day_logs), 1)
    summary.fiber_g = round(sum((getattr(l, "fiber_g", None) or 0.0) for l in day_logs), 1)
    summary.saturated_fat_g = round(sum(l.saturated_fat_g or 0.0 for l in day_logs), 1)
    summary.meals_count = len(day_logs)
    db.commit()
    return {
        "ok": True,
        "log_id": log.id,
        "product_name": prod.name,
        "meal_type": safe_meal,
        "calories": log.calories,
        "protein_g": log.protein_g,
    }


def find_better_alternatives(
    db: Session,
    barcode_or_id: str | int,
    user: User | None = None,
    limit: int = 3,
) -> list[dict[str, Any]]:
    prod = _resolve_product(db, barcode_or_id)
    if not prod:
        return []
    pref = db.query(UserPreference).filter(UserPreference.user_id == user.id).first() if user else None
    return recommend_alternatives(db, source_product=prod, pref=pref, limit=max(1, min(6, limit)))


def get_weekly_progress(db: Session, user: User | None, days: int = 7) -> dict[str, Any]:
    if not user:
        return {"authenticated": False, "days": 0, "days_on_track": 0, "avg_protein_g": 0.0, "avg_water_ml": 0}
    cutoff = date.today() - timedelta(days=max(1, min(30, days)) - 1)
    goal = get_user_goal(db, user)
    summaries = (
        db.query(DailyNutritionSummary)
        .filter(DailyNutritionSummary.user_id == user.id, DailyNutritionSummary.summary_date >= cutoff)
        .order_by(DailyNutritionSummary.summary_date.asc())
        .all()
    )
    active_days = len(summaries)
    if active_days == 0:
        return {"authenticated": True, "days": 0, "days_on_track": 0, "avg_protein_g": 0.0, "avg_water_ml": 0, "goal": goal}

    on_track = sum(
        1
        for s in summaries
        if (s.sugar_g <= goal["daily_sugar_g"] * 1.15 and s.protein_g >= goal["daily_protein_g"] * 0.6)
    )
    avg_protein = round(sum(s.protein_g for s in summaries) / active_days, 1)
    avg_calories = round(sum(s.calories_kcal for s in summaries) / active_days, 1)
    avg_water = round(sum(s.water_ml for s in summaries) / active_days)
    return {
        "authenticated": True,
        "days": active_days,
        "days_on_track": on_track,
        "avg_calories_kcal": avg_calories,
        "avg_protein_g": avg_protein,
        "avg_water_ml": avg_water,
        "goal_protein_g": goal["daily_protein_g"],
        "goal_water_ml": goal["daily_water_ml"],
    }


def generate_meal_options(
    db: Session,
    user: User | None,
    meal_type: str = "dinner",
    limit: int = 4,
) -> list[dict[str, Any]]:
    pref = db.query(UserPreference).filter(UserPreference.user_id == user.id).first() if user else None
    goal = get_user_goal(db, user)
    remaining = get_remaining_nutrition(db, user)["remaining"]

    recipes = db.query(Recipe).filter(Recipe.is_verified.is_(True)).all()
    options: list[dict[str, Any]] = []
    for r in recipes:
        tag = (r.diet_tag or "vegetarian").lower()
        if pref and pref.is_vegan and tag != "vegan":
            continue
        if pref and pref.is_vegetarian and tag not in {"vegetarian", "vegan"}:
            continue
        score = 0
        if (r.goal_fit or "").lower() == goal["goal_type"]:
            score += 3
        if goal["goal_type"] == "build_muscle" and (r.protein_g or 0) >= 15:
            score += 3
        elif remaining["protein_g"] >= 20 and (r.protein_g or 0) >= 14:
            score += 2
        if goal["goal_type"] == "lose_fat" and (r.calories_per_serving or 999) <= 320:
            score += 2
        if meal_type in (r.category_slug or "").lower() or meal_type in (r.title or "").lower():
            score += 1
        options.append(
            {
                "_rank": score,
                "slug": r.slug,
                "title": r.title,
                "prep_minutes": r.prep_time_minutes,
                "serving_label": r.serving_label,
                "calories_kcal": r.calories_per_serving or 0.0,
                "protein_g": r.protein_g or 0.0,
                "fiber_g": r.fiber_g or 0.0,
                "ingredients": r.ingredients_json or [],
                "steps": r.steps_json or [],
            }
        )
    options.sort(key=lambda item: (item["_rank"], item["protein_g"]), reverse=True)
    for opt in options:
        opt.pop("_rank", None)
    return options[: max(1, min(6, limit))]


AHAAR_TOOL_REGISTRY = {
    "get_user_profile": get_user_profile,
    "get_user_goal": get_user_goal,
    "get_today_food_log": get_today_food_log,
    "get_remaining_nutrition": get_remaining_nutrition,
    "search_food": search_food,
    "get_food_details": get_food_details,
    "calculate_serving_nutrition": calculate_serving_nutrition,
    "log_food": log_food,
    "find_better_alternatives": find_better_alternatives,
    "get_weekly_progress": get_weekly_progress,
    "generate_meal_options": generate_meal_options,
}


def execute_ahaar_tool(name: str, db: Session, user: User | None, **kwargs: Any) -> Any:
    fn = AHAAR_TOOL_REGISTRY.get(name)
    if not fn:
        raise ValueError(f"Unknown Ahaar tool: {name}")
    if name in {"get_user_profile", "get_user_goal", "get_today_food_log", "get_remaining_nutrition"}:
        return fn(db, user)
    if name in {"get_weekly_progress", "generate_meal_options", "log_food"}:
        return fn(db, user, **kwargs)
    return fn(db, **kwargs)
