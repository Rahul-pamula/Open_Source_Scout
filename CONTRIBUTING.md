# Contributing to GitPick

Start with [Local development](docs/contributing/local-development.md). It covers prerequisites, environment configuration, and the repository layout. Follow the [Code of Conduct](CODE_OF_CONDUCT.md) and [Coding Standards](CODING_STANDARDS.md).

## Pull request workflow

1. Branch from current `main`. Never push directly to `main`.
2. Make a focused change and update the documentation for behavior you change.
3. Run the [appropriate tests and checks](docs/contributing/testing.md).
4. Open a PR describing the problem, resulting behavior, validation, and material limitations.
5. Deploy changed components to Dev with separate release tags and verify the published application.
6. Wait for CI and required maintainer/CODEOWNERS review, then squash-merge.
7. Release Production using separate tags from `main`, after Dev verification.

External contributors can stop after opening a PR and resolving review feedback. Maintainers manage deployments and merges. Database, authentication, RLS, MCP, security, and workflow changes need explicit maintainer review and validation of their affected boundaries.

## Before pushing

```bash
npm --prefix apps/web run lint
npm --prefix apps/web test
npm --prefix apps/web run build
node scripts/security-audit.js
```

Run the MCP build/tests when changing that package, and database/Edge Function checks when changing the backend. Pre-commit hooks format and lint staged files; they do not replace broader verification.

## Documentation and UI

- [Documentation index and conventions](docs/README.md)
- [Interface guidelines](docs/contributing/interface-guidelines.md)
- [Release procedure](docs/contributing/releases.md)

Keep credentials, temporary reports, and PR body drafts out of the repository. Use fictional placeholders in examples. Report vulnerabilities through the [security policy](SECURITY.md).
