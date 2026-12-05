import { corsHeaders } from "../_shared/cors.ts";
import { requireAuth } from "../_shared/auth.ts";
import { createUserGitHubWriteClient } from "../_shared/github.ts";
import {
  reconcileTask,
  verifyGitHubIdentity,
} from "../_shared/pipelineRecovery.ts";
import { userClient } from "../_shared/tracking.ts";
import { errorStatus } from "../_shared/httpError.ts";
Deno.serve(async (req) => {
  const respond = (data: unknown, status = 200) =>
    new Response(JSON.stringify(data), {
      status,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return respond({ error: "Method not allowed" }, 405);
  }
  try {
    const user = await requireAuth(req);
    const auth = req.headers.get("Authorization")!;
    const github = createUserGitHubWriteClient(req);
    const login = await verifyGitHubIdentity(github, user);
    // Oldest checks first. A bounded batch protects GitHub quota and function duration.
    const { data, error } = await userClient(auth).from("tasks").select("id")
      .eq("user_id", user.id).in("state", ["QUEUED", "ACTIVE"]).order(
        "updated_at",
        { ascending: true },
      ).limit(5);
    if (error) throw error;
    const results = await Promise.allSettled(
      (data || []).map((t) =>
        reconcileTask(auth, user.id, t.id, github, login)
      ),
    );
    const errors = results.flatMap((r, index) =>
      r.status === "rejected"
        ? [{
          id: data![index].id,
          message: r.reason instanceof Error
            ? r.reason.message
            : "Check failed",
        }]
        : []
    );
    return respond({
      checked: results.length,
      errors,
      message:
        "Checked up to five active issues. Open an issue to check it individually.",
    });
  } catch (error) {
    return respond({
      error: error instanceof Error ? error.message : "Sync failed",
    }, errorStatus(error));
  }
});
