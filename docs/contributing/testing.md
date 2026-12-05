# Testing and verification

Use checks that exercise user-visible behavior and system boundaries. A passing build establishes type and bundling correctness; it does not establish a successful real GitHub consent flow or external write.

## Frontend checks

Run from the repository root:

```bash
npm --prefix apps/web run lint
npm --prefix apps/web test
npm --prefix apps/web run build -- --base=/gitpick/dev/
npm --prefix apps/web run test:e2e
```

The test command includes test typechecking, utility tests, and React/service tests. Browser tests cover auth recovery, contribution navigation, explicit draft submission, and documentation routes. Their backend responses are intercepted so they never post comments to real projects.

## Backend checks

```bash
for function in supabase/functions/*/index.ts; do
  deno check "$function"
done
```

Run the focused Deno tests for changed modules. Verify request validation, caller identity, reservation ordering, quota boundaries, and uncertain-write recovery when changing those contracts.

## Database changes

Check which project the CLI is linked to before executing any SQL. Database suites in `supabase/tests/database` create fixtures in transactions and roll them back.

```bash
for test in supabase/tests/database/*.sql; do
  supabase db query --linked --file "$test"
done
```

Rehearse a candidate migration in a rollback transaction before applying it to Dev. Confirm ownership, cross-user denial, preserved records, foreign keys, and service-only permissions. Never edit a migration already applied to a shared environment.

## Live acceptance

After a Dev release, verify direct routes, refresh, mobile width, keyboard navigation, error states, and correct environment binding. Exercise saved records and transitions with disposable fixtures, then remove them. Do not test posting on another project's issues.

For OAuth, distinguish checking the generated authorization URL from completing consent with a real account. For latency, report sample size and cold/warm behavior; a handful of requests is not a p95 objective.

## Other packages and credentials

Run the MCP package's build and tests when changing it. Run `node scripts/security-audit.js` before publishing changes that touch configuration or documentation examples.

Check CI on the exact PR head and verify the deployed Dev artifact before merging. See [Releases](releases.md).
