-- ============================================================================
-- AaharNetra — Supabase PostgreSQL Schema & Row Level Security (RLS)
-- Compatible with Supabase SQL Editor and Supabase CLI (`supabase db push`)
-- ============================================================================

-- 1. Link application users to Supabase Auth UUIDs cleanly
ALTER TABLE IF EXISTS public.users
  ADD COLUMN IF NOT EXISTS supabase_uid TEXT UNIQUE;

CREATE INDEX IF NOT EXISTS idx_users_supabase_uid ON public.users (supabase_uid);

-- 2. Enable Row Level Security on all private user tables
ALTER TABLE IF EXISTS public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.user_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.nutrition_goals ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.scan_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.daily_intake_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.daily_nutrition_summaries ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.favorites ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.watchlist_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.comparisons ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.shopping_list_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.chat_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.chat_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.ai_feedback ENABLE ROW LEVEL SECURITY;

-- 3. Public catalog / knowledge tables: allow public read, restrict writes to service role
ALTER TABLE IF EXISTS public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.product_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.brands ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.nutrition_facts ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.health_scores ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.ingredients ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.chemicals ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.regulatory_statuses ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.recipes ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.awareness_posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.product_recalls ENABLE ROW LEVEL SECURITY;

-- Helper function resolving current Supabase Auth user to internal integer user_id
CREATE OR REPLACE FUNCTION public.current_app_user_id()
RETURNS INTEGER
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
  SELECT id FROM public.users WHERE supabase_uid = auth.uid()::text LIMIT 1;
$$;

-- 4. Private User Policies (Strict per-user ownership)
DROP POLICY IF EXISTS "users_select_own" ON public.users;
CREATE POLICY "users_select_own" ON public.users
  FOR SELECT USING (supabase_uid = auth.uid()::text);

DROP POLICY IF EXISTS "users_update_own" ON public.users;
CREATE POLICY "users_update_own" ON public.users
  FOR UPDATE USING (supabase_uid = auth.uid()::text);

DROP POLICY IF EXISTS "user_prefs_own" ON public.user_preferences;
CREATE POLICY "user_prefs_own" ON public.user_preferences
  FOR ALL USING (user_id = public.current_app_user_id())
  WITH CHECK (user_id = public.current_app_user_id());

DROP POLICY IF EXISTS "nutrition_goals_own" ON public.nutrition_goals;
CREATE POLICY "nutrition_goals_own" ON public.nutrition_goals
  FOR ALL USING (user_id = public.current_app_user_id())
  WITH CHECK (user_id = public.current_app_user_id());

DROP POLICY IF EXISTS "scan_history_own" ON public.scan_history;
CREATE POLICY "scan_history_own" ON public.scan_history
  FOR ALL USING (user_id = public.current_app_user_id())
  WITH CHECK (user_id = public.current_app_user_id());

DROP POLICY IF EXISTS "daily_intake_own" ON public.daily_intake_logs;
CREATE POLICY "daily_intake_own" ON public.daily_intake_logs
  FOR ALL USING (user_id = public.current_app_user_id())
  WITH CHECK (user_id = public.current_app_user_id());

DROP POLICY IF EXISTS "daily_summary_own" ON public.daily_nutrition_summaries;
CREATE POLICY "daily_summary_own" ON public.daily_nutrition_summaries
  FOR ALL USING (user_id = public.current_app_user_id())
  WITH CHECK (user_id = public.current_app_user_id());

DROP POLICY IF EXISTS "favorites_own" ON public.favorites;
CREATE POLICY "favorites_own" ON public.favorites
  FOR ALL USING (user_id = public.current_app_user_id())
  WITH CHECK (user_id = public.current_app_user_id());

DROP POLICY IF EXISTS "watchlist_own" ON public.watchlist_items;
CREATE POLICY "watchlist_own" ON public.watchlist_items
  FOR ALL USING (user_id = public.current_app_user_id())
  WITH CHECK (user_id = public.current_app_user_id());

DROP POLICY IF EXISTS "comparisons_own" ON public.comparisons;
CREATE POLICY "comparisons_own" ON public.comparisons
  FOR ALL USING (user_id = public.current_app_user_id())
  WITH CHECK (user_id = public.current_app_user_id());

DROP POLICY IF EXISTS "shopping_own" ON public.shopping_list_items;
CREATE POLICY "shopping_own" ON public.shopping_list_items
  FOR ALL USING (user_id = public.current_app_user_id())
  WITH CHECK (user_id = public.current_app_user_id());

DROP POLICY IF EXISTS "chat_sessions_own" ON public.chat_sessions;
CREATE POLICY "chat_sessions_own" ON public.chat_sessions
  FOR ALL USING (user_id = public.current_app_user_id())
  WITH CHECK (user_id = public.current_app_user_id());

DROP POLICY IF EXISTS "chat_messages_own" ON public.chat_messages;
CREATE POLICY "chat_messages_own" ON public.chat_messages
  FOR ALL USING (
    session_id IN (SELECT id FROM public.chat_sessions WHERE user_id = public.current_app_user_id())
  );

DROP POLICY IF EXISTS "notifications_own" ON public.notifications;
CREATE POLICY "notifications_own" ON public.notifications
  FOR ALL USING (user_id = public.current_app_user_id())
  WITH CHECK (user_id = public.current_app_user_id());

-- 5. Public Catalog Read Policies
DROP POLICY IF EXISTS "public_read_products" ON public.products;
CREATE POLICY "public_read_products" ON public.products FOR SELECT USING (true);

DROP POLICY IF EXISTS "public_read_categories" ON public.product_categories;
CREATE POLICY "public_read_categories" ON public.product_categories FOR SELECT USING (true);

DROP POLICY IF EXISTS "public_read_brands" ON public.brands;
CREATE POLICY "public_read_brands" ON public.brands FOR SELECT USING (true);

DROP POLICY IF EXISTS "public_read_nutrition" ON public.nutrition_facts;
CREATE POLICY "public_read_nutrition" ON public.nutrition_facts FOR SELECT USING (true);

DROP POLICY IF EXISTS "public_read_scores" ON public.health_scores;
CREATE POLICY "public_read_scores" ON public.health_scores FOR SELECT USING (true);

DROP POLICY IF EXISTS "public_read_ingredients" ON public.ingredients;
CREATE POLICY "public_read_ingredients" ON public.ingredients FOR SELECT USING (true);

DROP POLICY IF EXISTS "public_read_recipes" ON public.recipes;
CREATE POLICY "public_read_recipes" ON public.recipes FOR SELECT USING (true);

DROP POLICY IF EXISTS "public_read_awareness" ON public.awareness_posts;
CREATE POLICY "public_read_awareness" ON public.awareness_posts FOR SELECT USING (true);

DROP POLICY IF EXISTS "public_read_recalls" ON public.product_recalls;
CREATE POLICY "public_read_recalls" ON public.product_recalls FOR SELECT USING (true);

-- 6. Lock down OTP challenge table completely from PostgREST anon/authenticated roles
ALTER TABLE IF EXISTS public.email_otp_challenges ENABLE ROW LEVEL SECURITY;
