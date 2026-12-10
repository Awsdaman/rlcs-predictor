-- ============================================================================
-- Turns on live updates for every table the app listens to
--
-- Run in: Supabase Dashboard → SQL Editor → New query → paste → Run
-- Deploy the addOnce fix in App.jsx first: without it, a bonus the admin adds
-- counts twice on their own screen until they refresh.
--
-- Safe to re-run: tables that are already on are skipped.
-- ============================================================================

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['players','predictions','results','bonus_points','bracket_teams','groups','app_settings'] LOOP
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
       WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = t
    ) THEN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', t);
    END IF;
  END LOOP;
END $$;

-- ── Verify: should list all seven tables
SELECT tablename FROM pg_publication_tables WHERE pubname = 'supabase_realtime' ORDER BY tablename;
