import { submitEngagement } from "../_shared/submitEngagement.ts";
import { assertRequestEligibility } from "../_shared/requestEligibility.ts";
import { corsHeaders } from "../_shared/cors.ts";
import { requireAuth } from "../_shared/auth.ts";
import { createUserGitHubWriteClient } from "../_shared/github.ts";
import { parseGitHubTarget } from "../_shared/githubTarget.ts";
import { errorStatus } from "../_shared/httpError.ts";
import { idempotencyService } from "../_shared/idempotency.ts";
import { serviceClient, trackingService } from "../_shared/tracking.ts";
import { verifyGitHubIdentity } from "../_shared/pipelineRecovery.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  const respond = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  if (req.method !== "POST") {
    return respond({ error: "Method not allowed" }, 405);
  }
  try {
    const user = await requireAuth(req);
    const body = await req.json();
    const { owner, repo, number } = parseGitHubTarget(
      body.owner,
      body.repo,
      body.number,
    );
    const { draft, intent } = body;
    if (typeof draft !== "string" || !draft.trim() || draft.length > 10000) {
      return respond(
        { error: "Comment must contain 1–10,000 characters." },
        400,
      );
    }
    if (
      ![
        "REQUEST_ASSIGNMENT",
        "PROPOSE_SOLUTION",
        "ASK_CLARIFICATION",
        "EXPRESS_INTEREST",
      ].includes(intent)
    ) return respond({ error: "Invalid intent" }, 400);
    const github = createUserGitHubWriteClient(req);
    await verifyGitHubIdentity(github, user);
    const issue = await github.issueFacts(owner, repo, number);
    assertRequestEligibility(issue, intent, body.require_uncontested === true);
    const auth = req.headers.get("Authorization")!;
    const db = serviceClient();
    const result = await submitEngagement({
      save: () =>
        trackingService.saveIssue(auth, user.id, {
          external_url: issue.html_url,
          title: issue.title,
          claimed_via: "MANUAL",
        }),
      reserve: () =>
        idempotencyService.checkAndLockEngagement(
          auth,
          user.id,
          `${owner}/${repo}`,
          number,
          intent,
          draft,
          true,
        ),
      markUncertain: async (id) => {
        const { error } = await db.from("tasks").update({
          comment_status: "uncertain",
        }).eq("id", id).eq("user_id", user.id);
        if (error) throw error;
      },
      post: (body) => github.postComment(owner, repo, number, body),
      confirm: async (id, key, commentId) => {
        const { error } = await db.rpc("confirm_engagement", {
          p_user: user.id,
          p_task: id,
          p_key: key,
          p_comment: commentId,
        });
        if (error) throw error;
      },
    }, draft);
    return respond({ data: result });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Request failed";
    let status = errorStatus(error);
    if (message.includes("IDEMPOTENCY_ERROR")) status = 409;
    else if (message.includes("AUTONOMOUS_RATE_LIMIT")) status = 429;
    else if (message.includes("Unauthorized")) status = 401;
    return respond({ error: message }, status);
  }
});
