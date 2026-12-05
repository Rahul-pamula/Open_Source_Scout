# GitPick product quality

The product goal is a trustworthy path from finding a relevant issue to finishing a contribution. The older roadmap is an idea backlog, not a requirement to consolidate services or remove tables before those choices have been justified.

## Release criteria

- Sign-in stays in its environment. A failed profile request offers retry and never resets onboarding.
- GitHub comments use the caller's token. Engagement limits and duplicate protection are enforced atomically by the server.
- Private operational data is inaccessible to browser roles. Contribution history and state mutations respect ownership.
- Assignment, review, merge, drop, and restore survive reload. Unconfirmed requests remain visible.
- Normal pipeline loading makes one frontend request. Discovery requests have a deadline, use the caller's GitHub token, and preserve repository constraints during fallback.
- Unit tests, actual React tests, test typechecking, browser smoke tests, backend typechecking, and database isolation checks provide independent evidence.
- Changes reach Dev before merge. Production requires a separate release from main.

## Reliability implementation, December 2026

This branch implements callback routing through the real Pages directory entry point, profile retry states, request deduplication, account/environment-scoped discovery caching, strict repository diversity, pipeline request reduction, an application error screen, and visible unconfirmed requests. It repairs dossier startup and GitHub target validation, requires user tokens for the worker, adds server-owned atomic engagement reservations, restricts telemetry reads, and persists pipeline assignment metadata.

Database verification scripts in `supabase/tests/database/01_private_telemetry.sql`, `02_engagement_reservations.sql`, and `03_pipeline_persistence.sql` use transactions and roll back all fixtures. They test real role permissions, ownership, duplicate/rate limits, and persisted state transitions. Run them against Dev after applying migrations, or in a transaction containing the candidate migrations before deployment.

Browser tests use the built frontend and real Supabase client with intercepted auth/database responses. They cover callback exchange, profile failure/retry, request counts, and a mobile cancellation flow. They do not substitute for testing GitHub consent with a real account.

## Verification record

The initial Dev rollout (`dev-be-v0.1.13`, `dev-fe-v0.1.25`) passed live authenticated smoke checks using a temporary Supabase account, which was deleted after testing. Pipeline reads succeeded; malformed GitHub targets, private telemetry reads, and browser calls to the server-only reservation RPC were rejected.

Dependency updates remove the reported high/critical advisories, including the optional MCP's migration to Zod 4. The MCP typecheck, build, and 389 tests pass. The final audit still reports development-tool advisories in Tailwind typography's selector parser (moderate) and esbuild's Windows development server (low); these require targeted build-tool follow-up, not an untested forced downgrade.

## Next work, ordered by user impact

1. Measure real authenticated search, dossier, and claim latency in Dev before setting p50/p95 targets. Record upstream rate-limit behavior as well as total duration.
2. Make comment submission and pipeline tracking one recoverable server workflow. A network timeout after posting must never trigger an automatic duplicate comment; expose a reconciliation action for uncertain outcomes.
3. Validate all request payloads and externally rendered URLs centrally; add server AI quotas and deployment-compatible JWT checks. A permissive CORS policy alone does not bypass authentication, and BYOB origins must remain supported.
4. Finish maintainer-only assignment detection and PR reconciliation. Keep user-marked progress distinguishable from GitHub-verified status.
5. Unify pipeline storage through a data-preserving migration only after verifying real production records and consumers. Retire obsolete workspace functionality rather than rebuilding a vault the product no longer needs.
6. Extend keyboard, screen-reader, mobile, empty-state, and visual checks across discovery, profile editing, dossier, and the full contribution lifecycle.
7. Harden the optional local MCP independently: filesystem boundaries, subprocess execution, locking, packaging, and disk budgets.
8. Finish package/docs branding and evaluate the custom domain when the core flow is verified. Do not publish renamed packages before confirming compatibility and ownership.

## Operational findings

At audit time, Dev Auth used the GitPick URL; Prod Auth still used the old repository path. Both databases had public telemetry-read policies. Historic secret removal from Git HEAD did not prove that all historical copies were purged or credentials rotated. Track those verifications separately from application feature completion.
