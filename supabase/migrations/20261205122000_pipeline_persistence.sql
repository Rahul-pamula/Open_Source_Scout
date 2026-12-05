ALTER TABLE public.tasks ADD COLUMN IF NOT EXISTS contribution_checklist jsonb NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE public.tasks ADD COLUMN IF NOT EXISTS interview_notes_url text NOT NULL DEFAULT '';
ALTER TABLE public.tasks ADD COLUMN IF NOT EXISTS needs_attention boolean NOT NULL DEFAULT false;
ALTER TABLE public.tracked_issues ADD COLUMN IF NOT EXISTS interview_notes_url text NOT NULL DEFAULT '';

-- Relax the state transition guard for execution model to allow backward reversions
CREATE OR REPLACE FUNCTION validate_state_transition()
RETURNS trigger AS $$
BEGIN
  IF OLD.state = NEW.state THEN
    RETURN NEW;
  END IF;

  -- Define valid transitions for the new execution model, including reversions
  IF OLD.state = 'QUEUED' AND NEW.state NOT IN ('ACTIVE', 'CANCELLED') THEN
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

-- The state and assignment marker are committed together. Caller RLS remains in force.
CREATE OR REPLACE FUNCTION public.set_pipeline_state(p_id uuid, p_state text)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE target public.execution_state; result jsonb;
BEGIN
  target := CASE p_state
    WHEN 'ASSIGNED' THEN 'ACTIVE' WHEN 'ENGAGED' THEN 'ACTIVE'
    WHEN 'DISCOVERED' THEN 'QUEUED' WHEN 'EVALUATED' THEN 'QUEUED' WHEN 'DRAFTED' THEN 'QUEUED'
    WHEN 'REJECTED' THEN 'CANCELLED' ELSE p_state END::public.execution_state;
  UPDATE public.tasks t SET state = target,
    contribution_checklist = CASE
      WHEN p_state = 'ASSIGNED' THEN COALESCE(t.contribution_checklist, '{}'::jsonb) || '{"maintainer_assigned":true}'::jsonb
      WHEN p_state = 'ENGAGED' THEN COALESCE(t.contribution_checklist, '{}'::jsonb) || '{"maintainer_assigned":false,"under_review":false}'::jsonb
      ELSE t.contribution_checklist END
  WHERE t.id = p_id AND t.user_id = (SELECT auth.uid()) RETURNING to_jsonb(t) INTO result;
  IF result IS NOT NULL THEN RETURN result; END IF;
  UPDATE public.tracked_issues t SET state = target,
    contribution_checklist = CASE
      WHEN p_state = 'ASSIGNED' THEN COALESCE(t.contribution_checklist, '{}'::jsonb) || '{"maintainer_assigned":true}'::jsonb
      WHEN p_state = 'ENGAGED' THEN COALESCE(t.contribution_checklist, '{}'::jsonb) || '{"maintainer_assigned":false,"under_review":false}'::jsonb
      ELSE t.contribution_checklist END
  WHERE t.id = p_id AND t.user_id = (SELECT auth.uid()) RETURNING to_jsonb(t) INTO result;
  IF result IS NULL THEN RAISE EXCEPTION 'Task not found' USING ERRCODE = 'P0002'; END IF;
  RETURN result;
END;
$$;
REVOKE ALL ON FUNCTION public.set_pipeline_state(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_pipeline_state(uuid, text) TO authenticated;
