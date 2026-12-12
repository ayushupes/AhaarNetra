# Aahar_Netra — The Third Eye for What You Consume

**Tagline:** *Scan. Understand. Choose Wisely.*  
**Developer:** Ayush Bajpai  
**Brand Collaboration:** Trinetra Tandav ([Instagram @trinetra_tandav](https://www.instagram.com/trinetra_tandav/))

Aahar_Netra is a full-stack, evidence-based consumer product intelligence platform covering packaged foods, beverages, snacks, dairy, cooking oils, chocolates, supplements, cosmetics, skincare, haircare, personal hygiene, and household cleaning products.

---

## Core Capabilities

- **Multi-Source Barcode & OCR Scanning:** Live camera barcode scanning (`EAN-13`, `EAN-8`, `UPC-A`, `UPC-E`, `CODE-128`, `QR`), photo upload, manual search, and back-of-pack label OCR (`tesseract.js` + FastAPI OCR verification pipeline).
- **Deterministic Aahar Health Score (`v1.0.0`):** Category-specific 0–100 scoring across nutritional quality, ingredient evidence, processing level, and regulatory transparency — paired with explicit data confidence and withholding scores when essential data is missing.
- **Ingredient & Chemical Intelligence:** Separates inherent hazard from concentration, exposure route, and dose; compares FSSAI, US FDA, EU EFSA, WHO/JECFA, IARC, and PubChem data without fearmongering.
- **Smart Quantity Calculator & Intake Tracker:** Converts grams, milliliters, teaspoons, and servings into daily % limits (WHO / ICMR-NIN) for foods and provides intended-use exposure guidance for non-food products.
- **Alternatives & Normalized Comparison:** Recommends cleaner Indian, international, and homemade/minimally processed options, and compares 2–4 products normalized per 100 g / 100 ml.
- **Netra AI Assistant:** Modular 10-agent orchestrator + RAG over verified references, supporting English, Hindi, and Hinglish, with interchangeable Gemini, OpenAI, Ollama, and deterministic offline RAG adapters.
- **Privacy, Accessibility & PWA:** Guest-first scanning, explicit consent for sensitive allergies/health preferences, JSON data export & account deletion, WCAG 2.2 AA semantics, Light/Dark themes, and offline PWA caching for public products.

---

## Quick Start (Local Development)

### 1. Backend (FastAPI + SQLAlchemy + Alembic)
```powershell
cd backend
.\.venv\Scripts\python.exe -m alembic upgrade head
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000
```
OpenAPI / Swagger UI: `http://127.0.0.1:8000/docs`

### 2. Frontend (React 19 + Vite + Tailwind + PWA)
```powershell
npm install
npm run dev
```
Open `http://localhost:5173`.

### 3. Automated Tests
```powershell
# Backend tests
cd backend
.\.venv\Scripts\pytest.exe -v

# Frontend lint, component tests, and production build
npm run lint
npm test
npm run build
```

See [ARCHITECTURE.md](ARCHITECTURE.md), [ROADMAP.md](ROADMAP.md), [PROJECT_STATUS.md](PROJECT_STATUS.md), and [DEPLOYMENT.md](DEPLOYMENT.md) for full details.
