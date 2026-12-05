# Roadmap

This page separates released behavior from planned improvements. Priorities follow contribution reliability, usability, and measured performance; they are not commitments to a delivery date.

## Available today

- Profile-based discovery with complete comparison cards and at most two issues per repository.
- A private Saved shortlist and consistent, expandable contribution lists.
- Reviewed comment submission with durable reservations and read-only recovery.
- GitHub identity checks, assignment verification, and explicit PR linking.
- Manual stage tracking with clear evidence labels, restoration, and contribution notes.
- One canonical task store with private archives preserving legacy records.
- Browser documentation hosted alongside the application on GitHub Pages.

## Next: reliability and measurement

| Work                              | Completion criterion                                                                         |
| --------------------------------- | -------------------------------------------------------------------------------------------- |
| Authenticated latency measurement | Representative search, dossier, and pipeline samples with p50/p95 objectives                 |
| Wider request recovery            | A defined process for threads beyond 500 comments and legacy requests without markers        |
| PR discovery                      | Reliable author/repository matching from GitHub relationships without requiring a pasted URL |
| Accessibility coverage            | Keyboard, screen-reader, and supported-browser checks for the complete contribution journey  |
| Account lifecycle                 | Documented data export, deletion, and archive retention procedures                           |

## Optional companion work

The local MCP companion needs independent filesystem, locking, resource-limit, and packaging hardening. Git worktrees do not provide an operating-system sandbox. Package renaming must preserve compatibility and confirm registry ownership before release.

## Hosting and branding

The frontend remains on GitHub Pages. A custom domain can be evaluated separately with DNS, HTTPS, and Auth redirect checks. An `.it` domain also requires checking registrar eligibility rules; no custom-domain migration is required to use GitPick today.

See [Testing](../contributing/testing.md) for how improvements are verified and [Releases](../contributing/releases.md) for how they ship.
