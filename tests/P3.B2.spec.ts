import { test, expect, type Page, type Locator } from '@playwright/test';

const URL = '/ml/classic-algorithms/naive-bayes/';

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

async function widget(page: Page) {
  await page.goto(URL, { waitUntil: 'networkidle' });
  const w = page.getByTestId('nb-widget');
  await ready(w);
  return w;
}
const t = (page: Page, id: string) => page.getByTestId(id);
async function type(page: Page, s: string) { await t(page, 'nb-text').fill(s); }

test.describe('P3.B2 Naive Bayes', () => {
  test('P3.B2 the lesson page loads with its sections, quiz and no sideways overflow', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(URL, { waitUntil: 'networkidle' });
    await expect(page.locator('h1')).toContainText('Naive Bayes');
    for (const h of ['The naive step', 'The decision rule', 'Training is counting', 'Build a spam filter', 'The zero-count problem',
      'Scoring an email by hand', 'Why logs are not optional', 'Other kinds of features', 'What naive Bayes is good and bad at',
      'Try it', 'Exercises']) {
      await expect(page.getByRole('heading', { name: h, exact: true })).toBeVisible();
    }
    const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(over).toBeLessThanOrEqual(0);
    expect(await page.locator('.quiz, [data-quiz]').count()).toBeGreaterThanOrEqual(1);
    expect(errors).toEqual([]);
  });

  test('P3.B2 the numbers the text quotes are on the page, and earlier promises are kept', async ({ page }) => {
    await page.goto(URL, { waitUntil: 'networkidle' });
    const body = (await page.locator('main').textContent()) ?? '';
    for (const w of ['524,287', '0.9796', '0.0769', '0.8421', '0.400', '−10.234', '−14.105', '3.871', '0.1176', '0.0294', '−898.7',
      '0.9996', '7.742', '3.236', 'P0.1', 'P1.D5', 'P1.D6', 'P1.D10', 'P1.D11', 'P1.G2', 'P3.A7', 'P3.A9', 'P3.A10', 'P6.2']) {
      expect(body).toContain(w);
    }
  });

  test('P3.B2 the code cells carry the expected output that the text shows', async ({ page }) => {
    await page.goto(URL, { waitUntil: 'networkidle' });
    const body = (await page.locator('main').textContent()) ?? '';
    for (const w of ['email 4 log scores: -10.234 -14.105', 'alpha=0: spam 0.00e+00  ham 0.00e+00', 'P(spam) = 0.8421', 'P(spam) = 0.9214',
      'P(spam | 2 links) = 0.959', 'vocabulary size V: 19', 'X shape: (8, 19)']) {
      expect(body).toContain(w);
    }
  });

  test('P3.B2 widget: the default email matches the hand calculation', async ({ page }) => {
    const errors = watchErrors(page);
    await widget(page);
    await expect(t(page, 'nb-val-win')).toContainText('+1.10');
    await expect(t(page, 'nb-val-cash')).toContainText('+0.69');
    await expect(t(page, 'nb-val-prize')).toContainText('+1.39');
    await expect(t(page, 'nb-val-now')).toContainText('+0.69');
    await expect(t(page, 'nb-total')).toHaveText('+3.87');
    await expect(t(page, 'nb-p')).toHaveText('98.0%');
    await expect(t(page, 'nb-label')).toHaveText('spam');
    expect(errors).toEqual([]);
  });

  test('P3.B2 widget: ham emails, repeated and unseen words', async ({ page }) => {
    await widget(page);
    await type(page, 'are you free for lunch');
    await expect(t(page, 'nb-total')).toHaveText('−2.48');
    await expect(t(page, 'nb-p')).toHaveText('7.7%');
    await expect(t(page, 'nb-label')).toHaveText('ham');
    await type(page, 'are free lunch now');
    await expect(t(page, 'nb-p')).toHaveText('40.0%');
    await expect(t(page, 'nb-label')).toHaveText('ham');
    await type(page, 'free free free free');
    await expect(t(page, 'nb-val-free')).toContainText('+2.77');
    await expect(t(page, 'nb-p')).toHaveText('94.1%');
    await type(page, 'are you free for the meeting');
    await expect(t(page, 'nb-val-the')).toHaveText('skipped');
    await expect(t(page, 'nb-p')).toHaveText('7.7%');
    await type(page, '');
    await expect(t(page, 'nb-total')).toHaveText('0.00');
    await expect(t(page, 'nb-p')).toHaveText('50.0%');
    await expect(t(page, 'nb-label')).toHaveText('tie');
  });

  test('P3.B2 widget: the prior and the smoothing sliders move the answer as the text says', async ({ page }) => {
    await widget(page);
    await type(page, 'win cash now');
    await expect(t(page, 'nb-p')).toHaveText('92.3%');
    await page.getByLabel('Prior share of spam').fill('1');
    await expect(t(page, 'nb-p')).toHaveText('10.8%');
    await expect(t(page, 'nb-label')).toHaveText('ham');
    await page.getByLabel('Prior share of spam').fill('50');
    await type(page, 'win cash prize now');
    await page.getByLabel(/Smoothing/).fill('5');
    await expect(t(page, 'nb-p')).toHaveText('78.2%');
    await page.getByLabel(/Smoothing/).fill('0.1');
    await expect(t(page, 'nb-label')).toHaveText('spam');
    await expect(page.getByTestId('nb-widget')).not.toContainText(/NaN|Infinity|∞/);
  });

  test('P3.B2 widget: works by keyboard and fits a phone', async ({ page }) => {
    await widget(page);
    await t(page, 'nb-text').focus();
    await page.keyboard.press('Tab');
    await expect(page.getByRole('button', { name: 'win cash prize now' })).toBeFocused();
    await page.keyboard.press('Tab');
    await page.keyboard.press('Enter');
    await expect(t(page, 'nb-text')).toHaveValue('are you free for lunch');
    await expect(t(page, 'nb-label')).toHaveText('ham');
    const over = await page.evaluate(() => {
      const w = document.querySelector('[data-testid="nb-widget"]') as HTMLElement;
      return w.scrollWidth - w.clientWidth;
    });
    expect(over).toBeLessThanOrEqual(0);
  });
});
