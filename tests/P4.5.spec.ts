import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { forward, T, fmtCell } from '../src/widgets/neural-networks/forwardPassFns';

const URL = '/neural-networks/the-forward-pass-in-matrix-form/';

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
  await page.goto(URL);
  const w = page.locator('[data-testid="fp-widget"]');
  await ready(w);
  return w;
}

type Mats = Record<string, number[][]>;
const exp = JSON.parse(readFileSync('tests/data/P4.5-expected.json', 'utf8')) as Record<string, Mats & { loss: number[]; mean: number }>;

/** Read a matrix from the widget: rows and columns as shown, minus signs turned into numbers. */
async function readMat(w: Locator, stage: number, id: string) {
  const m = w.locator(`[data-stage="${stage}"] [data-mat="${id}"]`).first();
  const shape = await m.getAttribute('data-shape');
  const cells = await m.locator('.cell').evaluateAll((els) => els.map((e) => [Number(e.getAttribute('data-r')), Number(e.getAttribute('data-c')), e.textContent ?? '']));
  const rows = Math.max(...cells.map((c) => c[0] as number)) + 1;
  const cols = Math.max(...cells.map((c) => c[1] as number)) + 1;
  const data = Array.from({ length: rows }, () => Array(cols).fill(NaN));
  for (const [r, c, t] of cells) data[r as number][c as number] = parseFloat((t as string).replace('−', '-'));
  return { shape, data };
}
const close = (a: number[][], b: number[][], tol: number) => {
  expect(a.length).toBe(b.length);
  a.forEach((row, i) => { expect(row.length).toBe(b[i].length); row.forEach((v, j) => expect(Math.abs(v - b[i][j])).toBeLessThan(tol)); });
};

test('P4.5: the widget logic equals NumPy for every batch size', () => {
  for (const n of [1, 2, 3, 4]) {
    const f = forward(n);
    const e = exp[String(n)];
    for (const k of ['X', 'Z1', 'H1', 'Z2', 'P'] as const) close((f as unknown as Mats)[k], e[k], 1e-12);
    close([f.loss], [e.loss], 1e-12);
    expect(f.mean).toBeCloseTo(e.mean, 12);
  }
  expect(forward(4).mean).toBeCloseTo(0.4526, 4);
  expect(fmtCell(-2)).toBe('−2');
  expect(fmtCell(0.0002, 3, true)).toBe('0.000');
});

test('P4.5: every matrix shown, in both conventions and every batch size, equals NumPy and has the stated shape', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page);
  // stage index -> matrices shown there: [id in the widget, key in the expected data]
  const stageMats: [number, string, string][] = [
    [0, 'X', 'X'], [1, 'X', 'X'], [1, 'Z1', 'Z1'], [2, 'Z1', 'Z1'], [2, 'H1', 'H1'], [3, 'H1', 'H1'], [3, 'Z2', 'Z2'], [4, 'Z2', 'Z2'], [4, 'P', 'P'],
  ];
  for (const conv of ['row', 'col'] as const) {
    await w.getByTestId(`fp-conv-${conv}`).click();
    for (const n of [1, 2, 3, 4]) {
      await w.getByTestId(`fp-n-${n}`).click();
      await expect(w).toHaveAttribute('data-n', String(n));
      for (let s = 0; s <= 5; s++) {
        await w.getByTestId(`fp-chip-${s}`).click();
        await expect(w).toHaveAttribute('data-step', String(s));
        for (const [st, id, key] of stageMats.filter((m) => m[0] === s)) {
          const { shape, data } = await readMat(w, st, id);
          const want = exp[String(n)][key] as number[][];
          const shown = conv === 'row' ? want : T(want);
          expect(shape).toBe(`${shown.length}x${shown[0].length}`);
          close(data, shown, id === 'P' ? 6e-4 : id === 'Z2' ? 0.06 : 1e-9);
        }
        if (s === 5) {
          const { data } = await readMat(w, 5, 'Lv');
          const want = exp[String(n)].loss.map((v) => [v]);
          close(data, conv === 'row' ? want : T(want), 6e-4);
          await expect(w.locator('[data-stage="5"] .text')).toContainText(`𝓛 = ${exp[String(n)].mean.toFixed(4)}`);
        }
      }
    }
  }
  expect(errors).toEqual([]);
});

test('P4.5: the shape equations of the stages (N = 4, rows and columns)', async ({ page }) => {
  const w = await open(page);
  await w.getByTestId('fp-chip-1').click();
  await expect(w.locator('[data-stage="1"] [data-testid="fp-eq"]')).toContainText('(4×3)(3×4) + (4,) → 4×4');
  await w.getByTestId('fp-chip-3').click();
  await expect(w.locator('[data-stage="3"] [data-testid="fp-eq"]')).toContainText('(4×4)(4×2) + (2,) → 4×2');
  await w.getByTestId('fp-conv-col').click();
  await expect(w.locator('[data-stage="3"] [data-testid="fp-eq"]')).toContainText('(2×4)(4×4) + (2×1) → 2×4');
  // the bias is a row in one convention and a column in the other
  expect(await w.locator('[data-stage="3"] [data-mat="b2"]').getAttribute('data-shape')).toBe('2x1');
  await w.getByTestId('fp-conv-row').click();
  expect(await w.locator('[data-stage="3"] [data-mat="b2"]').getAttribute('data-shape')).toBe('1x2');
});

test('P4.5: the followed example is highlighted in every matrix with examples', async ({ page }) => {
  const w = await open(page);
  await w.getByTestId('fp-chip-2').click();
  await w.getByTestId('fp-who-3').click();
  const hi = await w.locator('[data-stage="2"] [data-mat="H1"] .cell.hi').evaluateAll((els) => els.map((e) => e.getAttribute('data-r')));
  expect(hi).toEqual(['2', '2', '2', '2']);
  await w.getByTestId('fp-conv-col').click();
  const hiCols = await w.locator('[data-stage="2"] [data-mat="H1"] .cell.hi').evaluateAll((els) => els.map((e) => e.getAttribute('data-c')));
  expect(hiCols).toEqual(['2', '2', '2', '2']);
  // the weights are never highlighted
  await w.getByTestId('fp-chip-1').click();
  expect(await w.locator('[data-stage="1"] [data-mat="W1"] .cell.hi').count()).toBe(0);
  // lowering N moves the followed example back inside the batch
  await w.getByTestId('fp-n-2').click();
  await expect(w).toHaveAttribute('data-n', '2');
  expect(await w.locator('[data-stage="1"] [data-mat="X"] .cell.hi').count()).toBe(3);
});

test('P4.5: Step, Back and Reset by keyboard keep focus on the button', async ({ page }) => {
  const w = await open(page);
  const next = w.getByTestId('fp-next');
  await next.focus();
  await page.keyboard.press('Enter');
  await expect(w).toHaveAttribute('data-step', '1');
  await page.keyboard.press('Space');
  await expect(w).toHaveAttribute('data-step', '2');
  expect(await page.evaluate(() => (document.activeElement as HTMLElement).dataset.testid)).toBe('fp-next');
  const back = w.getByTestId('fp-back');
  await back.focus();
  await page.keyboard.press('Enter');
  await expect(w).toHaveAttribute('data-step', '1');
  await page.keyboard.press('Enter');
  await expect(w).toHaveAttribute('data-step', '0');
  await page.keyboard.press('Enter'); // already at the start: nothing happens, focus stays
  await expect(w).toHaveAttribute('data-step', '0');
  expect(await page.evaluate(() => (document.activeElement as HTMLElement).dataset.testid)).toBe('fp-back');
  await expect(back).toHaveAttribute('aria-disabled', 'true');
  for (let i = 0; i < 5; i++) await next.click();
  await expect(w).toHaveAttribute('data-step', '5');
  await expect(next).toHaveAttribute('aria-disabled', 'true');
  await next.click({ force: true }); // a disabled Step does nothing
  await expect(w).toHaveAttribute('data-step', '5');
  const reset = w.getByTestId('fp-reset');
  await reset.focus();
  await page.keyboard.press('Enter');
  await expect(w).toHaveAttribute('data-step', '0');
  expect(await page.evaluate(() => (document.activeElement as HTMLElement).dataset.testid)).toBe('fp-reset');
});

test('P4.5: Play steps through the stages and stops at the end', async ({ page }) => {
  const w = await open(page);
  await w.getByTestId('fp-play').click();
  await expect(w).toHaveAttribute('data-playing', 'true');
  await expect(w.getByTestId('fp-play')).toHaveText('Pause');
  await expect(w).toHaveAttribute('data-step', '5', { timeout: 15_000 });
  await expect(w).toHaveAttribute('data-playing', 'false', { timeout: 5_000 });
  // Pause works
  await w.getByTestId('fp-reset').click();
  await w.getByTestId('fp-play').click();
  await w.getByTestId('fp-play').click();
  await expect(w).toHaveAttribute('data-playing', 'false');
});

test('P4.5: Lite Mode shows every stage at once and has no Play button', async ({ page }) => {
  const w = await open(page);
  await page.evaluate(() => { document.documentElement.dataset.lite = 'true'; });
  await expect(w).toHaveAttribute('data-lite', 'true');
  expect(await w.locator('[data-stage]').count()).toBe(6);
  expect(await w.getByTestId('fp-play').count()).toBe(0);
  // the numbers are all there
  const { data } = await readMat(w, 3, 'Z2');
  close(data, exp['4'].Z2, 0.06);
  await page.evaluate(() => { document.documentElement.dataset.lite = 'false'; });
  await expect(w).toHaveAttribute('data-lite', 'false');
  expect(await w.locator('[data-stage]').count()).toBe(1);
});

test('P4.5: at 360 px nothing sticks out of the widget, in light and dark, and grids scroll inside their own box', async ({ page }, info) => {
  test.skip(info.project.name !== 'phone', 'phone only');
  const w = await open(page);
  for (const theme of ['light', 'dark']) {
    await page.evaluate((t) => { document.documentElement.dataset.theme = t; }, theme);
    for (const n of [1, 4]) {
      await w.getByTestId(`fp-n-${n}`).click();
      for (const conv of ['row', 'col']) {
        await w.getByTestId(`fp-conv-${conv}`).click();
        for (let s = 0; s <= 5; s++) {
          await w.getByTestId(`fp-chip-${s}`).click();
          const over = await page.evaluate(() => {
            const wd = document.querySelector('[data-testid="fp-widget"]') as HTMLElement;
            const box = wd.getBoundingClientRect();
            const bad: string[] = [];
            wd.querySelectorAll('*').forEach((e) => {
              const el = e as HTMLElement;
              if (el.closest('.scroll') && !el.classList.contains('scroll')) return; // inside a scrolling grid box
              const r = el.getBoundingClientRect();
              if (r.width && (r.right > box.right + 1 || r.left < box.left - 1)) bad.push(`${el.tagName}.${el.className} ${Math.round(r.left)}-${Math.round(r.right)}`);
            });
            return { bad, page: document.documentElement.scrollWidth - document.documentElement.clientWidth };
          });
          expect(over.bad, `${theme} n=${n} ${conv} stage ${s}`).toEqual([]);
          expect(over.page).toBeLessThanOrEqual(0);
        }
      }
    }
  }
});

test('P4.5: the lesson text agrees with the network', async ({ page }) => {
  await page.goto(URL);
  const body = await page.locator('main').innerText();
  for (const s of ['0.4526', '100,480', '101,770', '6,504,448']) expect(body.replace(/\s+/g, ' ')).toContain(s.replace(/\s+/g, ' '));
});
