BEGIN;
INSERT INTO auth.users(id) VALUES('f0000000-0000-4000-8000-000000000040');
INSERT INTO public.tasks(id,user_id,external_id,external_url,title) VALUES
('f0000000-0000-4000-8000-000000000041','f0000000-0000-4000-8000-000000000040','1','https://github.com/fixture/one/issues/1','First repo'),
('f0000000-0000-4000-8000-000000000042','f0000000-0000-4000-8000-000000000040','1','https://github.com/fixture/two/issues/1','Second repo');
DO $$ BEGIN
 IF has_schema_privilege('authenticated','gitpick_archive','USAGE') OR has_table_privilege('authenticated','public.ai_usage','SELECT') OR has_function_privilege('authenticated','public.confirm_engagement(uuid,uuid,text,text)','EXECUTE') THEN RAISE EXCEPTION 'Private API permission leak'; END IF;
 IF (SELECT relkind FROM pg_class WHERE oid='public.tracked_issues'::regclass)<>'v' THEN RAISE EXCEPTION 'Legacy pipeline is not a view'; END IF;
END $$;
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims='{"sub":"f0000000-0000-4000-8000-000000000040","role":"authenticated"}';
DO $$ DECLARE result jsonb; BEGIN
 PERFORM public.set_pipeline_state('f0000000-0000-4000-8000-000000000041','ASSIGNED');
 result:=public.set_pipeline_state('f0000000-0000-4000-8000-000000000041','REVIEW');
 IF result->'contribution_checklist'->>'under_review' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'Review was not atomic'; END IF;
 result:=public.set_pipeline_state('f0000000-0000-4000-8000-000000000041','ASSIGNED');
 IF result->'contribution_checklist'->>'under_review' IS DISTINCT FROM 'false' THEN RAISE EXCEPTION 'Assignment retained stale review'; END IF;
 PERFORM public.set_pipeline_state('f0000000-0000-4000-8000-000000000041','REJECTED');
 result:=public.set_pipeline_state('f0000000-0000-4000-8000-000000000041','DISCOVERED');
 IF result->>'state'<>'QUEUED' THEN RAISE EXCEPTION 'Restore did not save privately'; END IF;
END $$;
SET LOCAL request.jwt.claims='{"sub":"f0000000-0000-4000-8000-000000000099","role":"authenticated"}';
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM public.tracked_issues WHERE id='f0000000-0000-4000-8000-000000000041') THEN RAISE EXCEPTION 'Compatibility view bypassed ownership'; END IF;
END $$;
RESET ROLE;
SET LOCAL ROLE service_role;
DO $$ DECLARE fixture uuid:='f0000000-0000-4000-8000-000000000040'; BEGIN
 PERFORM public.reserve_ai_usage(fixture,2,3,3);
 BEGIN
  PERFORM public.reserve_ai_usage(fixture,2,3,3);
  RAISE EXCEPTION 'AI quota bypassed';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE 'AI_QUOTA_REACHED:%' THEN RAISE; END IF; END;
 PERFORM public.reserve_engagement(fixture,'fixture/one',1,'REQUEST_ASSIGNMENT',repeat('d',64),100,100,0,2147483647);
 BEGIN
  PERFORM public.reserve_engagement(fixture,'fixture/one',1,'REQUEST_ASSIGNMENT',repeat('e',64),100,100,0,2147483647);
  RAISE EXCEPTION 'Changing draft bypassed pending reservation';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE 'IDEMPOTENCY_ERROR:%' THEN RAISE; END IF; END;
 PERFORM public.confirm_engagement(fixture,'f0000000-0000-4000-8000-000000000041',repeat('d',64),'12345');
 IF NOT EXISTS(SELECT 1 FROM public.tasks WHERE id='f0000000-0000-4000-8000-000000000041' AND comment_status='confirmed' AND state='ACTIVE') THEN RAISE EXCEPTION 'Confirmation was not persisted'; END IF;
END $$;
ROLLBACK;
