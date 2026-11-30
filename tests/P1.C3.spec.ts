import { test, expect, type Page, type Locator } from '@playwright/test';

const URL = '/math/calculus/the-chain-rule/';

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

test('P1.C3 rates multiply: default numbers, ticks and product', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(URL);
  const w = page.locator('.rm-widget');
  await ready(w);
  await expect(w.getByTestId('rm-product')).toContainText('3 × 8 = 24');
  await expect(w.getByTestId('rm-row-u')).toContainText('Δu = 0.3');
  await expect(w.getByTestId('rm-row-y')).toContainText('Δy = 2.49');
  await expect(w.getByTestId('rm-nudge')).toContainText('24.9');
  await expect(w.getByTestId('rm-status')).toHaveAttribute('data-state', 'ok');
  for (const id of ['rm-bar-y', 'rm-pred-y', 'rm-tangent']) {
    const bb = await w.getByTestId(id).boundingBox();
    expect(bb!.width + bb!.height, id).toBeGreaterThan(3);
  }
  expect(errors).toEqual([]);
});

test('P1.C3 rates multiply: every pair gives a product that matches the central difference, no NaN', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(URL);
  const w = page.locator('.rm-widget');
  await ready(w);
  for (const g of ['lin', 'neg', 'sq', 'exp', 'sig']) {
    for (const f of ['tri', 'sq', 'exp', 'sig', 'tanh']) {
      await w.getByTestId(`rm-g-${g}`).click();
      await w.getByTestId(`rm-f-${f}`).click();
      const txt = await w.getByTestId('rm-readouts').innerText();
      expect(txt, `${g}/${f}`).not.toMatch(/NaN|undefined/);
      const prod = Number(await w.evaluate((el) => (el as HTMLElement).dataset.total));
      const fdTxt = (await w.getByTestId('rm-fd').innerText()).replace(/−/g, '-');
      const fd = Number(fdTxt.match(/:\s*(-?[\d.]+)/)![1]);
      expect(Math.abs(prod - fd), `${g}/${f}`).toBeLessThan(1e-4 * Math.max(1, Math.abs(prod)));
    }
  }
  expect(errors).toEqual([]);
});

test('P1.C3 rates multiply: blocked, squashed, negative rates and the mistakes', async ({ page }) => {
  await page.goto(URL);
  const w = page.locator('.rm-widget');
  await ready(w);
  const s = w.getByRole('slider');
  await w.getByTestId('rm-g-sq').click();
  await w.getByTestId('rm-f-sq').click();
  await s.nth(0).fill('0');
  await expect(w.getByTestId('rm-status')).toHaveAttribute('data-state', 'blocked');
  await w.getByTestId('rm-mistakes').click();
  await expect(w.getByTestId('rm-mist')).toContainText('the chain is blocked here');
  await w.getByTestId('rm-mistakes').click();
  await w.getByTestId('rm-g-neg').click();
  await s.nth(0).fill('1');
  await expect(w.getByTestId('rm-product')).toContainText('= 0.5');
  await w.getByTestId('rm-g-lin').click();
  await w.getByTestId('rm-f-sig').click();
  await s.nth(0).fill('2');
  await expect(w.getByTestId('rm-status')).toHaveAttribute('data-state', 'squash');
  await w.getByTestId('rm-f-sq').click();
  await s.nth(0).fill('1');
  await w.getByTestId('rm-mistakes').click();
  await expect(w.getByTestId('rm-mist')).toContainText('= 8');
  await expect(w.getByTestId('rm-mist')).toContainText('= 6');
  await s.nth(1).fill('0');
  await expect(w.getByTestId('rm-status')).toHaveAttribute('data-state', 'nonudge');
});

test('P1.C3 chain of rates: squared error matches P4.8 and the backward slider', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(URL);
  const w = page.locator('.cr-widget');
  await ready(w);
  await expect(w.getByTestId('cr-end-0')).toContainText('−4');
  await expect(w.getByTestId('cr-rate-4')).toHaveText('−2');
  await expect(w.getByTestId('cr-product')).toContainText('= −4');
  await expect(w.getByTestId('cr-status')).toHaveAttribute('data-state', 'agree');
  await w.getByRole('slider').nth(2).fill('0');
  await expect(w.getByTestId('cr-end-0')).toContainText('·');
  await expect(w.getByTestId('cr-end-4')).toContainText('1');
  await expect(w.getByTestId('cr-status')).toHaveAttribute('data-state', 'partial');
  await w.getByTestId('cr-n-b').click();
  await w.getByRole('slider').nth(2).fill('3');
  await expect(w.getByTestId('cr-end-0')).toContainText('−2');
  expect(errors).toEqual([]);
});

test('P1.C3 chain of rates: logistic chain and the stack of sigmoids', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(URL);
  const w = page.locator('.cr-widget');
  await ready(w);
  await w.getByTestId('cr-k-logi').click();
  await expect(w.getByTestId('cr-end-0')).toContainText('−1');
  await expect(w.getByTestId('cr-status')).toHaveAttribute('data-state', 'agree');
  await w.getByTestId('cr-k-stack').click();
  await expect(w.getByTestId('cr-bound')).toContainText('9.766×10⁻⁴');
  await expect(w.getByTestId('cr-bound')).toContainText('6.763×10⁻⁴');
  await expect(w.getByTestId('cr-status')).toHaveAttribute('data-state', 'vanish');
  await w.getByRole('slider').nth(0).fill('2');
  await expect(w.getByTestId('cr-status')).toHaveAttribute('data-state', 'shrunk');
  await w.getByRole('slider').nth(0).fill('5');
  const s = w.getByRole('slider');
  await s.nth(0).fill('10');
  await expect(w.getByTestId('cr-bound')).toContainText('3.875×10⁻⁷');
  await s.nth(1).fill('8');
  await s.nth(2).fill('-4');
  await s.nth(3).fill('0.5');
  await expect(w.getByTestId('cr-bound')).toContainText('1024');
  await expect(w.getByTestId('cr-status')).toHaveAttribute('data-state', 'explode');
  await s.nth(1).fill('4');
  await s.nth(2).fill('-2');
  await expect(w.getByTestId('cr-status')).toHaveAttribute('data-state', 'steady');
  expect(await w.innerText()).not.toMatch(/NaN|undefined/);
  expect(errors).toEqual([]);
});

test('P1.C3 widgets work with Lite Mode on and fit the screen', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('lml-lite', 'on'));
  await page.goto(URL);
  for (const c of ['.rm-widget', '.cr-widget']) {
    const w = page.locator(c);
    await ready(w);
    const bb = await w.boundingBox();
    expect(bb!.x + bb!.width).toBeLessThanOrEqual(page.viewportSize()!.width + 1);
  }
  await page.locator('.cr-widget').getByTestId('cr-k-stack').click();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});
