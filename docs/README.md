# GitPick documentation

Practical guides for finding open-source work, managing contributions, and developing GitPick. These Markdown files also power the [documentation website](https://rahul-pamula.github.io/gitpick/docs); changes are published with the frontend release.

## Start here

| You want to…                             | Read                                                         |
| ---------------------------------------- | ------------------------------------------------------------ |
| Make your first contribution             | [Quickstart](getting-started/quickstart.md)                  |
| Get recommendations that fit your skills | [Your profile](getting-started/profile.md)                   |
| Compare opportunities                    | [Find an issue](guides/find-issues.md)                       |
| Follow a request through to merge        | [Manage contributions](guides/manage-contributions.md)       |
| Recover from a sign-in or request error  | [Troubleshooting](guides/troubleshooting.md)                 |
| Understand access and stored data        | [Privacy and permissions](guides/privacy-and-permissions.md) |

## Build and operate GitPick

- [Local development](contributing/local-development.md) — installation, environment, and project structure.
- [Testing](contributing/testing.md) — meaningful checks and what they establish.
- [Releases](contributing/releases.md) — Dev verification, pull requests, and production tags.
- [Interface guidelines](contributing/interface-guidelines.md) — interaction and accessibility conventions.
- [Architecture](reference/architecture.md) — request paths and service responsibilities.
- [API reference](reference/api.md) — requests, responses, and failure recovery.
- [Database](reference/database.md) — ownership, active tables, and private archives.
- [Contribution lifecycle](reference/contribution-lifecycle.md) — persisted state and GitHub evidence.
- [Security](reference/security.md) — trust boundaries and external writes.

## Optional setups and planned work

- [Your own backend](advanced/own-backend.md)
- [Local MCP companion](advanced/local-mcp.md)
- [Roadmap](project/roadmap.md)

## Documentation conventions

Use descriptive, lowercase, hyphen-separated filenames. Put a guide in the section that matches its reader's task. Each page needs one title, a clear outcome, concrete steps or contracts, and links to related topics. Describe released behavior; put proposals in the roadmap. Never include credentials or temporary release reports.

The website navigation is defined in `apps/web/src/lib/documentation.ts`. Add new pages there, use relative Markdown links between documents, and verify both GitHub rendering and the published Pages routes. Preserve aliases when moving published pages.
