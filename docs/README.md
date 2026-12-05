# GitPick documentation

Start with the [browser guide](https://rahul-pamula.github.io/gitpick/docs). Its source lives in [apps/web/src/content/user-guide](../apps/web/src/content/user-guide), and is published with the application on GitHub Pages.

## Engineering reference

- [Architecture](ARCHITECTURE.md): request flow, ownership, and deployment boundaries.
- [Database](DB_SCHEMA.md): active tables, migration strategy, and archives.
- [API](API.md): request contracts, error handling, and recovery.
- [Contribution lifecycle](STATE_MACHINE.md): how browser stages map to persisted state.
- [Security](SECURITY.md): authentication, tokens, permissions, and remaining boundaries.
- [Product quality](PRODUCT_QUALITY.md): verification criteria and current limitations.
- [Roadmap](ROADMAP_TODO.md): prioritized work, not a promise of implemented features.
- [Contributing](../CONTRIBUTING.md): local checks and release workflow.
- [MCP setup](../packages/scout-mcp/docs/CLIENT_SETUP_GUIDE.md): optional local companion.

Documentation describes shipped behavior. Update the relevant contract in the same PR as a behavior change. Old implementation proposals and public testing reports were retired; Git history retains their previous contents.
