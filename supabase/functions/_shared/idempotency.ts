import { engagementKey } from './engagementKey.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { getSecret } from './secrets.ts';
import { engagementLimits } from './engagementLimits.ts';

export class IdempotencyService {
  
  private getClient(_authHeader?: string) {
    return createClient(getSecret('SUPABASE_URL'), getSecret('SUPABASE_SERVICE_ROLE_KEY'));
  }

  /**
   * Deterministic canonicalization function:
   * SHA-256(repository + issue_number + engagement_intent + normalized_comment)
   */
  async generateIdempotencyKey(repo: string, issueNumber: number, intent: string, draft: string, userId: string): Promise<string> {
    return engagementKey(repo, issueNumber, intent, draft, userId);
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
    draft: string,
    manual = false
  ): Promise<string> {
    const key = await this.generateIdempotencyKey(repoName, issueNumber, intent, draft, userId);
    const supabase = this.getClient(authHeader);

    const { error } = await supabase.rpc('reserve_engagement', {
      p_user_id: userId, p_repo: repoName, p_number: issueNumber,
      p_intent: intent, p_key: key,
      ...engagementLimits((name) => Deno.env.get(name), manual),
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
