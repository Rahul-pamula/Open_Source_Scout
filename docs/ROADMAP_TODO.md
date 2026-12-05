# GitPick delivery roadmap

Prioritize a trustworthy contribution workflow over a target number of tables or services. This document lists behavior and evidence, not speculative architecture requirements.

## Implemented in the contribution workspace release

- Detailed Discovery cards and shared compact contribution lists with expansion, grouping, sorting, and search.
- Separate Saved and Claimed counts; contextual request recovery instead of a large warning block.
- Reviewed comment submission coordinated on the backend, durable reservation, and read-only recovery.
- Verified GitHub identity for user actions; assignment and linked-PR status checks.
- Atomic Review transitions, honest user-marked progress, and recoverable Dropped records.
- Canonical tasks with data-preserving legacy migration and private archives.
- Current user guides published inside the Pages application, and consolidated engineering references.

## Release evidence

See [Product quality](PRODUCT_QUALITY.md) for checks, limitations, and the validation record. A checked feature is not a guarantee of zero defects.

## Next measurable improvements

1. Collect representative authenticated search, dossier, and pipeline latency samples and set p50/p95 objectives based on those samples.
2. Extend recovery beyond the bounded 500-comment window and define an operator-assisted process for unresolved legacy requests.
3. Add automatic linked-PR discovery from GitHub relationships; currently the user supplies a PR URL.
4. Expand accessibility coverage and real-account OAuth acceptance checks across supported browsers.
5. Independently harden local MCP filesystem boundaries, locking, packaging, and resource limits.
6. Establish archive retention and user-data export/deletion procedures before removing retained records.
7. Complete package branding only after ownership and compatibility are confirmed. Evaluate a custom domain separately; the current frontend remains on GitHub Pages.
