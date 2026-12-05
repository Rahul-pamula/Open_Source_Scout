-- Consolidate the browser pipeline without deleting historical records.
CREATE SCHEMA IF NOT EXISTS gitpick_archive;
REVOKE ALL ON SCHEMA gitpick_archive FROM PUBLIC, anon, authenticated;
ALTER TABLE public.tasks ADD COLUMN IF NOT EXISTS comment_status text NOT NULL DEFAULT 'saved' CHECK (comment_status IN ('saved','pending','uncertain','confirmed'));
ALTER TABLE public.tasks ADD COLUMN IF NOT EXISTS claimed_via text;
-- A GitHub issue number is only unique within its repository.
ALTER TABLE public.tasks DROP CONSTRAINT IF EXISTS tasks_user_id_platform_external_id_key;
CREATE UNIQUE INDEX IF NOT EXISTS tasks_user_platform_url ON public.tasks (user_id, platform, external_url);

INSERT INTO public.tasks (id,user_id,platform,external_id,external_url,title,repo_name,state,match_score,created_at,updated_at,needs_attention,contribution_checklist,interview_notes_url,claimed_via)
SELECT i.id,i.user_id,'github',i.github_issue_url,i.github_issue_url,i.title,i.repo_name,i.state,i.match_score,i.created_at,i.updated_at,COALESCE(i.needs_attention,false),COALESCE(i.contribution_checklist,'{}'::jsonb),COALESCE(i.interview_notes_url,''),i.claimed_via
FROM public.tracked_issues i
WHERE NOT EXISTS (SELECT 1 FROM public.tasks t WHERE t.user_id=i.user_id AND t.platform='github' AND t.external_url=i.github_issue_url);

-- Retain extra legacy metadata for records already present in tasks.
UPDATE public.tasks t SET contribution_checklist = COALESCE(i.contribution_checklist,'{}'::jsonb) || t.contribution_checklist,
 interview_notes_url = COALESCE(NULLIF(t.interview_notes_url,''),i.interview_notes_url,''),
 claimed_via = COALESCE(t.claimed_via,i.claimed_via)
FROM public.tracked_issues i WHERE t.user_id=i.user_id AND t.external_url=i.github_issue_url;

ALTER TABLE public.reconciliation_events DROP CONSTRAINT reconciliation_events_tracked_issue_id_fkey;
ALTER TABLE public.contribution_milestones DROP CONSTRAINT contribution_milestones_tracked_issue_id_fkey;
UPDATE public.reconciliation_events e SET tracked_issue_id=t.id FROM public.tracked_issues i, public.tasks t
WHERE e.tracked_issue_id=i.id AND t.user_id=i.user_id AND t.external_url=i.github_issue_url;
UPDATE public.contribution_milestones e SET tracked_issue_id=t.id FROM public.tracked_issues i, public.tasks t
WHERE e.tracked_issue_id=i.id AND t.user_id=i.user_id AND t.external_url=i.github_issue_url;
ALTER TABLE public.reconciliation_events ADD CONSTRAINT reconciliation_events_task_id_fkey FOREIGN KEY (tracked_issue_id) REFERENCES public.tasks(id) ON DELETE CASCADE;
ALTER TABLE public.contribution_milestones ADD CONSTRAINT contribution_milestones_task_id_fkey FOREIGN KEY (tracked_issue_id) REFERENCES public.tasks(id) ON DELETE CASCADE;
DROP POLICY "Owners can read reconciliation events" ON public.reconciliation_events;
DROP POLICY "Owners can read contribution milestones" ON public.contribution_milestones;
CREATE POLICY "Owners can read reconciliation events" ON public.reconciliation_events FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM public.tasks t WHERE t.id=tracked_issue_id AND t.user_id=(SELECT auth.uid())));
CREATE POLICY "Owners can read contribution milestones" ON public.contribution_milestones FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM public.tasks t WHERE t.id=tracked_issue_id AND t.user_id=(SELECT auth.uid())));

-- Keep the old rows for recovery, outside PostgREST's public schema.
ALTER TABLE public.tracked_issues SET SCHEMA gitpick_archive;
ALTER TABLE public.workspace_credentials SET SCHEMA gitpick_archive;
ALTER TABLE public.workspace_links SET SCHEMA gitpick_archive;
ALTER TABLE public.workspaces SET SCHEMA gitpick_archive;
REVOKE ALL ON ALL TABLES IN SCHEMA gitpick_archive FROM PUBLIC, anon, authenticated;
-- Read compatibility for already-open browser tabs during a rolling deployment.
CREATE VIEW public.tracked_issues WITH (security_invoker=true) AS
SELECT id,user_id,external_url AS github_issue_url,title,repo_name,state,match_score,created_at,updated_at,needs_attention,contribution_checklist,claimed_via,interview_notes_url FROM public.tasks;
REVOKE ALL ON public.tracked_issues FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.tracked_issues TO authenticated;

CREATE OR REPLACE FUNCTION public.set_pipeline_state(p_id uuid, p_state text)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE target public.execution_state; result jsonb;
BEGIN
  IF p_state NOT IN ('ASSIGNED','REVIEW','ENGAGED','DISCOVERED','EVALUATED','DRAFTED','REJECTED','COMPLETED') THEN
    RAISE EXCEPTION 'Invalid pipeline state' USING ERRCODE='22023';
  END IF;
  target := CASE WHEN p_state IN ('ASSIGNED','REVIEW','ENGAGED') THEN 'ACTIVE'
    WHEN p_state IN ('DISCOVERED','EVALUATED','DRAFTED') THEN 'QUEUED'
    WHEN p_state='REJECTED' THEN 'CANCELLED' ELSE 'COMPLETED' END::public.execution_state;
  UPDATE public.tasks t SET state=target, updated_at=now(),
    contribution_checklist=t.contribution_checklist || jsonb_build_object('state_source','user') || CASE
      WHEN p_state='REVIEW' THEN '{"maintainer_assigned":true,"under_review":true}'::jsonb
      WHEN p_state='ASSIGNED' THEN '{"maintainer_assigned":true,"under_review":false}'::jsonb
      WHEN p_state IN ('ENGAGED','DISCOVERED','EVALUATED','DRAFTED') THEN '{"maintainer_assigned":false,"under_review":false}'::jsonb
      ELSE '{}'::jsonb END
  WHERE t.id=p_id AND t.user_id=(SELECT auth.uid()) RETURNING to_jsonb(t) INTO result;
  IF result IS NULL THEN RAISE EXCEPTION 'Task not found' USING ERRCODE='P0002'; END IF;
  RETURN result;
END;
$$;

-- Keep unresolved writes locked even if someone changes the draft text.
CREATE OR REPLACE FUNCTION public.reserve_engagement(
 p_user_id uuid,p_repo text,p_number int,p_intent text,p_key text,
 p_user_limit int DEFAULT 5,p_repo_limit int DEFAULT 2,p_cooldown_minutes int DEFAULT 30,p_system_limit int DEFAULT 50
) RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE cutoff timestamptz:=now()-interval '24 hours';
BEGIN
 IF p_user_id IS NULL OR p_number<1 OR length(p_key)<>64 OR p_user_limit<1 OR p_repo_limit<1 OR p_system_limit<1 OR p_cooldown_minutes<0 THEN RAISE EXCEPTION 'Invalid engagement reservation'; END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('gitpick_engagement_reservation'));
 IF EXISTS (SELECT 1 FROM public.engagement_log WHERE idempotency_key=p_key OR (user_id=p_user_id AND repo_name=lower(p_repo) AND issue_number=p_number AND (github_comment_id IS NULL OR intent IN ('REQUEST_ASSIGNMENT','EXPRESS_INTEREST') AND p_intent IN ('REQUEST_ASSIGNMENT','EXPRESS_INTEREST')))) THEN
  RAISE EXCEPTION 'IDEMPOTENCY_ERROR: A request exists for this issue. Use Check GitHub to confirm it; another comment was not posted.';
 END IF;
 IF (SELECT count(*) FROM public.engagement_log WHERE created_at>=cutoff)>=p_system_limit OR
 (SELECT count(*) FROM public.engagement_log WHERE user_id=p_user_id AND created_at>=cutoff)>=p_user_limit OR
 (SELECT count(*) FROM public.engagement_log WHERE user_id=p_user_id AND repo_name=lower(p_repo) AND created_at>=cutoff)>=p_repo_limit OR
 EXISTS (SELECT 1 FROM public.engagement_log WHERE user_id=p_user_id AND repo_name=lower(p_repo) AND created_at>now()-make_interval(mins=>p_cooldown_minutes)) THEN RAISE EXCEPTION 'AUTONOMOUS_RATE_LIMIT_REACHED: Please wait before posting another comment.'; END IF;
 INSERT INTO public.engagement_log(user_id,repo_name,issue_number,intent,idempotency_key) VALUES(p_user_id,lower(p_repo),p_number,p_intent,p_key);
 RETURN p_key;
END;
$$;

CREATE OR REPLACE FUNCTION public.confirm_engagement(p_user uuid,p_task uuid,p_key text,p_comment text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 UPDATE public.engagement_log SET github_comment_id=p_comment WHERE user_id=p_user AND idempotency_key=p_key;
 IF NOT FOUND THEN RAISE EXCEPTION 'Reservation not found'; END IF;
 UPDATE public.tasks SET comment_status='confirmed', state=CASE WHEN state='QUEUED' THEN 'ACTIVE'::public.execution_state ELSE state END, updated_at=now()
 WHERE id=p_task AND user_id=p_user;
 IF NOT FOUND THEN RAISE EXCEPTION 'Task not found'; END IF;
END;
$$;
REVOKE ALL ON FUNCTION public.confirm_engagement(uuid,uuid,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.confirm_engagement(uuid,uuid,text,text) TO service_role;

UPDATE public.tasks SET external_url=lower(external_url) WHERE platform='github';

CREATE OR REPLACE FUNCTION validate_state_transition()
RETURNS trigger AS $$
BEGIN
  IF OLD.state = NEW.state THEN
    RETURN NEW;
  END IF;

  -- Define valid transitions for the new execution model, including reversions
  IF OLD.state = 'QUEUED' AND NEW.state NOT IN ('ACTIVE', 'CANCELLED', 'COMPLETED') THEN
    RAISE EXCEPTION 'Invalid transition from QUEUED to %', NEW.state;
  ELSIF OLD.state = 'ACTIVE' AND NEW.state NOT IN ('PAUSED', 'CANCEL_REQUESTED', 'CANCELLED', 'BLOCKED', 'FAILED', 'COMPLETED', 'SUBMITTED', 'QUEUED') THEN
    RAISE EXCEPTION 'Invalid transition from ACTIVE to %', NEW.state;
  ELSIF OLD.state = 'PAUSED' AND NEW.state NOT IN ('ACTIVE', 'CANCEL_REQUESTED', 'QUEUED') THEN
    RAISE EXCEPTION 'Invalid transition from PAUSED to %', NEW.state;
  ELSIF OLD.state = 'CANCEL_REQUESTED' AND NEW.state NOT IN ('STOPPING', 'CANCELLED', 'ACTIVE') THEN
    RAISE EXCEPTION 'Invalid transition from CANCEL_REQUESTED to %', NEW.state;
  ELSIF OLD.state = 'STOPPING' AND NEW.state NOT IN ('CANCELLED', 'FAILED') THEN
    RAISE EXCEPTION 'Invalid transition from STOPPING to %', NEW.state;
  ELSIF OLD.state = 'BLOCKED' AND NEW.state NOT IN ('ACTIVE', 'CANCEL_REQUESTED', 'FAILED', 'QUEUED') THEN
    RAISE EXCEPTION 'Invalid transition from BLOCKED to %', NEW.state;
  ELSIF OLD.state = 'CANCELLED' AND NEW.state NOT IN ('QUEUED', 'ACTIVE') THEN
    RAISE EXCEPTION 'Invalid transition from CANCELLED to %', NEW.state;
  ELSIF OLD.state = 'FAILED' AND NEW.state NOT IN ('QUEUED', 'ACTIVE') THEN
    RAISE EXCEPTION 'Invalid transition from FAILED to %', NEW.state;
  ELSIF OLD.state = 'COMPLETED' AND NEW.state NOT IN ('ACTIVE') THEN
    RAISE EXCEPTION 'Invalid transition from COMPLETED to %', NEW.state;
  ELSIF OLD.state = 'SUBMITTED' AND NEW.state NOT IN ('ACTIVE') THEN
    RAISE EXCEPTION 'Invalid transition from SUBMITTED to %', NEW.state;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = '';


-- These cloud integrations/sessions have no consumers; the local MCP stores sessions locally.
ALTER TABLE public.task_sessions SET SCHEMA gitpick_archive;
ALTER TABLE public.integrations SET SCHEMA gitpick_archive;
REVOKE ALL ON ALL TABLES IN SCHEMA gitpick_archive FROM PUBLIC,anon,authenticated;

CREATE TABLE public.ai_usage (
 user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
 day_start timestamptz NOT NULL DEFAULT now(), day_count int NOT NULL DEFAULT 0,
 minute_start timestamptz NOT NULL DEFAULT now(), minute_count int NOT NULL DEFAULT 0
);
ALTER TABLE public.ai_usage ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.ai_usage FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION public.reserve_ai_usage(p_user uuid,p_cost int,p_daily int DEFAULT 30,p_minute int DEFAULT 5)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE usage public.ai_usage;
BEGIN
 IF p_user IS NULL OR p_cost<1 OR p_cost>5 OR p_daily<1 OR p_minute<1 THEN RAISE EXCEPTION 'Invalid AI reservation'; END IF;
 INSERT INTO public.ai_usage(user_id) VALUES(p_user) ON CONFLICT DO NOTHING;
 SELECT * INTO usage FROM public.ai_usage WHERE user_id=p_user FOR UPDATE;
 IF usage.day_start<now()-interval '24 hours' THEN usage.day_start:=now(); usage.day_count:=0; END IF;
 IF usage.minute_start<now()-interval '1 minute' THEN usage.minute_start:=now(); usage.minute_count:=0; END IF;
 IF usage.day_count+p_cost>p_daily OR usage.minute_count+p_cost>p_minute THEN RAISE EXCEPTION 'AI_QUOTA_REACHED: AI quota reached. Please try later; issue browsing still works.'; END IF;
 UPDATE public.ai_usage SET day_start=usage.day_start,day_count=usage.day_count+p_cost,minute_start=usage.minute_start,minute_count=usage.minute_count+p_cost WHERE user_id=p_user;
END;
$$;
REVOKE ALL ON FUNCTION public.reserve_ai_usage(uuid,int,int,int) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.reserve_ai_usage(uuid,int,int,int) TO service_role;

UPDATE public.tasks t SET comment_status=CASE
 WHEN EXISTS(SELECT 1 FROM public.engagement_log e WHERE e.user_id=t.user_id AND lower(t.external_url)='https://github.com/'||e.repo_name||'/issues/'||e.issue_number::text AND e.github_comment_id IS NOT NULL) THEN 'confirmed'
 WHEN EXISTS(SELECT 1 FROM public.engagement_log e WHERE e.user_id=t.user_id AND lower(t.external_url)='https://github.com/'||e.repo_name||'/issues/'||e.issue_number::text) THEN 'uncertain'
 ELSE 'saved' END;

-- Recovery uses updated_at as an optimistic-concurrency guard on every mutation.
CREATE TRIGGER update_tasks_modtime BEFORE UPDATE ON public.tasks
FOR EACH ROW EXECUTE FUNCTION public.update_modified_column();
