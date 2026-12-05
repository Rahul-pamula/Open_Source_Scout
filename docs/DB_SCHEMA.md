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

`gitpick_archive` retains the original `tracked_issues`, `workspaces`, `workspace_links`, and `workspace_credentials`, plus unused cloud `task_sessions` and `integrations`. It is not exposed through the public API, and browser roles have no schema or table access. Existing data is preserved for recovery. The optional local MCP keeps its execution state locally.

Before deleting an archive, establish a retention policy and export any user data that must survive. A smaller table count is not a reason to delete contribution history.

## Verification

Database checks in `supabase/tests/database` use transactions and roll back fixtures. Test owner reads, cross-user denial, service-only functions, duplicate reservations, same issue numbers in different repos, and atomic review transitions. Validate a candidate migration inside a rollback transaction before applying it to Dev.
