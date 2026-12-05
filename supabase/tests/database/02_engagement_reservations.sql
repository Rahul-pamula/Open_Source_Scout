BEGIN;
DO $$ BEGIN
  IF has_table_privilege('authenticated', 'public.engagement_log', 'DELETE') OR
     has_table_privilege('authenticated', 'public.engagement_log', 'INSERT') OR
     has_function_privilege('authenticated', 'public.reserve_engagement(uuid,text,integer,text,text,integer,integer,integer,integer)', 'EXECUTE') THEN
    RAISE EXCEPTION 'Client can bypass server-owned engagement limits';
  END IF;
END $$;
SET LOCAL ROLE service_role;
DO $$ DECLARE fixture uuid := 'f0000000-0000-4000-8000-000000000010'; BEGIN
  PERFORM public.reserve_engagement(fixture, 'fixture/repo', 1, 'EXPRESS_INTEREST', repeat('a', 64), 1, 1, 0, 2147483647);
  BEGIN
    PERFORM public.reserve_engagement(fixture, 'fixture/repo', 1, 'EXPRESS_INTEREST', repeat('a', 64), 1, 1, 0, 2147483647);
    RAISE EXCEPTION 'Duplicate reservation accepted';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM NOT LIKE 'IDEMPOTENCY_ERROR:%' THEN RAISE; END IF;
  END;
  BEGIN
    PERFORM public.reserve_engagement(fixture, 'fixture/other', 2, 'EXPRESS_INTEREST', repeat('b', 64), 1, 1, 0, 2147483647);
    RAISE EXCEPTION 'Daily limit bypassed';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM NOT LIKE 'AUTONOMOUS_RATE_LIMIT_REACHED:%' THEN RAISE; END IF;
  END;
  -- Another user can reserve an identical issue with a user-scoped key.
  PERFORM public.reserve_engagement('f0000000-0000-4000-8000-000000000011', 'fixture/repo', 1, 'EXPRESS_INTEREST', repeat('c', 64), 1, 1, 0, 2147483647);
END $$;
ROLLBACK;
