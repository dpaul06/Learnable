import { test, expect } from '@playwright/test';

// Every card on the home page should lead somewhere: the part cards to their section of the
// curriculum page, the path cards to their entry in its "Learning paths" section.
test('home: every part card and path card links to an anchor that exists on the curriculum page', async ({ page }) => {
  await page.goto('/');
  const partLinks = page.locator('ol.parts > li > a');
  const pathLinks = page.locator('h2:has-text("Pick a path") ~ .cards > a.card');
  expect(await page.locator('ol.parts > li').count()).toBe(await partLinks.count());
  expect(await partLinks.count()).toBeGreaterThan(10);
  expect(await pathLinks.count()).toBe(4);
  expect(await page.locator('.card.static, .cards > div.card').count()).toBe(0);

  const hrefs = [
    ...(await partLinks.evaluateAll((as) => as.map((a) => (a as HTMLAnchorElement).href))),
    ...(await pathLinks.evaluateAll((as) => as.map((a) => (a as HTMLAnchorElement).href))),
  ];
  await page.goto('/curriculum/');
  for (const href of hrefs) {
    const url = new URL(href);
    expect(url.pathname.endsWith('/curriculum/'), href).toBe(true);
    expect(url.hash.length, href).toBeGreaterThan(1);
    await expect(page.locator(url.hash), href).toHaveCount(1);
  }
});

test('curriculum: each learning path shows its route, and its start link goes to a lesson', async ({ page }) => {
  await page.goto('/curriculum/#path-llm');
  const paths = page.locator('#paths .path-list > li');
  expect(await paths.count()).toBe(6);
  await expect(page.locator('#path-llm')).toBeInViewport();
  for (const li of await paths.all()) {
    await expect(li.locator('h3')).not.toBeEmpty();
    await expect(li.locator('.path-route')).toContainText('Route:');
  }
  const starts = page.locator('#paths .path-start a');
  expect(await starts.count()).toBeGreaterThan(0);
  for (const href of await starts.evaluateAll((as) => as.map((a) => (a as HTMLAnchorElement).getAttribute('href')!))) {
    const r = await page.request.get(href);
    expect(r.status(), href).toBe(200);
  }
});

test('curriculum: the learning paths section fits a phone screen', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('/curriculum/#paths');
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});
