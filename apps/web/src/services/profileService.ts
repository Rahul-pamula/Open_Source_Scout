import type { UserProfile } from '../types/user';
import { normalizeExperienceLevel } from '../types/user';

export function buildProfileUpdatePayload(updates: Partial<UserProfile>): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
  };

  if (updates.bio !== undefined) payload.bio = updates.bio;
  if (updates.github_handle !== undefined) payload.github_handle = updates.github_handle;
  if (updates.skills !== undefined) payload.skills = updates.skills;
  if (updates.experience_level !== undefined) {
    payload.experience_level = normalizeExperienceLevel(updates.experience_level);
  }
  if (updates.custom_comment_enabled !== undefined) {
    payload.custom_comment_enabled = updates.custom_comment_enabled;
  }
  if (updates.custom_comment_text !== undefined) {
    payload.custom_comment_text = updates.custom_comment_text;
  }

  return payload;
}
