import { test, expect, type Page, type Locator } from '@playwright/test';
import { PRESETS, VECS, vectorsOf, attendRow, attendAll, softmax, permute } from '../src/widgets/transformers/selfattnFns';
import { PHONE_MS } from './phone-budget';

const URL = '/transformers/self-attention-intuition/';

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
  const w = page.locator('[data-testid="sal-root"]');
  await ready(w);
  return w;
}

test('P7.2: the numbers the lesson quotes', () => {
  const X = vectorsOf(['the', 'river', 'bank']);
  const { S, A, Y } = attendAll(X);
  expect(S).toEqual([[0.5, 1, 1], [1, 4, 2], [1, 2, 2]]);
  expect(A[2][0]).toBeCloseTo(0.155, 3);
  expect(A[2][1]).toBeCloseTo(0.422, 3);
  expect(A[2][2]).toBeCloseTo(0.422, 3);
  expect(A[1][1]).toBeCloseTo(0.844, 3);
  expect(A[1][2]).toBeCloseTo(0.114, 3);
  expect(Y[2][0]).toBeCloseTo(1.345, 3);
  expect(Y[2][1]).toBeCloseTo(0.5, 3);
  const loan = attendRow(vectorsOf(['the', 'bank', 'loan']), 1);
  expect(loan.out[0]).toBeCloseTo(0.5, 3);
  expect(loan.out[1]).toBeCloseTo(1.345, 3);
  for (const row of A) expect(row.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 12);
  expect(softmax([10, 0, 0]).map((v) => +v.toFixed(3))).toEqual([1, 0, 0]);
  expect(softmax([0, 0, 0, 0])).toEqual([0.25, 0.25, 0.25, 0.25]);
  // permutation: reorder rows, the output rows follow
  const order = [2, 0, 1];
  const Yp = attendAll(permute(X, order)).Y;
  permute(Y, order).forEach((row, i) => { expect(Yp[i][0]).toBeCloseTo(row[0], 12); expect(Yp[i][1]).toBeCloseTo(row[1], 12); });
});

test('P7.2: exercises and the widget sentences', () => {
  const ex1 = attendRow([[1, 0], [0, 1], [1, 1]], 2);
  expect(ex1.weights.map((v) => +v.toFixed(3))).toEqual([0.212, 0.212, 0.576]);
  expect(ex1.out[0]).toBeCloseTo(0.788, 3);
  const ex2 = attendRow([[1, 1], [1, 1], [1, 1]], 0);
  expect(ex2.out).toEqual([1, 1]);
  const ex4 = attendRow([[0, 0], [2, 0], [1, 1]], 2);
  expect(ex4.weights.map((v) => +v.toFixed(3))).toEqual([0.063, 0.468, 0.468]);
  expect(ex4.out[0]).toBeCloseTo(1.405, 3);
  expect(ex4.out[1]).toBeCloseTo(0.468, 3);
  const loan = attendRow(vectorsOf(PRESETS[1].words), 4);
  expect(loan.weights.map((v) => +v.toFixed(3))).toEqual([0.012, 0.234, 0.032, 0.086, 0.636]);
  const river = attendRow(vectorsOf(PRESETS[0].words), 4);
  expect(river.weights[4]).toBeCloseTo(0.744, 3);
  const bankA = attendRow(vectorsOf(PRESETS[0].words), 5);
  expect(bankA.out[0]).toBeCloseTo(1.186, 3);
  expect(bankA.out[1]).toBeCloseTo(0.372, 3);
  const bankB = attendRow(vectorsOf(PRESETS[1].words), 3);
  expect(bankB.out[0]).toBeCloseTo(0.417, 3);
  expect(bankB.out[1]).toBeCloseTo(1.312, 3);
  expect(Object.keys(VECS).length).toBe(8);
});

test('P7.2: the widget shows computed weights, follows the selection and keeps focus', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page);
  await expect(w).toHaveAttribute('data-preset', 'river');
  await expect(w).toHaveAttribute('data-word', 'bank');
  await expect(t(w, 'sal-sum')).toHaveText('1.00');
  await expect(w).toHaveAttribute('data-out', '1.186,0.372');
  await expect(t(w, 'sal-outtext')).toContainText('(1.19, 0.37)');
  await expect(t(w, 'sal-w-4')).toHaveText('0.341');
  await t(w, 'sal-word-4').click();                               // river
  await expect(w).toHaveAttribute('data-word', 'river');
  await expect(t(w, 'sal-w-4')).toHaveText('0.744');
  await expect(t(w, 'sal-row-4')).toContainText('(itself)');
  await expect(w).toHaveAttribute('data-top', '4');
  // keyboard: arrows move the selection and the focus
  await t(w, 'sal-word-4').focus();
  await page.keyboard.press('ArrowLeft');
  await expect(w).toHaveAttribute('data-word', 'the');
  await expect(t(w, 'sal-word-3')).toBeFocused();
  await page.keyboard.press('End');
  await expect(w).toHaveAttribute('data-word', 'bank');
  await page.keyboard.press('Home');
  await expect(w).toHaveAttribute('data-word', 'she');
  await expect(t(w, 'sal-word-0')).toBeFocused();
  // second sentence: bank gets the other neighbours and the diamond moves up
  await t(w, 'sal-preset-loan').click();
  await expect(w).toHaveAttribute('data-preset', 'loan');
  await expect(w).toHaveAttribute('data-word', 'bank');
  await expect(w).toHaveAttribute('data-out', '0.417,1.312');
  await t(w, 'sal-word-4').click();                               // loan
  await expect(t(w, 'sal-w-1')).toHaveText('0.234');
  await expect(t(w, 'sal-w-4')).toHaveText('0.636');
  await expect(t(w, 'sal-preset-loan')).toHaveAttribute('aria-pressed', 'true');
  expect(errors).toEqual([]);
});

test('P7.2: on a phone nothing sticks out, labels do not overlap, in light and dark, and updates are fast', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  for (const dark of [false, true]) {
    await page.addInitScript((d) => localStorage.setItem('lml-theme', d ? 'dark' : 'light'), dark);
    const w = await open(page);
    for (const preset of ['river', 'loan']) {
      await t(w, `sal-preset-${preset}`).click();
      const n = PRESETS.find((p) => p.id === preset)!.words.length;
      for (let i = 0; i < n; i++) {
        await t(w, `sal-word-${i}`).click();
        const res = await w.evaluate((el) => {
          const r = el.getBoundingClientRect();
          const bad: string[] = [];
          el.querySelectorAll('*').forEach((c) => {
            const b = c.getBoundingClientRect();
            if (b.width > 0 && (b.right > r.right + 1 || b.left < r.left - 1)) bad.push(c.tagName + ':' + (c.textContent ?? '').slice(0, 20));
          });
          // plot labels: no two overlap, none outside the plot, none on a point other than its own
          const plot = el.querySelector('[data-testid="sal-plot"]') as SVGSVGElement;
          const pb = plot.getBoundingClientRect();
          const labs = [...el.querySelectorAll('[data-testid="sal-lab"]')].map((e) => ({ t: e.textContent, b: e.getBoundingClientRect() }));
          const clash: string[] = [];
          for (let a = 0; a < labs.length; a++) {
            if (labs[a].b.left < pb.left - 1 || labs[a].b.right > pb.right + 1 || labs[a].b.top < pb.top - 1 || labs[a].b.bottom > pb.bottom + 1) clash.push('outside:' + labs[a].t);
            for (let c = a + 1; c < labs.length; c++) {
              const A = labs[a].b, B = labs[c].b;
              if (A.left < B.right && B.left < A.right && A.top < B.bottom && B.top < A.bottom) clash.push(labs[a].t + '/' + labs[c].t);
            }
          }
          return { bad, clash };
        });
        expect(res.bad).toEqual([]);
        expect(res.clash, `${preset} word ${i} dark=${dark}`).toEqual([]);
      }
    }
  }
  const w = page.locator('[data-testid="sal-root"]');
  const client = await page.context().newCDPSession(page);
  await client.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const ms = await page.evaluate(async () => {
    const btn = document.querySelector('[data-testid="sal-word-0"]') as HTMLButtonElement;
    const t0 = performance.now();
    btn.click();
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    return performance.now() - t0;
  });
  await client.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  console.log('P7.2 selection update, 4x throttled: ' + ms.toFixed(0) + ' ms');
  expect(ms).toBeLessThan(PHONE_MS);
  await expect(w).toHaveAttribute('data-word', 'she');
});

test('P7.2: Lite Mode keeps the widget working without transitions', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('lml-lite', 'on'));
  const w = await open(page);
  await t(w, 'sal-word-4').click();
  await expect(w).toHaveAttribute('data-word', 'river');
  const tr = await w.locator('.line').first().evaluate((e) => getComputedStyle(e).transitionDuration);
  expect(tr === '0s' || tr === '0s, 0s').toBeTruthy();
});

test('P7.2: the page says the vectors are invented and links the earlier lessons', async ({ page }) => {
  await page.goto(URL);
  const body = page.locator('article, main').first();
  await expect(body).toContainText('invented');
  await expect(body).toContainText('nothing here comes from a trained model');
  await expect(body).toContainText('Three words, by hand');
});

test('P7.2: Python cells print the numbers of the lesson', async ({ page }) => {
  test.skip(!process.env.NETWORK_TESTS, 'Downloads Pyodide from a CDN; set NETWORK_TESTS=1 to run.');
  await page.goto(URL);
  const runners = page.locator('.runner');
  await ready(runners.nth(0));
  await runners.nth(0).getByRole('button', { name: /Run/ }).click();
  const out0 = runners.nth(0).locator('.runner-out');
  await expect(out0).toContainText('row sums: [1. 1. 1.]', { timeout: 90_000 });
  await expect(out0).toContainText('0.155 0.422 0.422');
  await expect(out0).toContainText('1.345 0.5');
  await ready(runners.nth(1));
  await runners.nth(1).getByRole('button', { name: /Run/ }).click();
  const out1 = runners.nth(1).locator('.runner-out');
  await expect(out1).toContainText('bank, loan sentence:  [0.5   1.345]', { timeout: 90_000 });
  await expect(out1).toContainText('rows reordered: True');
  await expect(out1).toContainText('reversed phrase too: True');
});
