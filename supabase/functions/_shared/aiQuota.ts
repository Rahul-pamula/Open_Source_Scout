import { serviceClient } from "./tracking.ts";
import { HttpError } from "./httpError.ts";
export async function consumeAI(userId: string, cost = 1) {
  const limit = (name: string, fallback: number) => {
    const n = Number(Deno.env.get(name));
    return Number.isSafeInteger(n) && n > 0 ? n : fallback;
  };
  const { error } = await serviceClient().rpc("reserve_ai_usage", {
    p_user: userId,
    p_cost: cost,
    p_daily: limit("GITPICK_AI_DAILY_LIMIT", 30),
    p_minute: limit("GITPICK_AI_MINUTE_LIMIT", 5),
  });
  if (error) {
    throw new HttpError(
      error.message.includes("AI_QUOTA_REACHED") ? 429 : 503,
      error.message.includes("AI_QUOTA_REACHED")
        ? "AI quota reached. Try later; issue browsing still works."
        : "AI is temporarily unavailable.",
    );
  }
}
export function validateAIInput(issue: unknown, profile: unknown) {
  if (
    !issue || typeof issue !== "object" || Array.isArray(issue) ||
    typeof profile !== "string" || !profile.trim() || profile.length > 10000 ||
    JSON.stringify(issue).length > 60000
  ) {
    throw new HttpError(
      400,
      "Provide an issue and a profile within the supported size limits.",
    );
  }
}
