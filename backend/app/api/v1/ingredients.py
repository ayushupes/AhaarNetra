from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.models import Chemical, Ingredient
from app.services.external_adapters import PUBCHEM_ADAPTER

router = APIRouter(tags=["Ingredients & Chemical Knowledge"])


def _serialize_ingredient(ing: Ingredient) -> dict:
    return {
        "id": ing.id,
        "slug": ing.slug,
        "name": ing.name,
        "name_hi": ing.name_hi,
        "scientific_name": ing.scientific_name,
        "ins_number": ing.ins_number,
        "e_number": ing.e_number,
        "cas_number": ing.cas_number,
        "aliases": ing.aliases_json or [],
        "category": ing.category,
        "purpose": ing.purpose,
        "common_uses": ing.common_uses,
        "simple_explanation": ing.simple_explanation,
        "simple_explanation_hi": ing.simple_explanation_hi,
        "scientific_explanation": ing.scientific_explanation,
        "potential_benefits": ing.potential_benefits,
        "potential_adverse_effects": ing.potential_adverse_effects,
        "exposure_route": ing.exposure_route,
        "dose_dependent_risks": ing.dose_dependent_risks,
        "vulnerable_populations": ing.vulnerable_populations_json or [],
        "evidence_quality": ing.evidence_quality,
        "hazard_level": ing.hazard_level,
        "risk_classification": ing.risk_classification,
        "classification_rationale": ing.classification_rationale,
        "adi_mg_per_kg_bw": ing.adi_mg_per_kg_bw,
        "is_allergen": ing.is_allergen,
        "references": ing.references_json or [],
        "regulatory_statuses": [
            {
                "jurisdiction": rs.jurisdiction,
                "status": rs.status,
                "max_limit_text": rs.max_limit_text,
                "notes": rs.notes,
                "last_verified_at": rs.last_verified_at,
            }
            for rs in ing.regulatory_statuses
        ],
        "last_verified_at": ing.last_verified_at,
    }


@router.get("/ingredients/knowledge")
def search_knowledge_center(
    q: str = Query(default="", max_length=120),
    category: str | None = Query(default=None),
    risk: str | None = Query(default=None),
    db: Session = Depends(get_db),
):
    query = db.query(Ingredient)
    if category:
        query = query.filter(Ingredient.category.ilike(f"%{category}%"))
    if risk:
        query = query.filter(Ingredient.risk_classification.ilike(f"%{risk}%"))
    if q.strip():
        term = f"%{q.strip()}%"
        query = query.filter(
            or_(
                Ingredient.name.ilike(term),
                Ingredient.scientific_name.ilike(term),
                Ingredient.ins_number.ilike(term),
                Ingredient.e_number.ilike(term),
                Ingredient.cas_number.ilike(term),
                Ingredient.category.ilike(term),
                Ingredient.simple_explanation.ilike(term),
            )
        )
    items = query.order_by(Ingredient.name.asc()).all()
    return [_serialize_ingredient(i) for i in items]


@router.get("/ingredients/{id_or_slug}")
def get_ingredient_detail(id_or_slug: str, db: Session = Depends(get_db)):
    ing = None
    if id_or_slug.isdigit():
        ing = db.query(Ingredient).filter(Ingredient.id == int(id_or_slug)).first()
    if not ing:
        ing = db.query(Ingredient).filter(Ingredient.slug == id_or_slug).first()
    if not ing:
        raise HTTPException(status_code=404, detail="Ingredient not found in Netra Knowledge.")
    return _serialize_ingredient(ing)


@router.get("/chemicals/search")
async def search_chemicals(
    q: str = Query(min_length=2, max_length=120),
    include_pubchem: bool = Query(default=False),
    db: Session = Depends(get_db),
):
    term = f"%{q.strip()}%"
    chems = (
        db.query(Chemical)
        .filter(
            or_(
                Chemical.name.ilike(term),
                Chemical.cas_number.ilike(term),
                Chemical.iupac_name.ilike(term),
                Chemical.chemical_class.ilike(term),
            )
        )
        .limit(20)
        .all()
    )
    results = [
        {
            "id": c.id,
            "slug": c.slug,
            "name": c.name,
            "iupac_name": c.iupac_name,
            "cas_number": c.cas_number,
            "pubchem_cid": c.pubchem_cid,
            "molecular_formula": c.molecular_formula,
            "molecular_weight": c.molecular_weight,
            "chemical_class": c.chemical_class,
            "exposure_routes": c.exposure_routes_json,
            "hazard_summary": c.hazard_summary,
            "safety_notes": c.safety_notes,
            "source": "Aahar_Netra Chemical Catalog",
        }
        for c in chems
    ]

    if include_pubchem and not results:
        pub = await PUBCHEM_ADAPTER.lookup_chemical(q)
        if pub:
            results.append(
                {
                    "id": None,
                    "slug": None,
                    "name": q.strip(),
                    "iupac_name": pub.get("iupac_name"),
                    "cas_number": None,
                    "pubchem_cid": pub.get("pubchem_cid"),
                    "molecular_formula": pub.get("molecular_formula"),
                    "molecular_weight": pub.get("molecular_weight"),
                    "chemical_class": "PubChem Lookup",
                    "exposure_routes": [],
                    "hazard_summary": "Refer to PubChem GHS profile.",
                    "safety_notes": "External chemical reference retrieved live from NIH PubChem.",
                    "source": "NIH PubChem",
                    "source_url": pub.get("source_url"),
                }
            )
    return results
