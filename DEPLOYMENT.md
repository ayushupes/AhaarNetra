# Aahar_Netra — \$0.00 / 100% Free-Forever Deployment Guide

You do **not** need to spend any money or enter a credit card to run or deploy Aahar_Netra publicly.

---

## 1. Zero-Cost Architecture Stack (\$0/month)

| Layer | Recommended 100% Free Option | Cost | Credit Card Required? |
|---|---|---|---|
| **Frontend Hosting** | **Cloudflare Pages** (unlimited bandwidth) or **Vercel Hobby** | \$0 | No |
| **Backend API** | **Render Free Web Service** (`render.yaml` included) or **Hugging Face Spaces (Docker, 16 GB RAM)** | \$0 | No |
| **PostgreSQL DB** | **Neon Free Tier** (0.5 GB) or **Supabase Free Tier** (500 MB + `pgvector`) | \$0 | No |
| **AI / Netra AI** | **Built-in Grounded RAG (`offline` mode)** OR **Google AI Studio Gemini Free Tier** OR **Groq Free Tier** OR **Local Ollama** | \$0 | No |
| **Label OCR** | **Browser `tesseract.js`** (client-side) + local server parser | \$0 | No |
| **Product Data** | **Open Food Facts, Open Beauty Facts, Open Products Facts, NIH PubChem** | \$0 | No |
| **Domain + SSL** | Free `.pages.dev` / `.vercel.app` / `.onrender.com` HTTPS subdomains | \$0 | No |
| **CI/CD** | **GitHub Actions** (unlimited minutes for public repos) | \$0 | No |

---

## 2. Step-by-Step \$0 Public Deployment

### Step A — Free Database (Neon or Supabase)
1. Create a free project at **Neon** (`neon.tech`) or **Supabase** (`supabase.com`) — no credit card required.
2. Copy the PostgreSQL connection string (`postgresql+psycopg://...`).

### Step B — Free Backend (Render via `render.yaml`)
1. Push your repository to GitHub.
2. On **Render** (`render.com`), choose **New → Blueprint** and select your repo (`render.yaml` is already configured on `plan: free`).
3. Paste `DATABASE_URL` from Neon/Supabase.
4. *(Optional Free AI)* Paste a free-tier `GEMINI_API_KEY` (from `aistudio.google.com`) or `GROQ_API_KEY` (from `console.groq.com`). If omitted, Netra AI automatically uses the **$0 built-in Grounded RAG engine** (`grounded_rag_deterministic`) with zero API costs!
5. Note your free HTTPS backend URL, e.g. `https://aahar-netra-api.onrender.com`.

### Step C — Free Frontend (Cloudflare Pages or Vercel)
1. Connect the same GitHub repo to **Cloudflare Pages** or **Vercel**.
   - Build command: `npm run build`
   - Output directory: `dist`
   - Environment variable: `VITE_API_BASE_URL=https://aahar-netra-api.onrender.com/api/v1`
2. Both `public/_redirects` (Cloudflare Pages) and `vercel.json` (Vercel) are already included for SPA routing.
3. Update `ALLOWED_ORIGINS` on Render to match your live `.pages.dev` or `.vercel.app` URL.

*(Tip: Render's free tier sleeps after 15 minutes of inactivity and wakes in ~30s on the next request. If you prefer zero cold-starts for free, deploy the `backend/Dockerfile` to a free **Hugging Face Docker Space** on port 7860.)*

---

## 3. Running 100% Locally for Free

```powershell
# Terminal 1 — Backend
cd backend
.\.venv\Scripts\python.exe -m alembic upgrade head
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000

# Terminal 2 — Frontend
npm run dev
```

Open `http://localhost:5173`. Everything (barcode scanner, OCR, scoring, encyclopedia, Netra AI, tracker, admin console) works locally at **\$0.00**.

---

## 4. Rollback Instructions

1. **Frontend:** Re-promote the previous deployment in Cloudflare Pages / Vercel dashboard.
2. **Backend:** Re-deploy the previous commit in Render dashboard; if reversing a DB migration, run `alembic downgrade -1` after backing up.
