import { expect, test } from '@playwright/test';

test('documentation preserves old links, in-site Markdown links, section anchors, and code copy', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/gitpick/dev/docs/01_getting_started/01_welcome');
  await expect(page).toHaveURL(/\/docs\/quickstart$/);
  await expect(
    page.getByRole('heading', { name: 'Start contributing with GitPick' }),
  ).toBeVisible();
  await page
    .locator('article')
    .getByRole('link', { name: 'Manage contributions', exact: true })
    .click();
  await expect(page).toHaveURL(/\/docs\/manage-contributions$/);
  await page
    .locator('article')
    .getByRole('link', { name: 'Contribution lifecycle', exact: true })
    .click();
  await expect(page).toHaveURL(/\/docs\/contribution-lifecycle$/);
  await page.reload();
  await expect(
    page.getByRole('heading', { name: 'Contribution lifecycle', exact: true }),
  ).toBeVisible();
  await page.goto('/gitpick/dev/docs/api');
  await page
    .getByRole('navigation', { name: 'On this page' })
    .filter({ visible: true })
    .getByRole('link', { name: 'Search', exact: true })
    .click();
  await expect(page).toHaveURL(/#search$/);
  const top = await page
    .locator('h2#search')
    .evaluate((element) => element.getBoundingClientRect().top);
  expect(top).toBeGreaterThanOrEqual(64);
  expect(top).toBeLessThan(160);
  await page.getByRole('button', { name: 'Copy code', exact: true }).first().click();
  await expect(page.getByRole('status').filter({ hasText: 'Code copied' })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain(
    'Authorization: Bearer <supabase-access-token>',
  );
  await page.keyboard.press('Control+k');
  await expect(page.getByRole('textbox', { name: 'Search documentation' })).toBeFocused();
  await page.getByRole('textbox', { name: 'Search documentation' }).fill('zz-no-document-matches');
  await expect(page.getByRole('status').filter({ hasText: '0 pages found' })).toBeVisible();
  await page.getByRole('button', { name: 'Clear search', exact: true }).first().click();
  await expect(
    page
      .getByRole('navigation', { name: 'Documentation', exact: true })
      .getByRole('link', { name: 'Quickstart', exact: true }),
  ).toBeVisible();
});

test('every published document has one title and valid section anchors', async ({ page }) => {
  await page.goto('/gitpick/dev/docs');
  await expect(page.getByRole('heading', { name: 'GitPick documentation' })).toBeVisible();
  const paths = await page
    .getByRole('navigation', { name: 'Documentation', exact: true })
    .getByRole('link')
    .evaluateAll((links) => links.map((link) => link.getAttribute('href')!));
  expect(paths.length).toBeGreaterThan(15);
  for (const path of paths) {
    await page.goto(path);
    await expect(page.locator('main h1')).toHaveCount(1);
    await expect(page.locator('main h1')).not.toHaveText('Page not found');
    await expect(page.locator('main')).not.toContainText('Welcome to Open Source Scout');
    const missing = await page
      .locator('a[href^="#"]')
      .evaluateAll((links) =>
        links
          .filter(
            (link) =>
              !document.getElementById(decodeURIComponent(link.getAttribute('href')!.slice(1))),
          )
          .map((link) => link.getAttribute('href')),
      );
    expect(missing, `Missing anchors on ${path}`).toEqual([]);
  }
});

test('mobile documentation handles keyboard navigation, wide examples, and unknown routes', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto('/gitpick/dev/docs/api');
  await expect(page.getByRole('heading', { name: 'API reference', exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.keyboard.press('Control+k');
  await expect(page.getByRole('textbox', { name: 'Search documentation' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Open navigation' })).toBeFocused();
  await page.getByRole('button', { name: 'Open navigation' }).click();
  await page.getByRole('textbox', { name: 'Search documentation' }).fill('profile');
  await page
    .getByRole('navigation', { name: 'Documentation', exact: true })
    .getByRole('link', { name: /^Your profile/ })
    .click();
  await expect(page.getByRole('heading', { name: 'Set up your profile' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Open navigation' })).toHaveAttribute(
    'aria-expanded',
    'false',
  );
  await page.goto('/gitpick/dev/docs/not-a-real-guide');
  await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
  await page.getByRole('link', { name: 'Documentation overview', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'GitPick documentation' })).toBeVisible();
});
