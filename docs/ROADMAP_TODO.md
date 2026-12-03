# Open Source Scout: Enterprise Engineering Audit & Improvement Roadmap

> **Single Source of Truth:** Evidence-based, dependency-ordered roadmap combining our product vision (Multi-Tenant Cloud + BYOB, Dual Dev/Prod CI/CD, 3-Service Backend, 5-Table Schema, Student-First UX, Local Scout MCP) with findings from the full repository audit.
>
> **Step-by-Step Issue Rule:** Do **not** create dozens of GitHub issues all at once. Create small, focused issues **only for the active step** we are currently working on, solve and merge them via PRs, and only then create issues for the next step.

---

## Priority Legend

- **P0:** Critical security vulnerability or system-breaking defect (fix immediately).
- **P1:** Must fix before production release (data leaks, broken core flows, bypassable controls, blind CI).
- **P2:** Important architectural, reliability, or scalability improvement.
- **P3:** Performance optimization, code quality, or developer experience improvement.
- **P4:** Optional enhancement.

---

## Roadmap Overview

- **Phase 0 (Immediate Security Containment & CI/CD — P0 — Done):** Rotated leaked `service_role` key, authenticated `worker` (`#1009`), switched to per-user OAuth `provider_token` (`#1010`), fixed `submit_for_review` gate (`#1011`), sandboxed `validation.ts` (`#1012`), and shipped tag-driven Dev/Prod CI/CD (`release-tags.yml`).
- **Phase 1 (UI First: Remove Workspaces & Student-First GitHub Sign-In — P1 — Done):** Removed Workspaces (`#1018`), added `/signin` & `/signin/onboard` (`#1019`), redesigned mobile-first Landing page + BYOB flow (`#1022`, `#1024`, `#1026`), switched Supabase auth to PKCE, added `React.lazy` route splitting, compacted Onboarding Skills, and documented the Branch → Dev Tag → PR → Prod Tag flow in `CONTRIBUTING.md`.
- **Phase 2 (Core Backend Correctness & RLS Hardening — P1):** Fix `dossier` boot crash, GitHub API path injection, `USING (true)` RLS leaks, `engagement_log` & `increment_automation_count` bypasses, and broken `tasks` vs `tracked_issues` state machine.
- **Phase 3 (Database Consolidation & Indexing — P1/P2):** Unify `tasks` + `tracked_issues` into a clean core schema (dropping `workspaces` / `workspace_links` / `workspace_credentials` and unused local-MCP/telemetry tables), and add composite B-Tree indexes.
- **Phase 4 (Edge Function Consolidation & API Hygiene — P2):** Consolidate 8 Edge Functions into 3 (`discovery`, `pipeline`, `agent`), tighten CORS/`verify_jwt`, add per-user rate limits & URL/Zod validation, standardize error responses.
- **Phase 5 (Frontend Correctness, Auth & Post-Login Flows — P1/P2):** Fix `AuthContext` profile-fetch fallback, zombie `DRAFTED` claims, `DossierPanel` & `useIssueDiscovery` bugs, and enforce URL sanitization.
- **Phase 6 (Code Quality, Performance & Testing Refactor — P2/P3):** Centralize `config/env.ts` & `constants/` (`as const`), merge duplicate `context/` & `types/`, remove `select('*')` and `MissionControl.tsx` waterfalls, fix excluded test typechecking & add real React/hook tests.
- **Phase 7 (Local Scout MCP Production Hardening — P0/P1/P2/P3):** Fix daemon `cwd` & restart double-nesting, symlink/case-insensitive `.git` escapes, `localState`/`evidence` locking, `git.ts` `execFile`, `ThrashingGuard` enforcement, stealth `.git/info/exclude`, 5 GB LRU disk cap, and `scout-mcp install`.
- **Phase 8 (Post-Login Discovery Quality & Onboarding Docs — P2/P3/P4):** `IssueCard` heuristic badges & diversity cap, `AIRateLimiter`, and `docs/STUDENT_START_HERE.md`.

---

## Phase 0: Immediate Security Containment (P0)

- [x] **0.1 Purge Committed Supabase `service_role` JWT & Rotate Keys**
  - **Priority:** P0
  - **Why it matters:** A live `service_role` JWT for project `sskncjaaiuexwsdkmjpf` is tracked in git, allowing anyone with repo access to bypass all RLS policies, read/modify all user rows, and access admin APIs.
  - **Files/modules affected:** `apps/web/test-evaluate.js:1-11`
  - **Implementation approach:** Rotate the `service_role` / JWT secret in Supabase Dashboard (`sskncjaaiuexwsdkmjpf`), delete `apps/web/test-evaluate.js`, purge it from git history (`git filter-repo`), and enable `gitleaks` in CI.
  - **Acceptance criteria:** `apps/web/test-evaluate.js` is absent from `HEAD` and git history; old JWT returns `401 Unauthorized`.
  - **Required tests or verification:** Verify `git log --all -- apps/web/test-evaluate.js` is empty and test old key against `/rest/v1/` returns `401`.

- [x] **0.2 Authenticate & Scope `worker` Edge Function (or Retire Until Needed)** _(Done: Issue #1009 → PR #1014)_
  - **Priority:** P0
  - **Why it matters:** `worker/index.ts` has `verify_jwt = false`, never calls `requireAuth(req)`, trusts `userId`, `profile`, and `explicit: true` from the request body, and mutates `increment_automation_count` via `service_role`.
  - **Files/modules affected:** `supabase/config.toml:449-451`, `supabase/functions/worker/index.ts:6-57`, `supabase/functions/_shared/worker.ts:15-56,181-184`
  - **Implementation approach:** Either delete `worker` as part of Phase 3 consolidation, or require `requireAuth(req)`, derive `userId = user.id` strictly from the verified JWT, load `profile` from `public.users`, remove `explicit: true` policy bypasses, and bound `count` (`1..5`).
  - **Acceptance criteria:** Unauthenticated `POST /functions/v1/worker` returns `401`; caller cannot supply another user's `userId` or override `autonomy_policy`.
  - **Required tests or verification:** Integration test sending unauthenticated request and cross-user `userId` payload, asserting `401`/`403`.

- [x] **0.3 Replace Shared Operator `GITHUB_TOKEN` With Per-User OAuth `provider_token`** _(Done: Issue #1010 → PR #1015)_
  - **Priority:** P0
  - **Why it matters:** `github.ts` uses a single server `GITHUB_TOKEN` for all users. Any signed-up user's `engage` comments post from the maintainer's GitHub account (impersonation/ban risk, shared quota exhaustion, and private-repo exposure if the server token has `repo` scope).
  - **Files/modules affected:** `supabase/functions/_shared/github.ts:5-24,126-150`, `supabase/functions/engage/index.ts:68`, `supabase/functions/search/index.ts:31`, `supabase/functions/dossier/index.ts:26,33`, `supabase/functions/tracking/index.ts:56`, `apps/web/src/contexts/AuthContext.tsx:114-119`
  - **Implementation approach:** Request minimal `public_repo read:user user:email` scopes in `signInWithGithub()`, pass the user's GitHub OAuth `provider_token` (or store encrypted per-user token server-side), instantiate `GitHubAdapter(userToken)` per request, and fail with `401` if a user token is missing for write actions (`postComment`).
  - **Acceptance criteria:** Comments posted by User B appear on GitHub authored by User B; server `GITHUB_TOKEN` (if any) has zero write/private scopes.
  - **Required tests or verification:** End-to-end test in Dev Supabase (`mckgfmdikscqzylqgxwv`) claiming an issue as a second GitHub account and verifying comment author.

- [x] **0.4 Fix `LocalHarness.submitForReview` Pre-Merge Validation Gate Bypass** _(Done: Issue #1011 → PR #1016)_
  - **Priority:** P0
  - **Why it matters:** `processLocalSubmit()` persists `status = 'SUBMITTED'` _before_ `runBuildVerification()` runs; if the build fails, calling `submit_for_review` a second time hits `idempotent: true` and skips the build gate completely.
  - **Files/modules affected:** `packages/scout-mcp/src/harness/LocalHarness.ts:236-277`
  - **Implementation approach:** Check `session.status === 'SUBMITTED'` early for idempotency, run evidence collection + `runAdvisoryValidation` + `runBuildVerification` first, and **only** call `processLocalSubmit` after all gates pass.
  - **Acceptance criteria:** Failing build leaves session `ACTIVE`; a second `submit_for_review` re-runs validation and still rejects until the build passes.
  - **Required tests or verification:** Add a `LocalHarness` integration test in `packages/scout-mcp/src/harness/LocalHarness.test.ts` invoking `submitForReview` twice with a failing build, asserting both reject and only a passing build transitions to `SUBMITTED`.

- [x] **0.5 Route `validation.ts` Commands Through `ProcessManager` & Sandboxed Execution** _(Done: Issue #1012 → PR #1017)_
  - **Priority:** P0
  - **Why it matters:** `runBuildVerification`, `runLintCheck`, and `runAdvisoryValidation` call `execAsync` directly, bypassing `sanitizeEnvironment()` (leaking `GITHUB_TOKEN`/`AWS_*`/`DATABASE_URL` to repo scripts or agent-edited `scout.json`/`package.json`) and bypassing `CommandBoundaryGuard` and `cancel_session` process tracking.
  - **Files/modules affected:** `packages/scout-mcp/src/validation.ts:180-212,590,636,695`, `packages/scout-mcp/src/harness.ts:17-52,99-107`, `packages/scout-mcp/src/guardrails.ts:38-107`
  - **Implementation approach:** Execute all validation/build/lint commands via `ProcessManager`; read `scout.json` from `git show HEAD:scout.json` (trusted base commit); replace `sanitizeEnvironment()` blocklist with an explicit safe-var allowlist (`PATH`, `LANG`, `LC_*`, `TERM`, `TZ`, `TMPDIR`, `SystemRoot`); harden `CommandBoundaryGuard` (reject `&`, unquoted/nested subshells, interpreter escapes, `cd` variants) and add OS-level sandboxing (`sandbox-exec` / `bwrap` / container option).
  - **Acceptance criteria:** Validation commands inherit zero host secret env vars, are killable via `cancel_session`, and cannot read `~/.ssh` or `~/.aws`.
  - **Required tests or verification:** Unit/integration tests in `packages/scout-mcp/src/validation.test.ts` and `guardrails.test.ts` covering secret env stripping, `scout.json` tamper resistance, and shell bypass vectors.

- [x] **0.6 Build Tag-Driven Dev/Prod CI/CD Pipeline First (`dev-fe-v*`, `dev-be-v*`, `prod-fe-v*`, `prod-be-v*`)** _(Done: `release-tags.yml` + `/dev/` live)_
  - **Priority:** P1 (Build First — Enables Safe Dev Testing Before Merging to `main`)
  - **Why it matters:** Without isolated tag-based Dev & Prod pipelines for Frontend and Backend, developers cannot test changes live on Dev (`mckgfmdikscqzylqgxwv` + `/dev/`) before merging PRs into `main`, and `deploy.yml` currently runs concurrently with `ci.yml` without waiting for tests.
  - **Files/modules affected:** `.github/workflows/deploy.yml`, `.github/workflows/ci.yml`, `apps/web/vite.config.ts`, `apps/web/index.html`, `apps/web/public/404.html`
  - **Implementation approach:**
    - **Tag Naming & Patch Increment Convention:**
      - `dev-fe-v*` (e.g., `dev-fe-v1.1.0` ➔ `dev-fe-v1.1.1`): Runs web tests/lint/build with `VITE_BASE_PATH=/Open_Source_Scout/dev/` and `DEV_SUPABASE_*` secrets ➔ deploys **only** to `gh-pages` `destination_dir: dev` (`https://rahul-pamula.github.io/Open_Source_Scout/dev/`).
      - `dev-be-v*` (e.g., `dev-be-v1.1.0` ➔ `dev-be-v1.1.1`): Runs `deno check` + SQL validation ➔ pushes `supabase db push` & deploys Edge Functions to **Dev Supabase** (`mckgfmdikscqzylqgxwv`).
      - `prod-fe-v*` (e.g., `prod-fe-v1.1.0` ➔ `prod-fe-v1.1.1`, maintainer-only on `main`): Runs full web CI ➔ builds with `VITE_BASE_PATH=/Open_Source_Scout/` and `PROD_SUPABASE_*` ➔ deploys to `gh-pages` root `.` (`keep_files: true` so `/dev/` stays intact).
      - `prod-be-v*` (e.g., `prod-be-v1.1.0` ➔ `prod-be-v1.1.1`, maintainer-only on `main`): Runs backend validation ➔ pushes `supabase db push` & deploys Edge Functions to **Prod Supabase** (`sskncjaaiuexwsdkmjpf`).
    - Configure GitHub Environments (`development` and `production` with Required Reviewers = `@Rahul-pamula` on `production`) + Tag Protection Rules for `prod-*`.
    - Fix `index.html` (`%BASE_URL%favicon.png`, `//` redirect guard) and `vite.config.ts` (`VITE_BASE_PATH`).
  - **Acceptance criteria:** Pushing `dev-fe-v1.1.0` updates `/dev/` without overwriting Prod root `/`; pushing `dev-be-v1.1.0` updates Dev Supabase only; only maintainer-approved `prod-fe-v*` / `prod-be-v*` tags update Production.
  - **Required tests or verification:** Push `dev-fe-v1.1.0` and `dev-be-v1.1.0` test tags and verify live `/dev/` + Dev Supabase endpoints while Prod remains untouched.

---

## Phase 1: Core Backend Correctness & RLS Hardening (P1)

- [ ] **1.1 Fix `dossier` Edge Function Boot Crash (`claimDetectorService` Import)**
  - **Priority:** P1
  - **Why it matters:** `dossier/index.ts` imports non-existent `claimDetectorService` and calls `isIssueClaimed()`, crashing Deno module instantiation on every request.
  - **Files/modules affected:** `supabase/functions/dossier/index.ts:6,47`, `supabase/functions/_shared/claimDetector.ts:4,17,112`
  - **Implementation approach:** Import `claimDetector` from `../_shared/claimDetector.ts` and call `await claimDetector.detectClaimStatus(issue, comments)`.
  - **Acceptance criteria:** `dossier` boots cleanly and `claim_status`, `get_issue`, `get_comments`, and `generate_draft` all return `200`.
  - **Required tests or verification:** `deno check supabase/functions/dossier/index.ts` and live invocation against Dev Supabase.

- [ ] **1.2 Prevent GitHub REST API Path Traversal & Query Injection**
  - **Priority:** P1
  - **Why it matters:** Unvalidated `owner`, `repo`, `number`, and `repo_name` are interpolated directly into `https://api.github.com/repos/${owner}/${repo}/issues/${number}` across 5 modules, allowing `..` / `?` path traversal against `api.github.com`.
  - **Files/modules affected:** `supabase/functions/_shared/github.ts:54,76,132,156`, `supabase/functions/engage/index.ts:25,44,68`, `supabase/functions/dossier/index.ts:24-34`, `supabase/functions/tracking/index.ts:48-56`, `supabase/functions/_shared/sync.ts:54-61`
  - **Implementation approach:** Add a shared `parseGitHubTarget(owner, repo, number)` validator: strict regex `/^[a-zA-Z0-9](?:[a-zA-Z0-9._-]{0,98}[a-zA-Z0-9])?$/` (rejecting `.` and `..`), strict positive integer check for `number`, `encodeURIComponent` on path segments, and `https://github.com/...` URL validation on `tracking` `save`.
  - **Acceptance criteria:** Inputs like `owner=".."`, `repo="../../user/emails?"`, or `number="12abc"` return `400 Bad Request`.
  - **Required tests or verification:** Unit tests for `parseGitHubTarget` with traversal, query-injection, and negative/non-integer issue numbers.

- [ ] **1.3 Lock Down Overly Permissive `USING (true)` RLS Policies**
  - **Priority:** P1
  - **Why it matters:** `audit_events`, `sync_health`, `reconciliation_events`, and `contribution_milestones` allow public/`anon` `SELECT USING (true)` across all tenants' data, comments, PR URLs, and internal errors.
  - **Files/modules affected:** `supabase/migrations/20260823160000_audit_events.sql`, `20260823170000_sync_health.sql`, `20260823180000_reconciliation_events.sql`, `20260823190000_contribution_milestones.sql` (new forward migration)
  - **Implementation approach:** In Phase 2 schema consolidation, drop unused telemetry tables (`sync_health`, `audit_events`, `reconciliation_events`, `contribution_milestones`) or scope any retained table's RLS to `TO authenticated USING (auth.uid() = user_id)`.
  - **Acceptance criteria:** `anon` and cross-user `SELECT` queries via PostgREST return `0` rows or `401/403`.
  - **Required tests or verification:** pgTAP RLS tests in `supabase/tests/database/` verifying `anon` and `user_b` cannot read `user_a` rows.

- [ ] **1.4 Harden `engagement_log` Rate Limiter & Idempotency Controls**
  - **Priority:** P1
  - **Why it matters:** `engagement_log` RLS currently uses `FOR ALL` (letting users `DELETE` their own rate-limit logs), `HARD_GLOBAL_DAILY_BUDGET` runs under user JWT (so RLS hides other users' counts), `idempotency_key` collides across tenants, and failed GitHub calls poison retries permanently.
  - **Files/modules affected:** `supabase/migrations/20260823130000_idempotency_log.sql` (new migration), `supabase/functions/_shared/rateLimiter.ts:6-89`, `supabase/functions/_shared/idempotency.ts:26-71`, `supabase/functions/engage/index.ts:55-71`
  - **Implementation approach:** Restrict `engagement_log` client RLS to `FOR SELECT TO authenticated`; perform inserts/updates via `service_role` (or atomic Postgres RPC with `pg_advisory_xact_lock`); use `service_role` for global budget count; include `userId` in `idempotency_key`; track `status` (`PENDING`/`SUCCEEDED`/`FAILED`) and release/delete failed locks on GitHub 5xx/network failure.
  - **Acceptance criteria:** Users cannot delete `engagement_log` rows; two users posting identical comments don't collide; failed GitHub API calls allow clean retries.
  - **Required tests or verification:** Unit/DB tests verifying `DELETE` denial for `authenticated`, distinct keys per `userId`, and retry after simulated GitHub failure.

- [ ] **1.5 Secure `increment_automation_count` RPC & Protect `users.automation_count_today`**
  - **Priority:** P1
  - **Why it matters:** `increment_automation_count` is `SECURITY DEFINER` with no `search_path`, no `auth.uid()` check, `PUBLIC`/`anon` execute privileges, `NULL` date bugs, and `users` RLS allows clients to `PATCH automation_count_today = 0` directly.
  - **Files/modules affected:** `supabase/migrations/20260905062633_add_automation_count.sql` (new migration), `apps/web/src/pages/MissionControl.tsx:110-113,378-384,492-499`
  - **Implementation approach:** Recreate `increment_automation_count` with `SET search_path = ''`, `REVOKE ALL FROM PUBLIC, anon`, `auth.uid() = user_id` check, `COALESCE`, and `increment_by > 0` check; add a `BEFORE UPDATE` trigger on `public.users` blocking direct client edits to `automation_count_today` / `last_automation_date`; enforce daily automation cap server-side in `engage`/`pipeline`.
  - **Acceptance criteria:** `anon` and cross-user RPC calls fail; direct `PATCH /rest/v1/users` on `automation_count_today` is rejected; `MissionControl.tsx` awaits/uses server quota.
  - **Required tests or verification:** pgTAP/integration tests for RPC authorization, `NULL` `last_automation_date` reset, and trigger rejection.

- [ ] **1.6 Fix Pipeline State Machine Transitions (`ACTIVE -> CANCELLED`, `ASSIGNED`, `reconciliation.ts`)**
  - **Priority:** P1
  - **Why it matters:** `validate_state_transition()` and `tracking.ts` block `ACTIVE -> CANCELLED` (breaking "Drop / Close" on claimed tasks), map both `ENGAGED` and `ASSIGNED` to `ACTIVE` without persisting `maintainer_assigned`, and `reconciliation.ts` spoofs assignment from non-maintainer comments while hardcoding `relatedPullRequests = []`.
  - **Files/modules affected:** `supabase/migrations/20261005111900_relax_state_machine_reversions.sql` (new migration), `supabase/functions/_shared/tracking.ts:17-34,211-269`, `supabase/functions/_shared/reconciliation.ts`, `supabase/functions/_shared/github.ts:170,179`
  - **Implementation approach:** Simplify states (align DB states directly with UI states `CLAIMED`, `ASSIGNED`, `REVIEW`, `MERGED`, `DROPPED` or explicitly persist `ASSIGNED` / `under_review`), allow `CLAIMED -> DROPPED` (`ACTIVE -> CANCELLED`), verify `author_association` (`OWNER`/`MEMBER`/`COLLABORATOR`) in `reconciliation.ts`, and remove dead `isValidTransition` / `process.env` crash in `safety.ts:31`.
  - **Acceptance criteria:** Every pipeline tab transition (`Claimed -> Assigned -> Review -> Merged` and `* -> Dropped -> Claimed`) persists in DB and survives page reload.
  - **Required tests or verification:** End-to-end state transition test suite covering all 5 tabs + drop/restore.

---

## Phase 2: Database Consolidation & Composite Indexing (P1/P2)

- [ ] **2.1 Consolidate `tasks` + `tracked_issues` & Prune Unused Local-MCP / Telemetry Tables (15 → 5 Tables)**
  - **Priority:** P1
  - **Why it matters:** Splitting data across `tasks` and `tracked_issues` caused missing columns (`needs_attention`, `contribution_checklist`, `interview_notes_url`), broken FKs (`reconciliation_events`, `contribution_milestones`), enum errors, and 3x frontend fetches. Nine tables (`execution_locks`, `task_sessions`, `audit_events`, `autonomy_policy`, `sync_health`, `reconciliation_events`, `contribution_milestones`, `integrations`, `workspace_credentials`) are unused by the active app or belong strictly to local `scout-mcp`.
  - **Files/modules affected:** New forward migration in `supabase/migrations/`, `supabase/functions/_shared/tracking.ts`, `apps/web/src/pages/MissionControl.tsx`
  - **Implementation approach:**
    1. Ensure target 5 canonical tables: `users`, `tracked_issues` (single unified pipeline table with `interview_notes_url`, `contribution_checklist`, `claimed_via`, `match_score`, `under_review`), `engagement_log`, `workspaces`, `workspace_links` (or `workspace_credentials` if Vault is wired in Phase 4).
    2. Copy any rows in `tasks` missing from `tracked_issues` (`INSERT ... ON CONFLICT DO NOTHING`) so zero history is lost.
    3. Drop `tasks` and unused MCP/telemetry tables (`task_sessions`, `execution_locks`, `audit_events`, `autonomy_policy`, `sync_health`, `reconciliation_events`, `contribution_milestones`, `integrations`), plus broken `reap_stale_sessions()` / `global-sync` cron jobs.
  - **Acceptance criteria:** `tracked_issues` contains 100% of migrated historical records; database has 5 clean tables with `updated_at` triggers and strict `auth.uid() = user_id` RLS (plus `workspace_id` ownership check on `workspace_links`).
  - **Required tests or verification:** Test migration via `supabase db reset` locally and on Dev Supabase (`mckgfmdikscqzylqgxwv`) before Prod (`sskncjaaiuexwsdkmjpf`); update `supabase/tests/database/00_schema_and_rls.test.sql` and verify all pgTAP assertions pass.

- [ ] **2.2 Add Composite B-Tree Indexes & Transient Discovery Policy**
  - **Priority:** P2
  - **Why it matters:** `tracked_issues`, `engagement_log`, and `workspace_links` lack composite indexes for user-scoped filtered/sorted queries, causing sequential scans as data grows.
  - **Files/modules affected:** New migration in `supabase/migrations/`
  - **Implementation approach:** Add:
    - `idx_tracked_issues_user_state_updated ON tracked_issues (user_id, state, updated_at DESC)`
    - `UNIQUE idx_tracked_issues_user_url ON tracked_issues (user_id, github_issue_url)`
    - `idx_engagement_log_user_repo_created ON engagement_log (user_id, repo_name, created_at DESC)`
    - `idx_workspace_links_user_workspace ON workspace_links (user_id, workspace_id, sort_order)`
      Keep Discovery results strictly transient in browser `sessionStorage` so only claimed issues enter `tracked_issues`.
  - **Acceptance criteria:** `EXPLAIN ANALYZE` on pipeline list and rate-limit queries uses Index Scan; unclaimed discovery scans write `0` DB rows.
  - **Required tests or verification:** Run `EXPLAIN` check in SQL against seeded dev DB.

---

## Phase 3: Edge Function Consolidation & API Hardening (P2)

- [ ] **3.1 Consolidate 8 Edge Functions Into 3 Lean Services (`discovery`, `pipeline`, `agent`)**
  - **Priority:** P2
  - **Why it matters:** 8 separate Edge Functions (`search`, `evaluate`, `engage`, `tracking`, `sync`, `worker`, `dossier`, `global-sync`) duplicate CORS/auth/error boilerplate, slow down deployments, and suffer cold starts.
  - **Files/modules affected:** `supabase/functions/` (`discovery/`, `pipeline/`, `agent/`, `_shared/`), `apps/web/src/services/`
  - **Implementation approach:**
    - `discovery`: handles `search` (capped `limit` `1..30`) and `evaluate` (capped batch `<= 5`, `AIRateLimiter`).
    - `pipeline`: handles `list`, `save`, `update_state`, `update_notes_url`, `claim` (rate-limit + idempotency + GitHub comment via user OAuth token), `sync`.
    - `agent`: handles `dossier` (issue/comments/claim status/draft generation with validated `intent`).
    - Shared `withAuth(handler)` wrapper in `_shared/http.ts` enforcing `requireAuth`, `OPTIONS`, `HttpError` status mapping (`400`/`401`/`403`/`404`/`409`/`429`), and generic `500` responses without leaking raw upstream/DB errors.
  - **Acceptance criteria:** All frontend calls route to the 3 unified functions; obsolete 8 function directories are removed; `deno check` passes on all 3.
  - **Required tests or verification:** Run `deno check` + `deno lint` and integration-test each action against Dev Supabase.

- [ ] **3.2 Tighten `cors.ts`, `config.toml`, Dependency Pinning & Input Validation**
  - **Priority:** P2
  - **Why it matters:** `cors.ts` sets `Access-Control-Allow-Origin: *`, `config.toml` sets `verify_jwt = false` on all functions with weak password defaults, `deno.json` imports unpinned `@supabase/supabase-js@2` / `groq-sdk`, and `tracking` persists unvalidated `external_url` / `notes_url` (`javascript:` XSS risk).
  - **Files/modules affected:** `supabase/functions/_shared/cors.ts`, `supabase/config.toml`, `supabase/functions/*/deno.json`, `supabase/functions/pipeline/`
  - **Implementation approach:** Restrict CORS via `ALLOWED_ORIGINS` env + `Vary: Origin`; enable `verify_jwt = true` for all user-facing functions; pin exact Deno/ESM versions in shared import map; enforce `https:` URL validation on `external_url` / `notes_url` and Zod schemas for all request bodies.
  - **Acceptance criteria:** Disallowed origins don't receive ACAO; unauthenticated requests fail at gateway; `javascript:` URLs return `400`.
  - **Required tests or verification:** Unit tests for URL/Zod validators and `curl` CORS/JWT checks against Dev Supabase.

---

## Phase 4: Frontend Correctness, Auth & Zero-Knowledge Vault (P1/P2)

- [ ] **4.1 Fix `AuthContext` Silent Onboarding Kickback, Duplicate Init & `Connect.tsx` Error Handling**
  - **Priority:** P1
  - **Why it matters:** `AuthContext.tsx` ignores `fetchProfile` errors and overwrites `userProfile` with empty defaults (kicking onboarded users to `/onboarding` on any transient error), duplicates `getSession()` + `INITIAL_SESSION`, swallows `signInWithOAuth`/`signOut` errors, and `setSupabaseConfig` accepts unvalidated URLs.
  - **Files/modules affected:** `apps/web/src/contexts/AuthContext.tsx`, `apps/web/src/App.tsx`, `apps/web/src/services/supabase.ts`, `apps/web/src/pages/Connect.tsx`, `apps/web/src/pages/Identity.tsx`
  - **Implementation approach:** Expose explicit `profileError` with retry UI in `ProtectedRoute`; drive auth from `onAuthStateChange` without double-fetching; surface `signInWithGithub`/`signOut` errors; validate `https:` (or `http://localhost`) in `setSupabaseConfig`; add `'noopener,noreferrer'` to `window.open`; verify `user.app_metadata.providers` before showing "Connected" in `Identity.tsx`; remove fake stub `OAuthCallback.tsx` (or wire real PKCE/state exchange).
  - **Acceptance criteria:** Simulated DB error during login shows retry banner instead of `/onboarding`; `signInWithGithub` only fires one profile query and surfaces OAuth errors.
  - **Required tests or verification:** React Testing Library tests for `AuthProvider` and `ProtectedRoute` error/loading states.

- [ ] **4.2 Fix Atomic Claim/Auto-Claim Flow, `DossierPanel`, & `useIssueDiscovery` State Bugs**
  - **Priority:** P1
  - **Why it matters:** Failed `engage` calls leave invisible `DRAFTED` rows hidden from both Discovery and all pipeline tabs; `MissionControl` doesn't `await` daily reset or check `update_state` errors in auto-claim; `DossierPanel` re-fires AI/GitHub calls on `userProfile` changes and fails to track untracked direct claims; `useIssueDiscovery` has unguarded `JSON.parse`, stale `sessionStorage` on empty list/sign-out, and passes `[]` to `evaluateCommentContestation` (disabling verbal claim detection).
  - **Files/modules affected:** `apps/web/src/pages/MissionControl.tsx`, `apps/web/src/hooks/useIssueDiscovery.ts`, `apps/web/src/components/DossierPanel.tsx`, `apps/web/src/pages/MergedPage.tsx`, `apps/web/src/contexts/AuthContext.tsx`
  - **Implementation approach:** Make claim atomic in the `pipeline` Edge Function (or roll back `DRAFTED` on `engage` failure); clear `sessionStorage` (`scout_discovered_issues`, `scout_last_scan_time`) on `signOut` and guard `JSON.parse`; fetch/scan comments for `1–2` comment issues so verbal contestation works; stabilize `DossierPanel` effect deps and add rollback on checklist errors; wire `custom_comment_enabled` / `custom_comment_text` or remove dead settings fields.
  - **Acceptance criteria:** Failed claim keeps issue visible/retryable; verbal `"I'm working on this"` comments flag as contested; `signOut` clears cached discovery state.
  - **Required tests or verification:** Unit/hook tests for `useIssueDiscovery` (corrupt storage, empty array, sign-out clear, verbal contestation) and `pipeline` claim rollback.

- [ ] **4.3 Wire (or Cleanly Gate) Zero-Knowledge Credentials Vault, Pencil Edit UX & URL Sanitization**
  - **Priority:** P1
  - **Why it matters:** `WorkspacesPage.tsx:172` renders `<CredentialsVault credentials={[]} />` as unwired theater; `workspaceCredentialService.ts` overwrites existing credentials on reload and leaks across `signOut`; `CredentialRow` lacks the promised 15s auto-mask timer and clipboard auto-clear; `PBKDF2_ITERATIONS` is `100_000` (below OWASP `600_000`); `generateSecurePassword` has modulo bias; `sanitizeWorkspaceUrl` is dead code while modals/grids open unvalidated URLs without `noopener,noreferrer`.
  - **Files/modules affected:** `apps/web/src/pages/WorkspacesPage.tsx`, `apps/web/src/components/workspaces/*`, `apps/web/src/services/workspaceCredentialService.ts`, `apps/web/src/services/workspaceLinkService.ts`, `apps/web/src/utils/cryptoVault.ts`, `apps/web/src/utils/passwordGenerator.ts`, `apps/web/src/utils/urlSanitizer.ts`
  - **Implementation approach:**
    1. Wire `sanitizeWorkspaceUrl` (enforcing `parsed.protocol` in `http:`/`https:`) into `AddLinkModal`, `EditLinkModal`, `BulkImportLinksModal`, and `WorkspacesPage.tsx` (`window.open(..., '_blank', 'noopener,noreferrer')`).
    2. Fix `AppLauncherGrid` double-launch on `Enter`, `CredentialsVault` `<button aria-expanded>`, `AddLinkModal` `"__new__"` section, `EditLinkModal` prop sync, and `workspaceLinkService` duplicate cache/missing DB reorder.
    3. Raise `PBKDF2_ITERATIONS` to `600_000`, fix modulo bias in `generateSecurePassword` via rejection sampling, implement 15s auto-mask + `copyToClipboardSecurely` in `CredentialRow`.
    4. Wire `WorkspacesPage` pencil edit button + Vault drawer to a real Vault passphrase modal (non-extractable `CryptoKey` in memory, cleared on lock/signOut) backed by Supabase `workspace_links`/`workspace_credentials` with RLS.
  - **Acceptance criteria:** `javascript:` URLs are blocked at input & launch; revealed secrets auto-mask after 15s; credentials persist in Supabase encrypted with AES-256-GCM and are inaccessible to other users or DB admins.
  - **Required tests or verification:** Component & crypto tests for `sanitizeWorkspaceUrl`, `generateSecurePassword` distribution, `CredentialRow` 15s timer, and `WorkspacesPage` unlock/edit/copy flow.

---

## Phase 5: Code Quality, Performance & Testing Refactor (P2/P3)

- [ ] **5.1 Centralize Config, Constants (`as const`), Types & Shared Error Helpers**
  - **Priority:** P2
  - **Why it matters:** Magic strings (`'ENGAGED'`, `'DRAFTED'`, `'OSS_SUPABASE_URL'`, `25`), duplicated skill lists, duplicated `error.context.json()` parsers, `select('*')` queries, and `as any` casts are scattered across `apps/web/src/`. Duplicate folders (`context/` vs `contexts/`, `types.ts` vs `types/`) and dead files (`PipelinePage.tsx`, `profileService.ts`, 15 unused dark-mode workspace components, `App.css`) add confusion.
  - **Files/modules affected:** `apps/web/src/config/env.ts` (new), `apps/web/src/constants/` (new), `apps/web/src/contexts/`, `apps/web/src/types/`, `apps/web/src/pages/MissionControl.tsx`, `apps/web/src/components/MarkdownRenderer.tsx`
  - **Implementation approach:** Create `config/env.ts` and `constants/{pipeline,storage,skills}.ts` (`as const`); extract `extractEdgeFunctionError()` and `services/pipelineService.ts` + `hooks/usePipeline.ts` out of `MissionControl.tsx` (reducing it below 250 lines and removing the 3x fetch waterfall); replace `select('*')` with explicit column lists; fix `MarkdownRenderer.tsx` `react-markdown` v10 `inline` prop; fix `/docs` default redirect (`01_getting_started/01_welcome`) and mobile Workspaces nav link; delete verified dead files.
  - **Acceptance criteria:** Zero `as any` casts on `Task`/`UserProfile`, zero duplicate `context/`/`contexts/` folders, `/docs` loads Welcome guide cleanly, and `oxlint --deny-warnings` passes with 0 warnings.
  - **Required tests or verification:** `npm run lint`, `npm run build`, and unit tests for `pipelineService` / `env.ts`.

- [ ] **5.2 Fix Excluded Test Typechecking & Add Real React Component/Hook Tests**
  - **Priority:** P1
  - **Why it matters:** `tsconfig.app.json` excludes `src/**/*.test.ts` (hiding 8 TypeScript errors and a broken `buildGitHubSearchQuery({ languages })` test), `tsx` is missing from `apps/web/package.json`, and 0% of React components/hooks/contexts are rendered in tests.
  - **Files/modules affected:** `apps/web/package.json`, `apps/web/tsconfig.test.json` (new), `src/contexts/DiscoveryToDefenseLifecycle.test.ts`, `src/contexts/ProfileLifecycle.test.ts`, `src/services/InterviewWorkflow.test.ts`
  - **Implementation approach:** Declare `tsx` (or adopt Vitest + `@testing-library/react` + `jsdom`), add `tsconfig.test.json` and fix the 8 test type errors, replace placeholder "name-only" tests (`LandingPage.test.ts`, `IssueCard.test.ts`, etc.) with real component/hook rendering tests covering Auth, Discovery, Pipeline, and Workspaces Vault.
  - **Acceptance criteria:** `tsc --noEmit -p tsconfig.test.json` exits `0`; component/hook tests render real UI and fail if wiring is broken.
  - **Required tests or verification:** `npm --prefix apps/web test` and `npx tsc --noEmit -p apps/web/tsconfig.test.json`.

---

## Phase 6: Dual-Environment CI/CD & Supply-Chain Security (P1/P2)

- [ ] **6.1 Fix Blind CI Pipeline (`ci.yml`), Pin Actions & Upgrade Security Scanning**
  - **Priority:** P1
  - **Why it matters:** `ci.yml` never runs `apps/web` tests (35 files), skips `scout-mcp` `tsc --noEmit`, skips Supabase SQL/Deno validation, allows `oxlint` warnings, uses unpinned `@v4`/`@v3` actions, and relies on a 3-regex `security-audit.js` script.
  - **Files/modules affected:** `.github/workflows/ci.yml`, `.github/workflows/mcp-ci.yml`, `package.json`, `scripts/security-audit.js`
  - **Implementation approach:** Add root workspace scripts (`test`, `lint`, `typecheck`, `build`); run `apps/web` tests, `apps/web` + `scout-mcp` `tsc --noEmit`, `oxlint --deny-warnings`, `deno check supabase/functions/**/*.ts`, and `supabase db reset` + pgTAP tests in `ci.yml`; add `gitleaks` + `npm audit --audit-level=high` + Dependabot/CodeQL; pin all actions to 40-char commit SHAs.
  - **Acceptance criteria:** Any failing web test, MCP type error, Deno edge error, SQL migration error, or secret leak blocks PR merge.
  - **Required tests or verification:** Open a test PR and verify all CI jobs execute and pass.

- [ ] **6.2 Harden Remaining `deploy.yml` Safeguards & Add Tag Release Helper**
  - **Priority:** P2
  - **Why it matters:** Ensure `push` to `main` no longer bypasses tag-gated Production releases (or strictly gates on `ci.yml` success) and document the `dev-fe-v*` / `dev-be-v*` / `prod-fe-v*` / `prod-be-v*` bump workflow.
  - **Files/modules affected:** `.github/workflows/deploy.yml`, `CONTRIBUTING.md`
  - **Implementation approach:** Disable un-gated `push: branches: [main]` auto-deploy in `deploy.yml` in favor of `prod-fe-v*` / `prod-be-v*` tags (verified in `0.6`), and document tag creation + patch increment commands in `CONTRIBUTING.md`.
  - **Acceptance criteria:** Merging a PR to `main` triggers CI checks without auto-deploying Production until `prod-fe-v*` / `prod-be-v*` is pushed.
  - **Required tests or verification:** Merge a PR to `main` and confirm Prod only deploys on `prod-*` tag.

---

## Phase 7: Local Scout MCP & CLI Production Hardening (P1/P2/P3)

- [ ] **7.1 Fix Multi-Repo Daemon Mode, Post-Restart Double-Nesting & `state`/`evidence` Locking**
  - **Priority:** P1
  - **Why it matters:** `evidence.ts` and `localState.ts` default to `process.cwd()` (failing when Claude/Cursor launches MCP from `/`), `hydrateSessionWorkspaces` passes `worktreePath` back into `getWorktreePath` creating double-nested paths after restart, `acquireLock` silently returns a no-op unlocker on timeout, and `evidence.ts` has no locking.
  - **Files/modules affected:** `packages/scout-mcp/src/index.ts:51-83,488-760`, `packages/scout-mcp/src/harness/LocalHarness.ts:135,206-324`, `packages/scout-mcp/src/localState.ts:42-138`, `packages/scout-mcp/src/evidence.ts:44-181`, `packages/scout-mcp/src/harness.ts:149-163`
  - **Implementation approach:** Separate `repo_root` and `worktree_path` in `SessionState`; index sessions under `SCOUT_HOME` (`~/.scout/`); make `acquireLock` throw on timeout and verify lock ownership; wrap full read-modify-write for both `state.json` and `evidence.json` under locks; `await` `recordCommand` before resolving `runCommand`.
  - **Acceptance criteria:** Server launched with `process.cwd() === '/'` executes `initialize_execution -> restart -> read_file -> run_command -> submit_for_review` cleanly across multiple target repos.
  - **Required tests or verification:** Add `InMemoryTransport` MCP protocol end-to-end tests in `packages/scout-mcp/src/index.test.ts` with `process.cwd() !== repoRoot` and simulated restart.

- [ ] **7.2 Fix `validatePathBoundary` Symlink/`.git` Bypasses, `git.ts` Shell Injection, & `ThrashingGuard` Enforcement**
  - **Priority:** P1
  - **Why it matters:** Dangling symlinks and `.GIT` casing on macOS/Windows bypass `validatePathBoundary`; `export_session_bundle.output_path` is unvalidated; `git.ts` interpolates paths/branches into `execAsync` shells; `ThrashingGuard` is never checked once `status === 'BLOCKED'` and ignores file thrashing; `index.ts:978` throws `ReferenceError: name is not defined` on unknown tools.
  - **Files/modules affected:** `packages/scout-mcp/src/guardrails.ts`, `packages/scout-mcp/src/git.ts`, `packages/scout-mcp/src/index.ts:470-978`, `packages/scout-mcp/src/bundle.ts:101-125`, `packages/scout-mcp/src/editor.ts:18-27,211-254`, `packages/scout-mcp/tsconfig.json`
  - **Implementation approach:** Check `lstatSync`/symlinks and lowercase segment `.git` in `validatePathBoundary`; confine `export_session_bundle` output path; convert `git.ts` to `execFileAsync('git', [...])`; enforce `session.status === 'ACTIVE'` on all mutating/exec tools; add `LoopDetector` (3x consecutive identical tool calls) and file thrashing persistence; fix `request.params.name` (`index.ts:978`) and add `"lib": ["ES2022"]` to `tsconfig.json`; reject empty `search` in `editor.ts`.
  - **Acceptance criteria:** Symlink/case `.git` escapes, spaces in paths, unknown tool calls, and post-`BLOCKED` tool loops all fail cleanly with structured MCP errors.
  - **Required tests or verification:** Add adversarial tests in `guardrails.test.ts`, `git.test.ts`, and `index.test.ts` (`InMemoryTransport`).

- [ ] **7.3 Eliminate Target Repo Pollution, Fix Packaging Bloat & Add 5 GB LRU Disk Cap**
  - **Priority:** P1/P2
  - **Why it matters:** `skills.ts` copies 42 MB of `default-skills/` into every target repo; `.git/info/exclude` is never updated; `package.json` lacks `"files"` and includes unused `@supabase/supabase-js` + tracked `.scout-tmp/sessions/session-1..5`; `harness.ts` buffers unbounded `stdout`/`stderr` and records server RSS as child telemetry.
  - **Files/modules affected:** `packages/scout-mcp/src/skills.ts:264-279`, `packages/scout-mcp/src/git.ts`, `packages/scout-mcp/src/harness.ts:110-136`, `packages/scout-mcp/package.json`, `packages/scout-mcp/src/*.test.ts`
  - **Implementation approach:** Load built-in skills from package directory in memory (stop copying 42 MB into target repos); auto-inject `.scout-tmp/`, `.scout/`, `STATE.md` into `<gitCommonDir>/info/exclude`; implement 5 GB LRU worktree eviction + `SCOUT_MAX_WORKTREES` cap; cap child output buffers at 1 MB and redact secrets; add `"files"` whitelist to `package.json`, remove `@supabase/supabase-js`, `git rm --cached` tracked `.scout-tmp` test artifacts, and isolate test runs to `os.tmpdir()`.
  - **Acceptance criteria:** Running `scout-mcp` leaves `git status` clean in target repos; `npm pack --dry-run` excludes tests/42 MB bloat; `npm test` leaves `git status` clean.
  - **Required tests or verification:** Verify `git status` before/after `npm --prefix packages/scout-mcp test` and `npm pack --dry-run`.

- [ ] **7.4 Add `scout-mcp install` Multi-IDE Configurator & Clean Up `packages/cli`**
  - **Priority:** P2/P3
  - **Why it matters:** Onboarding requires manual JSON editing for Cursor, Claude Desktop, Antigravity, and Windsurf; `packages/cli` ships a committed `1.0.0.tgz`, uses unsafe `.scout-tmp` / `0644` `.env.temp` / plaintext secret prompts, and misses `global-sync`.
  - **Files/modules affected:** `packages/scout-mcp/src/cli.ts`, `packages/cli/bin/setup.js`, `packages/cli/package.json`, `packages/cli/test/setup.test.js`
  - **Implementation approach:** Add `scout-mcp install --client=<cursor|claude|antigravity|windsurf|all>` merging safely into existing MCP JSON configs; clean up `packages/cli` (`git rm` `.tgz`, use `os.tmpdir()`, password-masked prompts, no plaintext temp files, or deprecate v1 setup once Cloud mode is live).
  - **Acceptance criteria:** `scout-mcp install` merges config idempotently without clobbering existing MCP servers.
  - **Required tests or verification:** Unit tests in `cli.test.ts` for JSON merge and missing parent directory creation.

---

## Phase 8: Student-First UI, Discovery Quality & Onboarding (P2/P3/P4)

- [ ] **8.1 Discovery Badges, Diversity Limiter, Keyword Scanning & `AIRateLimiter`**
  - **Priority:** P2
  - **Why it matters:** Cards show a confusing gray `UNEVALUATED` badge beside a calculated `% Match`; single active repos flood Discovery results; missing repo topics cap scores at ~40%; batch AI evaluation risks `429` quota exhaustion.
  - **Files/modules affected:** `apps/web/src/components/IssueCard.tsx`, `apps/web/src/hooks/useIssueDiscovery.ts`, `apps/web/src/utils/relevanceScorer.ts`, `supabase/functions/_shared/aiRateLimiter.ts` (new)
  - **Implementation approach:** Replace `UNEVALUATED` with heuristic match tier badges (`High Match`, `Medium Match`, `Potential Match`) + on-demand `✨ Quick Check` trigger; enforce max 2 issues per repo in top 20; scan issue title + first 500 chars of body for framework keywords; implement token-bucket `AIRateLimiter` (RPM/RPD) + batched micro-eval for top 3.
  - **Acceptance criteria:** Zero `UNEVALUATED` badges when a match score exists; <= 2 issues per repo in top 10; `relevanceScorer` awards partial credit from body text.
  - **Required tests or verification:** Unit & component tests for `IssueCard`, `useIssueDiscovery`, `relevanceScorer`, and `AIRateLimiter`.

- [ ] **8.2 Student-First Login Flow, Simplified V2 Drawer & `STUDENT_START_HERE.md`**
  - **Priority:** P3/P4
  - **Why it matters:** First-time users/students hit a BYOB setup wall and V2 MCP jargon instead of immediate GitHub sign-in and clear contribution guidance.
  - **Files/modules affected:** `apps/web/src/pages/Landing.tsx`, `apps/web/src/pages/Connect.tsx`, `apps/web/src/components/Layout.tsx`, `docs/STUDENT_START_HERE.md` (new)
  - **Implementation approach:** Make `"Continue with GitHub (Scout Cloud)"` the primary CTA (using build-time `VITE_SUPABASE_*`) with `"Advanced: Connect Custom Backend (BYOB)"` tucked cleanly below; move V2 MCP setup into an Advanced drawer; write `docs/STUDENT_START_HERE.md` covering browser-based GitHub Web UI PRs and beginner `good-first-issue` workflows.
  - **Acceptance criteria:** New user signs in with GitHub in 1 click when Cloud env is configured, while BYOB override still works seamlessly.
  - **Required tests or verification:** Playwright/RTL smoke test for Cloud vs BYOB toggle and `/docs` navigation.

---

## Phase 9: Brand Rename, Custom Domain (`gitpick.it`) & Production Launch (Final Milestone)

- [ ] **9.1 Rebrand Repository, App UI, Packages & Docs to `gitpick.it` (`GitPick`)**
  - **Priority:** Final Production Milestone
  - **Why it matters:** `Open_Source_Scout` / `opensourcescout` is too long for a production domain and brand; `gitpick.it` is short, memorable, and built for developer word-of-mouth.
  - **Files/modules affected:** GitHub repository name, `apps/web/` (`index.html`, `Layout.tsx`, `Landing.tsx`, `vite.config.ts`, `public/CNAME`), `packages/` (`scout-mcp`, `cli`), `supabase/functions/_shared/cors.ts`, GitHub OAuth & Supabase Auth Redirect URLs, `README.md` & `docs/`
  - **Implementation approach:**
    1. Purchase & verify `gitpick.it` (confirming registrar `.it` EU trustee/ownership rules) and configure DNS / GitHub Pages `CNAME` (`gitpick.it` + `www.gitpick.it`) with HTTPS enforced.
    2. Rename GitHub repository (`Open_Source_Scout` → `gitpick.it` or `gitpick`), update Vite `base` path (to `/` on custom domain), and update Supabase Auth Site URL / Redirect URLs + GitHub OAuth callback URLs.
    3. Update app titles, copy, CLI/MCP package names, `User-Agent` headers, and documentation references from "Open Source Scout" to **GitPick** (`gitpick.it`).
  - **Acceptance criteria:** `https://gitpick.it` loads cleanly with SSL, GitHub OAuth sign-in redirects back to `https://gitpick.it`, and all repo/package/UI references match the new brand.
  - **Required tests or verification:** End-to-end smoke test on `https://gitpick.it` covering OAuth login, Profile save, Discovery scan, and Issue claim.
