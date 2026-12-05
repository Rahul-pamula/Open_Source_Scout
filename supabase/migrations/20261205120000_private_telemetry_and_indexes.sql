-- Internal operational data has no tenant owner and must only be read by the service role.
DROP POLICY IF EXISTS "Anyone can read audit events" ON public.audit_events;
DROP POLICY IF EXISTS "Anyone can read sync health" ON public.sync_health;
REVOKE ALL ON public.audit_events, public.sync_health FROM anon, authenticated;

-- Contribution history inherits ownership from its tracked issue.
DROP POLICY IF EXISTS "Anyone can read reconciliation events" ON public.reconciliation_events;
DROP POLICY IF EXISTS "Anyone can read contribution milestones" ON public.contribution_milestones;
CREATE POLICY "Owners can read reconciliation events" ON public.reconciliation_events
  FOR SELECT TO authenticated USING (
    EXISTS (SELECT 1 FROM public.tracked_issues i WHERE i.id = tracked_issue_id AND i.user_id = (SELECT auth.uid()))
  );
CREATE POLICY "Owners can read contribution milestones" ON public.contribution_milestones
  FOR SELECT TO authenticated USING (
    EXISTS (SELECT 1 FROM public.tracked_issues i WHERE i.id = tracked_issue_id AND i.user_id = (SELECT auth.uid()))
  );

CREATE INDEX IF NOT EXISTS idx_tasks_user_updated ON public.tasks (user_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_tracked_issues_user_updated ON public.tracked_issues (user_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_engagement_log_user_repo_created ON public.engagement_log (user_id, repo_name, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_engagement_log_created ON public.engagement_log (created_at DESC);

-- Caller identity must match the counter being incremented. Existing service workers remain supported.
CREATE OR REPLACE FUNCTION public.increment_automation_count(user_id uuid, increment_by int DEFAULT 1)
RETURNS int LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE new_count int;
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role' AND auth.uid() IS DISTINCT FROM user_id THEN
    RAISE EXCEPTION 'Not authorized' USING ERRCODE = '42501';
  END IF;
  -- Zero is used by the worker to read/reset today's counter without incrementing it.
  IF increment_by IS NULL OR increment_by < 0 OR increment_by > 25 THEN
    RAISE EXCEPTION 'Invalid increment' USING ERRCODE = '22023';
  END IF;
  UPDATE public.users u SET
    automation_count_today = CASE WHEN u.last_automation_date = CURRENT_DATE THEN COALESCE(u.automation_count_today, 0) ELSE 0 END + increment_by,
    last_automation_date = CURRENT_DATE
  WHERE u.id = user_id RETURNING automation_count_today INTO new_count;
  IF NOT FOUND THEN RAISE EXCEPTION 'Profile not found' USING ERRCODE = 'P0002'; END IF;
  RETURN new_count;
END;
$$;
REVOKE ALL ON FUNCTION public.increment_automation_count(uuid, int) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.increment_automation_count(uuid, int) TO authenticated, service_role;
