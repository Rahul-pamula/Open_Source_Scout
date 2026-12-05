import { serviceClient, userClient } from "./tracking.ts";
import {
  findConfirmedComment,
  githubProgress,
  parseIssueUrl,
  parsePullUrl,
} from "./pipelineFacts.ts";
import type { GitHubAdapter } from "./github.ts";

export async function verifyGitHubIdentity(
  github: GitHubAdapter,
  user: {
    identities?: {
      provider: string;
      identity_data?: Record<string, unknown>;
    }[];
  },
) {
  const viewer = await github.viewer();
  const identity = user.identities?.find((i) => i.provider === "github");
  const id = identity?.identity_data?.provider_id ||
    identity?.identity_data?.sub;
  if (!id || String(id) !== String(viewer.id)) {
    throw new Error(
      "Unauthorized: Reconnect the GitHub account you used to sign in.",
    );
  }
  return viewer.login;
}

export async function reconcileTask(
  authHeader: string,
  userId: string,
  id: string,
  github: GitHubAdapter,
  login: string,
  linkedPr?: string,
) {
  const db = userClient(authHeader);
  const { data: task, error } = await db.from("tasks").select("*").eq("id", id)
    .eq("user_id", userId).single();
  if (error || !task) throw new Error("400: Issue not found.");
  const target = parseIssueUrl(task.external_url);
  const facts = await github.issueFacts(
    target.owner,
    target.repo,
    target.number,
  );
  if (facts.pull_request) {
    throw new Error("400: This URL is a pull request, not an issue.");
  }
  const admin = serviceClient();
  const { data: reservations, error: reservationError } = await admin.from(
    "engagement_log",
  ).select("idempotency_key,github_comment_id").eq("user_id", userId).eq(
    "repo_name",
    `${target.owner}/${target.repo}`.toLowerCase(),
  ).eq("issue_number", target.number);
  if (reservationError) throw reservationError;
  let confirmed = false;
  // Only evidence tied to this user's reservation can confirm a comment. A random reply cannot.
  if (reservations?.length) {
    for (let page = 1; page <= 5; page++) {
      const comments = await github.fetchIssueComments(
        target.owner,
        target.repo,
        target.number,
        page,
      );
      const match = findConfirmedComment(comments, login, reservations);
      if (match) {
        const reservation = reservations.find((r) =>
          r.github_comment_id === match.id ||
          match.body.includes(`<!-- gitpick:${r.idempotency_key} -->`)
        )!;
        const result = await admin.from("engagement_log").update({
          github_comment_id: match.id,
        }).eq("user_id", userId).eq(
          "idempotency_key",
          reservation.idempotency_key,
        );
        if (result.error) throw result.error;
        confirmed = true;
        break;
      }
      if (comments.length < 100) break;
    }
  }
  let pr;
  const prUrl = linkedPr || task.pr_url;
  if (prUrl) {
    const pull = parsePullUrl(prUrl);
    if (
      pull.owner.toLowerCase() !== target.owner.toLowerCase() ||
      pull.repo.toLowerCase() !== target.repo.toLowerCase()
    ) throw new Error("400: Link a pull request from this issue’s repository.");
    pr = await github.pullRequest(pull.owner, pull.repo, pull.number);
    if (pr.user?.login?.toLowerCase() !== login.toLowerCase()) {
      throw new Error("400: This pull request belongs to another contributor.");
    }
  }
  const assigned = (facts.assignees || []).some((a: { login: string }) =>
    a.login.toLowerCase() === login.toLowerCase()
  );
  const progress = githubProgress(assigned, pr);
  // Optimistic concurrency: do not overwrite a manual move made while GitHub was loading.
  const updates: Record<string, unknown> = {
    ...(pr ? { pr_url: pr.html_url } : {}),
    contribution_checklist: {
      ...task.contribution_checklist,
      github_checked_at: new Date().toISOString(),
      github_issue_state: facts.state,
    },
  };
  if (
    progress && task.state !== "CANCELLED" &&
    (task.state !== "COMPLETED" || progress.state === "COMPLETED")
  ) {
    updates.state = progress.state;
    updates.contribution_checklist = {
      ...task.contribution_checklist,
      ...progress,
      state_source: "github",
      github_checked_at: new Date().toISOString(),
      github_issue_state: facts.state,
    };
  }
  if (
    !progress && task.state === "ACTIVE" &&
    task.contribution_checklist?.state_source === "github"
  ) {
    updates.contribution_checklist = {
      ...task.contribution_checklist,
      maintainer_assigned: false,
      under_review: false,
      state_source: "github",
      github_checked_at: new Date().toISOString(),
      github_issue_state: facts.state,
    };
  }
  if (confirmed) {
    updates.comment_status = "confirmed";
    if (task.state === "QUEUED" && !updates.state) updates.state = "ACTIVE";
  }
  const { error: updateError, data: updated } = await db.from("tasks").update(
    updates,
  ).eq("id", id).eq("updated_at", task.updated_at).select("id");
  if (updateError) throw updateError;
  if (!updated?.length) {
    throw new Error(
      "400: This issue changed during the check. Please try again.",
    );
  }
  return {
    message: confirmed
      ? "Comment confirmed on GitHub. Your pipeline is up to date."
      : progress
      ? "GitHub progress verified. Your pipeline is up to date."
      : reservations?.length
      ? "No matching comment found in the checked conversation. The request remains saved; no new comment was posted."
      : "Checked GitHub. No assignment or linked pull request was found. No comment was posted.",
  };
}
