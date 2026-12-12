# Aahar_Netra — Development Roadmap

## Phase 0: Audit & Foundation (Completed)
- [x] Inspect existing React/Vite codebase, dependencies, git history, and runtime environment
- [x] Create Git checkpoint (`checkpoint/pre-enhancement`)
- [x] Document `PROJECT_STATUS.md`, `ARCHITECTURE.md`, `ROADMAP.md`

## Phase 1: Backend Core, Database & Authentication (Current)
- [ ] Set up Python 3.13 virtual environment for `backend/` with FastAPI, SQLAlchemy 2.0, Pydantic v2, Alembic, HTTPX, Pytest
- [ ] Implement normalized database models, indexes, constraints, and Alembic initial migration
- [ ] Build JWT auth, RBAC (`user`, `moderator`, `admin`), explicit health consent, data export, and account deletion
- [ ] Seed 13 categories, curated Indian & international products, 65+ ingredients/chemicals, regulatory statuses, recalls, and educational articles

## Phase 2: Product Retrieval, Barcode & OCR Pipeline
- [ ] Implement `SourceAdapter` interfaces (Open Food Facts, Open Beauty Facts, Open Products Facts, USDA, PubChem) with caching & provenance
- [ ] Implement OCR & label extraction endpoint + verification/correction persistence
- [ ] Upgrade `Scan.jsx` (full-screen UX, torch, camera switch, accessibility) and build `ScanLabel.jsx`

## Phase 3: Deterministic Analysis, Scoring & Quantity Engine
- [ ] Implement versioned deterministic `ScoringEngine` (`v1.0.0`) for food & non-food categories
- [ ] Implement `IngredientIntelligence` with 6 evidence-based classifications & regulatory separation
- [ ] Implement `QuantityEngine` (grams, ml, tsp, servings, daily % limits, non-food exposure guidance)

## Phase 4: Alternatives & Product Comparison
- [ ] Implement `RecommendationEngine` with verified alternatives + homemade/minimally processed options
- [ ] Implement `ComparisonService` normalizing 2–4 products per 100g/100ml

## Phase 5: Netra AI, RAG & Multi-Agent Orchestrator
- [ ] Implement 10-agent orchestrator, session working memory, structured JSON validation, prompt-injection fencing
- [ ] Implement RAG retriever over curated scientific references & encyclopedia
- [ ] Implement interchangeable AI provider adapters (`Gemini`, `OpenAI`, `Ollama`, `GroundedOffline`) + streaming SSE `/api/v1/chat`

## Phase 6: Premium Global UI/UX, i18n, PWA & All 23 Pages
- [ ] Build custom SVG Brand Identity (`AaharNetraLogo`), design tokens, Dark/Light themes, EN/HI i18n, WCAG 2.2 AA accessibility
- [ ] Implement Landing, Auth, Onboarding, Dashboard, Scanner, Label OCR, Product Analysis, Encyclopedia, Calculator, Alternatives, Comparison, Netra AI, History, Favorites, Tracker, Awareness, Profile, Settings, About, Privacy, Terms, Admin Dashboard
- [ ] Implement PWA manifest, service worker, offline fallback, SEO metadata, `sitemap.xml`, `robots.txt`

## Phase 7: Verification, CI/CD & Production Readiness
- [ ] Run backend `pytest` unit + integration tests (missing data, unknown concentrations, OCR errors, prompt injection, auth/RBAC, scoring consistency)
- [ ] Run frontend `oxlint`, Vitest component tests, and production `vite build`
- [ ] Configure `Dockerfile`, `docker-compose.yml`, `.github/workflows/ci.yml`, `.env.example`, `DEPLOYMENT.md`
- [ ] Live smoke test local backend + frontend end-to-end and record exact results
