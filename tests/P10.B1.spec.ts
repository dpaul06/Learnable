import { test, expect, type Page, type Locator } from '@playwright/test';

const URL = '/llm/pretraining/pretraining-data/';

/** Scroll a widget into view and wait until its JavaScript has loaded (Astro removes `ssr` from the island). */
async function ready(w: Locator) {
  await w.scrollIntoViewIfNeeded();
  await w.locator('xpath=ancestor-or-self::astro-island[not(@ssr)]').first().waitFor();
}

function watchErrors(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  return errors;
}

async function noOverflow(w: Locator) {
  const over = await w.evaluate((el) => {
    const r = el.getBoundingClientRect();
    return [...el.querySelectorAll('*')].filter((c) => { const b = c.getBoundingClientRect(); return b.width > 0 && (b.right > r.right + 1 || b.left < r.left - 1); }).length;
  });
  expect(over).toBe(0);
}

test.describe('P10.B1 funnel', () => {
  test('RefinedWeb numbers, stepping, other pipelines', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(URL);
    const w = page.getByTestId('df-root');
    await ready(w);
    await expect(page.getByTestId('df-name')).toHaveText('Common Crawl');
    await page.getByTestId('df-next').click();
    await expect(page.getByTestId('df-name')).toHaveText('URL filtering');
    await expect(page.getByTestId('df-summary')).toContainText('2.24%');
    await expect(page.getByTestId('df-summary')).toContainText('97.76%');
    await page.getByTestId('df-row-lang').click();
    await expect(page.getByTestId('df-summary')).toContainText('50.66%');
    await expect(page.getByTestId('df-summary')).toContainText('47.51%');
    await page.getByTestId('df-row-exact').click();
    await expect(page.getByTestId('df-summary')).toContainText('11.67%');
    await expect(page.getByTestId('df-note')).toContainText('11.82');
    await page.getByTestId('df-next').click();
    await expect(page.getByTestId('df-name')).toHaveText('Mixture with other sources');
    await expect(page.getByTestId('df-next')).toBeDisabled();
    await page.getByTestId('df-pipe-fw').click();
    await expect(w).toHaveAttribute('data-stage', 'base');
    await page.getByTestId('df-row-dedup').click();
    await expect(page.getByTestId('df-summary')).toContainText('44.4%');
    await expect(page.getByTestId('df-source')).toContainText('2406.17557');
    await page.getByTestId('df-pipe-dolma').click();
    await page.getByTestId('df-row-url').click();
    await expect(page.getByTestId('df-summary')).toContainText('53.2%');
    await expect(page.getByTestId('df-source')).toContainText('2402.00159');
    expect(errors).toEqual([]);
  });

  test('keyboard: Next keeps focus on a usable control; stays inside the box', async ({ page }) => {
    await page.goto(URL);
    const w = page.getByTestId('df-root');
    await ready(w);
    await page.getByTestId('df-next').focus();
    await page.keyboard.press('Enter');
    await expect(w).toHaveAttribute('data-index', '1');
    await expect(page.getByTestId('df-next')).toBeFocused();
    await noOverflow(w);
  });

  test('no animation in Lite Mode', async ({ page }) => {
    await page.goto(URL);
    await page.evaluate(() => { document.documentElement.dataset.lite = 'true'; });
    const w = page.getByTestId('df-root');
    await ready(w);
    const t = await page.getByTestId('df-row-lang').locator('.blue').evaluate((el) => getComputedStyle(el).transitionDuration);
    expect(t).toBe('0s');
  });
});

test.describe('P10.B1 MinHash', () => {
  test('exact Jaccard, estimate, banding numbers', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(URL);
    const w = page.getByTestId('mh-root');
    await ready(w);
    await expect(page.getByTestId('mh-sizes')).toHaveText('23, 23');
    await expect(page.getByTestId('mh-inter')).toHaveText('17, 29');
    await expect(page.getByTestId('mh-exact')).toHaveText('0.586');
    await expect(page.getByTestId('mh-est')).toContainText('78 ÷ 128 = 0.609');
    await page.getByTestId('mh-preset-same').click();
    await expect(page.getByTestId('mh-exact')).toHaveText('1.000');
    await expect(page.getByTestId('mh-est')).toContainText('128 ÷ 128');
    await page.getByTestId('mh-preset-other').click();
    await expect(page.getByTestId('mh-exact')).toHaveText('0.000');
    // RefinedWeb setting is the default; FineWeb setting
    await expect(page.getByTestId('mh-total')).toHaveText('9000');
    await expect(page.getByTestId('mh-p75')).toHaveText(/^76\.[01]%$/);
    await expect(page.getByTestId('mh-p80')).toHaveText('99.46%');
    await page.getByTestId('mh-set-fw').click();
    await expect(page.getByTestId('mh-total')).toHaveText('112');
    await expect(page.getByTestId('mh-p75')).toHaveText('77.2%');
    await expect(page.getByTestId('mh-p50')).toHaveText('5.3%');
    expect(errors).toEqual([]);
  });

  test('exact similarity matches an independent count; no NaN', async ({ page }) => {
    await page.goto(URL);
    const w = page.getByTestId('mh-root');
    await ready(w);
    await page.getByTestId('mh-a').fill('');
    await page.getByTestId('mh-b').fill('');
    await expect(w).not.toContainText('NaN');
    await page.getByTestId('mh-a').fill('one two three four');
    await page.getByTestId('mh-b').fill('one two three five');
    await page.getByTestId('mh-preset-near').evaluate((el) => (el as HTMLElement).blur());
    // n = 3: shingles {one two three, two three four} and {one two three, two three five}: 1 shared of 3 in either
    await expect(page.getByTestId('mh-exact')).toHaveText('0.333');
    await noOverflow(w);
  });
});

test.describe('P10.B1 filters', () => {
  test('example pages', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(URL);
    const w = page.getByTestId('pf-root');
    await ready(w);
    await expect(page.getByTestId('pf-c4-verdict')).toContainText('Page kept: 5 of 9 lines survive');
    await expect(page.getByTestId('pf-gopher-verdict')).toContainText('No Gopher rule fires');
    await page.getByTestId('pf-sample-spam').click();
    await expect(page.getByTestId('pf-c4-verdict')).toContainText('Page removed');
    await expect(page.getByTestId('pf-gopher-verdict')).toContainText('stop words');
    await page.getByTestId('pf-sample-repeat').click();
    await expect(page.getByTestId('pf-c4-verdict')).toContainText('Page kept');
    await expect(page.getByTestId('pf-gopher-verdict')).toContainText('duplicate line fraction');
    await page.getByTestId('pf-sample-code').click();
    await expect(page.getByTestId('pf-c4-verdict')).toContainText('curly bracket');
    await page.getByTestId('pf-sample-lorem').click();
    await expect(page.getByTestId('pf-c4-verdict')).toContainText('lorem ipsum');
    await page.getByTestId('pf-sample-teasers').click();
    await expect(page.getByTestId('pf-gopher-verdict')).toContainText('lines starting with a bullet');
    await noOverflow(w);
    expect(errors).toEqual([]);
  });
});
