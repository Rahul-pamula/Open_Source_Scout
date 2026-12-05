import type { ScoutedIssue, Task } from '../types';

/** A small, fresh batch with one issue per repository avoids duplicate/cooldown requests. */
export function autoClaimCandidates(issues: ScoutedIssue[], tracked: Task[]): ScoutedIssue[] {
  const saved = new Set(
    tracked.map((task) => (task.external_url || task.github_issue_url || '').toLowerCase()),
  );
  const repositories = new Set<string>();
  return [...issues]
    .sort((a, b) => (b.relevanceScore || 0) - (a.relevanceScore || 0))
    .filter((issue) => {
      const repo = issue.repoName.toLowerCase();
      if (
        issue.state !== 'open' ||
        issue.isAssigned ||
        issue.commentsCount !== 0 ||
        issue.contestation?.isContested ||
        saved.has(issue.url.toLowerCase()) ||
        repositories.has(repo)
      )
        return false;
      repositories.add(repo);
      return true;
    })
    .slice(0, 3);
}
