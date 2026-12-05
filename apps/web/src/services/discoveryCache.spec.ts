import { beforeEach, expect, it } from 'vitest';
import { readDiscoveryCache, writeDiscoveryCache, scopeDiscoveryCache } from './discoveryCache';
import { selectDiverseIssues } from '../utils/discoveryResults';
import type { ScoutedIssue } from '../types';

beforeEach(() => sessionStorage.clear());
it('recovers from corrupt and expired storage', () => {
  sessionStorage.setItem('scout_discovered_issues', '{broken');
  expect(readDiscoveryCache().issues).toEqual([]);
  writeDiscoveryCache([], Date.now() - 16 * 60 * 1000);
  expect(readDiscoveryCache().scannedAt).toBeNull();
});
it('persists an empty result and separates users and environments', () => {
  scopeDiscoveryCache('dev:alice');
  writeDiscoveryCache([], Date.now());
  expect(readDiscoveryCache().scannedAt).not.toBeNull();
  expect(scopeDiscoveryCache('dev:alice')).toBe(false);
  expect(scopeDiscoveryCache('prod:alice')).toBe(true);
  expect(readDiscoveryCache().issues).toEqual([]);
});
it('never fills sparse results with more than two issues from one repo', () => {
  const issues = Array.from(
    { length: 6 },
    (_, i) =>
      ({
        repoName: 'org/repo',
        url: `https://github.com/org/repo/issues/${i}`,
        title: 'Issue',
      }) as ScoutedIssue,
  );
  expect(selectDiverseIssues(issues)).toHaveLength(2);
  expect(selectDiverseIssues([issues[0], issues[0], issues[1]])).toHaveLength(2);
});
