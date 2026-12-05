import { errorStatus } from "../_shared/httpError.ts";
import { corsHeaders } from "../_shared/cors.ts";
import { requireAuth } from "../_shared/auth.ts";
import {
  createGitHubClient,
  createUserGitHubWriteClient,
} from "../_shared/github.ts";
import {
  reconcileTask,
  verifyGitHubIdentity,
} from "../_shared/pipelineRecovery.ts";
import { parseIssueUrl } from "../_shared/pipelineFacts.ts";
import { trackingService } from "../_shared/tracking.ts";

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return new Response(
      JSON.stringify({ error: "Method not allowed" }),
      {
        status: 405,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      },
    );
  }

  try {
    const user = await requireAuth(req);
    const userId = user.id;

    const body = await req.json();
    const { action } = body;
    const authHeader = req.headers.get("Authorization")!;

    if (action === "list") {
      const { state, limit = 1000 } = body;
      const issues = await trackingService.getTasks(
        authHeader,
        userId,
        state,
        limit,
      );
      return new Response(
        JSON.stringify({ data: issues }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    if (action === "save") {
      const { issueData } = body;
      if (!issueData) throw new Error("400: Missing issueData payload");
      const tracked = await trackingService.saveIssue(
        authHeader as string,
        userId,
        issueData,
      );
      return new Response(
        JSON.stringify({ data: tracked }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    if (action === "reconcile" || action === "link_pr") {
      if (typeof body.id !== "string") {
        throw new Error("400: Issue ID is required");
      }
      const github = createUserGitHubWriteClient(req);
      const login = await verifyGitHubIdentity(github, user);
      const result = await reconcileTask(
        authHeader,
        userId,
        body.id,
        github,
        login,
        action === "link_pr" ? body.pr_url : undefined,
      );
      return new Response(JSON.stringify(result), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    if (action === "fetch_and_save") {
      const { owner, repo, number } = parseIssueUrl(body.github_url);
      const raw = await createGitHubClient(req).issueFacts(owner, repo, number);
      if (raw.pull_request) {
        throw new Error("400: Add an issue URL, not a pull request.");
      }
      const tracked = await trackingService.saveIssue(authHeader, userId, {
        external_url: raw.html_url,
        title: raw.title,
        claimed_via: "EXTERNAL",
      });
      return new Response(JSON.stringify({ data: tracked }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "update_state") {
      const { id, state } = body;
      if (!id || !state) throw new Error("Missing tracking ID or state");
      await trackingService.updateIssueState(authHeader, id, state);
      return new Response(
        JSON.stringify({ message: "State updated successfully" }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    if (action === "update_checklist") {
      const { id, checklist } = body;
      if (!id || !checklist) {
        throw new Error("Missing tracking ID or checklist");
      }

      await trackingService.updateIssueChecklist(
        authHeader as string,
        id,
        checklist,
      );

      return new Response(
        JSON.stringify({ message: "Checklist updated successfully" }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    if (action === "update_notes_url") {
      const { id, notes_url, interview_notes_url } = body;
      const targetUrl = notes_url !== undefined
        ? notes_url
        : interview_notes_url;
      if (!id || targetUrl === undefined) {
        throw new Error("Missing tracking ID or notes_url");
      }

      await trackingService.updateNotesUrl(authHeader as string, id, targetUrl);

      return new Response(
        JSON.stringify({ message: "Notes URL updated successfully" }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    return new Response(
      JSON.stringify({ error: "Invalid action" }),
      {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      },
    );
  } catch (error) {
    const err = error as Error;
    console.error("[tracking-function] Error:", err);

    if (err.message.startsWith("400:")) {
      return new Response(
        JSON.stringify({ error: err.message.substring(4).trim() }),
        {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        },
      );
    }

    return new Response(
      JSON.stringify({ error: err.message || "Internal Server Error" }),
      {
        status: errorStatus(error),
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      },
    );
  }
});
