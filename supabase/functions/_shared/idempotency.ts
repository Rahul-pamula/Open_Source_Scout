import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { getSecret } from './secrets.ts';

export class IdempotencyService {
  
  private getClient(_authHeader?: string) {
    return createClient(getSecret('SUPABASE_URL'), getSecret('SUPABASE_SERVICE_ROLE_KEY'));
  }

  /**
   * Deterministic canonicalization function:
   * SHA-256(repository + issue_number + engagement_intent + normalized_comment)
   */
  async generateIdempotencyKey(repo: string, issueNumber: number, intent: string, draft: string, userId: string): Promise<string> {
    const normalizedComment = draft.trim().replace(/\s+/g, ' ');
    const payload = JSON.stringify([userId, repo.toLowerCase(), issueNumber, intent, normalizedComment]);
    const encoder = new TextEncoder();
    const data = encoder.encode(payload);
    const hashBuffer = await crypto.subtle.digest('SHA-256', data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
  }

  /**
   * Attempts to insert the idempotency key into the database.
   * If it already exists, the UNIQUE constraint will throw, failing closed.
   */
  async checkAndLockEngagement(
    authHeader: string | undefined,
    userId: string,
    repoName: string,
    issueNumber: number,
    intent: string,
    draft: string
  ): Promise<string> {
    const key = await this.generateIdempotencyKey(repoName, issueNumber, intent, draft, userId);
    const supabase = this.getClient(authHeader);

    const readLimit = (name: string, fallback: number) => {
      const value = Number(Deno.env.get(name));
      return Number.isSafeInteger(value) && value > 0 ? value : fallback;
    };
    const { error } = await supabase.rpc('reserve_engagement', {
      p_user_id: userId, p_repo: repoName, p_number: issueNumber,
      p_intent: intent, p_key: key,
      p_user_limit: readLimit('SCOUT_GLOBAL_DAILY_LIMIT', 5),
      p_repo_limit: readLimit('SCOUT_REPO_DAILY_LIMIT', 2),
      p_cooldown_minutes: readLimit('SCOUT_REPO_COOLDOWN_MINUTES', 30),
      p_system_limit: readLimit('SCOUT_HARD_GLOBAL_DAILY_BUDGET', 50),
    });
    if (error) throw new Error(error.message);

    return key;
  }

  /**
   * Records the final GitHub comment ID after a successful post.
   */
  async recordSuccessfulEngagement(
    authHeader: string | undefined,
    key: string,
    githubCommentId: string
  ): Promise<void> {
    const supabase = this.getClient(authHeader);

    const { error } = await supabase
      .from('engagement_log')
      .update({ github_comment_id: githubCommentId })
      .eq('idempotency_key', key);

    if (error) throw new Error(`Idempotency Update Error: ${error.message}`);
  }
}

export const idempotencyService = new IdempotencyService();
