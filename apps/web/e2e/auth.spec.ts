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
