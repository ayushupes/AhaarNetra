import re
from datetime import datetime, timezone
from sqlalchemy.orm import Session

from app.models.ingredient import Ingredient
from app.models.user import UserPreference
from app.schemas.product import (
    IngredientAnalysisOut,
    PersonalizedNoticeOut,
    RegulatoryStatusOut,
)

INS_PATTERN = re.compile(r"\b(?:INS|E)[\s\-]?(\d{3,4}[a-z]?)\b", re.IGNORECASE)
PAREN_CLEAN = re.compile(r"\([^)]*\)")


def split_ingredient_tokens(raw_text: str | None) -> list[str]:
    """Split an ingredient statement on top-level commas/semicolons while preserving nested text."""
    if not raw_text:
        return []
    tokens: list[str] = []
    current: list[str] = []
    depth = 0
    for ch in raw_text:
        if ch in "([":
            depth += 1
            current.append(ch)
        elif ch in ")]":
            depth = max(0, depth - 1)
            current.append(ch)
        elif ch in ",;\n" and depth == 0:
            item = "".join(current).strip(" .:-")
            if item:
                tokens.append(item)
            current = []
        else:
            current.append(ch)
    tail = "".join(current).strip(" .:-")
    if tail:
        tokens.append(tail)
    return tokens[:60]


def _match_ingredient(token: str, catalog: list[Ingredient]) -> Ingredient | None:
    norm = re.sub(r"\s+", " ", token.lower()).strip()
    norm_no_parens = PAREN_CLEAN.sub("", norm).strip()

    # Check INS / E-number code first
    ins_match = INS_PATTERN.search(token)
    if ins_match:
        code = ins_match.group(1).lower()
        for ing in catalog:
            if ing.ins_number and ing.ins_number.lower().replace("ins", "").strip() == code:
                return ing
            if ing.e_number and ing.e_number.lower().replace("e", "").strip() == code:
                return ing

    # Exact / alias substring match (longest alias wins)
    best_match: Ingredient | None = None
    best_len = 0
    for ing in catalog:
        candidates = [ing.name.lower()] + [str(a).lower() for a in (ing.aliases_json or [])]
        if ing.cas_number:
            candidates.append(ing.cas_number.lower())
        for alias in candidates:
            if not alias:
                continue
            if alias == norm or alias == norm_no_parens:
                return ing
            if len(alias) >= 4 and (alias in norm or alias in norm_no_parens):
                if len(alias) > best_len:
                    best_len = len(alias)
                    best_match = ing
    return best_match


def analyze_ingredients(
    db: Session,
    ingredients_raw: str | None,
    jurisdiction: str = "FSSAI",
    is_consumable: bool = True,
) -> list[IngredientAnalysisOut]:
    tokens = split_ingredient_tokens(ingredients_raw)
    if not tokens:
        return []

    catalog = db.query(Ingredient).all()
    results: list[IngredientAnalysisOut] = []

    for token in tokens:
        matched = _match_ingredient(token, catalog)
        has_concentration = bool(re.search(r"\d+(?:\.\d+)?\s*%", token))

        if matched:
            reg_list = [
                RegulatoryStatusOut(
                    jurisdiction=rs.jurisdiction,
                    status=rs.status,
                    max_limit_text=rs.max_limit_text,
                    notes=rs.notes,
                    last_verified_at=rs.last_verified_at,
                )
                for rs in matched.regulatory_statuses
            ]

            classification = matched.risk_classification
            rationale = matched.classification_rationale
            for rs in matched.regulatory_statuses:
                if rs.jurisdiction.upper() == jurisdiction.upper() and rs.status in {
                    "prohibited",
                    "restricted",
                }:
                    if rs.status == "prohibited":
                        classification = "Restricted or prohibited in the selected jurisdiction"
                        rationale = f"Prohibited in {rs.jurisdiction}: {rs.notes}"
                    elif rs.status == "restricted" and classification == "Low concern":
                        rationale = f"{rationale} ({rs.jurisdiction} applies specific restrictions: {rs.max_limit_text or rs.notes})"

            results.append(
                IngredientAnalysisOut(
                    raw_name=token,
                    matched_slug=matched.slug,
                    name=matched.name,
                    name_hi=matched.name_hi,
                    scientific_name=matched.scientific_name,
                    ins_number=matched.ins_number,
                    e_number=matched.e_number,
                    cas_number=matched.cas_number,
                    category=matched.category,
                    purpose=matched.purpose,
                    common_uses=matched.common_uses,
                    simple_explanation=matched.simple_explanation,
                    simple_explanation_hi=matched.simple_explanation_hi,
                    scientific_explanation=matched.scientific_explanation,
                    potential_benefits=matched.potential_benefits,
                    potential_adverse_effects=matched.potential_adverse_effects,
                    exposure_route=matched.exposure_route,
                    dose_dependent_risks=matched.dose_dependent_risks,
                    vulnerable_populations=matched.vulnerable_populations_json or [],
                    regulatory_statuses=reg_list,
                    evidence_quality=matched.evidence_quality,
                    inherent_hazard=matched.hazard_level,
                    risk_classification=classification,
                    classification_rationale=rationale,
                    concentration_known=has_concentration,
                    is_allergen=matched.is_allergen,
                    references=matched.references_json or [],
                    last_verified_at=matched.last_verified_at,
                )
            )
        else:
            # Never fabricate toxicity for an unrecognized or culinary ingredient
            ins_match = INS_PATTERN.search(token)
            ins_code = f"INS {ins_match.group(1)}" if ins_match else None
            clean_name = PAREN_CLEAN.sub("", token).strip()
            results.append(
                IngredientAnalysisOut(
                    raw_name=token,
                    matched_slug=None,
                    name=clean_name or token,
                    name_hi=None,
                    scientific_name=None,
                    ins_number=ins_code,
                    e_number=None,
                    cas_number=None,
                    category="Unindexed / General Ingredient",
                    purpose="Listed product component",
                    common_uses="Product-specific formulation",
                    simple_explanation=(
                        "Not yet mapped to a detailed monograph in the Aahar_Netra database. "
                        "Concentration is not disclosed on the label unless a percentage is printed."
                    ),
                    simple_explanation_hi=(
                        "यह घटक अभी आहार नेत्र डेटाबेस में विस्तृत मोनोग्राफ से जुड़ा नहीं है। "
                        "जब तक प्रतिशत न लिखा हो, इसकी सटीक मात्रा ज्ञात नहीं है।"
                    ),
                    scientific_explanation=(
                        "Insufficient structured monograph data in local catalog; no hazard is inferred "
                        "merely from a technical or chemical-sounding name."
                    ),
                    potential_benefits="Not evaluated in current monograph.",
                    potential_adverse_effects="No verified adverse profile indexed; check allergen declarations.",
                    exposure_route="Oral ingestion" if is_consumable else "Dermal / Surface exposure",
                    dose_dependent_risks="Concentration unknown on label.",
                    vulnerable_populations=[],
                    regulatory_statuses=[],
                    evidence_quality="Insufficient",
                    inherent_hazard="Unknown",
                    risk_classification=(
                        "Unknown concentration or exposure"
                        if not has_concentration
                        else "Insufficient evidence"
                    ),
                    classification_rationale=(
                        "Concentration is not disclosed on label and detailed toxicology entry is not yet indexed."
                    ),
                    concentration_known=has_concentration,
                    is_allergen=False,
                    references=[],
                    last_verified_at=datetime.now(timezone.utc),
                )
            )
    return results


def build_personalized_notices(
    pref: UserPreference | None,
    *,
    ingredients_raw: str | None,
    allergens: list[str] | None,
    nutrition: dict | None,
    ingredients_analysis: list[IngredientAnalysisOut],
) -> list[PersonalizedNoticeOut]:
    if not pref:
        return []

    notices: list[PersonalizedNoticeOut] = []
    haystack = " ".join(
        [ingredients_raw or "", " ".join(allergens or [])]
    ).lower()

    # Allergies
    for allergy in pref.allergies_json or []:
        term = str(allergy).strip().lower()
        if term and term in haystack:
            notices.append(
                PersonalizedNoticeOut(
                    severity="high",
                    title=f"Allergy Match: {allergy}",
                    detail=f"Your profile lists an allergy to '{allergy}', and a matching term appears on this product.",
                    basis="User declared allergy",
                )
            )

    if pref.lactose_intolerant and any(
        w in haystack for w in ["milk", "lactose", "whey", "casein", "cream", "butter", "cheese", "paneer"]
    ):
        notices.append(
            PersonalizedNoticeOut(
                severity="moderate",
                title="Lactose / Dairy Notice",
                detail="Contains dairy-derived ingredients; check tolerance if you manage lactose intolerance.",
                basis="User preference: Lactose intolerant",
            )
        )

    if pref.gluten_restricted and any(
        w in haystack for w in ["wheat", "gluten", "maida", "barley", "rye", "atta"]
    ):
        notices.append(
            PersonalizedNoticeOut(
                severity="high",
                title="Gluten / Wheat Notice",
                detail="Contains wheat or gluten-bearing grains.",
                basis="User preference: Gluten restriction",
            )
        )

    if pref.is_vegan and any(
        w in haystack for w in ["milk", "whey", "casein", "ghee", "butter", "honey", "gelatin", "egg", "meat", "fish"]
    ):
        notices.append(
            PersonalizedNoticeOut(
                severity="moderate",
                title="Vegan Preference Notice",
                detail="Contains animal-derived ingredients (e.g., dairy, ghee, honey, or gelatin).",
                basis="User preference: Vegan",
            )
        )
    elif pref.is_vegetarian and any(
        w in haystack for w in ["gelatin", "meat", "chicken", "fish", "beef", "pork", "carmine", "ins 120"]
    ):
        notices.append(
            PersonalizedNoticeOut(
                severity="high",
                title="Vegetarian Preference Notice",
                detail="Contains non-vegetarian or animal-slaughter-derived ingredients.",
                basis="User preference: Vegetarian",
            )
        )

    if pref.sugar_reduction and nutrition:
        sugar = nutrition.get("added_sugar_g")
        if sugar is None:
            sugar = nutrition.get("total_sugar_g")
        if sugar is not None and sugar > 10:
            notices.append(
                PersonalizedNoticeOut(
                    severity="moderate",
                    title="Sugar Reduction Goal Alert",
                    detail=f"Contains {sugar:.1f} g sugar per 100 g/ml, which is high for a sugar-reduction goal.",
                    basis="User goal: Sugar reduction",
                )
            )

    if pref.sodium_reduction and nutrition:
        sodium = nutrition.get("sodium_mg")
        if sodium is not None and sodium > 400:
            notices.append(
                PersonalizedNoticeOut(
                    severity="moderate",
                    title="Sodium Reduction Goal Alert",
                    detail=f"Contains {sodium:.0f} mg sodium per 100 g/ml (~{sodium/2000*100:.0f}% of WHO 2000 mg daily limit per 100 g).",
                    basis="User goal: Sodium reduction",
                )
            )

    return notices
