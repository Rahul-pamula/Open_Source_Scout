import { HttpError } from './httpError.ts';

export function parseGitHubTarget(owner: unknown, repo: unknown, number: unknown) {
  const segment = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,99}$/;
  if (typeof owner !== 'string' || typeof repo !== 'string' || !segment.test(owner) || !segment.test(repo)) {
    throw new HttpError(400, 'Invalid GitHub owner or repository.');
  }
  if (!['string', 'number'].includes(typeof number) || !/^[1-9]\d*$/.test(String(number)) || !Number.isSafeInteger(Number(number))) {
    throw new HttpError(400, 'Issue number must be a positive integer.');
  }
  return { owner, repo, number: Number(number) };
}

export function githubIssuePath(owner: unknown, repo: unknown, number: unknown) {
  const target = parseGitHubTarget(owner, repo, number);
  return `https://api.github.com/repos/${encodeURIComponent(target.owner)}/${encodeURIComponent(target.repo)}/issues/${target.number}`;
}
