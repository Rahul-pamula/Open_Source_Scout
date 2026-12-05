import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const html = readFileSync(new URL('../../public/404.html', import.meta.url), 'utf8');
const script = html.match(/<script[^>]*>([\s\S]*?)<\/script>/)![1];
for (const [path, expected] of [
  ['/gitpick/dev/app?code=test', '/gitpick/dev/?p=/app&q=code=test'],
  ['/gitpick/app?code=test', '/gitpick/?p=/app&q=code=test'],
  ['/gitpick/dev/signin', '/gitpick/dev/?p=/signin'],
]) {
  test(`Pages redirects ${path} to its own environment`, () => {
    const url = new URL(path, 'https://example.test');
    let redirected = '';
    runInNewContext(script, {
      window: {
        location: {
          protocol: url.protocol,
          hostname: url.hostname,
          port: url.port,
          pathname: url.pathname,
          search: url.search,
          hash: url.hash,
          replace: (target: string) => {
            redirected = target;
          },
        },
      },
    });
    assert.equal(redirected, `https://example.test${expected}`);
  });
}
