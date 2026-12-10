-- ============================================================================
-- Calls the score-fetching function every 5 minutes
--
-- Run in: Supabase Dashboard → SQL Editor → New query → paste → Run
-- Deploy the site first: /api/sync-results has to exist for this to do anything.
--
-- The function itself decides whether there is anything to check (from 35
-- minutes after a match's start until it has a result), so most calls do nothing.
-- Safe to re-run: scheduling under the same name replaces the old schedule.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

SELECT cron.schedule(
  'sync-match-results',
  '*/5 * * * *',
  $$ SELECT net.http_get(
       url := 'https://rlcs-predictor.vercel.app/api/sync-results',
       timeout_milliseconds := 25000
     ) $$
);

-- ── Check it: the latest responses should have status_code 200
-- SELECT created, status_code, content, error_msg FROM net._http_response ORDER BY created DESC LIMIT 5;

-- ── Stop it after the event:
-- SELECT cron.unschedule('sync-match-results');
