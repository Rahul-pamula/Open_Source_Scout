import { parseGitHubTarget, githubIssuePath } from './githubTarget.ts';
import { HttpError } from './httpError.ts';

Deno.test('GitHub targets reject path traversal, query injection, and malformed numbers', () => {
  for (const [owner, repo, number] of [
    ['..', 'repo', 1], ['owner', '../user?x=1', 1], ['owner', 'repo', '12abc'],
    ['owner', 'repo', -1], ['owner', 'repo', 1.2], ['owner', 'repo', 0],
    ['owner', 'repo', '9007199254740992'], ['owner', 'repo', null],
  ]) {
    let rejected = false;
    try { parseGitHubTarget(owner, repo, number); }
    catch (error) { rejected = error instanceof HttpError && error.status === 400; }
    if (!rejected) throw new Error('Accepted an invalid target');
  }
});

Deno.test('GitHub issue paths preserve valid repositories and normalize issue numbers', () => {
  const url = githubIssuePath('octocat', 'hello-world.js', '42');
  if (url !== 'https://api.github.com/repos/octocat/hello-world.js/issues/42') throw new Error('Invalid path');
});
