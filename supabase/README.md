# Supabase Backend & RLS Setup Guide (Free-First)

AaharNetra runs cleanly with zero paid dependencies using either:
- **Direct Supabase PostgreSQL + Supabase Auth Email OTP** (Free tier: 50,000 MAUs, 500 MB DB), OR
- **FastAPI PostgreSQL (Neon / local SQLite) + Built-in HMAC-SHA256 Email OTP**.

## 1. Free-Tier vs Optional Paid Services Breakdown

| Capability | Current Zero-Cost Default | Optional Paid / Upgrade Path |
|---|---|---|
| **Database & Row Level Security** | Supabase Free Tier (or Neon Free Tier) + SQLAlchemy/Alembic | Supabase Pro / Neon Scale |
| **Email OTP Authentication** | Supabase Auth (`VITE_SUPABASE_URL` + `VITE_SUPABASE_ANON_KEY`) or built-in FastAPI OTP via Gmail/Brevo SMTP | Resend / Postmark / SendGrid custom domain |
| **Speech-to-Text (Voice Mode)** | Browser Web Speech API (`BrowserSpeechToTextProvider` in `src/services/voiceProviders.js`) | Whisper API / Deepgram Nova via `registerVoiceProviders()` |
| **Text-to-Speech (Voice Mode)** | Browser `speechSynthesis` (`BrowserTextToSpeechProvider` in `src/services/voiceProviders.js`) | ElevenLabs / Cartesia / Google Cloud TTS via `registerVoiceProviders()` |
| **AI Agent Reasoning** | Local `GroundedOfflineProvider` / Free Gemini & Groq tiers | OpenAI GPT-4o / Vertex AI |

## 2. Applying the Supabase Schema & Row Level Security

1. Create a free project at https://supabase.com.
2. Open **SQL Editor** in your Supabase dashboard and run `supabase/migrations/001_ahaar_netra_schema_rls.sql`.
   - Or run Alembic migrations against your Supabase Postgres connection string from `AhaarNetra/backend`:
     ```powershell
     .\.venv\Scripts\alembic.exe upgrade head
     ```
   - And then execute the RLS section of `supabase/migrations/001_ahaar_netra_schema_rls.sql` in Supabase SQL Editor.
3. Verify RLS:
   - Private user tables (`users`, `user_preferences`, `nutrition_goals`, `scan_history`, `daily_intake_logs`, `daily_nutrition_summaries`, `favorites`, `watchlist_items`, `comparisons`, `shopping_list_items`, `chat_sessions`, `chat_messages`, `notifications`, `ai_feedback`, `email_otp_challenges`) enforce `current_app_user_id()` isolation.
   - Public catalog tables (`products`, `ingredients`, `chemicals`, `recipes`, `alternatives`, etc.) allow read-only `SELECT` and restrict writes to authenticated service/admin paths.

## 3. Environment Variables

Never expose `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_JWT_SECRET`, or SMTP passwords in `VITE_*` frontend variables.

- **Frontend (`Vercel` / `.env`):**
  - `VITE_API_URL` (e.g., `https://your-backend.onrender.com/api/v1`)
  - `VITE_SUPABASE_URL` (optional; enables direct Supabase Email OTP)
  - `VITE_SUPABASE_ANON_KEY` (optional; public anon key only)
- **Backend (`Render` / `.env`):**
  - `DATABASE_URL` (Supabase Postgres connection string or Neon/SQLite)
  - `SECRET_KEY` (JWT signing secret for FastAPI session tokens)
  - `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_JWT_SECRET`
  - `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM_EMAIL` (optional for built-in FastAPI OTP emails)
