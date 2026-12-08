import { test, expect, type Page, type Locator } from '@playwright/test';

const URL = '/llm/modern-architecture/mixture-of-experts/';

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
const t = (w: Locator, id: string) => w.locator(`[data-testid="${id}"]`);

async function open(page: Page) {
  await page.goto(URL);
  const w = page.locator('[data-testid="moe-root"]');
  await ready(w);
  return w;
}
async function setRange(w: Locator, label: string, value: number) {
  const input = w.locator('.slider', { hasText: label }).locator('input[type="range"]');
  await input.evaluate((el, v) => {
    (el as HTMLInputElement).value = String(v);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }, value);
}

// Expected numbers come from lesson-plans/P10.C5.md (NumPy, default_rng(5) table; see tests of the plan's Fact-check table).
test.describe('P10.C5 routing widget', () => {
  test('starts at k = 2, CF 1.25, skew 0: loads 5 5 4 2 4 6 4 2, one assignment dropped', async ({ page }) => {
    const errors = watchErrors(page);
    const w = await open(page);
    await expect(w).toHaveAttribute('data-loads', '5,5,4,2,4,6,4,2');
    await expect(w).toHaveAttribute('data-cap', '5');
    await expect(w).toHaveAttribute('data-dropped', '1');
    await expect(w).toHaveAttribute('data-dropped-tokens', '0');
    await expect(t(w, 'moe-aux')).toHaveText('1.017');
    await expect(t(w, 'moe-total')).toHaveText('46.70 B');
    await expect(t(w, 'moe-active')).toHaveText('12.88 B');
    await expect(t(w, 'moe-parnote')).toContainText('Mixtral uses k = 2');
    expect(errors).toEqual([]);
  });

  test('skew 0, k = 1, CF 1: two tokens each, nothing dropped, balance loss exactly 1', async ({ page }) => {
    const w = await open(page);
    await t(w, 'moe-k-1').click();
    await setRange(w, 'Capacity factor', 1);
    await expect(w).toHaveAttribute('data-loads', '2,2,2,2,2,2,2,2');
    await expect(t(w, 'moe-dropped')).toHaveText('0 of 16');
    await expect(t(w, 'moe-aux')).toHaveText('1.000');
    await expect(t(w, 'moe-active')).toHaveText('7.24 B');
    await expect(t(w, 'moe-parnote')).toContainText('what-if');
    await expect(t(w, 'moe-capline')).toHaveCount(1);
  });

  test('k = 2 at CF 1.00 drops 4 of 32 assignments', async ({ page }) => {
    const w = await open(page);
    await setRange(w, 'Capacity factor', 1);
    await expect(w).toHaveAttribute('data-cap', '4');
    await expect(t(w, 'moe-dropped')).toHaveText('4 of 32');
    await expect(t(w, 'moe-droptok')).toHaveText('0');
    await expect(w).toHaveAttribute('data-kept', '4,4,4,2,4,4,4,2');
  });

  test('skew 2, k = 1, CF 1: loads 10 3 2 1, 9 dropped tokens, balance loss 2.806', async ({ page }) => {
    const w = await open(page);
    await t(w, 'moe-k-1').click();
    await setRange(w, 'Capacity factor', 1);
    await setRange(w, 'Router skew', 2);
    await expect(w).toHaveAttribute('data-loads', '10,3,2,1,0,0,0,0');
    await expect(t(w, 'moe-dropped')).toHaveText('9 of 16');
    await expect(t(w, 'moe-droptok')).toHaveText('9');
    await expect(t(w, 'moe-aux')).toHaveText('2.806');
    await expect(t(w, 'moe-auxadd')).toContainText('0.0281');
    await t(w, 'moe-alpha-0.1').click();
    await expect(t(w, 'moe-auxadd')).toContainText('0.2806');
    // capacity 8 at CF 4 still drops 2 of expert 1's tokens
    await setRange(w, 'Capacity factor', 4);
    await expect(w).toHaveAttribute('data-cap', '8');
    await expect(t(w, 'moe-dropped')).toHaveText('2 of 16');
  });

  test('k = 4 at skew 4 and CF 1.25', async ({ page }) => {
    const w = await open(page);
    await t(w, 'moe-k-4').click();
    await setRange(w, 'Router skew', 4);
    await expect(w).toHaveAttribute('data-loads', '16,16,16,14,2,0,0,0');
    await expect(w).toHaveAttribute('data-cap', '10');
    await expect(t(w, 'moe-dropped')).toHaveText('22 of 64');
    await expect(t(w, 'moe-aux')).toHaveText('1.979');
    await expect(t(w, 'moe-active')).toHaveText('24.15 B');
  });

  test('token inspector: token 1 has logits 1.12 and 0.68 and gates 0.61 and 0.39', async ({ page }) => {
    const w = await open(page);
    await expect(t(w, 'moe-tok')).toContainText('Token 1 of 16');
    await expect(t(w, 'moe-logit-0')).toHaveText('1.12');
    await expect(t(w, 'moe-logit-4')).toHaveText('0.68');
    await expect(t(w, 'moe-gate-0')).toHaveText('0.61');
    await expect(t(w, 'moe-gate-4')).toHaveText('0.39');
    await expect(t(w, 'moe-gate-1')).toHaveText('·');
    await t(w, 'moe-next').click();
    await expect(t(w, 'moe-tok')).toContainText('Token 2 of 16');
    await expect(t(w, 'moe-logit-1')).toHaveText('2.58');
    await t(w, 'moe-prev').click();
    await t(w, 'moe-prev').click();
    await expect(t(w, 'moe-tok')).toContainText('Token 16 of 16');
  });

  test('keyboard: buttons are focusable and Space or Enter selects', async ({ page }) => {
    const w = await open(page);
    await t(w, 'moe-k-4').focus();
    await page.keyboard.press('Enter');
    await expect(w).toHaveAttribute('data-k', '4');
    await t(w, 'moe-k-1').focus();
    await page.keyboard.press('Space');
    await expect(w).toHaveAttribute('data-k', '1');
    await expect(t(w, 'moe-k-1')).toBeFocused();
  });

  test('every square has a text label, dropped squares are marked with a cross', async ({ page }) => {
    const w = await open(page);
    await setRange(w, 'Capacity factor', 1);
    const dropped = w.locator('g[data-kept="false"]');
    await expect(dropped).toHaveCount(4);
    await expect(dropped.first()).toHaveAttribute('aria-label', /dropped/);
    await expect(dropped.first().locator('text')).toContainText('×');
  });

  test('fits at 360 px and updates in well under 300 ms', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    const w = await open(page);
    const box = await w.boundingBox();
    expect(box!.width).toBeLessThanOrEqual(360);
    const scrollW = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(scrollW).toBeLessThanOrEqual(360);
    const ms = await page.evaluate(async () => {
      const root = document.querySelector('[data-testid="moe-root"]')!;
      const b = root.querySelector('[data-testid="moe-k-4"]') as HTMLButtonElement;
      const c = root.querySelector('[data-testid="moe-k-1"]') as HTMLButtonElement;
      const t0 = performance.now();
      for (let i = 0; i < 10; i++) {
        (i % 2 ? c : b).click();
        await new Promise((r) => requestAnimationFrame(() => r(null)));
      }
      return (performance.now() - t0) / 10;
    });
    expect(ms).toBeLessThan(300);
  });
});

test.describe('P10.C5 lesson page', () => {
  test('the text quotes the numbers of the lesson', async ({ page }) => {
    await page.goto(URL);
    const body = (await page.locator('main').innerText()).replace(/\s+/g, ' ');
    for (const s of ['46,702,792,704', '12,879,925,248', '176,160,768', '1,605,636,096', '4,426,165,368', '7,242,780,672', '93.4', '12.69', '2.806', '1.229']) {
      expect(body).toContain(s);
    }
  });

  test('Python cell prints the numbers of the lesson', async ({ page }) => {
    test.skip(!process.env.NETWORK_TESTS, 'Downloads Pyodide from a CDN; set NETWORK_TESTS=1 to run.');
    await page.goto(URL);
    const runner = page.locator('.runner').first();
    await ready(runner);
    await runner.getByRole('button', { name: /Run/ }).click();
    const out = runner.locator('.runner-out');
    for (const e of ['token 0 experts: [7 6]', 'gates: [0.589 0.411]', 'same gates: True', 'same output: True', 'random loads [0 4 5 3 4 6 2 8]', 'random aux 1.229', 'random drops 4 of 32', 'skewed loads [16  2  5  1  1  2  0  5]', 'skewed aux 2.82', 'skewed drops 11 of 32']) {
      await expect(out).toContainText(e, { timeout: 90_000 });
    }
  });
});
