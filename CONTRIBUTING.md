# Contributing to GitPick

Thank you for your interest in contributing to GitPick!

Please review our [Code of Conduct](CODE_OF_CONDUCT.md) and our [Coding Standards](CODING_STANDARDS.md) before participating in the community. All contributions must adhere to our zero-secrets policy and verification protocols.

## Project Structure

This repository uses a custom structure containing a web app and a CLI tool. The root `package.json` manages npm workspaces; run `npm ci` from the repository root.

- `apps/web`: The Vite/React frontend application.
- `packages/cli`: The Node.js command-line setup wizard.
- `supabase`: The database schema, edge functions, and configuration.
- `.scout/skills/`: Markdown files that provide context to the Scout AI (planned for 2.0).

---

## 🚦 Risk-Based Pull Request Workflow

We use a risk-based PR workflow to ensure security without slowing down simple contributions. As the repository maintainer, I explicitly retain the permission to merge PRs.

### Low-Risk PRs

**Examples**: README changes, documentation, typos, Code of Conduct updates, issue templates.

- **Workflow**: These changes use a lightweight review path. Please open a PR and wait for a maintainer review. If CI passes and the change is small, it will be merged quickly.

### High-Risk PRs

**Examples**: Database migrations, RLS, Auth, Supabase Edge Functions, MCP, `.scout/skills/`, GitHub CI workflows, `CODEOWNERS`, version bumps, security features.

- **Workflow**: These changes require strict validation.
  - **CI Success**: Your PR must pass all CI checks (lint, build, tests, security audit).
  - **CODEOWNERS Review**: Changes to protected paths (like `.github/` and `.scout/`) require explicit review.
  - **Maintainer Approval**: A maintainer must approve the PR before it can be merged.

---

## 🏷️ Branch, Dev Tag & Release Flow

To keep `main` and Production safe, follow this step-by-step flow:

1. **Create a feature branch** from `main` (e.g., `feat/issue-123-my-change`) and open a Pull Request targeting `main`.
2. **Verify locally** before pushing (`npm --prefix apps/web run lint && npm --prefix apps/web test && npm --prefix apps/web run build` for frontend, or `npm --prefix packages/scout-mcp test` for MCP).
3. **Test on Dev before merging (maintainers):** Push a `dev-fe-v*` or `dev-be-v*` tag from the feature branch to deploy to `/dev/` (`https://rahul-pamula.github.io/gitpick/dev/`) and Dev Supabase without touching `main` or Production.
4. **Merge PR into `main`:** Once CI passes and Dev is verified, squash-merge the PR into `main`.
5. **Release to Production (maintainers):** Push `prod-fe-v*` or `prod-be-v*` from `main` only after Dev verification succeeds.

> **Note for external contributors:** You only need to open a PR against `main` and pass CI checks. Maintainers handle `dev-*` and `prod-*` release tags.

---

## Development Setup

### 1. Prerequisites

- [Node.js](https://nodejs.org/) v20+
- [Supabase CLI](https://supabase.com/docs/guides/cli)
- [Docker](https://www.docker.com/) (For local Supabase testing)

### 2. Install Dependencies

You must install dependencies in the respective directories:

```bash
# Frontend
cd apps/web
npm install

# CLI
cd ../../packages/cli
npm install
```

### 3. Local Development

1. Copy `apps/web/.env.example` to `apps/web/.env.local` and fill in your **Dev** Supabase credentials (never commit `.env.local` or real secrets).
2. Start the frontend development server:

```bash
# Start the frontend development server
cd apps/web
npm run dev
```

## Testing & Quality

Before submitting a Pull Request, please ensure all automated checks pass locally. Our CI pipeline enforces these strictly on high-risk PRs.

### Linting & Building

```bash
cd apps/web
npm run lint
npm run build
```

### CLI Tests

```bash
cd packages/cli
node --test test/setup.test.js
```

### Database & RLS Tests

```bash
for test in supabase/tests/database/*.sql; do
  supabase db query --linked --file "$test"
done
```

### Security Audit

We run a custom security scanner to ensure credentials aren't accidentally exposed.

```bash
# From the repository root
node scripts/security-audit.js
```

## Submitting a Pull Request

1. Branch off `main`.
2. Commit your changes with descriptive messages.
3. Open a Pull Request on GitHub. Use the PR template and clearly identify your **Risk Level**.
4. The CI pipeline will automatically run linting, tests, and security audits.
5. A maintainer will review your code based on the risk-based workflow.
