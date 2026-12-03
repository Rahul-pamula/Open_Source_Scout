import type { ExperienceLevel } from '../types/user';
import { normalizeExperienceLevel } from '../types/user';
import { classifySkills } from './skillClassifier';
import { getTopicSynonyms } from './topicSynonyms';
import type { DiscoveryFocusMode } from './discoveryPreferences';
import { CURATED_GLOBAL_ORGS } from './discoveryPreferences';

export type ContestationFilterMode = 'fresh' | 'low-competition' | 'all';

export interface GitHubSearchQueryOptions {
  skills?: (string | null | undefined)[];
  experienceLevel?: ExperienceLevel | null;
  state?: 'open' | 'closed';
  sort?: string;
  limitLanguages?: number;
  contestationMode?: ContestationFilterMode;
  noAssignee?: boolean;
}

/**
 * Returns GitHub search query label qualifiers appropriate for the user's experience tier.
 * - Beginner: Targets entry-level issues marked "good first issue".
 * - Intermediate: Targets community-assistance issues marked "help wanted".
 * - Senior: Unrestricted issue scope (no restrictive entry label filter) allowing
 *   seniors to discover architectural, core feature, performance, and refactoring tickets.
 */
/**
 * Returns push-down comment qualifier based on contestation filter mode.
 * - 'fresh' (Default): comments:0 (guarantees uncontested issues)
 * - 'low-competition': comments:<=2 (filters out claimed or heavily contested threads)
 * - 'all': no comment constraint
 */
export function getCommentQualifier(mode?: ContestationFilterMode): string | null {
  switch (mode) {
    case 'fresh':
      return 'comments:0';
    case 'low-competition':
      return 'comments:<=2';
    case 'all':
      return null;
    default:
      return 'comments:0';
  }
}

export function getLabelQualifiersForLevel(level?: ExperienceLevel | null): string[] {
  const normalized = normalizeExperienceLevel(level);

  switch (normalized) {
    case 'Beginner':
      return ['label:"good first issue"'];
    case 'Intermediate':
      return ['label:"help wanted"'];
    case 'Senior':
      return [];
    default:
      return ['label:"good first issue"'];
  }
}

/**
 * Constructs a syntactically valid GitHub issue search query string.
 * Combines state, experience tier labels, verified programming languages,
 * and sorting qualifiers.
 */
export function buildGitHubSearchQuery(options?: GitHubSearchQueryOptions): string {
  const state = options?.state ?? 'open';
  const parts: string[] = [`is:${state}`, 'is:issue'];

  // Push-down no:assignee to prevent claimed issues from surfacing (enabled by default)
  const noAssignee = options?.noAssignee ?? true;
  if (noAssignee) {
    parts.push('no:assignee');
  }

  // Push-down comment qualifier (defaults to fresh 'comments:0')
  const commentQualifier = getCommentQualifier(options?.contestationMode ?? 'fresh');
  if (commentQualifier) {
    parts.push(commentQualifier);
  }

  // Experience level labels
  const labelQualifiers = getLabelQualifiersForLevel(options?.experienceLevel);
  if (labelQualifiers.length > 0) {
    parts.push(...labelQualifiers);
  }

  // Language qualifiers (only verified Linguist languages, preventing non-language syntax errors)
  const classified = classifySkills(options?.skills ?? []);
  const maxLangs = options?.limitLanguages ?? 3;
  const activeLanguages = classified.languages.slice(0, maxLangs);

  if (activeLanguages.length > 0) {
    for (const lang of activeLanguages) {
      parts.push(`language:${lang}`);
    }
  } else {
    // If no explicit languages provided, default to TypeScript
    parts.push('language:TypeScript');
  }

  // Sort order (defaults to sort:updated-desc for fresh issues)
  const sort = options?.sort ?? 'updated-desc';
  if (sort) {
    parts.push(`sort:${sort}`);
  }

  const rawQuery = parts.join(' ').trim();
  return sanitizeGitHubQuery(rawQuery);
}

/**
 * Constructs a broadened/relaxed GitHub search query used when a strict query
 * returns insufficient candidate issues (< 10 results or 0 results).
 * Relaxes strict label constraints and focuses on the primary prioritized language.
 */
export function buildRelaxedGitHubSearchQuery(options?: GitHubSearchQueryOptions): string {
  const state = options?.state ?? 'open';
  const parts: string[] = [`is:${state}`, 'is:issue'];

  // In relaxed mode, still ensure issues are unassigned
  const noAssignee = options?.noAssignee ?? true;
  if (noAssignee) {
    parts.push('no:assignee');
  }

  // In relaxed mode, relax comment ceiling to low-competition (comments:<=2) if fresh mode was requested
  const relaxedCommentMode: ContestationFilterMode =
    options?.contestationMode === 'all' ? 'all' : 'low-competition';
  const commentQualifier = getCommentQualifier(relaxedCommentMode);
  if (commentQualifier) {
    parts.push(commentQualifier);
  }

  // In relaxed mode, omit strict label constraints to maximize issue pool
  const classified = classifySkills(options?.skills ?? []);
  const primaryLanguage = classified.languages[0] || 'TypeScript';

  parts.push(`language:${primaryLanguage}`);

  const sort = options?.sort ?? 'updated-desc';
  if (sort) {
    parts.push(`sort:${sort}`);
  }

  const rawQuery = parts.join(' ').trim();
  return sanitizeGitHubQuery(rawQuery);
}

export const MAX_GITHUB_QUERY_LENGTH = 256;
export const MAX_LANGUAGE_QUALIFIERS = 5;

export interface QueryValidationResult {
  isValid: boolean;
  length: number;
  errors: string[];
}

/**
 * Validates a GitHub search query against GitHub Search API constraints:
 * - Query string must not exceed 256 characters.
 * - Language qualifiers should not exceed 5 items.
 */
export function validateGitHubQuery(query: string): QueryValidationResult {
  const errors: string[] = [];
  const clean = (query || '').trim();
  const length = clean.length;

  if (length === 0) {
    errors.push('Query cannot be empty');
  }

  if (length > MAX_GITHUB_QUERY_LENGTH) {
    errors.push(
      `Query length (${length}) exceeds maximum allowable GitHub search length of ${MAX_GITHUB_QUERY_LENGTH} characters`,
    );
  }

  const languageMatches = clean.match(/language:\S+/g) || [];
  if (languageMatches.length > MAX_LANGUAGE_QUALIFIERS) {
    errors.push(
      `Query specifies ${languageMatches.length} language qualifiers, exceeding limit of ${MAX_LANGUAGE_QUALIFIERS}`,
    );
  }

  return {
    isValid: errors.length === 0,
    length,
    errors,
  };
}

/**
 * Sanitizes a search query string to ensure it satisfies GitHub's length constraints,
 * consolidating excessive qualifiers if needed.
 */
export function sanitizeGitHubQuery(query: string, maxLength = MAX_GITHUB_QUERY_LENGTH): string {
  if (!query) return '';
  let clean = query.replace(/\s+/g, ' ').trim();

  if (clean.length <= maxLength) {
    return clean;
  }

  // If query is overly long, iteratively prune secondary language qualifiers
  const tokens = clean.split(' ');
  while (clean.length > maxLength && tokens.length > 3) {
    // Drop the token before the last sort token
    tokens.splice(tokens.length - 2, 1);
    clean = tokens.join(' ');
  }

  return clean.slice(0, maxLength).trim();
}

export interface RepoDiscoveryQueryOptions {
  skills?: (string | null | undefined)[];
  experienceLevel?: ExperienceLevel | null;
  focusMode?: DiscoveryFocusMode;
  minStars?: number;
  customOrgs?: string[];
  contestationMode?: ContestationFilterMode;
  includeTopic?: boolean;
}

/**
 * Constructs Stage 1 `/search/repositories` query incorporating stars, recent activity,
 * Linguist languages, framework/domain topics, and optional global orgs.
 */
export function buildRepoDiscoveryQuery(options?: RepoDiscoveryQueryOptions): string | null {
  const focusMode = options?.focusMode ?? 'balanced';
  if (focusMode === 'all') return null;

  const level = normalizeExperienceLevel(options?.experienceLevel);
  const classified = classifySkills(options?.skills ?? []);
  const parts: string[] = [];

  // Orgs for Global mode (only if user configured custom orgs or curated orgs)
  const orgs =
    focusMode === 'global'
      ? options?.customOrgs && options.customOrgs.length > 0
        ? options.customOrgs.slice(0, 4)
        : []
      : [];

  for (const org of orgs) {
    parts.push(`org:${org.replace(/^@/, '')}`);
  }

  // Primary languages (up to 2 so repo query stays fast & under 256 chars)
  const langs = classified.languages.slice(0, 2);
  if (langs.length > 0) {
    for (const lang of langs) {
      parts.push(`language:${lang}`);
    }
  } else if (orgs.length === 0) {
    parts.push('language:TypeScript');
  }

  // Top framework or domain topic boost when present (unless explicitly building broad repo fallback)
  if (options?.includeTopic !== false) {
    const focusTerm = classified.frameworks[0] || classified.domains[0];
    if (focusTerm) {
      const topicSlug = getTopicSynonyms(focusTerm)[0];
      if (topicSlug && /^[a-z0-9-]+$/i.test(topicSlug)) {
        parts.push(`topic:${topicSlug}`);
      }
    }
  }

  // Star floor: Goldilocks (100..15000) for Balanced, 500+ (or minStars) for Global
  const minStars =
    typeof options?.minStars === 'number' ? options.minStars : focusMode === 'global' ? 500 : 100;
  if (focusMode === 'balanced') {
    parts.push(`stars:${minStars}..15000`);
  } else {
    parts.push(`stars:>=${minStars}`);
  }

  // Active repositories pushed in the last 90 days
  const cutoff = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  parts.push(`pushed:>=${cutoff}`);

  // Experience-tier issue availability qualifier natively supported by /search/repositories
  if (level === 'Beginner') {
    parts.push('good-first-issues:>0');
  } else if (level === 'Intermediate') {
    parts.push('help-wanted-issues:>0');
  }

  return sanitizeGitHubQuery(parts.join(' '));
}

/**
 * Builds curated org fallback query for Global mode when broad star query yields sparse hits.
 */
export function buildCuratedOrgIssueQuery(options?: RepoDiscoveryQueryOptions): string {
  const customOrgs =
    options?.customOrgs && options.customOrgs.length > 0
      ? options.customOrgs
      : [...CURATED_GLOBAL_ORGS];
  const orgParts = customOrgs.slice(0, 4).map((o) => `org:${o.replace(/^@/, '')}`);
  const classified = classifySkills(options?.skills ?? []);
  const langs = classified.languages.slice(0, 2).map((l) => `language:${l}`);
  const levelParts = getMultiLabelQualifiersForLevel(options?.experienceLevel);
  return sanitizeGitHubQuery(
    [
      'is:open',
      'is:issue',
      'no:assignee',
      'comments:0',
      ...orgParts,
      ...langs,
      ...levelParts,
      'sort:updated-desc',
    ].join(' '),
  );
}

/**
 * Multi-label issue qualifiers matching UI descriptions cleanly via GitHub comma OR syntax.
 */
export function getMultiLabelQualifiersForLevel(level?: ExperienceLevel | null): string[] {
  const normalized = normalizeExperienceLevel(level);
  switch (normalized) {
    case 'Beginner':
      return ['label:"good first issue",documentation'];
    case 'Intermediate':
      return ['label:"help wanted",enhancement,bug'];
    case 'Senior':
      return [];
    default:
      return ['label:"good first issue",documentation'];
  }
}

export function buildIssueFiltersForRepoStage(options?: RepoDiscoveryQueryOptions): string {
  const parts: string[] = ['is:open', 'is:issue', 'no:assignee'];
  const commentQ = getCommentQualifier(options?.contestationMode ?? 'fresh');
  if (commentQ) parts.push(commentQ);
  const labelQ = getMultiLabelQualifiersForLevel(options?.experienceLevel);
  if (labelQ.length > 0) parts.push(...labelQ);
  parts.push('sort:updated-desc');
  return parts.join(' ');
}
