# Local development

Run the frontend against a Dev Supabase project, or maintain a separate backend for your own installation. The hosted application does not require this setup.

## Prerequisites

- Node.js 22 or later and npm.
- Git and a GitHub account for contribution workflows.
- Deno 2 and the Supabase CLI when changing Edge Functions or the database.
- Docker if you run Supabase locally.

## Install and configure

From the repository root:

```bash
npm ci
cp apps/web/.env.example .env.local
npm --prefix apps/web run dev
```

Set the Dev project URL and public anon key in the repository-root `.env.local`. Never use a service-role key in a `VITE_` variable: Vite embeds those values in browser assets. Ensure the backend's Auth settings allow your local callback before testing OAuth locally.

The Vite configuration reads environment files from the repository root through `envDir`; an app-directory `.env.local` is not the configured source. Keep credentials out of Git, and use a dedicated Dev project when testing mutations.

## Find the right module

| Path                      | Responsibility                                        |
| ------------------------- | ----------------------------------------------------- |
| `apps/web/src/pages`      | Routes, contribution workspace, and documentation UI  |
| `apps/web/src/services`   | Browser API boundaries and error handling             |
| `apps/web/src/utils`      | Query construction, ranking, and stage classification |
| `docs`                    | Published documentation content                       |
| `supabase/functions`      | Authenticated APIs and shared backend logic           |
| `supabase/migrations`     | Timestamped database changes                          |
| `supabase/tests/database` | Transactional ownership and integrity checks          |
| `packages/scout-mcp`      | Optional local IDE companion                          |
| `packages/cli`            | Optional setup CLI                                    |

## Make a change

Branch from current `main`. Keep behavior and its documentation in the same PR. Add tests when they protect a meaningful contract, especially state transitions, permissions, and recovery. Review the [interface guidelines](interface-guidelines.md) for UI changes.

Run the [appropriate checks](testing.md), then follow the [release workflow](releases.md). Do not push directly to `main`.
