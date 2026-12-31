import re
from datetime import datetime, timezone
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.security import hash_password
from app.db.seed_data import (
    AWARENESS_POSTS,
    CATEGORIES,
    INGREDIENTS,
    PRODUCTS,
    RECALL_ALERTS,
    RECIPES,
    REFERENCES,
    VERIFIED_AT,
)
from app.models import (
    AwarenessPost,
    Brand,
    Chemical,
    HealthScore,
    Ingredient,
    NutritionFact,
    Product,
    ProductCategory,
    ProductRecall,
    Recipe,
    RegulatoryStatus,
    ScientificReference,
    ScoringRuleVersion,
    User,
    UserPreference,
)
from app.services.ingredient_intelligence import analyze_ingredients
from app.services.scoring_engine import CATEGORY_WEIGHTS, RULE_VERSION, compute_health_score


def _slugify(val: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", val.lower()).strip("-")


def seed_database(db: Session) -> None:
    settings = get_settings()

    # 1. Categories
    cat_map: dict[str, ProductCategory] = {}
    for c in CATEGORIES:
        existing = db.query(ProductCategory).filter_by(slug=c["slug"]).first()
        if not existing:
            existing = ProductCategory(**c)
            db.add(existing)
            db.flush()
        cat_map[c["slug"]] = existing

    # 2. Scientific References
    ref_map: dict[str, ScientificReference] = {}
    for r in REFERENCES:
        existing = db.query(ScientificReference).filter_by(title=r["title"]).first()
        if not existing:
            existing = ScientificReference(**r)
            db.add(existing)
            db.flush()
        ref_map[r["authority"]] = existing

    # 3. Ingredients & Chemicals & Regulatory Statuses
    for ing_data in INGREDIENTS:
        existing = db.query(Ingredient).filter_by(slug=ing_data["slug"]).first()
        if not existing:
            existing = Ingredient(
                slug=ing_data["slug"],
                name=ing_data["name"],
                name_hi=ing_data.get("name_hi"),
                scientific_name=ing_data.get("scientific_name"),
                ins_number=ing_data.get("ins_number"),
                e_number=ing_data.get("e_number"),
                cas_number=ing_data.get("cas_number"),
                aliases_json=ing_data.get("aliases", []),
                category=ing_data["category"],
                purpose=ing_data["purpose"],
                common_uses=ing_data["common_uses"],
                simple_explanation=ing_data["simple_explanation"],
                simple_explanation_hi=ing_data.get("simple_explanation_hi"),
                scientific_explanation=ing_data["scientific_explanation"],
                potential_benefits=ing_data.get("potential_benefits", ""),
                potential_adverse_effects=ing_data.get("potential_adverse_effects", ""),
                exposure_route=ing_data.get("exposure_route", "Oral ingestion"),
                dose_dependent_risks=ing_data.get("dose_dependent_risks", ""),
                vulnerable_populations_json=ing_data.get("vulnerable_populations", []),
                evidence_quality=ing_data.get("evidence_quality", "Moderate"),
                hazard_level=ing_data.get("hazard_level", "Low"),
                risk_classification=ing_data.get("risk_classification", "Low concern"),
                classification_rationale=ing_data.get("classification_rationale", ""),
                adi_mg_per_kg_bw=ing_data.get("adi_mg_per_kg_bw"),
                is_allergen=ing_data.get("is_allergen", False),
                references_json=ing_data.get("references", []),
                last_verified_at=VERIFIED_AT,
            )
            db.add(existing)
            db.flush()

            for reg_jur, reg_status, max_lim, notes in ing_data.get("regulatory", []):
                ref_obj = ref_map.get(reg_jur)
                db.add(
                    RegulatoryStatus(
                        ingredient_id=existing.id,
                        jurisdiction=reg_jur,
                        status=reg_status,
                        max_limit_text=max_lim,
                        notes=notes,
                        reference_id=ref_obj.id if ref_obj else None,
                        last_verified_at=VERIFIED_AT,
                    )
                )

            if ing_data.get("cas_number"):
                chem_slug = f"chem-{ing_data['slug']}"
                if not db.query(Chemical).filter_by(slug=chem_slug).first():
                    db.add(
                        Chemical(
                            slug=chem_slug,
                            name=ing_data["name"],
                            iupac_name=ing_data.get("scientific_name"),
                            cas_number=ing_data["cas_number"],
                            chemical_class=ing_data["category"],
                            exposure_routes_json=[ing_data.get("exposure_route", "Oral")],
                            hazard_summary=ing_data.get("hazard_level", "Low"),
                            safety_notes=ing_data.get("dose_dependent_risks", ""),
                            ingredient_id=existing.id,
                        )
                    )
    db.flush()

    # 4. Products, Brands, Nutrition & Deterministic Scores
    for p_data in PRODUCTS:
        existing_prod = db.query(Product).filter_by(slug=p_data["slug"]).first()
        if existing_prod:
            continue

        b_name = p_data["brand_name"]
        b_slug = _slugify(b_name)
        brand = db.query(Brand).filter_by(slug=b_slug).first()
        if not brand:
            brand = Brand(
                slug=b_slug,
                name=b_name,
                country=p_data.get("brand_country", "India"),
                is_indian_brand=p_data.get("is_indian_brand", False),
            )
            db.add(brand)
            db.flush()

        cat = cat_map[p_data["category_slug"]]
        prod = Product(
            barcode=p_data.get("barcode"),
            slug=p_data["slug"],
            name=p_data["name"],
            name_hi=p_data.get("name_hi"),
            brand_id=brand.id,
            category_id=cat.id,
            country_market=p_data.get("country_market", "India"),
            jurisdiction=p_data.get("jurisdiction", "FSSAI"),
            serving_size_g=p_data.get("serving_size_g"),
            serving_size_label=p_data.get("serving_size_label"),
            package_quantity_g=p_data.get("package_quantity_g"),
            verified_price_inr=p_data.get("verified_price_inr"),
            availability_note=p_data.get("availability_note"),
            ingredients_raw=p_data.get("ingredients_raw"),
            allergens_json=p_data.get("allergens", []),
            additives_tags_json=p_data.get("additives_tags", []),
            processing_level=p_data.get("processing_level"),
            nova_group=p_data.get("nova_group"),
            source_name=p_data.get("source_name", "Aahar_Netra Curated"),
            source_url=p_data.get("source_url"),
            data_confidence=p_data.get("data_confidence", "high"),
            is_verified=p_data.get("is_verified", True),
            is_homemade_alternative=p_data.get("is_homemade_alternative", False),
            last_verified_at=VERIFIED_AT,
            cached_at=datetime.now(timezone.utc),
        )
        db.add(prod)
        db.flush()

        nutri_dict = p_data.get("nutrition")
        if nutri_dict:
            db.add(
                NutritionFact(
                    product_id=prod.id,
                    last_verified_at=VERIFIED_AT,
                    **nutri_dict,
                )
            )
            db.flush()

        ing_analysis = analyze_ingredients(
            db,
            prod.ingredients_raw,
            jurisdiction=prod.jurisdiction,
            is_consumable=cat.is_consumable,
        )
        score_out = compute_health_score(
            category_slug=cat.slug,
            scoring_profile=cat.scoring_profile,
            is_consumable=cat.is_consumable,
            nutrition=nutri_dict,
            ingredients_raw=prod.ingredients_raw,
            ingredients_analysis=ing_analysis,
            nova_group=prod.nova_group,
            processing_level=prod.processing_level,
            allergens=prod.allergens_json,
        )
        db.add(
            HealthScore(
                product_id=prod.id,
                rule_version=score_out.rule_version,
                overall_score=score_out.overall_score,
                band=score_out.band,
                data_confidence_label=score_out.data_confidence_label,
                data_confidence_score=score_out.data_confidence_score,
                breakdown_json=[b.model_dump() for b in score_out.breakdown],
                warnings_json=score_out.warnings,
                is_sufficient_data=score_out.is_sufficient_data,
                computed_at=score_out.computed_at,
            )
        )

    # 5. Awareness Posts
    for post in AWARENESS_POSTS:
        if not db.query(AwarenessPost).filter_by(slug=post["slug"]).first():
            db.add(
                AwarenessPost(
                    slug=post["slug"],
                    title=post["title"],
                    title_hi=post["title_hi"],
                    category=post["category"],
                    summary=post["summary"],
                    summary_hi=post["summary_hi"],
                    content_md=post["content_md"],
                    content_md_hi=post["content_md_hi"],
                    references_json=post["references"],
                    is_published=True,
                )
            )

    # 6. Product Recalls / Safety Advisories
    for rec in RECALL_ALERTS:
        if not db.query(ProductRecall).filter_by(title=rec["title"]).first():
            db.add(ProductRecall(**rec))

    # 6b. Homemade Verified Recipes
    for r_data in RECIPES:
        if not db.query(Recipe).filter_by(slug=r_data["slug"]).first():
            db.add(
                Recipe(
                    slug=r_data["slug"],
                    title=r_data["title"],
                    title_hi=r_data.get("title_hi"),
                    category_slug=r_data.get("category_slug", "packaged-foods"),
                    goal_fit=r_data.get("goal_fit", "stay_healthy"),
                    diet_tag=r_data.get("diet_tag", "vegetarian"),
                    prep_time_minutes=r_data.get("prep_time_minutes", 10),
                    servings=r_data.get("servings", 1),
                    serving_label=r_data.get("serving_label", "1 bowl"),
                    ingredients_json=r_data.get("ingredients", []),
                    steps_json=r_data.get("steps", []),
                    calories_per_serving=r_data.get("calories_per_serving"),
                    protein_g=r_data.get("protein_g"),
                    sugar_g=r_data.get("sugar_g"),
                    sodium_mg=r_data.get("sodium_mg"),
                    fiber_g=r_data.get("fiber_g"),
                    is_verified=True,
                )
            )

    # 7. Scoring Rule Version
    if not db.query(ScoringRuleVersion).filter_by(version=RULE_VERSION).first():
        db.add(
            ScoringRuleVersion(
                version=RULE_VERSION,
                description="Deterministic category-specific scoring rules separating nutrition, ingredient evidence, processing, and regulatory transparency.",
                weights_json=CATEGORY_WEIGHTS,
                assumptions_json=[
                    "Scores are application-specific informational indicators, not medical or regulatory certifications.",
                    "Essential data missing -> score withheld ('Insufficient data') rather than estimated.",
                    "Adult daily nutritional reference thresholds based on WHO and ICMR-NIN 2024 2000 kcal benchmark.",
                ],
                is_active=True,
            )
        )

    # 8. Development / Test Users (disabled in production via env flag)
    if settings.enable_seed_demo_users and settings.environment != "production":
        if not db.query(User).filter_by(email="admin@aaharnetra.example").first():
            admin = User(
                email="admin@aaharnetra.example",
                full_name="Aahar_Netra Admin",
                password_hash=hash_password("Admin@Aahar2026!"),
                role="admin",
                preferred_language="en",
                preferred_jurisdiction="FSSAI",
                onboarding_completed=True,
            )
            db.add(admin)
            db.flush()
            db.add(UserPreference(user_id=admin.id, health_consent_given=False))

        if not db.query(User).filter_by(email="demo@aaharnetra.example").first():
            demo = User(
                email="demo@aaharnetra.example",
                full_name="Arjun Sharma",
                password_hash=hash_password("Demo@Aahar2026!"),
                role="user",
                preferred_language="en",
                preferred_jurisdiction="FSSAI",
                onboarding_completed=True,
            )
            db.add(demo)
            db.flush()
            db.add(
                UserPreference(
                    user_id=demo.id,
                    age_group="26-40",
                    dietary_preference="vegetarian",
                    is_vegetarian=True,
                    sugar_reduction=True,
                    allergies_json=["Peanuts"],
                    fitness_goals_json=["Clean eating"],
                    health_consent_given=True,
                    health_consent_at=datetime.now(timezone.utc),
                )
            )

    db.commit()
