import { idempotencyService } from './idempotency.ts';

Deno.test('comment deduplication is scoped to each user and canonical repository', async () => {
  const key = (user: string, repo: string, draft: string) => idempotencyService.generateIdempotencyKey(repo, 42, 'REQUEST_ASSIGNMENT', draft, user);
  const alice = await key('alice', 'Org/Repo', 'Hello  world');
  if (alice !== await key('alice', 'org/repo', ' Hello world ')) throw new Error('Canonicalization failed');
  if (alice === await key('bob', 'Org/Repo', 'Hello world')) throw new Error('Different users collide');
});
