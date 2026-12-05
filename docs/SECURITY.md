# Security model

## Authentication and ownership

User-facing Edge Functions verify sessions through Supabase Auth. PostgreSQL policies restrict profiles, tasks, and contribution history to their owners. Browser roles cannot write engagement reservations or read private operational tables and archives.

GitHub writes and verification require the caller’s GitHub token. Its GitHub account ID must match the GitHub identity attached to the authenticated Supabase account. Tokens are never embedded in frontend builds. Public anon keys are not service credentials.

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
