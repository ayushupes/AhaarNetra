# Aahar_Netra — System Architecture

**Tagline:** *The Third Eye for What You Consume.* — **Powered by Trinetra Tandav**

---

## 1. High-Level Architecture

Aahar_Netra follows a **modular monolith** architecture with clear domain boundaries, designed to scale from single-node Docker/cloud deployments to distributed managed services (Vercel/Cloudflare Pages + Render/Railway + Supabase/Neon PostgreSQL + pgvector + Upstash Redis).

```text
+-----------------------------------------------------------------------+
|                       Frontend (React 19 + Vite + PWA)                |
|  - Design System (Obsidian / Forest Green / Emerald / Gold / Ivory)   |
|  - i18n (EN, HI + extensible locales & RTL readiness)                 |
|  - Barcode Scanner (html5-qrcode) + Client OCR (tesseract.js fallback)|
|  - Route-split Pages (23 views) + Mobile Bottom Nav + Desktop Shell   |
+-----------------------------------+-----------------------------------+
                                    | HTTPS / REST + SSE (/api/v1/*)
                                    v
+-----------------------------------------------------------------------+
|                     Backend API (FastAPI + Pydantic v2)               |
|  - Security Middleware: CORS, Rate Limiter, Security Headers, RBAC    |
|  - Domain Modules:                                                    |
|    1. Auth & Privacy (JWT, Consent, DPDP/GDPR Export & Deletion)      |
|    2. Product Retrieval (Local DB -> Cache -> External Adapters)      |
|    3. Deterministic Scoring Engine (v1.0.0, Category-specific)        |
|    4. Ingredient & Chemical Intelligence (Hazard vs Exposure/Dose)    |
|    5. Quantity Guidance Engine (Nutrition %DV & Non-food Exposure)    |
|    6. Alternatives & Normalized Comparison (per 100g/100ml)           |
|    7. Multi-Agent AI Orchestrator & Netra AI (RAG + Providers)        |
|    8. OCR & Label Verification Pipeline (Sanitized Untrusted Input)   |
|    9. User Tracking, Alerts, Recalls & Community Moderation           |
|   10. Admin Governance, Scoring Rules & Audit Logs                    |
+-------------------+-------------------------------+-------------------+
                    |                               |
                    v                               v
+-----------------------------------+   +-------------------------------+
|  Relational & Vector Persistence  |   |   External Knowledge & AI     |
|  - Dev/Test: SQLite               |   |   - Open Food / Beauty /      |
|  - Prod: PostgreSQL + pgvector    |   |     Products Facts            |
|  - Migrations: Alembic            |   |   - USDA FoodData Central     |
|  - Cache: In-memory / Redis       |   |   - PubChem PUG REST          |
+-----------------------------------+   |   - Gemini / OpenAI / Ollama  |
                                        +-------------------------------+
```

---

## 2. Backend Domain Modules (`backend/app/`)

1. **`core/`**: Configuration validation (`config.py`), password hashing + JWT + RBAC + prompt-injection sanitizer + file validation (`security.py`), sliding-window rate limiting (`rate_limit.py`), structured logging.
2. **`models/` & `alembic/`**: Normalized schema covering `users`, `user_preferences`, `product_categories`, `brands`, `products`, `ingredients`, `chemicals`, `scientific_references`, `regulatory_statuses`, `product_ingredients`, `nutrition_facts`, `risk_assessments`, `health_scores`, `scan_history`, `recommendations`, `comparisons`, `favorites`, `watchlist_items`, `shopping_list_items`, `daily_intake_logs`, `chat_sessions`, `chat_messages`, `product_reports`, `product_recalls`, `community_reviews`, `notifications`, `audit_logs`, `scoring_rule_versions`, and `ai_feedback`.
3. **`services/scoring_engine.py`**: Deterministic, version-controlled (`v1.0.0`) scoring algorithms per category. Computes 0–100 score + band + breakdown + data confidence. Returns `insufficient_data` instead of guessing when essential fields are missing.
4. **`services/ingredient_intelligence.py`**: Parses ingredient lists, resolves aliases/INS/E-numbers/CAS numbers, separates inherent hazard from concentration/exposure/intended use, and applies the 6 evidence-based classifications.
5. **`services/quantity_engine.py`**: Computes serving conversions (`g`, `ml`, `tsp`, `serving`), % daily limits (WHO/ICMR-NIN), refuses chemical safe-dose math when concentration is unknown, and switches to intended-use/exposure guidance for non-food products.
6. **`services/external_adapters.py`**: `SourceAdapter` abstraction with `OpenFoodFactsAdapter`, `OpenBeautyFactsAdapter`, `OpenProductsFactsAdapter`, `USDAFoodDataAdapter`, and `PubChemAdapter`, storing provenance and retrieval timestamps.
7. **`services/ai/`**:
   - **10 Specialized Components/Agents**: Product Identification, OCR & Label Extraction, Nutrition Analysis, Ingredient Intelligence, Chemical Risk Assessment, Allergen Detection, Quantity Guidance, Alternative Recommendation, Scientific Evidence Verification, Final Response Synthesis.
   - **Central Orchestrator**: Activates only required agents per query, maintains `AnalysisSessionMemory`, fences untrusted text (`<untrusted_data>`), validates structured Pydantic outputs, tracks tokens/latency/errors, and falls back gracefully.
   - **Interchangeable Providers**: `GeminiProvider`, `OpenAIProvider`, `OllamaProvider`, and `GroundedOfflineProvider` (deterministic local RAG + citation responder when no external LLM key is configured).

---

## 3. Security & Privacy Controls

- API keys strictly server-side; `.env.example` without secrets.
- Explicit user consent required before storing sensitive health/allergy preferences.
- Full JSON data export (`GET /api/v1/auth/export`) and hard account deletion (`DELETE /api/v1/auth/account`).
- Prompt injection mitigation: OCR text, external product descriptions, and user messages are delimited and stripped of control directives before AI synthesis.
- Shared social cards omit all personal health information.
- PWA service worker caches only public app shell and non-sensitive public product responses.

---

## 4. Future Extension Points

- **Mobile Apps (Android/iOS):** REST `/api/v1/*` API + JWT auth ready for React Native / Flutter / Capacitor wrappers.
- **Regional Languages:** Modular locale registry (`src/translations/`) ready for Tamil, Telugu, Bengali, Marathi, Gujarati, Arabic (RTL), Spanish, French, German, Japanese.
- **Sustainability & Meal Recognition:** `ProductCategory` and `Product` schemas support extensible metadata JSON and independent category scorers; AI orchestrator supports plugging in Vision Meal Analysis or Environmental Impact Scorer agents.
