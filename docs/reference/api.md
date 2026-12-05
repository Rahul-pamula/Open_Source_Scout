# API reference

Base URL: `https://PROJECT.supabase.co/functions/v1`. Browser calls send a Supabase bearer session and public API key. GitHub operations that act for the user also send `x-github-token`. Never substitute a service key in a browser call.

## Authentication

Requests use `POST` with JSON and these headers:

```http
Content-Type: application/json
apikey: <public-anon-key>
Authorization: Bearer <supabase-access-token>
x-github-token: <github-provider-token>
```

The final header is required for user GitHub writes and verified contribution checks. Keep these tokens out of logs and shared screenshots. The browser service modules are the recommended client implementation; these contracts also help debug a request.

## Tracking

POST `tracking` with an `action`:

| Action             | Fields                                                | Result                                                     |
| ------------------ | ----------------------------------------------------- | ---------------------------------------------------------- |
| `list`             | optional `state`, `limit` (1–1000)                    | `{ data: Task[] }`, newest first                           |
| `save`             | `issueData.external_url`, title, optional match score | Saves a shortlist item without posting                     |
| `fetch_and_save`   | `github_url`                                          | Fetches issue metadata and saves privately                 |
| `update_state`     | `id`, `state`                                         | Atomic stage and review-marker update                      |
| `update_notes_url` | `id`, `notes_url`                                     | Saves an HTTP(S) notes link; empty string removes it       |
| `update_checklist` | `id`, `checklist`                                     | Updates supported review/notes fields                      |
| `reconcile`        | `id`                                                  | Reads GitHub evidence; never posts a comment               |
| `link_pr`          | `id`, `pr_url`                                        | Verifies author and repository, links the PR and its state |

Allowed stage values: `DISCOVERED`, `EVALUATED`, `DRAFTED`, `ENGAGED`, `ASSIGNED`, `REVIEW`, `COMPLETED`, `REJECTED`.

### Save and update an issue

Example `tracking` payload; replace the repository and issue with a real public issue:

```json
{
  "action": "save",
  "issueData": {
    "external_url": "https://github.com/owner/repository/issues/123",
    "title": "Explain the expected behavior"
  }
}
```

Use the returned record ID in later requests:

```json
{ "action": "update_state", "id": "<task-uuid>", "state": "REVIEW" }
```

To verify a pull request:

```json
{
  "action": "link_pr",
  "id": "<task-uuid>",
  "pr_url": "https://github.com/owner/repository/pull/456"
}
```

The PR must belong to the authenticated GitHub account and the issue's repository. See [Contribution lifecycle](contribution-lifecycle.md) for stage semantics.

## Comment submission

POST `engage` with `owner`, `repo`, `number`, `draft`, and `intent`. Drafts must contain 1–10,000 characters. Supported intents are `REQUEST_ASSIGNMENT`, `PROPOSE_SOLUTION`, `ASK_CLARIFICATION`, and `EXPRESS_INTEREST`.

The server saves the task, reserves the request atomically, posts using the verified user token, and confirms tracking. It returns `{ data: { commentId, url, trackingPending } }`. `trackingPending` means the comment succeeded but the final tracking write needs recovery. Do not retry the POST automatically. Use `tracking/reconcile`.

Duplicate or unresolved requests return 409. Atomic limits default to 5 requests per user per 24 hours, 2 per repository, a 30-minute repository cooldown, and 50 system-wide. Operators can configure these values. Reservations count even when a network outcome is uncertain.

## Search

`search` accepts `repoQuery`, optional `fallbackRepoQuery`, a direct issue `query`, `issueFilters`, `minStars`, and `limit` (default 10). At least `repoQuery` or `query` is required. Example:

```json
{
  "repoQuery": "language:TypeScript stars:>=100 archived:false",
  "query": "is:issue is:open language:TypeScript no:assignee",
  "issueFilters": "is:open is:issue no:assignee comments:0",
  "minStars": 100,
  "limit": 10
}
```

The response contains `data` plus `meta.total_fetched`, `total_eligible`, `filtered_out`, and `stage`. Eligible results are capped at two issues per repository. The authenticated path prefers GraphQL, with REST fallback when necessary.

## Issue details and AI

`dossier` accepts an `action`:

| Action           | Input                                                     |
| ---------------- | --------------------------------------------------------- |
| `get_issue`      | `owner`, `repo`, `number`                                 |
| `get_comments`   | Same target plus optional `page`                          |
| `generate_draft` | `issue`, `comments`, profile text, and supported `intent` |
| `claim_status`   | `issue` and `comments`                                    |

`evaluate` accepts an `issue` or an `issues` array plus profile text. A batch contains 1–5 issues and returns per-item success or error entries. Check each entry even when the HTTP response is successful.

AI calls default to 30 units per rolling 24-hour window and 5 per minute per user. Operators can configure `GITPICK_AI_DAILY_LIMIT` and `GITPICK_AI_MINUTE_LIMIT`. Batches consume one unit per issue. A quota error does not disable ordinary issue browsing.

## Other endpoints

- `search`: profile-based GitHub issue discovery with caller-token support and bounded requests.
- `dossier`: issue facts, comments, optional draft generation, and claim assessment.
- `evaluate`: single or bounded batch AI evaluation; server-side quota applies.
- `sync`: checks up to five active/saved issues, returns checked count and per-issue errors.
- `worker`: compatibility endpoint for explicitly configured autonomy policies; not exposed as bulk posting in the current UI.
- `global-sync`: retired; authenticated service callers receive 410. User-token verification runs through `sync`.

## Errors and recovery

Errors return `{ error: string }`. Handle 400 invalid input, 401 expired/mismatched identity, 409 existing request, and 429 quota exhaustion explicitly. GitHub and AI calls have deadlines. A request timeout after a GitHub write is an uncertain result, not proof that nothing happened.

Recovery reads up to 500 comments and matches the authenticated author plus a known comment ID or request marker. If evidence is not found, it leaves the request unresolved. Legacy unmarked requests may require inspection of the GitHub conversation.
