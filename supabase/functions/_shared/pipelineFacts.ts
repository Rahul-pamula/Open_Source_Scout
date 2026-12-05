import { parseGitHubTarget } from "./githubTarget.ts";

export function parseIssueUrl(value: unknown) {
  if (typeof value !== "string") {
    throw new Error("400: A GitHub issue URL is required.");
  }
  const match =
    /^https:\/\/github\.com\/([^/?#]+)\/([^/?#]+)\/issues\/(\d+)\/?$/.exec(
      value.trim(),
    );
  if (!match) {
    throw new Error("400: Use https://github.com/owner/repo/issues/123");
  }
  const target = parseGitHubTarget(match[1], match[2], match[3]);
  return {
    ...target,
    url:
      `https://github.com/${target.owner.toLowerCase()}/${target.repo.toLowerCase()}/issues/${target.number}`,
  };
}
export function parsePullUrl(value: unknown) {
  if (typeof value !== "string") {
    throw new Error("400: A GitHub pull request URL is required.");
  }
  const match = /^https:\/\/github\.com\/([^/?#]+)\/([^/?#]+)\/pull\/(\d+)\/?$/
    .exec(value.trim());
  if (!match) {
    throw new Error("400: Use https://github.com/owner/repo/pull/123");
  }
  return parseGitHubTarget(match[1], match[2], match[3]);
}
export function findConfirmedComment(
  comments: { id: string; author: string; body: string }[],
  login: string,
  reservations: { idempotency_key: string; github_comment_id: string | null }[],
) {
  return comments.find((comment) =>
    comment.author.toLowerCase() === login.toLowerCase() &&
    reservations.some((record) =>
      record.github_comment_id === comment.id ||
      comment.body.includes(`<!-- gitpick:${record.idempotency_key} -->`)
    )
  );
}
export function githubProgress(
  assigned: boolean,
  pr?: { merged: boolean; state: string },
) {
  if (pr?.merged) {
    return {
      state: "COMPLETED",
      maintainer_assigned: assigned,
      under_review: false,
    };
  }
  if (pr?.state === "open") {
    return { state: "ACTIVE", maintainer_assigned: true, under_review: true };
  }
  if (assigned) {
    return { state: "ACTIVE", maintainer_assigned: true, under_review: false };
  }
  return null;
}
