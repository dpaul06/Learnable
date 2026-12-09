import { test, expect, type Page, type Locator } from '@playwright/test';

const URL = '/llm/post-training-and-alignment/reasoning-models/';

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

// Expected numbers: lesson-plans/P10.D5.md and src/widgets/llm/thinkingBudgetData.json (scripts/p10-d5-thinking-budget-sim.py, seed 0).
test.describe('P10.D5 thinking-budget widget', () => {
  test('starts as a labelled simulation: Mixed, scattered wrong answers, k = 8', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(URL);
    const w = page.locator('[data-testid="tb-root"]');
    await ready(w);
    await expect(t(w, 'tb-sim')).toContainText('Simulated');
    await expect(t(w, 'tb-sim')).toContainText('No language model was run');
    await expect(w).toHaveAttribute('data-mix', 'mixed');
    await expect(w).toHaveAttribute('data-spread', 'scattered');
    await expect(w).toHaveAttribute('data-k', '8');
    await expect(t(w, 'tb-pass')).toHaveText('89.2%');
    await expect(t(w, 'tb-vote')).toHaveText('71.9%');
    await expect(t(w, 'tb-verifier')).toHaveText('72.8%');
    await expect(t(w, 'tb-cost')).toContainText('8 samples × 500 tokens = 4,000 tokens');
    await expect(t(w, 'tb-cost')).toContainText('assumed length');
    await expect(t(w, 'tb-status')).toContainText('From k = 6 to k = 8 the cost grows 1.33 times');
    await expect(w.locator('svg').first()).toHaveAttribute('aria-label', /Simulated accuracy/);
    expect(errors).toEqual([]);
  });

  test('the slider moves k and the three accuracies match the stored simulation', async ({ page }) => {
    await page.goto(URL);
    const w = page.locator('[data-testid="tb-root"]');
    await ready(w);
    const slider = w.locator('input[type="range"]');
    await slider.fill('11');
    await expect(w).toHaveAttribute('data-k', '64');
    await expect(t(w, 'tb-pass')).toHaveText('98.4%');
    await expect(t(w, 'tb-vote')).toHaveText('85.1%');
    await expect(t(w, 'tb-verifier')).toHaveText('73.8%');
    await slider.fill('0');
    await expect(w).toHaveAttribute('data-k', '1');
    await expect(t(w, 'tb-pass')).toHaveText('50.1%');
    await expect(t(w, 'tb-vote')).toHaveText('50.1%');
    await expect(t(w, 'tb-verifier')).toHaveText('50.1%');
    await expect(t(w, 'tb-status')).toContainText('the three methods are the same thing');
  });

  test('a popular wrong answer: the vote on hard problems stays near 20 percent, then falls', async ({ page }) => {
    await page.goto(URL);
    const w = page.locator('[data-testid="tb-root"]');
    await ready(w);
    await t(w, 'tb-mix-hard').click();
    await t(w, 'tb-spread-trap').click();
    await expect(t(w, 'tb-mix-hard')).toHaveAttribute('aria-pressed', 'true');
    await expect(t(w, 'tb-mix-mixed')).toHaveAttribute('aria-pressed', 'false');
    const slider = w.locator('input[type="range"]');
    await slider.fill('4');
    await expect(w).toHaveAttribute('data-k', '6');
    await expect(t(w, 'tb-vote')).toHaveText('20.8%');
    await slider.fill('11');
    await expect(t(w, 'tb-vote')).toHaveText('16.1%');
    await expect(t(w, 'tb-pass')).toHaveText('94.5%');
    await slider.fill('7');
    await expect(t(w, 'tb-status')).toContainText('The vote got worse');
    await slider.fill('5');
    await expect(t(w, 'tb-status')).not.toContainText('The vote got worse');
    await slider.fill('11');
    await t(w, 'tb-mix-mixed').click();
    await expect(t(w, 'tb-vote')).toHaveText('63.0%');
  });

  test('the vote dip at k = 2 is explained as a random tie-break, not as a popular wrong answer', async ({ page }) => {
    await page.goto(URL);
    const w = page.locator('[data-testid="tb-root"]');
    await ready(w);
    await t(w, 'tb-mix-easy').click();
    await w.locator('input[type="range"]').fill('1');
    await expect(t(w, 'tb-status')).toContainText('broken at random');
    await expect(t(w, 'tb-status')).not.toContainText('The vote got worse');
  });

  test('keyboard: arrow keys and End move the slider; buttons are pressed buttons', async ({ page }) => {
    await page.goto(URL);
    const w = page.locator('[data-testid="tb-root"]');
    await ready(w);
    const slider = w.locator('input[type="range"]');
    await slider.focus();
    await page.keyboard.press('End');
    await expect(w).toHaveAttribute('data-k', '64');
    await page.keyboard.press('ArrowLeft');
    await expect(w).toHaveAttribute('data-k', '48');
    await page.keyboard.press('Home');
    await expect(w).toHaveAttribute('data-k', '1');
    await t(w, 'tb-spread-trap').focus();
    await page.keyboard.press('Enter');
    await expect(t(w, 'tb-spread-trap')).toHaveAttribute('aria-pressed', 'true');
    await expect(t(w, 'tb-spread-scattered')).toHaveAttribute('aria-pressed', 'false');
    await expect(t(w, 'tb-spread-trap')).toBeFocused();
  });

  test('nothing is wider than the widget at every k, and the table lists three methods', async ({ page }) => {
    await page.goto(URL);
    const w = page.locator('[data-testid="tb-root"]');
    await ready(w);
    await expect(t(w, 'tb-table').locator('tbody tr')).toHaveCount(3);
    const slider = w.locator('input[type="range"]');
    for (const i of ['0', '5', '11']) {
      await slider.fill(i);
      const bad = await page.evaluate(() => {
        const root = document.querySelector('[data-testid="tb-root"]') as HTMLElement;
        const box = root.getBoundingClientRect();
        const out: string[] = [];
        for (const el of root.querySelectorAll<HTMLElement | SVGElement>('*')) {
          const r = el.getBoundingClientRect();
          if (r.width > 0 && (r.right > box.right + 0.5 || r.left < box.left - 0.5)) out.push(String(el.getAttribute('class') || el.tagName));
          if (el instanceof HTMLElement && el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflowX !== 'visible') out.push('scroll ' + el.className);
        }
        return out;
      });
      expect(bad).toEqual([]);
    }
  });

  test('an update takes under 300 ms', async ({ page }) => {
    await page.goto(URL);
    const w = page.locator('[data-testid="tb-root"]');
    await ready(w);
    const dt = await page.evaluate(async () => {
      const input = document.querySelector('[data-testid="tb-root"] input[type="range"]') as HTMLInputElement;
      const t0 = performance.now();
      input.value = '11';
      input.dispatchEvent(new Event('input', { bubbles: true }));
      await new Promise((r) => requestAnimationFrame(() => r(null)));
      return performance.now() - t0;
    });
    expect(dt).toBeLessThan(300);
  });
});

test.describe('P10.D5 cells and page', () => {
  test('Cell 1 and Cell 2 print the numbers of the lesson', async ({ page }) => {
    test.skip(!process.env.NETWORK_TESTS, 'Downloads Pyodide from a CDN; set NETWORK_TESTS=1 to run.');
    await page.goto(URL);
    const runners = page.locator('.runner');
    for (const [k, exp] of [
      [0, ['easy 9 0.90 1.000 1', 'split 4 0.40 0.929 1', 'trap 3 0.30 0.833 0', 'none 0 0.00 0.000 0', 'mean 0.400 0.690 0.500']],
      [1, ['rewards [1, 0, 0, 1, 0, 0, 0, 1]', '1.291', '-0.775', '1 2.646 -0.378', '4 1.000 -1.000', '7 0.378 -2.646', '8 0.000 0.000', '0.05 0.337', '0.50 0.992', '0.20 0.832']],
    ] as [number, string[]][]) {
      const r = runners.nth(k);
      await ready(r);
      await r.getByRole('button', { name: /Run/ }).click();
      for (const e of exp) await expect(r.locator('.runner-out')).toContainText(e, { timeout: 90_000 });
    }
  });

  test('no code line in a runnable cell is longer than 36 characters', async ({ page }) => {
    await page.goto(URL);
    const lens = await page.evaluate(() => {
      const out: number[] = [];
      for (const ta of document.querySelectorAll('textarea')) out.push(Math.max(...ta.value.split('\n').map((l) => l.length)));
      return out;
    });
    expect(lens.length).toBeGreaterThanOrEqual(2);
    for (const l of lens) expect(l).toBeLessThanOrEqual(36);
  });

  test('numbers quoted in the text match the stored simulation', async ({ page }) => {
    await page.goto(URL);
    const text = (await page.locator('main').textContent()) ?? '';
    for (const s of ['50.1%', '89.2%', '98.4%', '16.1%', '73.8%', '1.291', '-0.775', '2.646', '0.833', '1.536', '0.1076']) {
      expect(text.replace(/−/g, '-')).toContain(s);
    }
  });
});
