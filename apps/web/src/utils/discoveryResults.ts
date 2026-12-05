import type { ScoutedIssue } from '../types';

export function selectDiverseIssues(ranked: ScoutedIssue[], limit = 10): ScoutedIssue[] {
  const seen = new Set<string>();
  const counts = new Map<string, number>();
  return ranked
    .filter((issue) => {
      const repo = issue.repoName.toLowerCase();
      const url = issue.url.toLowerCase();
      if (seen.has(url) || (counts.get(repo) ?? 0) >= 2) return false;
      seen.add(url);
      counts.set(repo, (counts.get(repo) ?? 0) + 1);
      return true;
    })
    .slice(0, limit);
}
