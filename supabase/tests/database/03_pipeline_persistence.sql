BEGIN;
INSERT INTO auth.users (id) VALUES ('f0000000-0000-4000-8000-000000000020');
INSERT INTO public.tasks (id, user_id, external_id, external_url, title)
VALUES ('f0000000-0000-4000-8000-000000000021', 'f0000000-0000-4000-8000-000000000020', '1', 'https://github.com/fixture/repo/issues/1', 'Pipeline fixture');
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims = '{"sub":"f0000000-0000-4000-8000-000000000020","role":"authenticated"}';
DO $$ DECLARE result jsonb; BEGIN
  PERFORM public.set_pipeline_state('f0000000-0000-4000-8000-000000000021', 'ENGAGED');
  result := public.set_pipeline_state('f0000000-0000-4000-8000-000000000021', 'ASSIGNED');
  IF result->'contribution_checklist'->>'maintainer_assigned' IS DISTINCT FROM 'true' THEN
    RAISE EXCEPTION 'Assignment did not persist';
  END IF;
  UPDATE public.tasks SET contribution_checklist = contribution_checklist || '{"under_review":true}'::jsonb
  WHERE id = 'f0000000-0000-4000-8000-000000000021';
  PERFORM public.set_pipeline_state('f0000000-0000-4000-8000-000000000021', 'COMPLETED');
  PERFORM public.set_pipeline_state('f0000000-0000-4000-8000-000000000021', 'ASSIGNED');
  PERFORM public.set_pipeline_state('f0000000-0000-4000-8000-000000000021', 'REJECTED');
  result := public.set_pipeline_state('f0000000-0000-4000-8000-000000000021', 'ENGAGED');
  IF result->>'state' <> 'ACTIVE' OR result->'contribution_checklist'->>'under_review' <> 'false' THEN
    RAISE EXCEPTION 'Drop and restore did not persist';
  END IF;
END $$;
SET LOCAL request.jwt.claims = '{"sub":"f0000000-0000-4000-8000-000000000099","role":"authenticated"}';
DO $$ BEGIN
  BEGIN
    PERFORM public.set_pipeline_state('f0000000-0000-4000-8000-000000000021', 'REJECTED');
    RAISE EXCEPTION 'Cross-user transition accepted';
  EXCEPTION WHEN no_data_found THEN NULL;
  END;
END $$;
ROLLBACK;
