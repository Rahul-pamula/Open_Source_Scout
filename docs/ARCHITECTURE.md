# GitPick architecture

GitPick has a static React application on GitHub Pages and a Supabase backend. The optional local MCP package runs independently on the developer’s computer.

```mermaid
flowchart LR
    Browser[React on GitHub Pages] --> Auth[Supabase Auth]
    Browser --> Edge[Authenticated Edge Functions]
    Edge --> DB[PostgreSQL with ownership policies]
    Edge --> GitHub[GitHub API]
    Edge --> AI[Optional AI provider]
```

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
