# Open Source Scout

**Find uncontested open-source issues, match them to your stack, and track your PRs from claim to merge.**

[![Frontend](https://img.shields.io/badge/Frontend-React_19_%2B_Vite_8-18181B?style=flat&logo=react&logoColor=61DAFB)](https://react.dev)
[![Backend](<https://img.shields.io/badge/Backend-Supabase_(PostgreSQL)-10B981?style=flat&logo=supabase&logoColor=white>)](https://supabase.com)
[![Edge Runtime](https://img.shields.io/badge/Edge_Runtime-Deno_v2-18181B?style=flat&logo=deno&logoColor=white)](https://deno.land)
[![Local MCP](https://img.shields.io/badge/Local_MCP-Scout_MCP_v2.2.0-8B5CF6?style=flat&logo=anthropic&logoColor=white)](https://modelcontextprotocol.io)
[![Styling](https://img.shields.io/badge/Styling-Tailwind_CSS_v4-06B6D4?style=flat&logo=tailwindcss&logoColor=white)](https://tailwindcss.com)
[![Language](https://img.shields.io/badge/Language-TypeScript_5.8-3178C6?style=flat&logo=typescript&logoColor=white)](https://www.typescriptlang.org)

![Open Source Scout Preview](./docs/preview.png)

🔗 **Live App:** [rahul-pamula.github.io/Open_Source_Scout](https://rahul-pamula.github.io/Open_Source_Scout/)  
🧪 **Dev Preview:** [rahul-pamula.github.io/Open_Source_Scout/dev/](https://rahul-pamula.github.io/Open_Source_Scout/dev/)

---

## Why This Exists

Finding a good open-source issue on GitHub is noisy:

- Most issues in popular repos already have someone working on them in the comments (`"I'd like to work on this"`), even if no one is officially assigned.
- Raw GitHub search floods you with stale issues, `wontfix` threads, or 1-star test repos.
- Once you start contributing across 4–5 repos, tracking which issues you claimed, what's in PR review, and what you learned for interviews gets messy fast.

**Open Source Scout** solves that workflow end-to-end — sign in with GitHub in one click (Scout Cloud) or connect your own Supabase instance (BYOB).

---

## Core Capabilities

### 1. Language-First GraphQL Discovery

Instead of firing heavy multi-page REST crawls that hit rate limits, Scout runs a **single-call GitHub GraphQL** repo-first search tailored to your profile:

- **Experience Level Tiers:**
  - **Beginner:** `good first issue`, `documentation`, small bug fixes
  - **Intermediate:** `help wanted`, `enhancement`, `bug`
  - **Senior:** Unrestricted issues across active repos (architecture, performance, RFCs)
- **Repo Search Preferences:**
  - **Active Repos (`100+ ★`):** Maintained projects pushed recently where PRs actually get reviewed
  - **Global & Popular (`500+ ★`):** Higher-star projects and top orgs for strong portfolio signal
  - **Broad Fresh Search:** Open, unassigned issues across GitHub matching your languages
- **Smart Guardrails:** Orders by `CREATED_AT` (preferring freshly opened issues), filters out assigned/stale/spam issues, and caps results at **max 2 issues per repository** so one noisy repo never dominates your feed.

### 2. 100-Point Relevance & Contestation Scoring

Every discovered issue is scored client-side against your **languages, domains, and custom skills**, and checked for **contestation** (`Fresh 0 comments` vs `Discussion` vs `Contested / Claimed`) before you spend time reading the codebase.

### 3. Mission Control Kanban Pipeline

Track every opportunity through a clean lifecycle:
`Discovery` → `Claimed` → `Assigned` → `Review` → `Merged` → `Dropped`

Attach your own Google Docs / technical notes directly to merged PRs so your architecture decisions and trade-offs stay ready for engineering interviews.

### 4. Optional Local MCP Harness (`scout-mcp`)

For developers using **Cursor, Claude Desktop, Cline, or Windsurf**, `scout-mcp` runs locally over the Model Context Protocol:

- Provisions isolated `git worktrees` on dedicated branches so your main working tree stays clean
- Runs multi-language test suites (Node, Deno, Python, Rust, Go, Java/Kotlin, .NET)
- Enforces strict path boundaries and secret redaction

---

## Architecture Overview

```mermaid
flowchart LR
    U["Developer Profile (Languages, Tier, Repo Pref)"] --> G["Single-Call GitHub GraphQL"]
    G --> F["Edge Filter (Unassigned, Fresh, <=2/Repo)"]
    F --> S["100-Pt Relevance & Contestation Scorer"]
    S --> M["Mission Control Kanban (Supabase + RLS)"]
    M -. "Optional Local Execution" .-> MCP["Scout MCP (Isolated Git Worktrees)"]
```

---

## Quick Start

### Option A: Cloud Dashboard (Recommended)

1. Open **[Open Source Scout](https://rahul-pamula.github.io/Open_Source_Scout/)**.
2. Click **Sign in with GitHub**.
3. Pick your **Experience Level**, **Languages / Domains** (plus any custom skills), and **Repo Search Preference** in Profile & Settings.
4. Click **Scan Now** in Mission Control.

### Option B: Self-Hosted / BYOB Backend

Host your own Supabase project (free tier works):

```bash
npx open-source-scout setup
```

Then click **BYOB Setup** on the landing page to connect your Supabase URL and anon key.

---

## Optional Feature: Local MCP Server (IDE Integration)

Want your AI coding assistant (**Cursor, Claude Desktop, Cline, or Windsurf**) to work on claimed issues inside isolated local `git worktrees`? Add Scout MCP to your IDE's MCP config:

```json
{
  "mcpServers": {
    "scout": {
      "command": "npx",
      "args": ["-y", "open-source-scout-mcp"]
    }
  }
}
```

See the [MCP Client Setup Guide](./packages/scout-mcp/docs/CLIENT_SETUP_GUIDE.md) for details.

---

## Documentation

| Document                                                            | Description                                                   |
| :------------------------------------------------------------------ | :------------------------------------------------------------ |
| [Engineering Roadmap](./docs/ROADMAP_TODO.md)                       | Roadmap (Phases 0–9, including `gitpick.it` launch milestone) |
| [System Architecture](./docs/ARCHITECTURE.md)                       | Cloud/BYOB web app + Local Scout MCP architecture             |
| [Database Schema](./docs/DB_SCHEMA.md)                              | PostgreSQL tables and Row-Level Security (RLS) policies       |
| [State Machine](./docs/STATE_MACHINE.md)                            | Issue pipeline states and transitions                         |
| [Security](./docs/SECURITY.md)                                      | OAuth token scoping, zero-secrets design, and MCP sandboxing  |
| [API Reference](./docs/API.md)                                      | Supabase Edge Functions and request contracts                 |
| [MCP Client Setup](./packages/scout-mcp/docs/CLIENT_SETUP_GUIDE.md) | Setup for Cursor, Claude Desktop, Cline, and Windsurf         |

---

## Environments & Tag-Driven Releases

Deployments are separated into **Dev** and **Prod** via [release-tags.yml](./.github/workflows/release-tags.yml):

| Tag Pattern  | Target        | URL / Environment                                       |
| :----------- | :------------ | :------------------------------------------------------ |
| `dev-fe-v*`  | Dev Frontend  | `https://rahul-pamula.github.io/Open_Source_Scout/dev/` |
| `dev-be-v*`  | Dev Backend   | Dev Supabase (migrations + Edge Functions)              |
| `prod-fe-v*` | Prod Frontend | `https://rahul-pamula.github.io/Open_Source_Scout/`     |
| `prod-be-v*` | Prod Backend  | Prod Supabase (migrations + Edge Functions)             |

---

## Contributing & License

Contributions are welcome — see [CONTRIBUTING.md](./CONTRIBUTING.md) and [CODE_OF_CONDUCT.md](./CODE_OF_CONDUCT.md).  
Licensed under the [MIT License](./LICENSE).
