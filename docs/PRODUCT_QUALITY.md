# Product quality and release evidence

GitPick should make it clear what is saved, what was posted, what a maintainer assigned, and what was actually merged. Product claims must follow the available evidence.

## Acceptance criteria

- Sign-in stays within the selected Dev/Prod environment; profile failures offer recovery.
- Discovery retains complete comparison cards. Contribution stages share compact expandable rows.
- Counts and lists use the same stage classifier. Saved requests are separate from claims.
- Every comment is reviewed before submission in the browser. Server reservations precede the external write.
- Timeouts never trigger automatic reposting. Recovery checks the authenticated author and known request evidence.
- Review transitions are atomic. Dropped items can be restored without posting. Manual progress is labeled honestly.
- Database consolidation preserves issues and history. Retired records remain in a private archive.
- Errors, keyboard expansion, mobile layouts, documentation navigation, and recovery are tested.

## Contribution workspace verification

Before Dev deployment, the candidate migration was executed inside rollback transactions against both live projects. Production reconciliation preserved all 54 unique issues and retained 47 original legacy rows. Database tests cover owner access, cross-user denial, service-only confirmation, duplicate/rate limits, AI quotas, and atomic review/drop/restore.

The frontend checks include 160 unit tests (after retiring tests for unused workspace/vault helpers), 15 React/service tests, typechecking, and a production build. Six browser tests exercise auth recovery, compact pipeline navigation and stage movement, mobile width, keyboard expansion, and documentation navigation, hosted setup guidance, and explicit custom-draft submission. Browser backend responses are intercepted; they do not replace live API checks or real GitHub consent.

The documentation route’s compressed JavaScript decreased from approximately 126 KB to 53 KB after removing unused syntax-highlighting and raw-HTML dependencies. This is a bundle-size measurement, not an authenticated latency claim.

Backend checks include typechecking all Edge Functions and tests for URL validation, author/reservation evidence, PR-state classification, and comment submission ordering and uncertain outcomes. Release workflows also run rollback-only SQL checks after migrations.

## Limits to keep visible

- Real GitHub consent and posting are not exercised by automated browser fixtures. No comments are posted to other projects for testing.
- Recovery checks at most 500 comments. Some legacy requests have no marker or recorded comment ID and cannot be verified automatically.
- PR verification currently needs an explicit PR link. The header sync checks a bounded five-issue batch.
- GitHub and AI latency depends on upstream limits and cold starts. Representative authenticated latency objectives still need measurement.
- Lint passes with existing warnings. Dependency audit retains two moderate development-tool advisories and one low advisory; no high or critical advisories were reported.
- Optional MCP security and packaging work remains separate from the browser release. Worktrees are not a complete OS sandbox.
- Archived user data is preserved; retention and permanent deletion require a separate policy.

## Live Dev checks

The Dev release passed real-session API checks with a temporary account, including saves with the same issue number in different repositories, review/merge/drop/restore, private quota/telemetry denial, and server-only reservation permissions. The account and fixtures were deleted afterward. Three warm pipeline requests took 513–924 ms; the initial request took about 3 seconds. These are a small sample, not a latency service-level objective.
