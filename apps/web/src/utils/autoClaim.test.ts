import { it } from 'node:test';
import assert from 'node:assert/strict';
import { autoClaimCandidates } from './autoClaim';
import type { ScoutedIssue, Task } from '../types';

it('selects at most three ranked repositories and excludes every tracked issue', () => {
  const make = (id: number, repo: string, relevanceScore: number): ScoutedIssue => ({
    id: String(id),
    title: 'Fixture',
    url: `https://github.com/${repo}/issues/${id}`,
    repoName: repo,
    repoUrl: `https://github.com/${repo}`,
    state: 'open',
    isAssigned: false,
    commentsCount: 0,
    body: '',
    labels: [],
    createdAt: '2026-12-05',
    relevanceScore,
  });
  const candidates = [
    make(1, 'owner/one', 50),
    make(2, 'owner/one', 90),
    make(3, 'owner/two', 80),
    make(4, 'owner/three', 70),
    make(5, 'owner/four', 60),
  ];
  assert.deepEqual(
    autoClaimCandidates(candidates, []).map((issue) => issue.id),
    ['2', '3', '4'],
  );
  const tracked = [{ external_url: candidates[1].url.toUpperCase() }] as Task[];
  assert.deepEqual(
    autoClaimCandidates(candidates, tracked).map((issue) => issue.id),
    ['3', '4', '5'],
  );
  assert.deepEqual(
    candidates.map((issue) => issue.id),
    ['1', '2', '3', '4', '5'],
  );
});
