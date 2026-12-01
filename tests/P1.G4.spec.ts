import { test, expect, type Page, type Locator } from '@playwright/test';
import { CURVES, log10Cost, nOf, ratioLog10, showLog10 } from '../src/widgets/numerical/growthCurvesFns';

const URL = '/math/numerical-computing/big-o-and-compute-cost/';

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

async function open(page: Page) {
  const errors = watchErrors(page);
  await page.goto(URL, { waitUntil: 'networkidle' });
  const w = page.locator('.gc-widget');
  await ready(w);
  return { w, errors };
}

test.describe('P1.G4 growth curves widget', () => {
  test('P1.G4 the table matches the formulas at the default n', async ({ page }) => {
    const { w, errors } = await open(page);
    const n = nOf(20);
    expect(n).toBe(100);
    for (const c of CURVES) {
      await expect(w.getByTestId(`gc-val-${c.key}`)).toHaveText(showLog10(log10Cost(c.key, n)));
      await expect(w.getByTestId(`gc-ratio-${c.key}`)).toHaveText('×' + showLog10(ratioLog10(c.key, n, 2)));
    }
    // checked against python: n = 100 gives 100, 664.4, 10,000, 10^6, 1.27×10^30
    await expect(w.getByTestId('gc-val-n2')).toHaveText('10,000');
    await expect(w.getByTestId('gc-val-n3')).toHaveText('1×10⁶');
    await expect(w.getByTestId('gc-val-2n')).toHaveText('1.27×10³⁰');
    expect(errors).toEqual([]);
  });

  test('P1.G4 doubling factors: n x2, n log n slightly above x2, n2 x4, n3 x8', async ({ page }) => {
    const { w } = await open(page);
    await w.getByTestId('gc-p1k').click();
    await expect(w.getByTestId('gc-val-n')).toHaveText('1,000');
    await expect(w.getByTestId('gc-ratio-n')).toHaveText('×2');
    await expect(w.getByTestId('gc-ratio-nlogn')).toHaveText('×2.2');
    await expect(w.getByTestId('gc-ratio-n2')).toHaveText('×4');
    await expect(w.getByTestId('gc-ratio-n3')).toHaveText('×8');
    await expect(w.getByTestId('gc-val-nlogn')).toHaveText('9,966');
    await expect(w.getByTestId('gc-val-2n')).toHaveText('1.07×10³⁰¹');
  });

  test('P1.G4 attention preset: 1,000 to 4,000 tokens is x16', async ({ page }) => {
    const { w } = await open(page);
    await w.getByTestId('gc-attn').click();
    await expect(w.getByTestId('gc-m4')).toHaveAttribute('aria-pressed', 'true');
    await expect(w.getByTestId('gc-log')).toHaveAttribute('aria-pressed', 'true');
    await expect(w.getByTestId('gc-ratio-n2')).toHaveText('×16');
    const t = await w.getByTestId('gc-attn-text').innerText();
    expect(t).toContain('1,000,000 token pairs');
    expect(t).toContain('4,000 tokens');
    expect(t).toContain('16,000,000 pairs');
    expect(t).toContain('×16');
  });

  test('P1.G4 extremes show no NaN or Infinity and paths stay finite', async ({ page }) => {
    const { w, errors } = await open(page);
    for (const id of ['gc-p10', 'gc-p1k', 'gc-p1m']) {
      await w.getByTestId(id).click();
      for (const scale of ['gc-linear', 'gc-log']) {
        await w.getByTestId(scale).click();
        for (const m of ['gc-m2', 'gc-m4', 'gc-m10']) {
          await w.getByTestId(m).click();
          const text = await w.innerText();
          expect(text).not.toMatch(/NaN|Infinity|∞/);
          for (const c of CURVES) {
            const d = await w.getByTestId(`gc-curve-${c.key}`).getAttribute('d');
            expect(d).not.toMatch(/NaN|Infinity/);
          }
        }
      }
    }
    await w.getByTestId('gc-p1m').click();
    await expect(w.getByTestId('gc-val-2n')).toHaveText('9.9×10³⁰¹⁰²⁹');
    await expect(w.getByTestId('gc-val-n3')).toHaveText('1×10¹⁸');
    await expect(w.getByTestId('gc-val-n2')).toHaveText('1×10¹²');
    expect(errors).toEqual([]);
  });

  test('P1.G4 the slider works by keyboard', async ({ page }) => {
    const { w } = await open(page);
    const slider = w.locator('input[type=range]');
    await slider.focus();
    await page.keyboard.press('End');
    await expect(w.getByTestId('gc-val-n')).toHaveText('1×10⁶');
    await page.keyboard.press('Home');
    await expect(w.getByTestId('gc-val-n')).toHaveText('2');
    await expect(w.getByTestId('gc-val-n3')).toHaveText('8');
    await expect(w.getByTestId('gc-val-2n')).toHaveText('4');
    await page.keyboard.press('ArrowRight');
    await expect(w.getByTestId('gc-status')).toContainText('n = ');
  });

  test('P1.G4 status names the curves that leave the chart', async ({ page }) => {
    const { w } = await open(page);
    await w.getByTestId('gc-p1k').click(); // log axis, top 10^9
    await expect(w.getByTestId('gc-status')).toContainText('2ⁿ');
    await expect(w.getByTestId('gc-status')).not.toContainText('n³');
    await w.getByTestId('gc-linear').click(); // top 2 n log2 n
    await expect(w.getByTestId('gc-status')).toContainText('n², n³, 2ⁿ');
  });

  test('P1.G4 widget and table fit the screen, and the legend rows do not overlap', async ({ page }) => {
    const { w } = await open(page);
    for (const [id, mm] of [['gc-p10', 'gc-m2'], ['gc-p1m', 'gc-m10'], ['gc-p1k', 'gc-m10'], ['gc-attn', 'gc-m4']]) {
      await w.getByTestId(id).click();
      await w.getByTestId(mm).click();
      const box = await w.boundingBox();
      const over = await w.evaluate((el) => el.scrollWidth - el.clientWidth);
      expect(over).toBeLessThanOrEqual(1);
      const tb = await w.getByTestId('gc-table').boundingBox();
      expect(tb!.x + tb!.width).toBeLessThanOrEqual(box!.x + box!.width + 1);
      // no cell's text spills out of the cell
      const spill = await w.evaluate((el) => {
        const bad: string[] = [];
        el.querySelectorAll('.gc-table th, .gc-table td').forEach((c) => {
          if (c.scrollWidth > c.clientWidth + 1) bad.push(c.textContent ?? '');
        });
        return bad;
      });
      expect(spill).toEqual([]);
      const rows = await w.locator('.gc-table tbody tr').evaluateAll((trs) => trs.map((t) => t.getBoundingClientRect()));
      for (let i = 1; i < rows.length; i++) expect(rows[i].top).toBeGreaterThanOrEqual(rows[i - 1].bottom - 1);
    }
  });

  test('P1.G4 the chart axis labels do not overlap each other', async ({ page }) => {
    const { w } = await open(page);
    for (const id of ['gc-p10', 'gc-p1k', 'gc-p1m']) {
      await w.getByTestId(id).click();
      for (const scale of ['gc-linear', 'gc-log']) {
        await w.getByTestId(scale).click();
        const boxes = await w.locator('svg[data-testid=gc-svg] .axes text').evaluateAll((ts) => ts.map((t) => { const r = t.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom }; }));
        for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
          const a = boxes[i], b = boxes[j];
          const overlap = a.l < b.r - 0.5 && b.l < a.r - 0.5 && a.t < b.b - 0.5 && b.t < a.b - 0.5;
          expect(overlap, `${id} ${scale}: label ${i} overlaps ${j}`).toBe(false);
        }
      }
    }
  });
});

test.describe('P1.G4 lesson page', () => {
  test('P1.G4 renders: no raw math, no KaTeX errors, no sideways scroll, no console errors', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(URL, { waitUntil: 'networkidle' });
    await page.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 500) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 40)); } });
    await page.waitForTimeout(300);
    const width = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(width).toBeLessThanOrEqual(page.viewportSize()!.width);
    const problems = await page.evaluate(() => {
      const root = document.querySelector('main')!.cloneNode(true) as HTMLElement;
      root.querySelectorAll('pre, code, .katex, script, style, textarea, svg').forEach((el) => el.remove());
      const text = root.textContent ?? '';
      return {
        raw: [...text.matchAll(/\$[^$\s][^$]{0,80}?\$/g)].map((m) => m[0]),
        doubled: /\\\\[a-zA-Z]/.test(text),
        errs: [...document.querySelectorAll('.katex-error')].map((e) => e.textContent),
      };
    });
    expect(problems).toEqual({ raw: [], doubled: false, errs: [] });
    expect(errors).toEqual([]);
  });

  test('P1.G4 display equations fit the width', async ({ page }) => {
    await page.goto(URL, { waitUntil: 'networkidle' });
    const wide = await page.evaluate(() => [...document.querySelectorAll('.katex-display')].filter((d) => d.scrollWidth > d.clientWidth + 1).map((d) => d.textContent));
    expect(wide).toEqual([]);
  });

  test('P1.G4 tables fit the width', async ({ page }) => {
    await page.goto(URL, { waitUntil: 'networkidle' });
    const wide = await page.evaluate(() => [...document.querySelectorAll('main table')].filter((t) => { for (let e: HTMLElement | null = t as HTMLElement; e && e.tagName !== 'MAIN'; e = e.parentElement) if (e.scrollWidth > e.clientWidth + 1) return true; return false; }).map((t) => (t.textContent ?? '').slice(0, 40)));
    expect(wide).toEqual([]);
  });
});
