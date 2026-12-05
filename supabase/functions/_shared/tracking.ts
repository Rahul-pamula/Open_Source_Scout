import { getSecret } from "./secrets.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import type { Task } from "./types.ts";
import { parseIssueUrl } from "./pipelineFacts.ts";

export function userClient(authHeader: string) {
  return createClient(
    getSecret("SUPABASE_URL"),
    getSecret("SUPABASE_ANON_KEY"),
    { global: { headers: { Authorization: authHeader } } },
  );
}
export function serviceClient() {
  return createClient(
    getSecret("SUPABASE_URL"),
    getSecret("SUPABASE_SERVICE_ROLE_KEY"),
  );
}
export class TrackingService {
  async saveIssue(
    authHeader: string,
    userId: string,
    input: any,
  ): Promise<Task> {
    const target = parseIssueUrl(input.external_url || input.github_issue_url);
    const db = userClient(authHeader);
    const payload = {
      user_id: userId,
      platform: "github",
      external_url: target.url,
      external_id: target.url,
      title: typeof input.title === "string"
        ? input.title.slice(0, 500)
        : `${target.owner}/${target.repo} #${target.number}`,
      repo_name: `${target.owner}/${target.repo}`,
      state: "QUEUED",
      claimed_via: input.claimed_via || "MANUAL",
      match_score: Number.isFinite(input.match_score)
        ? Math.round(Math.max(0, Math.min(100, input.match_score)))
        : null,
    };
    const existing = await db.from("tasks").select("*").eq("user_id", userId)
      .eq("external_url", target.url).eq("platform", "github").maybeSingle();
    if (existing.error) throw existing.error;
    if (existing.data) return existing.data;
    const { data, error } = await db.from("tasks").insert(payload).select()
      .single();
    if (error?.code === "23505") {
      const retry = await db.from("tasks").select("*").eq("user_id", userId).eq(
        "external_url",
        target.url,
      ).eq("platform", "github").single();
      if (retry.error) throw retry.error;
      return retry.data;
    }
    if (error) throw error;
    return data;
  }
  async getTasks(
    authHeader: string,
    userId?: string,
    state?: string,
    limit = 1000,
  ): Promise<Task[]> {
    const db = userClient(authHeader);
    const size = Math.max(
      1,
      Math.min(1000, Number.isInteger(limit) ? limit : 1000),
    );
    let query = db.from("tasks").select("*").order("updated_at", {
      ascending: false,
    }).limit(size);
    if (userId) query = query.eq("user_id", userId);
    const { data, error } = await query;
    if (error) throw error;
    const mapped = (data || []).map((t) => ({
      ...t,
      github_issue_url: t.external_url,
      state: t.state === "ACTIVE"
        ? (t.contribution_checklist?.maintainer_assigned
          ? "ASSIGNED"
          : "ENGAGED")
        : t.state === "QUEUED"
        ? "DISCOVERED"
        : t.state === "CANCELLED"
        ? "REJECTED"
        : t.state,
    }));
    return state ? mapped.filter((t) => t.state === state) : mapped;
  }
  async updateIssueState(
    authHeader: string,
    id: string,
    state: string,
  ): Promise<Task> {
    const { data, error } = await userClient(authHeader).rpc(
      "set_pipeline_state",
      { p_id: id, p_state: state },
    );
    if (error) throw new Error(`400: ${error.message}`);
    return data;
  }
  async updateIssueChecklist(
    authHeader: string,
    id: string,
    checklist: any,
  ): Promise<void> {
    if (
      !checklist || typeof checklist !== "object" || Array.isArray(checklist)
    ) throw new Error("400: Invalid checklist");
    const permitted = Object.fromEntries(
      Object.entries(checklist).filter(([key]) =>
        ["under_review", "interview_notes_url"].includes(key)
      ),
    );
    if ("interview_notes_url" in permitted) {
      validateNotes(permitted.interview_notes_url);
    }
    const db = userClient(authHeader);
    const { data: task, error: readError } = await db.from("tasks").select(
      "contribution_checklist",
    ).eq("id", id).single();
    if (readError) throw new Error("400: Task not found");
    const { error } = await db.from("tasks").update({
      contribution_checklist: {
        ...task.contribution_checklist,
        ...permitted,
        state_source: "user",
      },
      ...("interview_notes_url" in permitted
        ? { interview_notes_url: permitted.interview_notes_url }
        : {}),
    }).eq("id", id);
    if (error) throw error;
  }
  async updateNotesUrl(
    authHeader: string,
    id: string,
    url: string,
  ): Promise<void> {
    validateNotes(url);
    await this.updateIssueChecklist(authHeader, id, {
      interview_notes_url: url,
    });
  }
}
function validateNotes(value: unknown) {
  if (typeof value !== "string" || value.length > 2048) {
    throw new Error("400: Invalid notes URL");
  }
  if (!value) return;
  try {
    if (!["http:", "https:"].includes(new URL(value).protocol)) {
      throw new Error();
    }
  } catch {
    throw new Error("400: Notes URL must use HTTP or HTTPS.");
  }
}
export const trackingService = new TrackingService();
