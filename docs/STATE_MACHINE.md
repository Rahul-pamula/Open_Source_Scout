# Contribution lifecycle

The UI separates discovery from saved work. Browser stage names are not the local MCP execution state machine.

| UI stage | Persisted task state | Additional condition                  |
| -------- | -------------------- | ------------------------------------- |
| Saved    | `QUEUED`             | May have an uncertain comment request |
| Claimed  | `ACTIVE`             | No assignment marker                  |
| Assigned | `ACTIVE`             | Assignment marker, review false       |
| Review   | `ACTIVE`             | Assignment and review markers true    |
| Merged   | `COMPLETED`          | User-marked or verified via linked PR |
| Dropped  | `CANCELLED`          | Retained for restoration              |

`set_pipeline_state` updates state and review markers atomically under caller ownership rules. Moving back from Review to Assigned clears the review marker. Restoring a dropped issue returns it to Saved and does not post a comment.

`comment_status` is independent: `saved`, `pending`, `uncertain`, or `confirmed`. Confirmation requires a successful GitHub response or recovery evidence tied to the user’s reservation. Existing historical stages are preserved during consolidation; they are not retroactively presented as verified.

A verified GitHub assignment or linked PR updates `state_source` to `github`. Manual stage controls mark it `user`. Sync does not turn a random commenter’s approval into assignment, and a closed issue alone does not prove a contribution merged.
