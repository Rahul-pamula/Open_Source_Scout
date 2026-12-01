# Open Source Scout: Master Architecture & Engineering Roadmap (TODO)

> **Document Purpose:** Single source of truth consolidating all discussed architectural decisions, user feedback, pipeline fixes, multi-user isolation, schema simplifications, dual-environment CI/CD, and student onboarding enhancements.

---

## 🎯 Executive Vision

Open Source Scout is evolving to serve **students and early contributors** with a clean, low-friction experience:

1. **Zero-Setup Cloud Access:** 1-click GitHub login into a shared, secure Supabase cloud backend (default) while keeping BYOB (custom backend) as an advanced toggle.
2. **Student-First UX:** Streamlined UI with simple language, demoting complex V2 autonomous agent terminology into an advanced drawer.
3. **Dual-Environment Pipeline:** Clean separation between **Production** and **Development** using GitHub Tags and dual GitHub Pages deployments.
4. **Lean Architecture:** 15 Supabase tables trimmed to 5; 7 Edge Functions consolidated to 3.

---

## 📋 Comprehensive Engineering TODO List

```
├── [EPIC 1] Dual-Environment & CI/CD Pipeline (GitHub Tags)
├── [EPIC 2] Edge Functions Consolidation (7 ➔ 3 Services)
├── [EPIC 3] Database Schema Optimization (15 ➔ 5 Tables)
├── [EPIC 4] Multi-User Identity & Pipeline Bug Fixes
├── [EPIC 5] Workspaces Isolation & Zero-Knowledge Vault
├── [EPIC 6] Student-First UI Simplification
├── [EPIC 7] Student Contributor Onboarding & Guidance
├── [EPIC 8] 4-Layer Performance, Code Quality & Architecture Cleanup
└── [EPIC 9] Discovery Quality, AI Quotas & Local MCP Hardening
```

---

### [EPIC 1] Dual-Environment & CI/CD Pipeline (GitHub Tags)

_Goal: Separate production student users from active contributor testing._

- [ ] **1.1 Dual Frontend Build in GitHub Pages:**
  - Production URL: `https://rahul-pamula.github.io/Open_Source_Scout/` (Root).
  - Development URL: `https://rahul-pamula.github.io/Open_Source_Scout/dev/` (`/dev` subfolder).
  - Update `apps/web/vite.config.ts` to dynamically accept `--base` and `--outDir` for dev vs prod builds.
- [ ] **1.2 Dual Supabase Project Configuration:**
  - **Prod Supabase:** `sskncjaaiuexwsdkmjpf` (stable student data).
  - **Dev Supabase:** `mckgfmdikscqzylqgxwv` (testing migrations, edge functions & GitHub OAuth).
  - Add `.env.example` templates (`apps/web/.env.example`, `supabase/.env.example`) with zero hardcoded keys.
  - Add repository secrets: `PROD_SUPABASE_URL`, `PROD_SUPABASE_ANON_KEY`, `DEV_SUPABASE_URL`, `DEV_SUPABASE_ANON_KEY`, `SUPABASE_ACCESS_TOKEN`.
- [ ] **1.3 GitHub Actions Workflow Tag Routing:**
  - `dev-*` tags: Run tests ➔ deploy edge functions to Dev Supabase ➔ build frontend to `/dev`.
  - `v*` (SemVer) tags / `main` merges: Run validation ➔ push migrations & functions to Prod Supabase ➔ build frontend to root.

---

### [EPIC 2] Edge Functions Consolidation (7 ➔ 3 Services)

_Goal: Reduce cold starts, cut deployment time by 70%, and eliminate duplicated shared logic._

- [ ] **2.1 Consolidate into `discovery` service:**
  - Merge `search` and `evaluate`.
  - Action `search`: Queries GitHub API for candidate issues.
  - Action `evaluate`: Computes deterministic heuristic relevance breakdown.
- [ ] **2.2 Consolidate into `pipeline` service:**
  - Merge `tracking`, `engage`, and `sync`.
  - Action `list`: Returns claimed/active issues for authenticated user.
  - Action `save`: Locks issue in pipeline.
  - Action `update_state`: Transitions issues across `CLAIMED`, `ASSIGNED`, `REVIEW`, `MERGED`, `DROPPED`.
  - Action `claim` / `engage`: Posts assignment request comment to GitHub using **user's OAuth token**.
  - Action `sync`: Synchronizes state with GitHub maintainer assignments.
- [ ] **2.3 Consolidate into `agent` service:**
  - Merge `worker` and `dossier`.
  - On-demand architectural analysis and issue defense package generation.
- [ ] **2.4 Deprecate & remove obsolete functions:** Delete `search/`, `evaluate/`, `engage/`, `tracking/`, `sync/`, `worker/`, `dossier/` once unified services are verified.

---

### [EPIC 3] Database Schema Optimization (15 ➔ 5 Tables)

_Goal: Eliminate redundant tables, remove local MCP tables from cloud DB, keep DB weight under 5 MB._

- [ ] **3.1 Consolidate `tasks` and `tracked_issues`:**
  - Migrate all data into a single unified `tracked_issues` table.
  - Drop duplicate `tasks` table and foreign keys.
- [ ] **3.2 Prune Local MCP Tables from Cloud Database:**
  - Remove `execution_locks`, `task_sessions`, `audit_events`, and `autonomy_policy` from Supabase (Scout MCP is 100% local and stores its state in `.scout-tmp/state.json`).
- [ ] **3.3 Prune Dead Telemetry Tables:**
  - Drop unused `sync_health`, `reconciliation_events`, and `contribution_milestones`.
- [ ] **3.4 Target Schema (The 5 Canonical Tables):**
  1. `users` (Profiles, skills, experience level, daily counts)
  2. `tracked_issues` (Unified pipeline: `id`, `user_id`, `github_issue_url`, `title`, `repo_name`, `state`, `notes_url`)
  3. `engagement_log` (Anti-spam rate limit logs: `user_id`, `repo_name`, `created_at`)
  4. `workspaces` (User-defined tool workspaces: `id`, `user_id`, `name`)
  5. `workspace_links` (Bookmarks & encrypted credentials: `id`, `workspace_id`, `user_id`, `title`, `url`, `encrypted_payload`)
- [ ] **3.5 Discovery Transient Policy (Garbage Collection):**
  - Discovery candidates remain purely in-memory / `sessionStorage`.
  - Only explicitly claimed issues are inserted into `tracked_issues`, keeping DB size microscopic.
- [ ] **3.6 Composite Database Indexing & Narrow Queries:**
  - Add composite B-Tree index `(user_id, state, updated_at DESC)` on `tracked_issues`.
  - Add unique index `(user_id, github_issue_url)` on `tracked_issues`.
  - Add composite index `(user_id, repo_name, created_at DESC)` on `engagement_log`.
  - Add index `(user_id, workspace_id, sort_order)` on `workspace_links`.
  - Replace `select('*')` queries with explicit column projections to cut memory & JSON payload size.

---

### [EPIC 8] 4-Layer Performance, Code Quality & Architecture Cleanup

_Goal: Eliminate code smells, magic strings, network waterfalls, and cleanly separate Web (Cloud/BYOB) from Local MCP._

- [ ] **8.1 Code Quality & Constants (`as const` / Zero Magic Strings):**
  - Centralize all state literals (`CLAIMED`, `ASSIGNED`, `REVIEW`, `MERGED`, `DROPPED`), storage keys, and config in `apps/web/src/constants/index.ts` and `supabase/functions/_shared/constants.ts`.
  - Centralize all env/BYOB resolution in `apps/web/src/config/env.ts`.
  - Extract shared helpers: `extractFunctionError()` on frontend and `withAuth()` CORS/error wrapper on Edge Functions.
- [ ] **8.2 Directory & Structural Cleanup:**
  - Merge duplicate `apps/web/src/context/` + `apps/web/src/contexts/` into `apps/web/src/contexts/`.
  - Merge `apps/web/src/types.ts` + `apps/web/src/types/` into `apps/web/src/types/`.
  - Keep `apps/web` (Cloud/BYOB UI) and `packages/scout-mcp` (Local Agent) 100% decoupled.
- [ ] **8.3 Network & Application Layer Optimization:**
  - Eliminate the 3x redundant fetch in `MissionControl.tsx` (1 indexed query after `tracked_issues` unification).
  - Cache user profile in `AuthContext` instead of re-fetching per page/action.
  - Add `AbortController` to cancel stale discovery searches and trim response payloads.
  - Extract `services/pipelineService.ts` and `hooks/usePipeline.ts` out of `MissionControl.tsx` (<200-line view component).

---

### [EPIC 4] Multi-User Identity & Pipeline Bug Fixes

_Goal: Fix broken tabs, resolve auto-claim failures, and ensure actions post under the user's real GitHub account._

- [ ] **4.1 Fix Multi-User GitHub Identity Delegation:**
  - **Bug:** Edge function currently uses server-level `GITHUB_TOKEN` secret, posting comments from the developer's account instead of the logged-in student's account.
  - **Fix:** In `engage` / `pipeline`, extract the user's GitHub provider token from Supabase OAuth session (`req.headers.get('x-github-token')` or `auth.users.identities`). Use the student's token for all comments.
- [ ] **4.2 Fix Pipeline State Transitions:**
  - Fix state update handlers so moving issues to `ASSIGNED`, `REVIEW`, `MERGED`, and `DROPPED` immediately persists in DB and updates UI tabs without desync.
- [ ] **4.3 Fix Auto-Claim Reliability:**
  - Resolve rate-limit false-positives and ensure smooth claiming feedback.
  - Ensure candidate is locked and immediately displayed in the `CLAIMED` tab.

---

### [EPIC 5] Workspaces Isolation & Zero-Knowledge Vault

_Goal: 100% user-isolated workspaces with client-side encrypted credentials and inline editing._

- [ ] **5.1 Strict RLS Isolation:**
  - Enforce `user_id = auth.uid()` across `workspaces`, `workspace_links`, and credentials.
  - User A can never read or query User B's workspaces.
- [ ] **5.2 Zero-Knowledge Client-Side Encryption (AES-256-GCM):**
  - Passwords are encrypted in the browser before transmission using Web Crypto API.
  - Stored format: `iv:ciphertext:auth_tag`.
  - Database administrator/developer cannot read raw passwords.
  - Only the authenticated user's session can decrypt them.
- [ ] **5.3 Interactive Workspace Editing UX (Pencil Button):**
  - Add an edit pencil button (✏️) to workspace app cards (e.g. `Hrms`).
  - Clicking pencil opens modal to edit Name, URL, and associated login credentials.
- [ ] **5.4 Two-Way Sync with Access & Credentials Vault:**
  - Adding/editing on the card syncs into the **Access & Credentials Vault** drawer.
  - Drawer allows toggling visibility (👁️), copying to clipboard (📋), editing, and adding new passwords.

---

### [EPIC 6] Student-First UI Simplification

_Goal: A friendly, approachable interface for students with zero technical jargon._

- [ ] **6.1 Simplified Landing & Login Screen:**
  - Big primary button: **"Continue with GitHub (Instant Access)"** (connects to central Scout Cloud).
  - Small secondary link: _"Advanced: Bring Your Own Backend (BYOB)"_ for custom Supabase setups.
- [ ] **6.2 Demote V2 Engine Terminology:**
  - Move complex V2 technical concepts (worktrees, MCP JSON-RPC, skills matrix) into an _"Advanced: Autonomous Coding Engine"_ drawer or settings page.
  - Keep the primary student view clean and focused: **Discovery ➔ Claimed ➔ Assigned ➔ Merged**.
- [ ] **6.3 Friendly Feedback & Confetti:**
  - Add success animations and celebratory feedback when a student claims their first issue.

---

### [EPIC 7] Student Contributor Onboarding & Guidance

_Goal: Help beginners with zero Git or coding experience make their first open-source contribution._

- [ ] **7.1 Author `docs/STUDENT_START_HERE.md`:**
  - Plain-English, screenshot-guided tutorial.
  - Explains how to make a first PR using the **GitHub Web UI Pencil Button** (no local terminal / Git installation required).
- [ ] **7.2 "Explain Like I'm 5" (ELI5) Issue Summaries:**
  - Add a quick helper tooltip on issue cards explaining what the issue actually asks for and which file to inspect.
- [ ] **7.3 Curated `good-first-issue` Pipeline:**
  - Ensure beginner tasks (docs, typos, color adjustments) are highlighted prominently.

---

### [EPIC 9] Discovery Quality, AI Quotas & Local MCP Hardening

_Goal: Consolidate all remaining Discovery UX, AI rate-limiting, and Local Scout MCP production tasks into one clean flow._

- [ ] **9.1 Discovery Feed Quality & UX (from #878, #879, #995–#998):**
  - Replace misleading `UNEVALUATED` badge on `IssueCard.tsx` with heuristic match tier (`High Match`, `Medium Match`, `Potential Match`).
  - Add on-demand `✨ Quick Check` AI evaluation button per `IssueCard` (avoids burning batch quota).
  - Add repository diversity limiter (max 2 issues per repo in top 20) in `useIssueDiscovery.ts`.
  - Scan issue title and body snippets (first 500 chars) for framework keywords in `relevanceScorer.ts`.
- [ ] **9.2 AI Evaluation Quotas & Caching (from #877, #999):**
  - Implement token bucket `AIRateLimiter` (RPM/RPD quotas) in `supabase/functions/_shared/aiRateLimiter.ts`.
  - Support batched micro-evaluation (top 3 issues in 1 prompt) + evaluation caching.
- [ ] **9.3 Local Scout MCP Production Hardening (from #990–#994):**
  - **Security (`guardrails.ts`):** Block dangerous/destructive shell commands (`rm -rf /`, `curl | bash`, `~/.ssh` access, force-push `main`).
  - **Anti-Loop (`guardrails.ts`):** Add `LoopDetector` to halt 3x consecutive identical tool calls.
  - **Stealth Git (`git.ts`):** Auto-append `.scout-tmp/`, `.scout/`, `STATE.md` to `.git/info/exclude` on worktree creation.
  - **Disk Quota (`git.ts`):** Enforce 5 GB LRU disk ceiling for `.scout-tmp/worktrees`.
  - **One-Click Setup (`cli.ts`):** Add `scout-mcp install --client=<cursor|claude|antigravity|all>` auto-configurator.

---

## 📌 Implementation Priority Roadmap

| Phase       | Milestone                         | Primary Deliverable                                                                    |
| :---------- | :-------------------------------- | :------------------------------------------------------------------------------------- |
| **Phase 1** | **Code Foundation & Constants**   | Centralize `config/env.ts`, `constants.ts` (`as const`), merge `context/` & `types/`   |
| **Phase 2** | **Bug Fixes & User Token**        | Fix multi-user GitHub token posting & pipeline state transitions                       |
| **Phase 3** | **Service Consolidation**         | Merge Edge Functions into `discovery`, `pipeline`, and `agent`                         |
| **Phase 4** | **Schema Cleanup & Indexing**     | Consolidate `tasks` ➔ `tracked_issues`, composite B-Tree indexes, 5-table schema       |
| **Phase 5** | **Dual CI/CD Deployment**         | Setup `dev-*` vs `v*` GitHub Actions tags & dual Pages builds                          |
| **Phase 6** | **UI, Discovery & Vault Polish**  | Student-first login, Discovery diversity/badges (#995–#998), pencil-edit AES-256 Vault |
| **Phase 7** | **MCP Hardening & Student Guide** | Local MCP guardrails/installer (#990–#994) & publish `STUDENT_START_HERE.md`           |
