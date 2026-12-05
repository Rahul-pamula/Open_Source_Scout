-- These retired cloud tables have no runtime consumers and are empty in Dev and Prod.
-- Keep populated contribution/workspace archives. Never use CASCADE or delete rows.
DO $$
DECLARE
  retired text;
  populated boolean;
BEGIN
  FOREACH retired IN ARRAY ARRAY['workspace_credentials', 'task_sessions', 'integrations'] LOOP
    IF to_regclass(format('gitpick_archive.%I', retired)) IS NOT NULL THEN
      EXECUTE format('LOCK TABLE gitpick_archive.%I IN ACCESS EXCLUSIVE MODE', retired);
      EXECUTE format('SELECT EXISTS (SELECT 1 FROM gitpick_archive.%I)', retired) INTO populated;
      IF populated THEN
        RAISE EXCEPTION 'Refusing to remove nonempty archive table: %', retired;
      END IF;
      EXECUTE format('DROP TABLE gitpick_archive.%I RESTRICT', retired);
    END IF;
  END LOOP;
END;
$$;
