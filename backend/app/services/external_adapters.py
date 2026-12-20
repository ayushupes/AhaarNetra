import re
from abc import ABC, abstractmethod
from datetime import datetime, timedelta, timezone
from typing import Any

import httpx
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.security import sanitize_untrusted_text
from app.models import Brand, NutritionFact, Product, ProductCategory


def _slugify(val: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", val.lower()).strip("-")[:140]


def _infer_category_slug(tags: list[str], source: str) -> str:
    joined = " ".join(tags).lower()
    if source == "Open Beauty Facts":
        if any(w in joined for w in ["shampoo", "hair", "conditioner"]):
            return "haircare"
        if any(w in joined for w in ["skin", "sunscreen", "lotion", "serum", "cream", "moistur"]):
            return "skincare"
        if any(w in joined for w in ["soap", "toothpaste", "deodorant", "wash"]):
            return "personal-hygiene"
        return "cosmetics"
    if source == "Open Products Facts":
        if any(w in joined for w in ["clean", "detergent", "bleach", "disinfect"]):
            return "household-cleaning"
        return "other-consumer-products"

    if any(w in joined for w in ["beverage", "soda", "cola", "juice", "drink", "tea", "coffee"]):
        return "beverages"
    if any(w in joined for w in ["chip", "snack", "biscuit", "cracker", "namkeen"]):
        return "snacks"
    if any(w in joined for w in ["milk", "cheese", "yogurt", "curd", "dairy", "butter", "paneer"]):
        return "dairy-products"
    if any(w in joined for w in ["oil", "ghee"]):
        return "cooking-oils"
    if any(w in joined for w in ["chocolate", "cocoa", "spread", "candy"]):
        return "chocolates"
    if any(w in joined for w in ["supplement", "protein", "vitamin"]):
        return "supplements"
    return "packaged-foods"


class SourceAdapter(ABC):
    name: str
    license_name: str

    @abstractmethod
    async def fetch_by_barcode(self, barcode: str) -> dict[str, Any] | None:
        raise NotImplementedError


class OpenFactsAdapter(SourceAdapter):
    def __init__(self, name: str, base_url: str) -> None:
        self.name = name
        self.base_url = base_url.rstrip("/")
        self.license_name = "Open Database License (ODbL)"

    async def fetch_by_barcode(self, barcode: str) -> dict[str, Any] | None:
        settings = get_settings()
        url = f"{self.base_url}/api/v2/product/{barcode}.json"
        headers = {"User-Agent": settings.user_agent}
        try:
            async with httpx.AsyncClient(timeout=settings.external_api_timeout_seconds) as client:
                resp = await client.get(url, headers=headers)
                if resp.status_code != 200:
                    return None
                data = resp.json()
                if data.get("status") != 1 or not data.get("product"):
                    return None
                p = data["product"]
                nutr = p.get("nutriments") or {}
                sodium_mg = None
                if nutr.get("sodium_100g") is not None:
                    sodium_mg = round(float(nutr["sodium_100g"]) * 1000.0, 2)
                elif nutr.get("salt_100g") is not None:
                    sodium_mg = round(float(nutr["salt_100g"]) * 400.0, 2)

                ingredients_raw = sanitize_untrusted_text(
                    p.get("ingredients_text_en") or p.get("ingredients_text") or ""
                )
                allergens = [
                    a.replace("en:", "").replace("-", " ").title()
                    for a in (p.get("allergens_tags") or [])
                ]
                additives = [
                    a.replace("en:", "").upper()
                    for a in (p.get("additives_tags") or [])
                ]
                cats = p.get("categories_tags") or []
                cat_slug = _infer_category_slug(cats, self.name)
                basis = "per_100ml" if cat_slug == "beverages" else "per_100g"

                def _f(key: str) -> float | None:
                    v = nutr.get(key)
                    try:
                        return float(v) if v is not None else None
                    except (TypeError, ValueError):
                        return None

                has_nutrition = any(
                    _f(k) is not None
                    for k in ["energy-kcal_100g", "sugars_100g", "fat_100g", "proteins_100g"]
                )
                nutrition_dict = (
                    {
                        "basis": basis,
                        "energy_kcal": _f("energy-kcal_100g"),
                        "protein_g": _f("proteins_100g"),
                        "carbohydrates_g": _f("carbohydrates_100g"),
                        "total_sugar_g": _f("sugars_100g"),
                        "added_sugar_g": _f("added-sugars_100g"),
                        "fiber_g": _f("fiber_100g"),
                        "total_fat_g": _f("fat_100g"),
                        "saturated_fat_g": _f("saturated-fat_100g"),
                        "trans_fat_g": _f("trans-fat_100g"),
                        "sodium_mg": sodium_mg,
                        "salt_g": _f("salt_100g"),
                        "source_name": self.name,
                    }
                    if has_nutrition
                    else None
                )

                return {
                    "barcode": barcode,
                    "name": sanitize_untrusted_text(
                        p.get("product_name") or p.get("product_name_en") or f"Product {barcode}", 240
                    ),
                    "brand_name": sanitize_untrusted_text((p.get("brands") or "").split(",")[0], 140) or "Brand unverified on Open Food Facts",
                    "category_slug": cat_slug,
                    "country_market": sanitize_untrusted_text(p.get("countries") or "International", 60),
                    "image_url": p.get("image_front_url") or p.get("image_url"),
                    "ingredients_raw": ingredients_raw or None,
                    "allergens": allergens,
                    "additives_tags": additives,
                    "nova_group": p.get("nova_group"),
                    "serving_size_label": sanitize_untrusted_text(p.get("serving_size") or "", 60) or None,
                    "source_name": self.name,
                    "source_url": f"{self.base_url}/product/{barcode}",
                    "source_license": self.license_name,
                    "nutrition": nutrition_dict,
                }
        except (httpx.HTTPError, ValueError):
            return None


class PubChemAdapter:
    """Official NIH PubChem PUG REST adapter for chemical properties."""

    async def lookup_chemical(self, query: str) -> dict[str, Any] | None:
        settings = get_settings()
        if not settings.feature_pubchem_adapter or not query:
            return None
        safe_q = re.sub(r"[^A-Za-z0-9\-\s]", "", query).strip()
        if not safe_q:
            return None
        url = (
            f"https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/name/"
            f"{safe_q}/property/IUPACName,MolecularFormula,MolecularWeight/JSON"
        )
        try:
            async with httpx.AsyncClient(timeout=settings.external_api_timeout_seconds) as client:
                resp = await client.get(url, headers={"User-Agent": settings.user_agent})
                if resp.status_code != 200:
                    return None
                props = resp.json().get("PropertyTable", {}).get("Properties", [])
                if not props:
                    return None
                first = props[0]
                return {
                    "pubchem_cid": first.get("CID"),
                    "iupac_name": first.get("IUPACName"),
                    "molecular_formula": first.get("MolecularFormula"),
                    "molecular_weight": str(first.get("MolecularWeight")) if first.get("MolecularWeight") else None,
                    "source_url": f"https://pubchem.ncbi.nlm.nih.gov/compound/{first.get('CID')}",
                }
        except (httpx.HTTPError, ValueError):
            return None


class USDAFoodDataAdapter:
    """Optional USDA FoodData Central adapter when USDA_API_KEY is configured."""

    async def search(self, query: str) -> list[dict[str, Any]]:
        settings = get_settings()
        if not settings.feature_usda_adapter or not settings.usda_api_key:
            return []
        url = "https://api.nal.usda.gov/fdc/v1/foods/search"
        try:
            async with httpx.AsyncClient(timeout=settings.external_api_timeout_seconds) as client:
                resp = await client.get(
                    url,
                    params={"api_key": settings.usda_api_key, "query": query, "pageSize": 5},
                )
                if resp.status_code != 200:
                    return []
                foods = resp.json().get("foods", [])
                return [
                    {
                        "fdc_id": f.get("fdcId"),
                        "description": f.get("description"),
                        "brand_owner": f.get("brandOwner"),
                        "ingredients": f.get("ingredients"),
                        "source_url": f"https://fdc.nal.usda.gov/fdc-app.html#/food-details/{f.get('fdcId')}/nutrients",
                    }
                    for f in foods
                ]
        except (httpx.HTTPError, ValueError):
            return []


OPEN_FOOD_FACTS = OpenFactsAdapter("Open Food Facts", "https://world.openfoodfacts.org")
OPEN_BEAUTY_FACTS = OpenFactsAdapter("Open Beauty Facts", "https://world.openbeautyfacts.org")
OPEN_PRODUCTS_FACTS = OpenFactsAdapter("Open Products Facts", "https://world.openproductsfacts.org")
PUBCHEM_ADAPTER = PubChemAdapter()
USDA_ADAPTER = USDAFoodDataAdapter()


async def retrieve_or_fetch_product(db: Session, barcode: str, jurisdiction: str = "FSSAI") -> Product | None:
    """
    Product Retrieval Workflow:
    1. Check local database.
    2. Check cached external freshness.
    3. Query Open Food Facts -> Open Beauty Facts -> Open Products Facts.
    4. Persist retrieved provenance without fabricating missing fields.
    """
    settings = get_settings()
    existing = db.query(Product).filter(Product.barcode == barcode).first()
    if existing:
        if existing.is_verified or not existing.cached_at:
            return existing
        cached_at = existing.cached_at
        if cached_at.tzinfo is None:
            cached_at = cached_at.replace(tzinfo=timezone.utc)
        if datetime.now(timezone.utc) - cached_at < timedelta(hours=settings.product_cache_ttl_hours):
            return existing

    fetched = None
    for adapter in (OPEN_FOOD_FACTS, OPEN_BEAUTY_FACTS, OPEN_PRODUCTS_FACTS):
        fetched = await adapter.fetch_by_barcode(barcode)
        if fetched:
            break

    if not fetched:
        return existing

    cat = db.query(ProductCategory).filter_by(slug=fetched["category_slug"]).first()
    if not cat:
        cat = db.query(ProductCategory).filter_by(slug="packaged-foods").first()

    brand_name = fetched.get("brand_name") or "Unknown Brand"
    brand_slug = _slugify(brand_name) or "unknown-brand"
    brand = db.query(Brand).filter_by(slug=brand_slug).first()
    if not brand:
        brand = Brand(slug=brand_slug, name=brand_name, country="International")
        db.add(brand)
        db.flush()

    now = datetime.now(timezone.utc)
    if existing:
        existing.name = fetched["name"]
        existing.brand_id = brand.id
        existing.image_url = fetched.get("image_url") or existing.image_url
        existing.ingredients_raw = fetched.get("ingredients_raw") or existing.ingredients_raw
        existing.allergens_json = fetched.get("allergens", [])
        existing.additives_tags_json = fetched.get("additives_tags", [])
        existing.nova_group = fetched.get("nova_group")
        existing.source_name = fetched["source_name"]
        existing.source_url = fetched["source_url"]
        existing.source_license = fetched["source_license"]
        existing.cached_at = now
        existing.last_verified_at = now
        product = existing
    else:
        slug = _slugify(f"{fetched['name']}-{barcode}")
        product = Product(
            barcode=barcode,
            slug=slug,
            name=fetched["name"],
            brand_id=brand.id,
            category_id=cat.id,
            country_market=fetched.get("country_market", "International"),
            jurisdiction=jurisdiction,
            serving_size_label=fetched.get("serving_size_label"),
            image_url=fetched.get("image_url"),
            ingredients_raw=fetched.get("ingredients_raw"),
            allergens_json=fetched.get("allergens", []),
            additives_tags_json=fetched.get("additives_tags", []),
            nova_group=fetched.get("nova_group"),
            processing_level="Ultra-processed" if fetched.get("nova_group") == 4 else None,
            source_name=fetched["source_name"],
            source_url=fetched["source_url"],
            source_license=fetched["source_license"],
            data_confidence="medium" if fetched.get("ingredients_raw") and fetched.get("nutrition") else "low",
            is_verified=False,
            cached_at=now,
            last_verified_at=now,
        )
        db.add(product)
        db.flush()

    if fetched.get("nutrition"):
        nutri_data = fetched["nutrition"]
        if product.nutrition:
            for k, v in nutri_data.items():
                setattr(product.nutrition, k, v)
            product.nutrition.last_verified_at = now
        else:
            db.add(NutritionFact(product_id=product.id, last_verified_at=now, **nutri_data))

    db.commit()
    db.refresh(product)
    return product
