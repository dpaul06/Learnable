import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';

const URL = '/sequences/bidirectional-and-stacked-rnns/';
// PyTorch reference (tests/data/P6.9-expected.json): parameter counts of nn.RNN/GRU/LSTM(100, 128, ...) and, for every
// configuration, unit and position, the input positions with a nonzero gradient (autograd).
const EXP = JSON.parse(readFileSync('tests/data/P6.9-expected.json', 'utf8')) as { params: Record<string, number>; nodes: Record<string, number[]> };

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
const get = async (w: Locator, a: string) => JSON.parse((await w.getAttribute(a))!) as number[];

async function open(page: Page) {
  await page.goto(URL);
  const w = page.locator('[data-testid="bd-root"]');
  await ready(w);
  return w;
}

test('P6.9: dependency sets and parameter counts equal PyTorch at every setting', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page);
  for (const bi of [0, 1]) {
    await t(w, bi ? 'bd-bi' : 'bd-uni').click();
    for (const L of [1, 2]) {
      await t(w, `bd-layers-${L}`).click();
      for (let p = 0; p < 5; p++) {
        await t(w, `bd-pos-${p}`).click();
        const F = EXP.nodes[`${bi}/${L}/${L}/F/${p}`];
        expect(await get(w, 'data-fwd')).toEqual(F);
        const B = bi ? EXP.nodes[`${bi}/${L}/${L}/B/${p}`] : [];
        expect(await get(w, 'data-bwd')).toEqual(B);
        expect(await get(w, 'data-union')).toEqual([...new Set([...F, ...B])].sort());
        // every unit in the cone of the top output: layer-1 units reached must be consistent with the brute-force sets
        const cone: string[] = JSON.parse((await w.getAttribute('data-cone'))!);
        for (const id of cone) {
          const [l, d, s] = [Number(id[0]), id[1], Number(id.slice(2))];
          if (l === 1) expect(EXP.nodes[`${bi}/${L}/1/${d}/${s}`].length).toBeGreaterThan(0);
        }
      }
      for (const cell of ['RNN', 'GRU', 'LSTM']) {
        await t(w, `bd-cell-${cell}`).click();
        expect(Number(await w.getAttribute('data-params'))).toBe(EXP.params[`${cell}/${L}/${bi}`]);
      }
    }
  }
  expect(errors).toEqual([]);
});

test('P6.9: the numbers quoted in the text appear in the readout', async ({ page }) => {
  const w = await open(page);
  await expect(t(w, 'bd-total')).toHaveText('235,520'); // default: both directions, 1 layer, LSTM
  await expect(t(w, 'bd-panel')).toContainText('The, bank'.replace(', ', '” and “').slice(0, 0) + 'Forward half: reads “The”, “bank”');
  await expect(t(w, 'bd-panel')).toContainText('Backward half: reads “bank”, “approved”, “the”, “loan”');
  await expect(t(w, 'bd-panel')).toContainText('all five words');
  await t(w, 'bd-uni').click();
  await expect(t(w, 'bd-total')).toHaveText('117,760');
  await expect(t(w, 'bd-panel')).toContainText('never on the words after it');
  await t(w, 'bd-layers-2').click();
  await expect(t(w, 'bd-total')).toHaveText('249,856');
  await t(w, 'bd-bi').click();
  await expect(t(w, 'bd-total')).toHaveText('630,784');
  await expect(t(w, 'bd-panel')).toContainText('layer 1: 235,520, layer 2: 395,264');
  await t(w, 'bd-cell-GRU').click();
  await expect(t(w, 'bd-total')).toHaveText('473,088');
  await t(w, 'bd-cell-RNN').click();
  await expect(t(w, 'bd-total')).toHaveText('157,696');
  // output size
  await expect(t(w, 'bd-panel')).toContainText('256');
  // two layers, both directions, position 1: the top forward unit reads all five words
  await t(w, 'bd-pos-0').click();
  expect(await get(w, 'data-fwd')).toEqual([0, 1, 2, 3, 4]);
  // forward only, two layers, position 4: words 1 to 4 only
  await t(w, 'bd-uni').click();
  await t(w, 'bd-pos-3').click();
  expect(await get(w, 'data-union')).toEqual([0, 1, 2, 3]);
});

test('P6.9: the position buttons work by keyboard', async ({ page }) => {
  const w = await open(page);
  await t(w, 'bd-pos-1').focus();
  await page.keyboard.press('ArrowRight');
  await expect(w).toHaveAttribute('data-pos', '2');
  await expect(t(w, 'bd-pos-2')).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  await expect(w).toHaveAttribute('data-pos', '0');
  await page.keyboard.press('ArrowDown');
  await expect(w).toHaveAttribute('data-pos', '1');
  await expect(t(w, 'bd-pos-1')).toHaveAttribute('aria-pressed', 'true');
});

test('P6.9: the diagram is labelled and fits a phone, light and dark', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  for (const dark of [false, true]) {
    await page.addInitScript((d) => localStorage.setItem('lml-theme', d ? 'dark' : 'light'), dark);
    const w = await open(page);
    await expect(w.locator('svg title')).toHaveCount(1);
    await expect(w.locator('svg desc')).toHaveCount(1);
    for (const [bi, L] of [[1, 2], [1, 1], [0, 2]] as const) {
      await t(w, bi ? 'bd-bi' : 'bd-uni').click();
      await t(w, `bd-layers-${L}`).click();
      const over = await w.evaluate((el) => {
        const r = el.getBoundingClientRect();
        const bad: string[] = [];
        el.querySelectorAll('*').forEach((c) => {
          const b = c.getBoundingClientRect();
          if (b.width > 0 && (b.right > r.right + 1 || b.left < r.left - 1)) bad.push(c.tagName + ':' + (c.textContent ?? '').slice(0, 20));
        });
        return bad;
      });
      expect(over).toEqual([]);
      // word labels stay inside their boxes
      const wide = await w.evaluate((el) => {
        const words = [...el.querySelectorAll('svg text.wt')] as SVGTextElement[];
        const boxes = [...el.querySelectorAll('svg rect.word')] as SVGRectElement[];
        return words.map((tx, i) => tx.getBBox().x + tx.getBBox().width - (boxes[i].getBBox().x + boxes[i].getBBox().width)).filter((d) => d > 0);
      });
      expect(wide).toEqual([]);
    }
  }
});

test('P6.9: Python cell reproduces the worked example', async ({ page }) => {
  test.skip(!process.env.NETWORK_TESTS, 'Downloads Pyodide from a CDN; set NETWORK_TESTS=1 to run.');
  await page.goto(URL);
  const runners = page.locator('.runner');
  await ready(runners.nth(0));
  await runners.nth(0).getByRole('button', { name: /Run/ }).click();
  const out = runners.nth(0).locator('.runner-out');
  await expect(out).toContainText('0.7616', { timeout: 90_000 });
  await expect(out).toContainText('0.4141');
  await expect(out).toContainText('RNN 157696');
  await expect(out).toContainText('GRU 473088');
  await expect(out).toContainText('LSTM 630784');
  await expect(out).toContainText('[False False  True]');
});
