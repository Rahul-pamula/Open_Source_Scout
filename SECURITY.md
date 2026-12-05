# Security policy

GitPick provides a hosted browser application with Supabase services. Self-hosted backends and the local MCP companion are optional and have separate operational responsibilities.

## Supported code

Security fixes are maintained on the current `main` branch and released through Dev verification and production tags. Self-hosted operators must apply compatible application updates and database migrations. Local companion users must update their installed package separately.

## Report a vulnerability

Use the repository's **Security → Report a vulnerability** action when private reporting is available. Do not open a public issue containing exploit details, tokens, user data, or service credentials. If private reporting is unavailable, ask the maintainer for a private reporting channel without disclosing sensitive details.

Include affected versions or commits, the environment, reproduction steps with redacted examples, and the expected security boundary. Authentication bypass, cross-user access, unsafe external writes, and local code-execution boundaries are particularly relevant.

For implemented protections and known boundaries, read the [security model](docs/reference/security.md).
