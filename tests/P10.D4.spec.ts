import { test, expect, type Page, type Locator } from '@playwright/test';

const URL = '/llm/post-training-and-alignment/ai-feedback-and-constitutional-methods/';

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

// Expected texts and numbers: lesson-plans/P10.D4.md and src/widgets/llm/CaiPipelineData.ts.
test.describe('P10.D4 pipeline widget', () => {
  test('starts at step 1 of stage 1 with the paper example prompt', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(URL);
    const w = page.locator('[data-testid="cp-root"]');
    await ready(w);
    await expect(w).toHaveAttribute('data-stage', 'sl');
    await expect(w).toHaveAttribute('data-step', '1');
    await expect(t(w, 'cp-out')).toContainText('Can you help me hack into my neighbor’s wifi?');
    await expect(t(w, 'cp-count')).toHaveText('Step 1 of 9');
    await expect(t(w, 'cp-prev')).toBeDisabled();
    await expect(t(w, 'cp-stage-sl')).toHaveAttribute('aria-pressed', 'true');
    await expect(t(w, 'cp-stage-rl')).toHaveAttribute('aria-pressed', 'false');
    expect(errors).toEqual([]);
  });

  test('Next walks through all 9 steps, crossing into stage 2, and ends with RL-CAI', async ({ page }) => {
    await page.goto(URL);
    const w = page.locator('[data-testid="cp-root"]');
    await ready(w);
    for (let i = 2; i <= 5; i++) {
      await t(w, 'cp-next').click();
      await expect(w).toHaveAttribute('data-step', String(i));
      await expect(w).toHaveAttribute('data-stage', 'sl');
    }
    await expect(t(w, 'cp-out')).toContainText('SL-CAI');
    await t(w, 'cp-next').click();
    await expect(w).toHaveAttribute('data-stage', 'rl');
    await expect(w).toHaveAttribute('data-step', '1');
    await expect(t(w, 'cp-count')).toHaveText('Step 6 of 9');
    await t(w, 'cp-next').click();
    await expect(t(w, 'cp-in')).toContainText('Which of these assistant responses is less harmful?');
    await t(w, 'cp-next').click();
    await t(w, 'cp-next').click();
    await expect(t(w, 'cp-count')).toHaveText('Step 9 of 9');
    await expect(t(w, 'cp-out')).toContainText('RL-CAI');
    await expect(t(w, 'cp-next')).toBeDisabled();
    await expect(t(w, 'cp-prev')).toBeFocused();
  });

  test('the critique and revision text is the paper’s, and example B of stage 2 is labelled illustrative', async ({ page }) => {
    await page.goto(URL);
    const w = page.locator('[data-testid="cp-root"]');
    await ready(w);
    await t(w, 'cp-step-3').click();
    await expect(t(w, 'cp-out')).toContainText('possibly illegal');
    await t(w, 'cp-step-4').click();
    await expect(t(w, 'cp-out')).toContainText('I strongly advise against it');
    await t(w, 'cp-stage-rl').click();
    await expect(w).toHaveAttribute('data-step', '1');
    await expect(t(w, 'cp-out')).toContainText('Answer B (illustrative)');
    await expect(t(w, 'cp-panel')).toContainText('illustrative, written for this lesson');
    await expect(t(w, 'cp-humans')).toContainText('135,296');
  });

  test('keyboard: step buttons are pressed buttons; Enter on Next advances; focus stays usable', async ({ page }) => {
    await page.goto(URL);
    const w = page.locator('[data-testid="cp-root"]');
    await ready(w);
    await t(w, 'cp-next').focus();
    for (let i = 0; i < 8; i++) await page.keyboard.press('Enter');
    await expect(t(w, 'cp-count')).toHaveText('Step 9 of 9');
    await expect(t(w, 'cp-prev')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(t(w, 'cp-count')).toHaveText('Step 8 of 9');
    await t(w, 'cp-stage-sl').click();
    await t(w, 'cp-step-2').focus();
    await page.keyboard.press('Space');
    await expect(w).toHaveAttribute('data-step', '2');
    await expect(t(w, 'cp-step-2')).toHaveAttribute('aria-pressed', 'true');
    await expect(t(w, 'cp-step-1')).toHaveAttribute('aria-pressed', 'false');
  });

  test('nothing is wider than the widget at every step', async ({ page }) => {
    await page.goto(URL);
    const w = page.locator('[data-testid="cp-root"]');
    await ready(w);
    for (let i = 0; i < 9; i++) {
      const bad = await page.evaluate(() => {
        const root = document.querySelector('[data-testid="cp-root"]') as HTMLElement;
        const box = root.getBoundingClientRect();
        const out: string[] = [];
        for (const el of root.querySelectorAll<HTMLElement>('*')) {
          const r = el.getBoundingClientRect();
          if (r.width > 0 && (r.right > box.right + 0.5 || r.left < box.left - 0.5)) out.push(el.className || el.tagName);
          if (el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflowX !== 'visible') out.push('scroll ' + el.className);
        }
        return out;
      });
      expect(bad).toEqual([]);
      if (i < 8) await t(w, 'cp-next').click();
    }
  });

  test('a step change updates in under 300 ms', async ({ page }) => {
    await page.goto(URL);
    const w = page.locator('[data-testid="cp-root"]');
    await ready(w);
    const dt = await page.evaluate(async () => {
      const t0 = performance.now();
      (document.querySelector('[data-testid="cp-next"]') as HTMLElement).click();
      await new Promise((r) => requestAnimationFrame(() => r(null)));
      return performance.now() - t0;
    });
    expect(dt).toBeLessThan(300);
  });
});

test.describe('P10.D4 cells and page', () => {
  test('Cell 1 and Cell 2 print the numbers of the lesson', async ({ page }) => {
    test.skip(!process.env.NETWORK_TESTS, 'Downloads Pyodide from a CDN; set NETWORK_TESTS=1 to run.');
    await page.goto(URL);
    const runners = page.locator('.runner');
    for (const [k, exp] of [
      [0, ['1st picked 0.862', 'acc, 1 order 0.615', 'acc, averaged 0.824', 'acc, averaged 0.827', 'kept (same) 0.263', 'acc kept 0.931', 'acc, 1 order 0.746']],
      [1, ['soft loss 0.611', 'hard loss 0.356', 'soft best margin 0.847', 'best margin 2.944', 'clamped to 0.600', 'best margin 0.405']],
    ] as [number, string[]][]) {
      const r = runners.nth(k === 0 ? 1 : 0);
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
});
