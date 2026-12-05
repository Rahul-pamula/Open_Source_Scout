-- Run after migrations. Every fixture and role change is rolled back.
BEGIN;
DO $$ BEGIN
  IF has_table_privilege('anon', 'public.audit_events', 'SELECT') OR
     has_table_privilege('authenticated', 'public.sync_health', 'SELECT') THEN
    RAISE EXCEPTION 'Operational tables remain publicly readable';
  END IF;
  IF has_function_privilege('anon', 'public.increment_automation_count(uuid,integer)', 'EXECUTE') THEN
    RAISE EXCEPTION 'Anonymous callers can execute the counter RPC';
  END IF;
END $$;

INSERT INTO auth.users (id) VALUES ('f0000000-0000-4000-8000-000000000001'), ('f0000000-0000-4000-8000-000000000002');
INSERT INTO public.users (id) VALUES ('f0000000-0000-4000-8000-000000000001'), ('f0000000-0000-4000-8000-000000000002') ON CONFLICT DO NOTHING;
INSERT INTO public.tasks (id, user_id, external_id, external_url, title, repo_name)
VALUES ('f0000000-0000-4000-8000-000000000003', 'f0000000-0000-4000-8000-000000000001', 'fixture-1', 'https://github.com/gitpick-fixture/test/issues/1', 'RLS fixture', 'gitpick-fixture/test');
INSERT INTO public.reconciliation_events (tracked_issue_id, event_type)
VALUES ('f0000000-0000-4000-8000-000000000003', 'test');

SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims = '{"sub":"f0000000-0000-4000-8000-000000000002","role":"authenticated"}';
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM public.reconciliation_events WHERE tracked_issue_id = 'f0000000-0000-4000-8000-000000000003') THEN
    RAISE EXCEPTION 'Cross-user contribution history is visible';
  END IF;
  BEGIN
    PERFORM public.increment_automation_count('f0000000-0000-4000-8000-000000000001', 1);
    RAISE EXCEPTION 'Cross-user counter mutation was allowed';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END $$;

SET LOCAL request.jwt.claims = '{"sub":"f0000000-0000-4000-8000-000000000001","role":"authenticated"}';
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.reconciliation_events WHERE tracked_issue_id = 'f0000000-0000-4000-8000-000000000003') THEN
    RAISE EXCEPTION 'Owner cannot read contribution history';
  END IF;
  PERFORM public.increment_automation_count('f0000000-0000-4000-8000-000000000001', 1);
END $$;
ROLLBACK;
