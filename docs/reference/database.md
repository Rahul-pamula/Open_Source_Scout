# Database reference

The browser contribution pipeline uses `public.tasks`. The December 2026 consolidation copies legacy records into tasks, remaps history foreign keys, and moves original records into a private archive. Migrations are forward-only; do not edit already-applied migrations.

## Active relations

| Relation                             | Purpose                                                                          |
| ------------------------------------ | -------------------------------------------------------------------------------- |
| `users`                              | User profile and discovery preferences; owned by the authenticated user          |
| `tasks`                              | Canonical contribution record, status, checklist, PR URL, notes, comment outcome |
| `engagement_log`                     | Server-owned comment reservations, duplicate prevention, and rate-limit evidence |
| `reconciliation_events`              | Contribution history scoped through the owning task                              |
| `contribution_milestones`            | Milestones scoped through the owning task                                        |
| `autonomy_policy`, `execution_locks` | Compatibility support for the optional backend worker                            |
| `audit_events`, `sync_health`        | Private operational records; browser access revoked                              |
| `ai_usage`                           | Server-owned per-user AI quota windows                                           |

`public.tracked_issues` is now a security-invoker compatibility view over tasks, not a second pipeline table. Current code uses tasks directly. The view supports reads from older open browser sessions during deployment.

## Identity and ownership

Tasks are unique by `(user_id, platform, external_url)`. An issue number alone is not unique across repositories. Row-level policies enforce ownership. Privileged recovery updates always include the authenticated user ID.

Contribution stage changes go through `set_pipeline_state`, which changes the state and assignment/review metadata together. `confirm_engagement` is service-only and records the GitHub comment plus task activation in one transaction.

## Archived relations

`gitpick_archive` retains the original `tracked_issues`, `workspaces`, and `workspace_links`. The retired `workspace_credentials`, cloud `task_sessions`, and `integrations` tables are removed only after a migration verifies that each is empty. The migration refuses to drop a populated table and does not use `CASCADE`. It is not exposed through the public API, and browser roles have no schema or table access. Existing data is preserved for recovery. The optional local MCP keeps its execution state locally.

Before deleting an archive, establish a retention policy and export any user data that must survive. A smaller table count is not a reason to delete contribution history.

## Verification

Database checks in `supabase/tests/database` use transactions and roll back fixtures. Test owner reads, cross-user denial, service-only functions, duplicate reservations, same issue numbers in different repos, and atomic review transitions. Validate a candidate migration inside a rollback transaction before applying it to Dev.

## Capacity planning

A 500 MB database allowance is a storage budget, not a 500-user allowance. PostgreSQL catalogs, Auth records, table data, indexes, retained history, and dead tuples all consume space. Other free-plan limits, including function calls and egress, apply separately.

For example, 500 users with 100 saved contributions each create 50,000 task records. Budgeting an illustrative 2–4 KB per contribution including indexes gives roughly 100–200 MB before profiles, authentication, engagement history, and database overhead. This is a planning estimate, not a measured capacity or concurrency guarantee. Actual title lengths, checklist metadata, and retained history change it.

Keep discovery results in the browser cache rather than inserting every search result into the database. Store contribution notes as links to the user's document. Inspect `pg_database_size(current_database())` and `pg_total_relation_size` periodically, set a storage warning threshold below the plan limit, and define retention before purging audit or archive records. Deleting duplicate-prevention reservations can allow repeated public comments; they are not disposable logs.
