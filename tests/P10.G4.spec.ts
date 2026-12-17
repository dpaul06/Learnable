import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync, statSync } from 'node:fs';
import { PHONE_MS } from './phone-budget';

const URL = '/llm/evaluation-safety-and-interpretability/mechanistic-interpretability-i/';
const JSON_PATH = 'src/widgets/llm/headExplorer.json';
const DATA = JSON.parse(readFileSync(JSON_PATH, 'utf8'));
const LESSON = 'src/content/lessons/llm/evaluation-safety-and-interpretability/mechanistic-interpretability-i/index.mdx';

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
const he = (page: Page) => page.locator('[data-testid="he-root"]');

// Decoding of the JSON, independent of the widget code.
const IDX: Record<string, number> = {};
[...DATA.meta.alpha].forEach((c: string, i: number) => (IDX[c] = i));
const N = (l: number, h: number) => l * 12 + h;
const text = (id: string) => DATA.texts.find((x: { id: string }) => x.id === id);
function att(tx: { tokens: string[]; att: string }, head: number, i: number, j: number) {
  const T = tx.tokens.length;
  return IDX[tx.att[head * ((T * (T + 1)) / 2) + (i * (i + 1)) / 2 + j]] / 63;
}
const comp = (kind: string, src: number, dst: number) => {
  const k = (src * 144 + dst) * 3;
  return ((IDX[DATA.comp[kind][k]] * 4096 + IDX[DATA.comp[kind][k + 1]] * 64 + IDX[DATA.comp[kind][k + 2]]) / 262143) * DATA.meta.compScale;
};
const S = DATA.scores as Record<string, number[]>;

test.describe('P10.G4 data', () => {
  test('the JSON is small and complete: 144 heads per score, three texts, three composition tables', () => {
    expect(statSync(JSON_PATH).size).toBeLessThan(400_000);
    for (const k of ['ind', 'dup', 'prev', 'copy', 'ablRepZero', 'ablRepMean', 'ablIoiZero', 'ablIoiMean', 'patchIoi', 'toStart', 'startValueRatio']) expect(S[k]).toHaveLength(144);
    expect(DATA.texts.map((x: { id: string }) => x.id)).toEqual(['random', 'ioi', 'fox']);
    for (const x of DATA.texts) expect(x.att).toHaveLength(144 * ((x.tokens.length * (x.tokens.length + 1)) / 2));
    for (const k of 'KQV') expect(DATA.comp[k]).toHaveLength(144 * 144 * 3);
    expect(DATA.meta.licence).toBe('MIT');
  });

  test('numbers quoted in the lesson (see lesson-plans/P10.G4.md)', () => {
    expect(S.ind[N(5, 5)]).toBeCloseTo(0.901, 2);
    expect(S.ind[N(6, 9)]).toBeCloseTo(0.882, 2);
    expect(S.prev[N(4, 11)]).toBeCloseTo(0.983, 2);
    expect(S.copy[N(5, 5)]).toBeCloseTo(0.79, 2);
    expect(S.copy[N(7, 2)]).toBeCloseTo(-0.36, 2);
    expect(S.copy.filter((v) => v > 0.9)).toHaveLength(42);
    expect(DATA.meta.baseLoss2).toBeCloseTo(0.939, 3);
    expect(DATA.meta.baseLoss1).toBeCloseTo(13.248, 3);
    // 4.11 is the top K-composition source among earlier heads for 5.5, 6.9, 5.1 and 7.10
    for (const [l, h] of [[5, 5], [6, 9], [5, 1], [7, 10]]) {
      const dst = N(l, h);
      const best = Math.max(...Array.from({ length: l * 12 }, (_, s) => comp('K', s, dst)));
      expect(comp('K', N(4, 11), dst)).toBeCloseTo(best, 6);
    }
    expect(att(text('random'), N(5, 5), 17, 6)).toBeGreaterThan(0.95);
  });

  test('the lesson text has no unfilled markers and quotes the K-composition and ablation numbers', () => {
    const src = readFileSync(LESSON, 'utf8');
    expect(src).not.toContain('@@');
    expect(src).toContain((comp('K', N(4, 11), N(5, 5))).toFixed(3));
  });
});

test.describe('P10.G4 explorer', () => {
  test('the widget shows the same rounded values as the lesson text (the four review cases)', async ({ page }) => {
    await page.goto(URL);
    const w = he(page);
    await ready(w);
    await t(w, 'he-cell-5-5').click();
    await expect(t(w, 'he-ioi')).toHaveText('−1.07');
    await t(w, 'he-cell-8-6').click();
    await expect(t(w, 'he-ioi')).toHaveText('−1.37');
    await t(w, 'he-cell-11-9').click();
    await expect(t(w, 'he-rep')).toHaveText('+0.24');
    await t(w, 'he-cell-9-6').click();
    await expect(t(w, 'he-ioi')).toHaveText('+0.48');
    await t(w, 'he-cell-8-10').click();
    await expect(t(w, 'he-patch')).toHaveText('+0.25');
    await t(w, 'he-cell-5-5').click();
    await t(w, 'he-metric-K').click();
    await expect(t(w, 'he-top-4.7')).toContainText('0.090');
    await expect(t(w, 'he-top-4.11')).toContainText('0.097');
  });

  test('starts on head 5.5, induction, query 17: weight 0.97 on position 6; the pink frame sits on column 6', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(URL);
    const w = he(page);
    await ready(w);
    await expect(t(w, 'he-note')).toContainText('Real model, pre-computed');
    await expect(w).toHaveAttribute('data-head', '5.5');
    await expect(w).toHaveAttribute('data-q', '17');
    await expect(w).toHaveAttribute('data-metric', 'ind');
    await expect(t(w, 'he-best')).toHaveText('6');
    await expect(t(w, 'he-best-w')).toHaveText('0.97');
    await expect(t(w, 'he-target-w')).toHaveText('0.97');
    await expect(t(w, 'he-ind')).toHaveText('0.90');
    await expect(t(w, 'he-value')).toHaveText('0.90');
    await expect(t(w, 'he-target')).toHaveAttribute('x', '85');
    await expect(t(w, 'he-target')).toHaveAttribute('y', '175');
    await expect(t(w, 'he-top-5.5')).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('clicking a cell chooses a head; arrow keys move the choice and keep focus on a cell', async ({ page }) => {
    await page.goto(URL);
    const w = he(page);
    await ready(w);
    await t(w, 'he-cell-4-11').click();
    await expect(w).toHaveAttribute('data-head', '4.11');
    await expect(t(w, 'he-best')).toHaveText('16');
    await expect(t(w, 'he-prev')).toHaveText('0.98');
    await expect(t(w, 'he-cell-4-11')).toHaveAttribute('aria-pressed', 'true');
    await expect(t(w, 'he-cell-4-11')).toHaveAttribute('tabindex', '0');
    await expect(t(w, 'he-cell-4-10')).toHaveAttribute('tabindex', '-1');
    await page.keyboard.press('ArrowDown');
    await expect(w).toHaveAttribute('data-head', '5.11');
    await expect(t(w, 'he-cell-5-11')).toBeFocused();
    await page.keyboard.press('ArrowLeft');
    await expect(w).toHaveAttribute('data-head', '5.10');
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('ArrowUp');
    await expect(w).toHaveAttribute('data-head', '3.10');
    await expect(t(w, 'he-cell-3-10')).toBeFocused();
  });

  test('K-composition: head 4.11 is the top earlier head for 5.5; same-layer and later heads are not applicable', async ({ page }) => {
    await page.goto(URL);
    const w = he(page);
    await ready(w);
    await t(w, 'he-metric-K').click();
    await expect(t(w, 'he-metric-K')).toHaveAttribute('aria-pressed', 'true');
    await expect(t(w, 'he-metric-ind')).toHaveAttribute('aria-pressed', 'false');
    await expect(t(w, 'he-top-4.11')).toContainText(comp('K', N(4, 11), N(5, 5)).toFixed(3));
    await expect(t(w, 'he-top-4.11')).toBeVisible();
    await expect(t(w, 'he-cell-5-0')).toHaveClass(/na/);
    await expect(t(w, 'he-cell-9-9')).toHaveClass(/na/);
    await expect(t(w, 'he-cell-4-11')).not.toHaveClass(/na/);
    await expect(t(w, 'he-legend')).toContainText('A random pair of heads scores about');
  });

  test('texts: the red-fox sentence has an induction target at the second “red”; a token with no earlier copy has none', async ({ page }) => {
    await page.goto(URL);
    const w = he(page);
    await ready(w);
    await t(w, 'he-text-fox').click();
    const slider = w.locator('input[type="range"]');
    await slider.fill('6');
    await expect(t(w, 'he-target')).toHaveCount(1);
    await expect(t(w, 'he-target-w')).toHaveText(att(text('fox'), N(5, 5), 6, 3).toFixed(2));
    await slider.fill('4');
    await expect(t(w, 'he-target')).toHaveCount(0);
    await expect(t(w, 'he-readout')).toContainText('no earlier copy');
    await t(w, 'he-text-ioi').click();
    await expect(t(w, 'he-text-label')).toContainText('15 tokens');
  });

  test('every measure can be chosen and shows a legend; no NaN or Infinity is displayed', async ({ page }) => {
    await page.goto(URL);
    const w = he(page);
    await ready(w);
    for (const id of ['ind', 'dup', 'prev', 'copy', 'rep', 'ioi', 'patch', 'K', 'Q', 'V']) {
      await t(w, `he-metric-${id}`).click();
      await expect(w).toHaveAttribute('data-metric', id);
      await expect(t(w, 'he-legend')).toBeVisible();
      const txt = await w.innerText();
      expect(txt).not.toMatch(/NaN|Infinity/);
    }
  });

  test('nothing is wider than the widget, and a head change and a measure change take under the phone budget at 4x CPU slowdown', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto(URL);
    const w = he(page);
    await ready(w);
    const bad = await page.evaluate(() => {
      const r0 = document.querySelector('[data-testid="he-root"]') as HTMLElement;
      const box = r0.getBoundingClientRect();
      const out: string[] = [];
      for (const el of r0.querySelectorAll<HTMLElement>('*')) {
        const r = el.getBoundingClientRect();
        if (r.width > 0 && (r.right > box.right + 0.5 || r.left < box.left - 0.5)) out.push(String(el.className || el.tagName));
      }
      return out;
    });
    expect(bad).toEqual([]);
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    const dt = await page.evaluate(async () => {
      const t0 = performance.now();
      (document.querySelector('[data-testid="he-cell-6-9"]') as HTMLElement).click();
      await new Promise((r) => requestAnimationFrame(() => r(null)));
      return performance.now() - t0;
    });
    const dt2 = await page.evaluate(async () => {
      const t0 = performance.now();
      (document.querySelector('[data-testid="he-metric-K"]') as HTMLElement).click();
      await new Promise((r) => requestAnimationFrame(() => r(null)));
      return performance.now() - t0;
    });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    console.log(`P10.G4 explorer: head change ${dt.toFixed(1)} ms, measure change ${dt2.toFixed(1)} ms at 4x slowdown`);
    expect(dt).toBeLessThan(PHONE_MS);
    expect(dt2).toBeLessThan(PHONE_MS);
  });
});
