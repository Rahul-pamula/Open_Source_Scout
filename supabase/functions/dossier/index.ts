import { consumeAI, validateAIInput } from "../_shared/aiQuota.ts";
import { HttpError } from "../_shared/httpError.ts";
import { serve } from "https://deno.land/std@0.177.0/http/server.ts";
import { corsHeaders } from "../_shared/cors.ts";
import { requireAuth } from "../_shared/auth.ts";
import { createGitHubClient } from "../_shared/github.ts";
import { groqEvaluator } from "../_shared/groq.ts";
import { claimDetector } from "../_shared/claimDetector.ts";

import { parseGitHubTarget } from "../_shared/githubTarget.ts";
import { errorStatus } from "../_shared/httpError.ts";

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const user = await requireAuth(req);
    const githubAdapter = createGitHubClient(req);

    if (req.method !== "POST") {
      return new Response(JSON.stringify({ error: "Method not allowed" }), {
        status: 405,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const body = await req.json();
    const { action } = body;

    if (action === "get_issue") {
      const { owner, repo, number } = parseGitHubTarget(
        body.owner,
        body.repo,
        body.number,
      );
      if (!owner || !repo || !number) {
        throw new Error("Missing owner, repo, or number");
      }
      const issue = await githubAdapter.fetchIssue(owner, repo, number);
      return new Response(JSON.stringify({ data: issue }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "get_comments") {
      const { owner, repo, number } = parseGitHubTarget(
        body.owner,
        body.repo,
        body.number,
      );
      const page = Math.max(1, Math.min(100, Number(body.page) || 1));
      if (!owner || !repo || !number) {
        throw new Error("Missing owner, repo, or number");
      }
      const comments = await githubAdapter.fetchIssueComments(
        owner,
        repo,
        number,
        page,
      );
      return new Response(JSON.stringify({ data: comments }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "generate_draft") {
      const { issue, comments, profile, intent } = body;
      if (!issue || !comments || !profile || !intent) {
        throw new Error("Missing issue, comments, profile, or intent");
      }
      validateAIInput(issue, profile);
      if (
        !Array.isArray(comments) || comments.length > 100 ||
        JSON.stringify(comments).length > 100000 ||
        ![
          "REQUEST_ASSIGNMENT",
          "PROPOSE_SOLUTION",
          "ASK_CLARIFICATION",
          "EXPRESS_INTEREST",
        ].includes(intent)
      ) throw new HttpError(400, "Invalid draft context");
      await consumeAI(user.id);
      const result = await groqEvaluator.generateCommentDraft(
        issue,
        comments,
        profile,
        intent,
      );
      return new Response(JSON.stringify({ data: result }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "claim_status") {
      const { issue, comments } = body;
      if (!issue || !comments) throw new Error("Missing issue or comments");
      validateAIInput(issue, "claim assessment");
      if (
        !Array.isArray(comments) || comments.length > 100 ||
        JSON.stringify(comments).length > 100000
      ) throw new HttpError(400, "Invalid comments");
      await consumeAI(user.id);
      const result = await claimDetector.detectClaimStatus(issue, comments);
      const isClaimed = result.claimStatus !== "NONE";
      return new Response(JSON.stringify({ data: { isClaimed } }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({ error: "Invalid action" }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error: any) {
    console.error("[dossier-function] Error:", error);
    return new Response(
      JSON.stringify({ error: error.message || "Internal Server Error" }),
      {
        status: errorStatus(error),
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      },
    );
  }
});
