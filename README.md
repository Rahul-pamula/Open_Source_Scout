# GitPick

Find a suitable open-source issue, review it, and follow your contribution through to merge.

**[Open GitPick](https://rahul-pamula.github.io/gitpick/)** · **[User guide](https://rahul-pamula.github.io/gitpick/docs)** · **[Dev preview](https://rahul-pamula.github.io/gitpick/dev/)**

## How it works

1. Sign in with GitHub and add your languages, experience, and interests.
2. Compare detailed issue cards in Discovery. Save promising issues privately.
3. Review the conversation and your exact comment before requesting assignment.
4. Follow Saved → Claimed → Assigned → Review → Merged in a compact contribution list.
5. Link your PR, check progress on GitHub, and keep notes about what you learned.

GitPick distinguishes progress marked by you from progress checked on GitHub. A request is not an assignment; a closed issue is not proof that your PR merged. Uncertain comment requests have a recovery action that does not post again.

## Run locally

Requires Node.js 22+ and npm. Install from the repository root:

```bash
npm ci
cp apps/web/.env.example .env.local
npm --prefix apps/web run dev
```

Configure the Dev Supabase URL and public anon key in the repository-root `.env.local`. Never put a service-role key in a frontend environment variable.

```bash
npm --prefix apps/web test
npm --prefix apps/web run build -- --base=/gitpick/dev/
npm --prefix apps/web run test:e2e
```

## Architecture and deployment

React, TypeScript, Vite, and Tailwind power the static frontend on GitHub Pages. Supabase provides Auth, PostgreSQL, and Deno Edge Functions. Dev and Prod use separate projects and frontend paths.

Always branch from main, verify locally, deploy Dev with separate backend/frontend tags, verify Dev, and merge through a passing PR. Production requires separate tags from main. See [CONTRIBUTING.md](CONTRIBUTING.md).

## Documentation

- [Engineering index](docs/README.md)
- [Architecture](docs/reference/architecture.md)
- [API contracts](docs/reference/api.md)
- [Database and migration strategy](docs/reference/database.md)
- [Security](docs/reference/security.md)
- [Testing and verification](docs/contributing/testing.md)
- [Roadmap](docs/project/roadmap.md)

## Optional local companion

`packages/scout-mcp` provides local MCP tools for IDE agents and isolated Git worktrees. The existing package name remains `open-source-scout-mcp` for compatibility. The web app does not require it. See the [client setup guide](packages/scout-mcp/docs/CLIENT_SETUP_GUIDE.md).

Repository code and tests can execute local commands. Use an isolated environment for untrusted projects and review changes before submitting them.

Licensed under [MIT](LICENSE).
