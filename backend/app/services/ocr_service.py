import base64
import io
import re
import shutil
import subprocess
import tempfile
from pathlib import Path
from typing import Any

import httpx
from PIL import Image

from app.core.config import get_settings
from app.core.security import sanitize_untrusted_text

NUTRIENT_PATTERNS = {
    "energy_kcal": re.compile(r"(?:energy|calories)\s*[:\-]?\s*(\d+(?:\.\d+)?)\s*(?:kcal)?", re.IGNORECASE),
    "protein_g": re.compile(r"protein\s*[:\-]?\s*(\d+(?:\.\d+)?)\s*g?", re.IGNORECASE),
    "carbohydrates_g": re.compile(r"carbohydrate[s]?\s*[:\-]?\s*(\d+(?:\.\d+)?)\s*g?", re.IGNORECASE),
    "total_sugar_g": re.compile(r"(?:total\s+)?sugar[s]?\s*[:\-]?\s*(\d+(?:\.\d+)?)\s*g?", re.IGNORECASE),
    "added_sugar_g": re.compile(r"added\s+sugar[s]?\s*[:\-]?\s*(\d+(?:\.\d+)?)\s*g?", re.IGNORECASE),
    "fiber_g": re.compile(r"(?:dietary\s+)?fib(?:er|re)\s*[:\-]?\s*(\d+(?:\.\d+)?)\s*g?", re.IGNORECASE),
    "total_fat_g": re.compile(r"(?:total\s+)?fat\s*[:\-]?\s*(\d+(?:\.\d+)?)\s*g?", re.IGNORECASE),
    "saturated_fat_g": re.compile(r"saturated\s+fat[s]?\s*[:\-]?\s*(\d+(?:\.\d+)?)\s*g?", re.IGNORECASE),
    "trans_fat_g": re.compile(r"trans\s+fat[s]?\s*[:\-]?\s*(\d+(?:\.\d+)?)\s*g?", re.IGNORECASE),
    "sodium_mg": re.compile(r"sodium\s*[:\-]?\s*(\d+(?:\.\d+)?)\s*(?:mg)?", re.IGNORECASE),
}

INGREDIENTS_BLOCK_RE = re.compile(
    r"ingredients?\s*[:\-]\s*(.+?)(?:\n\s*(?:nutrition|allergen|contains|best before|net|mfg)|$)",
    re.IGNORECASE | re.DOTALL,
)


def parse_label_text(raw_text: str) -> dict[str, Any]:
    """Deterministically parse untrusted OCR label text into verifiable fields."""
    safe_text = sanitize_untrusted_text(raw_text, max_len=6000)
    ing_match = INGREDIENTS_BLOCK_RE.search(raw_text or "")
    ingredients_extracted = (
        sanitize_untrusted_text(ing_match.group(1), max_len=3000) if ing_match else None
    )

    nutrition: dict[str, float | None] = {}
    for field, pat in NUTRIENT_PATTERNS.items():
        m = pat.search(raw_text or "")
        if m:
            try:
                nutrition[field] = float(m.group(1))
            except ValueError:
                nutrition[field] = None

    return {
        "sanitized_text": safe_text,
        "ingredients_raw": ingredients_extracted,
        "nutrition": nutrition,
        "requires_user_verification": True,
    }


async def extract_label_from_image(
    image_bytes: bytes,
    mime_type: str,
    supplied_ocr_text: str | None = None,
) -> dict[str, Any]:
    """
    Multi-tier OCR extraction:
    1. If Tesseract CLI is installed, run Tesseract locally.
    2. Else if Gemini/OpenAI API key is configured, run vision label extraction.
    3. Combine with client-side OCR text (e.g., browser Tesseract.js) if supplied.
    Always returns structured fields requiring user verification before persistence.
    """
    settings = get_settings()
    extracted_text = supplied_ocr_text or ""
    engine_used = "client_ocr" if supplied_ocr_text else "manual_verification_required"

    # Validate image decodes cleanly
    try:
        img = Image.open(io.BytesIO(image_bytes))
        img.verify()
    except Exception:
        return {
            "ocr_success": False,
            "engine_used": "invalid_image",
            "error": "Could not decode image file.",
            "requires_user_verification": True,
        }

    # Tier 1: Local Tesseract binary if present
    tesseract_bin = shutil.which("tesseract")
    if not extracted_text and tesseract_bin:
        try:
            with tempfile.NamedTemporaryFile(suffix=".png", delete=False) as tmp:
                tmp_path = Path(tmp.name)
                Image.open(io.BytesIO(image_bytes)).convert("RGB").save(tmp_path)
            proc = subprocess.run(
                [tesseract_bin, str(tmp_path), "stdout", "--psm", "6"],
                capture_output=True,
                text=True,
                timeout=15,
            )
            tmp_path.unlink(missing_ok=True)
            if proc.returncode == 0 and proc.stdout.strip():
                extracted_text = proc.stdout.strip()
                engine_used = "tesseract_local"
        except Exception:
            pass

    # Tier 2: Gemini Vision API if configured and still no text
    if not extracted_text and settings.gemini_api_key:
        try:
            b64 = base64.b64encode(image_bytes).decode("ascii")
            url = (
                f"https://generativelanguage.googleapis.com/v1beta/models/"
                f"{settings.gemini_model}:generateContent"
            )
            payload = {
                "contents": [
                    {
                        "parts": [
                            {
                                "text": (
                                    "Transcribe ONLY the visible Ingredients list and Nutrition Facts "
                                    "from this product label faithfully. Do not guess missing numbers."
                                )
                            },
                            {"inline_data": {"mime_type": mime_type, "data": b64}},
                        ]
                    }
                ]
            }
            async with httpx.AsyncClient(timeout=settings.ai_timeout_seconds) as client:
                resp = await client.post(
                    url,
                    params={"key": settings.gemini_api_key},
                    json=payload,
                )
                if resp.status_code == 200:
                    candidates = resp.json().get("candidates", [])
                    if candidates:
                        parts = candidates[0].get("content", {}).get("parts", [])
                        extracted_text = " ".join(p.get("text", "") for p in parts).strip()
                        engine_used = "gemini_vision"
        except Exception:
            pass

    parsed = parse_label_text(extracted_text) if extracted_text else {
        "sanitized_text": "",
        "ingredients_raw": None,
        "nutrition": {},
        "requires_user_verification": True,
    }

    return {
        "ocr_success": bool(extracted_text),
        "engine_used": engine_used,
        "extracted_text": parsed["sanitized_text"],
        "ingredients_raw": parsed["ingredients_raw"],
        "nutrition": parsed["nutrition"],
        "requires_user_verification": True,
        "message": (
            "Review and verify extracted ingredients and nutrition values before saving."
            if extracted_text
            else "No server OCR engine or Vision API key available; client-side OCR or manual label entry is ready below."
        ),
    }
