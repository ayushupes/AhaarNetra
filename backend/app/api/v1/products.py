import re
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, Request, UploadFile
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.rate_limit import enforce_rate_limit
from app.core.security import (
    get_optional_user,
    sanitize_untrusted_text,
    validate_barcode_format,
    validate_image_upload,
)
from app.db.session import get_db
from app.models import Brand, NutritionFact, Product, ProductCategory, ScanHistory, User
from app.schemas.product import (
    CompareRequest,
    ProductAnalysisResponse,
    ProductAnalyzeRequest,
    ProductOut,
)
from app.services.comparison_service import compare_products
from app.services.external_adapters import retrieve_or_fetch_product
from app.services.ocr_service import extract_label_from_image
from app.services.product_presenter import build_product_analysis, serialize_product

router = APIRouter(prefix="/products", tags=["Products & Scanning"])


@router.get("/categories")
def list_categories(db: Session = Depends(get_db)):
    cats = db.query(ProductCategory).order_by(ProductCategory.id.asc()).all()
    return [
        {
            "id": c.id,
            "slug": c.slug,
            "name": c.name,
            "name_hi": c.name_hi,
            "group_type": c.group_type,
            "is_consumable": c.is_consumable,
            "description": c.description,
        }
        for c in cats
    ]


@router.get("/barcode/{barcode}", response_model=ProductAnalysisResponse)
async def get_product_by_barcode(
    barcode: str,
    request: Request,
    jurisdiction: str = Query(default="FSSAI"),
    scan_method: str = Query(default="manual"),
    db: Session = Depends(get_db),
    current_user: User | None = Depends(get_optional_user),
):
    enforce_rate_limit(request, bucket="barcode_lookup", limit=90)
    clean_code = validate_barcode_format(barcode)

    product = await retrieve_or_fetch_product(db, clean_code, jurisdiction=jurisdiction)
    if not product:
        raise HTTPException(
            status_code=404,
            detail={
                "code": "PRODUCT_NOT_FOUND",
                "barcode": clean_code,
                "message": "Product not found in local or external verified databases. Use AI Label Scanner to photograph ingredients and nutrition.",
            },
        )

    if current_user:
        db.add(
            ScanHistory(
                user_id=current_user.id,
                product_id=product.id,
                scan_method=scan_method,
                barcode_scanned=clean_code,
            )
        )
        db.commit()

    return build_product_analysis(db, product, jurisdiction=jurisdiction, user=current_user)


@router.get("/search", response_model=list[ProductOut])
def search_products(
    q: str = Query(default="", max_length=120),
    category: str | None = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=50),
    db: Session = Depends(get_db),
):
    query = db.query(Product).outerjoin(Brand).join(ProductCategory)
    if category:
        query = query.filter(ProductCategory.slug == category)
    if q.strip():
        term = f"%{q.strip()}%"
        query = query.filter(
            or_(
                Product.name.ilike(term),
                Product.barcode.ilike(term),
                Brand.name.ilike(term),
                Product.ingredients_raw.ilike(term),
            )
        )
    items = (
        query.order_by(Product.is_verified.desc(), Product.id.asc())
        .offset((page - 1) * page_size)
        .limit(page_size)
        .all()
    )
    return [serialize_product(p) for p in items]


@router.get("/{product_id}", response_model=ProductAnalysisResponse)
def get_product_by_id(
    product_id: int,
    jurisdiction: str = Query(default="FSSAI"),
    db: Session = Depends(get_db),
    current_user: User | None = Depends(get_optional_user),
):
    product = db.query(Product).filter(Product.id == product_id).first()
    if not product:
        raise HTTPException(status_code=404, detail="Product not found.")
    return build_product_analysis(db, product, jurisdiction=jurisdiction, user=current_user)


@router.post("/analyze", response_model=ProductAnalysisResponse)
def analyze_or_save_product(
    payload: ProductAnalyzeRequest,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User | None = Depends(get_optional_user),
):
    enforce_rate_limit(request, bucket="product_analyze", limit=40)
    cat = db.query(ProductCategory).filter_by(slug=payload.category_slug).first()
    if not cat:
        cat = db.query(ProductCategory).filter_by(slug="packaged-foods").first()

    clean_barcode = validate_barcode_format(payload.barcode) if payload.barcode else None
    safe_name = sanitize_untrusted_text(payload.name or f"Label Scan {clean_barcode or ''}", 240)
    safe_brand = sanitize_untrusted_text(payload.brand or "User Verified Brand", 140)
    safe_ing = sanitize_untrusted_text(payload.ingredients_raw or "", 5000)

    brand_slug = re.sub(r"[^a-z0-9]+", "-", safe_brand.lower()).strip("-") or "user-brand"
    brand = db.query(Brand).filter_by(slug=brand_slug).first()
    if not brand and payload.save_to_db:
        brand = Brand(slug=brand_slug, name=safe_brand, country=payload.country_market)
        db.add(brand)
        db.flush()

    now = datetime.now(timezone.utc)
    if payload.save_to_db:
        existing = db.query(Product).filter(Product.barcode == clean_barcode).first() if clean_barcode else None
        if existing:
            existing.name = safe_name
            existing.ingredients_raw = safe_ing or existing.ingredients_raw
            existing.serving_size_g = payload.serving_size_g or existing.serving_size_g
            existing.source_name = payload.source_name
            existing.last_verified_at = now
            product = existing
        else:
            slug = re.sub(r"[^a-z0-9]+", "-", f"{safe_name}-{int(now.timestamp())}".lower()).strip("-")
            product = Product(
                barcode=clean_barcode,
                slug=slug,
                name=safe_name,
                brand_id=brand.id if brand else None,
                category_id=cat.id,
                country_market=payload.country_market,
                jurisdiction=payload.jurisdiction,
                serving_size_g=payload.serving_size_g,
                ingredients_raw=safe_ing or None,
                source_name=payload.source_name,
                data_confidence="medium" if (safe_ing and payload.nutrition) else "low",
                is_verified=False,
                last_verified_at=now,
                created_by_user_id=current_user.id if current_user else None,
            )
            db.add(product)
            db.flush()

        if payload.nutrition:
            nutri_data = payload.nutrition.model_dump(exclude={"last_verified_at"})
            if product.nutrition:
                for k, v in nutri_data.items():
                    setattr(product.nutrition, k, v)
                product.nutrition.last_verified_at = now
            else:
                db.add(NutritionFact(product_id=product.id, last_verified_at=now, **nutri_data))
        db.commit()
        db.refresh(product)
        return build_product_analysis(db, product, jurisdiction=payload.jurisdiction, user=current_user)

    # Ephemeral analysis (unsaved preview)
    temp_brand = Brand(slug=brand_slug, name=safe_brand)
    temp_product = Product(
        id=0,
        barcode=clean_barcode,
        slug="ephemeral-preview",
        name=safe_name,
        brand=temp_brand,
        category=cat,
        country_market=payload.country_market,
        jurisdiction=payload.jurisdiction,
        serving_size_g=payload.serving_size_g,
        ingredients_raw=safe_ing or None,
        source_name=payload.source_name,
        data_confidence="medium" if (safe_ing and payload.nutrition) else "low",
        is_verified=False,
        last_verified_at=now,
    )
    if payload.nutrition:
        temp_product.nutrition = NutritionFact(
            product_id=0,
            last_verified_at=now,
            **payload.nutrition.model_dump(exclude={"last_verified_at"}),
        )
    return build_product_analysis(db, temp_product, jurisdiction=payload.jurisdiction, user=current_user)


@router.post("/scan-label")
async def scan_product_label(
    request: Request,
    file: UploadFile = File(...),
    supplied_ocr_text: str | None = Form(default=None),
):
    settings = get_settings()
    if not settings.feature_ocr:
        raise HTTPException(status_code=503, detail="OCR feature is currently disabled.")
    enforce_rate_limit(request, bucket="scan_label", limit=25)

    content = await file.read()
    mime = validate_image_upload(content, file.content_type, settings.max_upload_bytes)
    result = await extract_label_from_image(content, mime, supplied_ocr_text=supplied_ocr_text)
    return result


@router.post("/compare")
async def compare_products_endpoint(
    payload: CompareRequest,
    db: Session = Depends(get_db),
):
    resolved: list[Product] = []
    for item in payload.barcodes_or_ids:
        item = item.strip()
        prod = None
        if item.isdigit() and len(item) < 7:
            prod = db.query(Product).filter(Product.id == int(item)).first()
        if not prod:
            prod = await retrieve_or_fetch_product(db, item, jurisdiction=payload.jurisdiction)
        if prod and all(p.id != prod.id for p in resolved):
            resolved.append(prod)

    if len(resolved) < 2:
        raise HTTPException(
            status_code=404,
            detail="Could not resolve at least two valid products to compare.",
        )
    return compare_products(db, resolved, jurisdiction=payload.jurisdiction)
