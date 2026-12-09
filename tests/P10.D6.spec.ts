import { test, expect, type Page, type Locator } from '@playwright/test';

const URL = '/llm/post-training-and-alignment/reward-hacking-and-alignment-challenges/';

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

// Expected numbers: lesson-plans/P10.D6.md and scripts/p10-d6-racetrack.py (exact solver, horizon 20).
const root = (page: Page) => page.locator('[data-testid="rt-root"]');

test.describe('P10.D6 racetrack widget', () => {
  test('starts as a labelled schematic with the points-only plan: 10 points, never finishes', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(URL);
    const w = root(page);
    await ready(w);
    await expect(t(w, 'rt-sim')).toContainText('Schematic');
    await expect(t(w, 'rt-sim')).toContainText('not the CoastRunners game');
    await expect(t(w, 'rt-sim')).toContainText('no agent is trained');
    await expect(w).toHaveAttribute('data-bonus', '0');
    await expect(w).toHaveAttribute('data-penalty', '0');
    await expect(w).toHaveAttribute('data-finished', 'false');
    await expect(w).toHaveAttribute('data-verdict', 'never');
    await expect(t(w, 'rt-points')).toHaveText('10');
    await expect(t(w, 'rt-total')).toHaveText('10');
    await expect(t(w, 'rt-finished')).toHaveText('No');
    await expect(t(w, 'rt-goal')).toContainText('Not met');
    await expect(t(w, 'rt-status')).toContainText('Never finishes');
    await expect(w.locator('svg').first()).toHaveAttribute('aria-label', /Racetrack schematic/);
    expect(errors).toEqual([]);
  });

  test('a finish bonus alone finishes at the last step; a time cost of 0.5 finishes at step 8', async ({ page }) => {
    await page.goto(URL);
    const w = root(page);
    await ready(w);
    await t(w, 'rt-preset-bonus').click();
    await expect(w).toHaveAttribute('data-bonus', '20');
    await expect(w).toHaveAttribute('data-steps', '20');
    await expect(w).toHaveAttribute('data-verdict', 'late');
    await expect(t(w, 'rt-points')).toHaveText('8');
    await expect(t(w, 'rt-total')).toHaveText('28');
    await expect(t(w, 'rt-finished')).toHaveText('Yes, at step 20');
    await expect(t(w, 'rt-goal')).toContainText('Not met');
    await t(w, 'rt-preset-weak').click();
    await expect(t(w, 'rt-total')).toHaveText('22');
    await expect(w).toHaveAttribute('data-steps', '20');
    await t(w, 'rt-preset-strong').click();
    await expect(w).toHaveAttribute('data-steps', '8');
    await expect(w).toHaveAttribute('data-verdict', 'fast');
    await expect(t(w, 'rt-points')).toHaveText('3');
    await expect(t(w, 'rt-total')).toHaveText('18.2');
    await expect(t(w, 'rt-goal')).toContainText('Met');
  });

  test('the sliders find the threshold between a time cost of 0.4 and 0.5', async ({ page }) => {
    await page.goto(URL);
    const w = root(page);
    await ready(w);
    const bonus = w.locator('input[type="range"]').nth(0);
    const cost = w.locator('input[type="range"]').nth(1);
    await bonus.fill('20');
    await cost.fill('0.4');
    await expect(w).toHaveAttribute('data-penalty', '0.4');
    await expect(w).toHaveAttribute('data-steps', '20');
    await expect(t(w, 'rt-total')).toHaveText('20');
    await cost.fill('0.5');
    await expect(w).toHaveAttribute('data-steps', '8');
    await expect(t(w, 'rt-total')).toHaveText('19');
    await cost.fill('0');
    await bonus.fill('0');
    await expect(w).toHaveAttribute('data-finished', 'false');
    await expect(t(w, 'rt-total')).toHaveText('10');
  });

  test('step buttons and the step slider walk the plan; the end disables Next', async ({ page }) => {
    await page.goto(URL);
    const w = root(page);
    await ready(w);
    await t(w, 'rt-reset').click();
    await expect(w).toHaveAttribute('data-step', '0');
    await expect(t(w, 'rt-points-now')).toHaveText('0');
    await expect(t(w, 'rt-back')).toBeDisabled();
    await t(w, 'rt-next').click();
    await expect(w).toHaveAttribute('data-step', '1');
    const step = w.locator('input[type="range"]').nth(2);
    await step.fill('20');
    await expect(w).toHaveAttribute('data-step', '20');
    await expect(t(w, 'rt-points-now')).toHaveText('10');
    await expect(t(w, 'rt-next')).toBeDisabled();
    await t(w, 'rt-back').click();
    await expect(w).toHaveAttribute('data-step', '19');
  });

  test('Play steps through the plan and stops at the end; Lite Mode removes Play', async ({ page }) => {
    await page.goto(URL);
    const w = root(page);
    await ready(w);
    await t(w, 'rt-preset-strong').click();
    await t(w, 'rt-reset').click();
    await t(w, 'rt-play').click();
    await expect(w).toHaveAttribute('data-playing', 'true');
    await expect(w).toHaveAttribute('data-step', '8', { timeout: 8000 });
    await expect(w).toHaveAttribute('data-playing', 'false');
    await page.evaluate(() => {
      document.documentElement.dataset.lite = 'true';
      window.dispatchEvent(new Event('lml-lite-change'));
    });
    await expect(w).toHaveAttribute('data-lite', 'true');
    await expect(t(w, 'rt-play')).toHaveCount(0);
    await t(w, 'rt-reset').click();
    await t(w, 'rt-next').click();
    await expect(w).toHaveAttribute('data-step', '1');
  });

  test('keyboard: preset buttons are pressed buttons and keep focus; sliders take arrow keys', async ({ page }) => {
    await page.goto(URL);
    const w = root(page);
    await ready(w);
    await t(w, 'rt-preset-weak').focus();
    await page.keyboard.press('Enter');
    await expect(t(w, 'rt-preset-weak')).toHaveAttribute('aria-pressed', 'true');
    await expect(t(w, 'rt-preset-points')).toHaveAttribute('aria-pressed', 'false');
    await expect(t(w, 'rt-preset-weak')).toBeFocused();
    const cost = w.locator('input[type="range"]').nth(1);
    await cost.focus();
    await page.keyboard.press('ArrowRight');
    await expect(w).toHaveAttribute('data-penalty', '0.4');
    await page.keyboard.press('ArrowRight');
    await expect(w).toHaveAttribute('data-penalty', '0.5');
    await expect(w).toHaveAttribute('data-steps', '8');
    await expect(cost).toBeFocused();
  });

  test('nothing is wider than the widget at several settings', async ({ page }) => {
    await page.goto(URL);
    const w = root(page);
    await ready(w);
    for (const id of ['points', 'bonus', 'strong']) {
      await t(w, `rt-preset-${id}`).click();
      const bad = await page.evaluate(() => {
        const r0 = document.querySelector('[data-testid="rt-root"]') as HTMLElement;
        const box = r0.getBoundingClientRect();
        const out: string[] = [];
        for (const el of r0.querySelectorAll<HTMLElement | SVGElement>('*')) {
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
    const w = root(page);
    await ready(w);
    const dt = await page.evaluate(async () => {
      const input = document.querySelectorAll('[data-testid="rt-root"] input[type="range"]')[1] as HTMLInputElement;
      const t0 = performance.now();
      input.value = '0.5';
      input.dispatchEvent(new Event('input', { bubbles: true }));
      await new Promise((r) => requestAnimationFrame(() => r(null)));
      return performance.now() - t0;
    });
    expect(dt).toBeLessThan(300);
  });
});

test.describe('P10.D6 cells and page', () => {
  test('Cell 1 and Cell 2 print the numbers of the lesson', async ({ page }) => {
    test.skip(!process.env.NETWORK_TESTS, 'Downloads Pyodide from a CDN; set NETWORK_TESTS=1 to run.');
    await page.goto(URL);
    const runners = page.locator('.runner');
    for (const [k, exp] of [
      [0, ['top% proxy true ratio', '50 1.13 0.56 0.50', '10 2.48 1.24 0.50', '1 3.79 1.89 0.50', 'theory 0.5']],
      [1, ['4 0.64 1.20 0.61', '64 3.17 2.67 0.83', '1024 5.93 3.65 0.66', '1048576 12.86 5.38 -0.27', 'peak KL 2.78']],
    ] as [number, string[]][]) {
      const r = runners.nth(k);
      await ready(r);
      await r.getByRole('button', { name: /Run/ }).click();
      for (const e of exp) await expect(r.locator('.runner-out')).toContainText(e.replace(/ +/g, ' '), { timeout: 90_000 });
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

  test('numbers and quotations in the text match the plan', async ({ page }) => {
    await page.goto(URL);
    const text = ((await page.locator('main').textContent()) ?? '').replace(/−/g, '-');
    for (const s of ['1.13', '0.56', '3.79', '1.89', '2.78', '5/12', '0.197', '0.407', '32,768', '100,000', '98%', '27%', '95%', '45%', '56%', '58%', '2.0%', 'Strathern', 'Goodhart', 'CoastRunners']) {
      expect(text).toContain(s);
    }
    expect(text).toContain('When a measure becomes a target, it ceases to be a good measure');
    expect(text).toContain('Specification gaming');
  });
});
