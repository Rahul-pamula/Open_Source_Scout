# Security model

## Authentication and ownership

User-facing Edge Functions verify sessions through Supabase Auth. PostgreSQL policies restrict profiles, tasks, and contribution history to their owners. Browser roles cannot write engagement reservations or read private operational tables and archives.

All user-facing GitHub reads, searches, writes, and verification require the caller’s GitHub token. Missing or expired tokens produce a reconnection error; there is no shared operator-token fallback. For writes and contribution verification, its GitHub account ID must match the GitHub identity attached to the authenticated Supabase account. Tokens are never embedded in frontend builds. Public anon keys are not service credentials.

## External writes

The request reservation and limits are atomic. A GitHub POST is never automatically retried after an uncertain outcome. Recovery reads the thread, checks the author and reservation evidence, and updates tracking. Changing the draft text does not bypass an unresolved reservation for the same issue.

Database and GitHub operations cannot form a single distributed transaction. The durable reservation and recovery flow handle that boundary explicitly.

## URLs, payloads, and AI

GitHub owner/repository/number fields and issue/PR URLs are validated before building API paths. Notes links permit HTTP(S). Rendered Markdown is sanitized. AI endpoints have input bounds, timeouts, and atomic per-user quota accounting.

## Operational boundaries

Use separate Dev and Prod secrets and projects. Deploy Dev before production. Store service credentials only in server environments or encrypted CI secrets. Do not print tokens in logs or attach real response headers to public reports.

The archive schema preserves retired user data but is unavailable to browser roles. Historic key removal from HEAD does not prove that every old credential was rotated; credential rotation and history cleanup require their own evidence.

The optional local MCP executes repository commands. Worktree isolation and input validation do not provide a complete OS sandbox. Run untrusted code in an appropriately isolated environment.

Report vulnerabilities privately using the repository security policy.

## GitHub quotas

User tokens keep primary account quotas separate, but GitHub also imposes secondary limits that may affect shared infrastructure. GitPick cannot guarantee unlimited requests. Discovery uses a user-scoped 15-minute browser cache, prevents overlapping scans, and prefers GraphQL search. A GitHub authentication, permission, or rate-limit response stops the search instead of starting a REST fallback burst. Public comment POSTs are never automatically retried.

Manual requests retain per-user and per-repository anti-spam limits (by default five requests per user per day, two per repository per day, and a 30-minute repository cooldown). They do not consume the legacy shared 50-comment automation budget. Operators can explicitly set `GITPICK_MANUAL_SYSTEM_DAILY_LIMIT` if a deployment needs an additional system cap. These application limits are separate from GitHub's API quotas.
