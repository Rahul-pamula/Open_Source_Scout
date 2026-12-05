BEGIN;
DO $$ BEGIN
  IF to_regclass('gitpick_archive.workspace_credentials') IS NOT NULL OR
     to_regclass('gitpick_archive.task_sessions') IS NOT NULL OR
     to_regclass('gitpick_archive.integrations') IS NOT NULL THEN
    RAISE EXCEPTION 'Empty retired tables still exist';
  END IF;
  IF to_regclass('gitpick_archive.tracked_issues') IS NULL OR
     to_regclass('gitpick_archive.workspaces') IS NULL OR
     to_regclass('gitpick_archive.workspace_links') IS NULL THEN
    RAISE EXCEPTION 'Historical data archives must be preserved';
  END IF;
END $$;
ROLLBACK;
