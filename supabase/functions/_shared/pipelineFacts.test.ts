import {
  findConfirmedComment,
  githubProgress,
  parseIssueUrl,
  parsePullUrl,
} from "./pipelineFacts.ts";
const assert = (value: unknown) => {
  if (!value) throw new Error("Assertion failed");
};
Deno.test("Issue identity includes the repository and rejects unsafe URLs", () => {
  assert(
    parseIssueUrl("https://github.com/Owner/Repo/issues/7").url ===
      "https://github.com/owner/repo/issues/7",
  );
  for (
    const url of [
      "https://evil.test/o/r/issues/1",
      "javascript:alert(1)",
      "https://github.com/o/r/pull/1",
      "https://github.com/o/r/issues/1?x=2",
      "https://github.com/o/../issues/1",
    ]
  ) {
    let rejected = false;
    try {
      parseIssueUrl(url);
    } catch {
      rejected = true;
    }
    assert(rejected);
  }
  assert(parsePullUrl("https://github.com/o/r/pull/2").number === 2);
});
Deno.test("Recovery requires the matching author and reservation evidence", () => {
  const reservations = [{ idempotency_key: "abc", github_comment_id: null }];
  assert(
    !findConfirmedComment(
      [{ id: "1", author: "mallory", body: "<!-- gitpick:abc -->" }],
      "alice",
      reservations,
    ),
  );
  assert(
    !findConfirmedComment(
      [{ id: "1", author: "alice", body: "I would like to work on this" }],
      "alice",
      reservations,
    ),
  );
  assert(
    findConfirmedComment(
      [{ id: "1", author: "Alice", body: "Request\n<!-- gitpick:abc -->" }],
      "alice",
      reservations,
    )?.id === "1",
  );
  assert(
    findConfirmedComment(
      [{ id: "2", author: "alice", body: "Legacy request" }],
      "alice",
      [{ idempotency_key: "legacy", github_comment_id: "2" }],
    )?.id === "2",
  );
});
Deno.test("Merge requires PR evidence; assignment and review stay distinct", () => {
  assert(githubProgress(false) === null);
  assert(githubProgress(true)?.maintainer_assigned === true);
  assert(githubProgress(false, { state: "closed", merged: false }) === null);
  assert(
    githubProgress(true, { state: "open", merged: false })?.under_review ===
      true,
  );
  assert(
    githubProgress(false, { state: "closed", merged: true })?.state ===
      "COMPLETED",
  );
});
