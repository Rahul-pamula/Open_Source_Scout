import { expect, test, type Page } from '@playwright/test';

const user = {
  id: '11111111-1111-4111-8111-111111111111',
  aud: 'authenticated',
  role: 'authenticated',
  email: 'alice@example.test',
  user_metadata: { user_name: 'alice' },
  app_metadata: { provider: 'github', providers: ['github'] },
};
const accessToken = `${Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url')}.${Buffer.from(JSON.stringify({ sub: user.id, exp: Math.floor(Date.now() / 1000) + 3600, aud: 'authenticated', role: 'authenticated' })).toString('base64url')}.browser-test-signature`;

async function prepare(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem('OSS_SUPABASE_URL', 'https://gitpick-browser-test.supabase.co');
    localStorage.setItem('OSS_SUPABASE_ANON_KEY', 'browser-test-public-key');
    localStorage.setItem(
      'sb-gitpick-browser-test-auth-token-code-verifier',
      JSON.stringify('test-verifier'),
    );
  });
  await page.route('https://gitpick-browser-test.supabase.co/auth/v1/token**', (route) =>
    route.fulfill({
      json: {
        access_token: accessToken,
        refresh_token: 'browser-test-refresh',
        provider_token: 'browser-github-fixture',
        token_type: 'bearer',
        expires_in: 3600,
        user,
      },
    }),
  );
  await page.route('https://gitpick-browser-test.supabase.co/functions/v1/**', (route) =>
    route.fulfill({ json: { data: [] } }),
  );
}

test('Settings requires one skill and clearing the bio never restarts onboarding', async ({ page }) => {
  await prepare(page);
  let profile: Record<string, unknown> = {
    bio: 'TypeScript developer', github_handle: 'alice', skills: ['typescript'], experience_level: 'Intermediate',
  };
  let writes = 0;
  await page.route('https://gitpick-browser-test.supabase.co/rest/v1/users**', (route) => {
    if (route.request().method() === 'POST') {
      writes++;
      profile = { ...profile, ...route.request().postDataJSON() };
      return route.fulfill({ status: 201, json: profile });
    }
    return route.fulfill({ json: profile });
  });
  await page.goto('/gitpick/dev/?auth_callback=1&code=browser-test-code');
  await page.getByRole('link', { name: 'Profile & Settings', exact: true }).click();
  await page.getByRole('textbox', { name: 'Developer Bio', exact: true }).fill('');
  await page.getByRole('button', { name: 'TypeScript', exact: true }).click();
  await page.getByRole('button', { name: 'Save Changes', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText('Add at least one skill before saving.');
  expect(writes).toBe(0);
  expect(profile.skills).toEqual(['typescript']);
  await expect(page).toHaveURL(/\/app\/identity$/);
  await page.getByRole('button', { name: 'TypeScript', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveCount(0);
  await page.getByRole('button', { name: 'Save Changes', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Saved', exact: true })).toBeVisible();
  await expect(page).toHaveURL(/\/app\/identity$/);
  expect(profile.bio).toBe('');
  expect(profile.skills).toEqual(['TypeScript']);
  expect(writes).toBe(1);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Profile & Settings', exact: true })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Developer Bio', exact: true })).toHaveValue('');
  await page.getByRole('link', { name: 'Mission Control', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Recommended issues' })).toBeVisible();
  await page.goto('/gitpick/dev/signin/onboard');
  await expect(page).toHaveURL(/\/app\/discovery$/);
});

test('mobile reopening preserves the GitHub connection after Supabase drops provider_token', async ({ page, browser }) => {
  await prepare(page);
  const profile = { bio: 'Developer', github_handle: 'alice', skills: ['typescript'], experience_level: 'Intermediate' };
  const issue = { id: 'mobile', title: 'Fresh mobile issue', url: 'https://github.com/example/mobile/issues/1', repoName: 'example/mobile', repoUrl: 'https://github.com/example/mobile', state: 'open', isAssigned: false, commentsCount: 0, body: 'TypeScript bug', labels: ['bug'], language: 'TypeScript', createdAt: new Date().toISOString() };
  async function responses(target: Page) {
    await target.route('https://gitpick-browser-test.supabase.co/rest/v1/users**', (route) => route.fulfill({ json: profile }));
    await target.route('https://gitpick-browser-test.supabase.co/functions/v1/**', (route) => {
      if (route.request().url().endsWith('/search')) {
        expect(route.request().headers()['x-github-token']).toBe('browser-github-fixture');
        return route.fulfill({ json: { data: [issue] } });
      }
      return route.fulfill({ json: { data: [] } });
    });
  }
  await responses(page);
  await page.goto('/gitpick/dev/?auth_callback=1&code=browser-test-code');
  await expect(page.getByText('Fresh mobile issue', { exact: true })).toBeVisible();
  const state = await page.context().storageState();
  for (const origin of state.origins) {
    for (const item of origin.localStorage) {
      if (item.name === 'sb-gitpick-browser-test-auth-token') {
        const refreshed = JSON.parse(item.value);
        delete refreshed.provider_token;
        item.value = JSON.stringify(refreshed);
      }
    }
  }
  // A new context restores durable storage only: no sessionStorage or JS memory survives.
  const reopened = await browser.newContext({ storageState: state, viewport: { width: 390, height: 844 }, isMobile: true });
  try {
    const mobile = await reopened.newPage();
    await responses(mobile);
    await mobile.goto(new URL('/gitpick/dev/app/discovery', page.url()).href);
    await expect(mobile.getByText('Fresh mobile issue', { exact: true })).toBeVisible();
    await expect(mobile.getByRole('button', { name: 'Reconnect GitHub', exact: true })).toHaveCount(0);
    await mobile.reload();
    await expect(mobile.getByText('Fresh mobile issue', { exact: true })).toBeVisible();
    await mobile.getByRole('button', { name: 'Scan Now' }).click();
    await expect(mobile.getByRole('button', { name: 'Scan Now' })).toBeEnabled();
    await mobile.screenshot({ path: 'test-results/mobile-github-session-restored.png' });
  } finally { await reopened.close(); }
});

test('a returning profile with no skills can add one custom skill without repeating setup', async ({ page }) => {
  await prepare(page);
  let profile: Record<string, unknown> = { bio: '', github_handle: 'alice', skills: [], experience_level: 'Intermediate' };
  let writes = 0;
  await page.route('https://gitpick-browser-test.supabase.co/rest/v1/users**', (route) => {
    if (route.request().method() === 'POST') {
      writes++;
      profile = { ...profile, ...route.request().postDataJSON() };
      return route.fulfill({ status: 201, json: profile });
    }
    return route.fulfill({ json: profile });
  });
  await page.goto('/gitpick/dev/?auth_callback=1&code=browser-test-code');
  await page.getByRole('link', { name: 'Profile & Settings', exact: true }).click();
  await page.getByRole('button', { name: 'Save Changes', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText('Add at least one skill before saving.');
  await page.getByPlaceholder('Add custom skill (e.g. GraphQL, Docker)').fill('  Docker  ');
  await page.getByRole('button', { name: '+ Add', exact: true }).click();
  await page.getByRole('button', { name: 'Save Changes', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Saved', exact: true })).toBeVisible();
  expect(writes).toBe(1);
  expect(profile.skills).toEqual(['Docker']);
  await expect(page).toHaveURL(/\/app\/identity$/);
});

test('new users complete rounded onboarding once and keep skill selections when going back', async ({ page }) => {
  await prepare(page);
  let profile: Record<string, unknown> | null = null;
  let writes = 0;
  await page.route('https://gitpick-browser-test.supabase.co/rest/v1/users**', (route) => {
    if (route.request().method() === 'POST') {
      writes++;
      profile = route.request().postDataJSON();
      return route.fulfill({ status: 201, json: profile });
    }
    return route.fulfill({ json: profile });
  });
  await page.goto('/gitpick/dev/?auth_callback=1&code=browser-test-code');
  await expect(page.getByRole('heading', { name: 'Welcome to GitPick' })).toBeVisible();
  await page.screenshot({ path: 'test-results/onboarding-profile-desktop.png' });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('short introduction');
  await page.getByRole('textbox', { name: 'Developer bio', exact: true }).fill('I build TypeScript applications.');
  await page.screenshot({ path: 'test-results/onboarding-profile-mobile.png' });
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await page.getByRole('button', { name: 'Finish Setup', exact: true }).click();
  await expect(page.getByText('Select at least one language.', { exact: true })).toBeVisible();
  expect(writes).toBe(0);
  await page.getByRole('button', { name: 'TypeScript', exact: true }).click();
  await page.getByRole('radio', { name: 'Intermediate', exact: true }).check();
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await expect(page.getByRole('textbox', { name: 'Developer bio', exact: true })).toHaveValue('I build TypeScript applications.');
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await expect(page.getByRole('button', { name: 'TypeScript', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('radio', { name: 'Intermediate', exact: true })).toBeChecked();
  await page.screenshot({ path: 'test-results/onboarding-skills-mobile.png' });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.screenshot({ path: 'test-results/onboarding-skills-desktop.png' });
  await page.getByRole('button', { name: 'Finish Setup', exact: true }).click();
  await expect(page).toHaveURL(/\/app\/discovery$/);
  expect(writes).toBe(1);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Recommended issues' })).toBeVisible();
});

test('external issues can be added from Discovery without posting a comment', async ({ page }) => {
  await prepare(page);
  await page.route('https://gitpick-browser-test.supabase.co/rest/v1/users**', (route) =>
    route.fulfill({ json: { bio: 'Developer', github_handle: 'alice', skills: ['typescript'], experience_level: 'Intermediate' } }),
  );
  const tasks: Record<string, unknown>[] = [];
  let saves = 0;
  let posts = 0;
  await page.route('https://gitpick-browser-test.supabase.co/functions/v1/engage', (route) => {
    posts++;
    return route.fulfill({ json: { data: {} } });
  });
  await page.route('https://gitpick-browser-test.supabase.co/functions/v1/tracking', (route) => {
    const body = route.request().postDataJSON();
    if (body.action === 'fetch_and_save') {
      saves++;
      expect(body.github_url).toBe('https://github.com/example/parser/issues/99');
      tasks.push({ id: 'external', title: 'External parser issue', external_url: body.github_url,
        repo_name: 'example/parser', state: 'DISCOVERED', updated_at: new Date().toISOString() });
      return route.fulfill({ json: { data: tasks[0] } });
    }
    return route.fulfill({ json: { data: tasks } });
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/gitpick/dev/?auth_callback=1&code=browser-test-code');
  await page.getByRole('button', { name: 'Add issue', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Add GitHub issue' })).toBeVisible();
  await page.getByRole('textbox', { name: 'GitHub issue URL' }).fill('https://github.com/example/parser/issues/99#issuecomment-123');
  await page.screenshot({ path: 'test-results/add-external-issue-mobile.png' });
  await page.getByRole('button', { name: 'Save issue', exact: true }).click();
  await expect(page).toHaveURL(/\/app\/saved$/);
  await expect(page.getByRole('button', { name: /External parser issue/ })).toBeVisible();
  expect(saves).toBe(1);
  expect(posts).toBe(0);
});

test('auto-claim previews a zero-AI batch and stops after an uncertain request', async ({ page }) => {
  await prepare(page);
  await page.route('https://gitpick-browser-test.supabase.co/rest/v1/users**', (route) =>
    route.fulfill({ json: { bio: 'Developer', github_handle: 'alice', skills: ['typescript'], experience_level: 'Intermediate' } }),
  );
  const issues = [1, 2, 3].map((number) => ({
    id: String(number), title: `Fresh issue ${number}`, url: `https://github.com/example/repo-${number}/issues/1`,
    repoName: `example/repo-${number}`, repoUrl: `https://github.com/example/repo-${number}`,
    state: 'open', isAssigned: false, commentsCount: 0, body: 'TypeScript parser bug',
    labels: ['bug'], language: 'TypeScript', createdAt: new Date().toISOString(), repoStars: 500,
  }));
  let posts = 0;
  let ai = 0;
  await page.route('https://gitpick-browser-test.supabase.co/functions/v1/search', (route) => route.fulfill({ json: { data: issues } }));
  await page.route('https://gitpick-browser-test.supabase.co/functions/v1/evaluate', (route) => { ai++; return route.fulfill({ json: {} }); });
  await page.route('https://gitpick-browser-test.supabase.co/functions/v1/engage', (route) => {
    posts++;
    const body = route.request().postDataJSON();
    expect(body.draft).toBe('I can reproduce this and add a regression test.');
    expect(body.require_uncontested).toBe(true);
    return posts === 1 ? route.fulfill({ json: { data: { commentId: 'fixture' } } })
      : route.fulfill({ status: 504, json: { error: 'The response could not be confirmed.' } });
  });
  await page.goto('/gitpick/dev/?auth_callback=1&code=browser-test-code');
  await expect(page.getByText('Fresh issue 1', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Auto-claim', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Auto-claim', exact: true });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('checkbox')).toHaveCount(3);
  expect(posts).toBe(0);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Auto-claim', exact: true })).toBeFocused();
  await page.getByRole('button', { name: 'Auto-claim', exact: true }).click();
  await dialog.getByRole('textbox', { name: 'Your message' }).fill('I can reproduce this and add a regression test.');
  await page.screenshot({ path: 'test-results/auto-claim-desktop.png' });
  await page.setViewportSize({ width: 390, height: 844 });
  await dialog.getByRole('button', { name: 'Post 3 requests on GitHub' }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'test-results/auto-claim-mobile.png' });
  await dialog.getByRole('button', { name: 'Post 3 requests on GitHub' }).click();
  await expect(dialog.getByText('Comment posted. Waiting for the maintainer.', { exact: false })).toBeVisible();
  await expect(dialog.getByText('Outcome uncertain. Check GitHub before trying again.', { exact: false })).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Back to pipeline' })).toBeVisible();
  expect(posts).toBe(2);
  expect(ai).toBe(0);
});

test('discovery explains expired GitHub access and quota waits without a relaxed-search retry', async ({ page }) => {
  await prepare(page);
  await page.route('https://gitpick-browser-test.supabase.co/rest/v1/users**', (route) =>
    route.fulfill({ json: { bio: 'Developer', github_handle: 'alice', skills: ['typescript'], experience_level: 'Intermediate' } }),
  );
  let searches = 0;
  let reconnects = 0;
  await page.route('https://gitpick-browser-test.supabase.co/auth/v1/authorize**', (route) => {
    reconnects++;
    const target = new URL(route.request().url()).searchParams.get('redirect_to');
    expect(target).toBe(new URL('/gitpick/dev/?auth_callback=1', page.url()).href);
    return route.fulfill({ status: 302, headers: { location: `${target}&code=reconnected` } });
  });
  await page.route('https://gitpick-browser-test.supabase.co/functions/v1/search', (route) => {
    searches++;
    return route.fulfill({ status: searches === 1 ? 401 : 429, json: { error: searches === 1
      ? 'Unauthorized: Reconnect GitHub to continue with your own account.'
      : 'GitHub has temporarily limited your account. Try again in 2 minutes.' } });
  });
  await page.goto('/gitpick/dev/?auth_callback=1&code=browser-test-code');
  await expect(page.getByRole('alert')).toContainText('Your GitHub connection needs to be renewed');
  await expect(page.getByRole('button', { name: 'Scan Now' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Reset Threshold to 0%' })).toHaveCount(0);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: 'test-results/mobile-github-reconnect.png' });
  expect(searches).toBe(1);
  await page.getByRole('button', { name: 'Reconnect GitHub', exact: true }).click();
  await expect(page.getByText('GitHub has temporarily limited your account. Try again in 2 minutes.', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Reconnect GitHub', exact: true })).toHaveCount(0);
  expect(reconnects).toBe(1);
  expect(searches).toBe(2);
});

test('PKCE callback stays in Dev and a profile failure recovers without onboarding', async ({
  page,
}) => {
  await prepare(page);
  let failProfile = true;
  let profileRequests = 0;
  let redundantTableRequests = 0;
  page.on('request', (req) => {
    if (/\/rest\/v1\/(tasks|tracked_issues)/.test(req.url())) redundantTableRequests++;
  });
  await page.route('https://gitpick-browser-test.supabase.co/rest/v1/users**', (route) => {
    profileRequests++;
    return failProfile
      ? route.fulfill({ status: 403, json: { message: 'Simulated temporary profile failure' } })
      : route.fulfill({
          json: {
            bio: 'TypeScript developer',
            github_handle: 'alice',
            skills: ['typescript'],
            experience_level: 'Intermediate',
            automation_count_today: 0,
            last_automation_date: '2026-12-05',
          },
        });
  });
  await page.goto('/gitpick/dev/?auth_callback=1&code=browser-test-code');
  await expect(page.getByRole('alert')).toContainText('could not load your profile');
  expect(page.url()).not.toContain('/signin/onboard');
  failProfile = false;
  await page.getByRole('button', { name: 'Try again', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Recommended issues' })).toBeVisible();
  await expect(page).toHaveURL(/\/gitpick\/dev\/app\/discovery/);
  expect(profileRequests).toBe(2);
  expect(redundantTableRequests).toBe(0);
});

test('cancelled OAuth returns a useful error screen on mobile', async ({ page }) => {
  await prepare(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/gitpick/dev/?auth_callback=1&error=access_denied');
  await expect(page.getByRole('alert')).toContainText('Sign-in could not be completed');
  await page.getByRole('link', { name: 'Back to sign in' }).click();
  await expect(page.getByRole('heading', { name: 'Sign in to GitPick' })).toBeVisible();
  const dimensions = await page.evaluate(() => ({
    content: document.documentElement.scrollWidth,
    viewport: innerWidth,
  }));
  expect(dimensions.content).toBeLessThanOrEqual(dimensions.viewport);
});

test('compact pipeline keeps details on demand and persists stage changes across navigation', async ({
  page,
}) => {
  await prepare(page);
  await page.route('https://gitpick-browser-test.supabase.co/rest/v1/users**', (route) =>
    route.fulfill({
      json: {
        bio: 'TypeScript developer',
        github_handle: 'alice',
        skills: ['typescript'],
        experience_level: 'Intermediate',
      },
    }),
  );
  const tasks = [
    {
      id: 'saved',
      title: 'Improve parser error messages',
      state: 'DISCOVERED',
      comment_status: 'uncertain',
      repo_name: 'example/parser',
      external_url: 'https://github.com/example/parser/issues/1',
      updated_at: '2026-12-05T00:00:00Z',
    },
    {
      id: 'review',
      title: 'Add keyboard navigation to search',
      state: 'ASSIGNED',
      contribution_checklist: { under_review: true },
      repo_name: 'example/search',
      external_url: 'https://github.com/example/search/issues/2',
      updated_at: '2026-12-05T00:00:00Z',
    },
    {
      id: 'merged',
      title: 'Document the contribution workflow',
      state: 'COMPLETED',
      repo_name: 'example/docs',
      external_url: 'https://github.com/example/docs/issues/3',
      updated_at: '2026-12-04T00:00:00Z',
    },
  ];
  await page.route('https://gitpick-browser-test.supabase.co/functions/v1/tracking', (route) => {
    const body = route.request().postDataJSON();
    if (body.action === 'update_state') {
      const task = tasks.find((t) => t.id === body.id)!;
      task.state = body.state;
      task.contribution_checklist = { under_review: body.state === 'REVIEW' };
    }
    return route.fulfill({ json: { data: body.action === 'list' ? tasks : null } });
  });
  await page.goto('/gitpick/dev/?auth_callback=1&code=workspace-test');
  await expect(page.getByRole('heading', { name: 'Recommended issues' })).toBeVisible();
  await page.getByRole('link', { name: /^Review/ }).click();
  const row = page.getByRole('button', { name: /Add keyboard navigation/ });
  await expect(row).toBeVisible();
  await expect(page.getByRole('link', { name: 'GitHub issue' })).toHaveCount(0);
  await row.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('link', { name: 'GitHub issue' })).toBeVisible();
  await page.getByRole('button', { name: 'Back to assigned' }).click();
  await expect(page.getByRole('heading', { name: 'No review issues yet' })).toBeVisible();
  await page.getByRole('link', { name: /^Assigned/ }).click();
  await expect(page.getByRole('button', { name: /Add keyboard navigation/ })).toBeVisible();
  await page.getByRole('link', { name: /^Saved/ }).click();
  await expect(page.getByRole('button', { name: /Improve parser error messages/ })).toBeVisible();
  await expect(page.getByText('Saved · comment not confirmed')).toHaveCount(0);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: /Improve parser error messages/ }).click();
  await expect(page.getByRole('button', { name: 'Check GitHub' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: 'test-results/pipeline-mobile.png', fullPage: true });
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.getByRole('link', { name: /^Merged/ }).click();
  await expect(
    page.getByRole('button', { name: /Document the contribution workflow/ }),
  ).toBeVisible();
  await expect(page.getByText('Prepare interview notes')).toHaveCount(0);
  await page.getByRole('button', { name: /Document the contribution workflow/ }).click();
  await page.getByText('Prepare interview notes', { exact: true }).click();
  await expect(page.getByRole('button', { name: 'Copy notes template' })).toBeVisible();
  await page.screenshot({ path: 'test-results/merged-interview-notes.png', fullPage: true });
  await page.screenshot({
    path: 'test-results/pipeline-desktop.png',
    fullPage: true,
    animations: 'disabled',
  });
});

test('documentation opens correctly on Pages paths and supports mobile search navigation', async ({
  page,
}) => {
  await page.goto('/gitpick/dev/docs');
  await expect(page.getByRole('heading', { name: 'GitPick documentation' })).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: 'Open navigation' }).click();
  await page.getByRole('textbox', { name: 'Search documentation' }).fill('uncertain');
  await page
    .getByRole('navigation', { name: 'Documentation', exact: true })
    .getByRole('link', { name: 'Manage contributions' })
    .click();
  await expect(page.getByRole('heading', { name: 'Manage your contributions' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('public setup directs users to the maintained BYOB guide without collecting secrets', async ({
  page,
}) => {
  await page.goto('/gitpick/dev/');
  await expect(
    page.getByRole('heading', { name: 'Hosted for you. BYOB when you need it.' }),
  ).toBeVisible();
  await expect(page.getByText('100% Decentralized.')).toHaveCount(0);
  await page.goto('/gitpick/dev/setup');
  await expect(page.getByRole('heading', { name: 'Connect your own backend' })).toBeVisible();
  await expect(page.getByText('Key Scratchpad')).toHaveCount(0);
});

test('a saved custom comment is reviewed before an explicit submission', async ({ page }) => {
  await prepare(page);
  await page.route('https://gitpick-browser-test.supabase.co/rest/v1/users**', (route) =>
    route.fulfill({
      json: {
        bio: 'TypeScript developer',
        github_handle: 'alice',
        skills: ['typescript'],
        experience_level: 'Intermediate',
        custom_comment_enabled: true,
        custom_comment_text: 'I would like to contribute a parser fix.',
      },
    }),
  );
  const issue = {
    id: 'custom',
    url: 'https://github.com/example/parser/issues/1',
    title: 'Improve parser messages',
    repoName: 'example/parser',
    labels: [],
    body: 'Please improve errors.',
    state: 'open',
    isAssigned: false,
    createdAt: '2026-12-05T00:00:00Z',
  };
  let posted = 0;
  let postedDraft = '';
  let evaluations = 0;
  await page.route('https://gitpick-browser-test.supabase.co/functions/v1/**', (route) => {
    const body = route.request().postDataJSON();
    if (route.request().url().endsWith('/evaluate')) evaluations++;
    if (route.request().url().endsWith('/engage')) {
      posted++;
      postedDraft = body.draft;
      return route.fulfill({ json: { data: { commentId: 'mock-only', trackingPending: false } } });
    }
    if (route.request().url().endsWith('/tracking'))
      return route.fulfill({
        json: {
          data: [
            {
              id: 'saved',
              title: issue.title,
              external_url: issue.url,
              repo_name: issue.repoName,
              state: posted ? 'ENGAGED' : 'DISCOVERED',
              updated_at: issue.createdAt,
            },
          ],
        },
      });
    if (body.action === 'get_issue') return route.fulfill({ json: { data: issue } });
    return route.fulfill({ json: { data: null } });
  });
  await page.goto('/gitpick/dev/?auth_callback=1&code=custom-draft-test');
  await page.getByRole('link', { name: /^Saved/ }).click();
  await page.getByRole('button', { name: /Improve parser messages/ }).click();
  await page.getByRole('button', { name: 'Review & request' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Comment Draft Editor' })).toHaveValue(
    'I would like to contribute a parser fix.',
  );
  expect(posted).toBe(0);
  expect(evaluations).toBe(0);
  await expect(page.getByText('Issue description')).toHaveCount(0);
  await expect(page.getByText('Please improve errors.')).toHaveCount(0);
  await expect(
    page.getByText(/SCOUT AI ANALYSIS|INTERVIEW DEFENSE|Request Assignment|Express Interest/),
  ).toHaveCount(0);
  await page.screenshot({ path: 'test-results/issue-request-desktop.png' });
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await expect(page.getByRole('button', { name: 'Post comment on GitHub' })).toBeInViewport();
  await page.screenshot({ path: 'test-results/issue-request-mobile.png' });
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Review & request' })).toBeFocused();
  await page.getByRole('button', { name: 'Review & request' }).click();
  await page
    .getByRole('textbox', { name: 'Comment Draft Editor' })
    .fill('Reviewed and edited request.');
  await page.getByRole('button', { name: 'Post comment on GitHub', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Comment Posted' })).toBeVisible();
  expect(posted).toBe(1);
  expect(postedDraft).toBe('Reviewed and edited request.');
});
