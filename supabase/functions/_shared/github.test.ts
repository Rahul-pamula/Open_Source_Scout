import { createGitHubClient, createUserGitHubWriteClient } from './github.ts';
import { HttpError } from './httpError.ts';

const request = (token?: string) => new Request('https://example.test', {
  headers: token ? { 'x-github-token': token } : {},
});

async function rejectsStatus(action: () => unknown, status: number) {
  try { await action(); }
  catch (error) {
    if (error instanceof HttpError && error.status === status) return;
    throw error;
  }
  throw new Error(`Expected HTTP ${status}`);
}

Deno.test('reads and writes reject missing caller tokens without reading server secrets', async () => {
  // Runs without env permissions: any operator-token lookup fails this test.
  await rejectsStatus(() => createGitHubClient(request()), 401);
  await rejectsStatus(() => createUserGitHubWriteClient(request()), 401);
});

Deno.test('concurrent users send only their own GitHub authorization', async () => {
  const original = globalThis.fetch;
  const seen: string[] = [];
  globalThis.fetch = (_input, init) => {
    seen.push(new Headers(init?.headers).get('Authorization') || '');
    return Promise.resolve(Response.json({ id: 1, login: 'fixture' }));
  };
  try {
    await Promise.all([
      createGitHubClient(request('fixture-alice')).viewer(),
      createGitHubClient(request('fixture-bob')).viewer(),
    ]);
    if (seen.sort().join(',') !== 'Bearer fixture-alice,Bearer fixture-bob') {
      throw new Error('GitHub credentials crossed user boundaries');
    }
  } finally { globalThis.fetch = original; }
});

for (const fixture of [
  { name: 'expired token', status: 401, body: {}, headers: {}, expected: 401 },
  { name: 'HTTP rate limit', status: 429, body: {}, headers: { 'retry-after': '120' }, expected: 429 },
  { name: 'primary limit', status: 403, body: {}, headers: { 'x-ratelimit-remaining': '0' }, expected: 429 },
  { name: 'secondary limit', status: 403, body: { message: 'You have exceeded a secondary rate limit.' }, headers: {}, expected: 429 },
  { name: 'permission denied', status: 403, body: {}, headers: {}, expected: 403 },
  { name: 'GraphQL rate limit', status: 200, body: { errors: [{ type: 'RATE_LIMITED', message: 'Limit exceeded' }] }, headers: {}, expected: 429 },
]) {
  Deno.test(`GitHub ${fixture.name} stops after one request`, async () => {
    const original = globalThis.fetch;
    let calls = 0;
    globalThis.fetch = () => {
      calls++;
      return Promise.resolve(Response.json(fixture.body, {
        status: fixture.status, headers: fixture.headers as Record<string, string>,
      }));
    };
    try {
      await rejectsStatus(() => createGitHubClient(request('fixture-user'))
        .searchDirectIssuesGraphQL('is:open', 1), fixture.expected);
      if (calls !== 1) throw new Error('Unexpected GitHub retry');
    } finally { globalThis.fetch = original; }
  });
}

Deno.test('a rate-limited public comment is never automatically reposted', async () => {
  const original = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = () => {
    calls++;
    return Promise.resolve(Response.json({}, { status: 429 }));
  };
  try {
    await rejectsStatus(() => createUserGitHubWriteClient(request('fixture-user'))
      .postComment('fixture', 'repo', 1, 'Reviewed comment'), 429);
    if (calls !== 1) throw new Error('Comment retried');
  } finally { globalThis.fetch = original; }
});
