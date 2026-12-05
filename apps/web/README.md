# GitPick web application

The hosted React application provides GitHub sign-in, issue discovery, contribution tracking, and the user guide. It is deployed to GitHub Pages; Supabase runs the API and database.

## Development

Run `npm ci` from the repository root. Copy `apps/web/.env.example` to the repository-root `.env.local`, then configure the Dev project URL and public anon key. Never put a service credential in a `VITE_` variable.

```bash
npm --prefix apps/web run dev
npm --prefix apps/web test
npm --prefix apps/web run build -- --base=/gitpick/dev/
npm --prefix apps/web run test:e2e
```

Run these commands from the repository root. Browser tests expect a Dev-path build and start their own preview server.

## Main modules

- `contexts/AuthContext.tsx`: session/profile loading and recovery.
- `hooks/useIssueDiscovery.ts`: discovery queries, ranking, and caching.
- `pages/MissionControl.tsx`: shared pipeline state and actions.
- `pages/ContributionPage.tsx`: compact contribution lists and expandable details.
- `components/DossierPanel.tsx`: issue facts and reviewed comment submission.
- `pages/Docs.tsx`, `lib/documentation.ts`, and the root `docs/` directory: documentation published with the app.

See the [engineering index](../../docs/README.md) for API, database, security, and release details. Use [CONTRIBUTING.md](../../CONTRIBUTING.md) for the Dev → PR → production workflow.
