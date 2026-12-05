# GitPick architecture

GitPick has a static React application on GitHub Pages and a Supabase backend. The optional local MCP package runs independently on the developer’s computer.

| Layer               | Owns                                                               | Calls                                          |
| ------------------- | ------------------------------------------------------------------ | ---------------------------------------------- |
| React application   | Navigation, profile preferences, comparison and contribution UI    | Supabase Auth and authenticated Edge Functions |
| Supabase Auth       | Sessions and GitHub sign-in identity                               | GitHub OAuth                                   |
| Edge Functions      | Input validation, identity checks, external requests, and recovery | PostgreSQL, GitHub, optional AI provider       |
| PostgreSQL          | Owned records, atomic reservations, state transitions, and quotas  | No browser-held service credentials            |
| Local MCP companion | Repository tools and local execution state                         | Local Git worktrees and supported IDE clients  |

## Frontend

`apps/web` uses React, TypeScript, Vite, and Tailwind. Routes are split into lazy-loaded modules. Discovery renders detailed cards; the contribution stages share a compact list with expandable details. `pipelineStage.ts` provides one classification for counts and rows.

Auth subscribes synchronously and loads the user profile separately with deduplication, stale-response protection, and retry. OAuth returns to the actual Pages directory entry, avoiding a callback through a missing static path. The Pages 404 handler restores direct app and docs routes.

Discovery cache keys include account and backend environment, with expiry and malformed-storage handling. The pipeline loads through one backend request. A failed request produces a retry state rather than a misleading empty list.

## Backend

Each user-facing Edge Function verifies the Supabase session. Posting and contribution verification also check the GitHub token’s account against the authenticated GitHub identity. The browser never receives service credentials.

`engage` saves the issue before reserving and sending a comment. The reservation is committed before the GitHub POST. A comment includes a request marker. The final database update confirms the comment and activates the task atomically. If the network outcome is uncertain, a read-only GitHub check can recover it without reposting.

`tracking` owns pipeline reads, stage changes, notes, PR links, and recovery. `sync` checks a bounded batch using the user’s GitHub token. It does not infer assignment from arbitrary comments or treat a closed issue as proof of merge.

## Deployment

Dev and Prod have separate Supabase projects and Pages paths. Frontend and backend releases have separate tags. Deploy and verify Dev before merging; production tags must originate from main. GitHub Pages remains the only frontend host.

## Failure boundaries

A Supabase session can outlive a GitHub provider token. Reconnecting GitHub refreshes external access; it should not erase saved work. A profile request failure is a retryable error, not evidence that onboarding was never completed.

GitHub and PostgreSQL cannot share a transaction. A durable reservation prevents a blind repost when the response is lost. Recovery requires request evidence; it does not infer success from a generic comment or an issue being closed.

The browser caches discovery separately by account and environment. Pages deployments replace the entry document and reference versioned JavaScript assets. Existing tabs keep their loaded code until reloaded.

See [API contracts](api.md), [Database ownership](database.md), and [Contribution lifecycle](contribution-lifecycle.md) for the corresponding implementation boundaries.
