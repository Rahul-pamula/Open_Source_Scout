-- Rate-limit evidence is server owned; clients may only read their own records.
DROP POLICY IF EXISTS "Users can manage their own engagement logs" ON public.engagement_log;
CREATE POLICY "Users can read their own engagement logs" ON public.engagement_log
  FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.engagement_log FROM anon, authenticated;

CREATE OR REPLACE FUNCTION public.reserve_engagement(
  p_user_id uuid, p_repo text, p_number int, p_intent text, p_key text,
  p_user_limit int DEFAULT 5, p_repo_limit int DEFAULT 2,
  p_cooldown_minutes int DEFAULT 30, p_system_limit int DEFAULT 50
) RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE cutoff timestamptz := now() - interval '24 hours';
BEGIN
  IF p_user_id IS NULL OR p_number < 1 OR length(p_key) <> 64 OR
     p_user_limit < 1 OR p_repo_limit < 1 OR p_system_limit < 1 OR p_cooldown_minutes < 0 THEN
    RAISE EXCEPTION 'Invalid engagement reservation';
  END IF;
  -- Serialize the short count+insert transaction, never a network request.
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('gitpick_engagement_reservation'));
  IF EXISTS (SELECT 1 FROM public.engagement_log WHERE idempotency_key = p_key) THEN
    RAISE EXCEPTION 'IDEMPOTENCY_ERROR: This comment has already been submitted or is awaiting confirmation.';
  END IF;
  IF (SELECT count(*) FROM public.engagement_log WHERE created_at >= cutoff) >= p_system_limit OR
     (SELECT count(*) FROM public.engagement_log WHERE user_id = p_user_id AND created_at >= cutoff) >= p_user_limit OR
     (SELECT count(*) FROM public.engagement_log WHERE user_id = p_user_id AND repo_name = lower(p_repo) AND created_at >= cutoff) >= p_repo_limit OR
     EXISTS (SELECT 1 FROM public.engagement_log WHERE user_id = p_user_id AND repo_name = lower(p_repo) AND created_at > now() - make_interval(mins => p_cooldown_minutes)) THEN
    RAISE EXCEPTION 'AUTONOMOUS_RATE_LIMIT_REACHED: Please wait before posting another comment.';
  END IF;
  INSERT INTO public.engagement_log (user_id, repo_name, issue_number, intent, idempotency_key)
  VALUES (p_user_id, lower(p_repo), p_number, p_intent, p_key);
  RETURN p_key;
END;
$$;
REVOKE ALL ON FUNCTION public.reserve_engagement(uuid, text, int, text, text, int, int, int, int) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reserve_engagement(uuid, text, int, text, text, int, int, int, int) TO service_role;
