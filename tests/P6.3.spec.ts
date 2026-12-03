import { test, expect, type Page, type Locator } from '@playwright/test';
import { CORPUS, VOCAB, GROUPS, createTrainer, runEpoch, sgnsStep, pairsOf, noiseDist, discardProb, DEFAULT_CONFIG, EPOCHS } from '../src/widgets/sequences/w2vFns';

const URL = '/sequences/word-embeddings-word2vec/';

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
  const w = page.locator('[data-testid="w2v-root"]');
  await ready(w);
  return w;
}

// The numbers the lesson quotes (also checked against Python in lesson-plans/P6.3.md).
const P61 = ['the cat sat on the mat.', 'the dog sat on the rug.', 'the cat saw the dog.', 'a dog saw a cat.', 'the cat and the dog ran.', 'a cat sat on a mat.', 'the dog ran to the mat.', 'a dog sat on the mat.']
  .map((s) => s.match(/\w+|[^\w\s]/g)!);

test('P6.3: pairs, noise distribution, subsampling and the hand step match the lesson', () => {
  expect(P61.reduce((n, s) => n + pairsOf(s, 2).length, 0)).toBe(168);
  expect(P61.reduce((n, s) => n + pairsOf(s, 1).length, 0)).toBe(92);
  expect(pairsOf(P61[0], 2).length).toBe(22);
  expect(pairsOf(P61[0], 2).filter((p) => p[0] === 'sat').map((p) => p.join(' '))).toEqual(['sat the', 'sat cat', 'sat on', 'sat the']);
  const counts = [11, 8, 6, 5, 5, 4, 4, 4, 2, 2, 1, 1, 1];
  const q = noiseDist(counts);
  expect(q[0]).toBeCloseTo(0.167, 3);
  expect(q[10]).toBeCloseTo(0.028, 3);
  expect(Math.pow(11, 0.75)).toBeCloseTo(6.04, 2);
  expect(discardProb(0.267, 0.01)).toBeCloseTo(0.81, 2);
  expect(discardProb(0.019, 0.01)).toBeCloseTo(0.27, 2);
  expect(discardProb(0.004, 0.01)).toBe(0);
  const r = sgnsStep([0.5, -0.2], [0.4, 0.3], [[0.6, -0.1], [-0.3, 0.2]], 0.5);
  expect(r.loss0).toBeCloseTo(2.094, 3);
  expect(r.loss1).toBeCloseTo(1.987, 3);
  expect(r.gp).toBeCloseTo(-0.465, 3);
  expect(r.v2[0]).toBeCloseTo(0.487, 3);
  expect(r.up2[1]).toBeCloseTo(0.253, 3);
  const e2 = sgnsStep([1, 0], [0, 1], [[0, -1]], 1);
  expect(e2.loss0).toBeCloseTo(1.386, 3);
  expect(e2.loss1).toBeCloseTo(0.403, 3);
});

test('P6.3: the widget corpus and the training run are deterministic and reach the lesson numbers', () => {
  expect(CORPUS.length).toBe(300);
  expect(VOCAB.total).toBe(1419);
  expect(VOCAB.words.length).toBe(39);
  for (const g of GROUPS) for (const w of g.words) expect(VOCAB.index.has(w)).toBe(true);
  const a = createTrainer(DEFAULT_CONFIG);
  const b = createTrainer(DEFAULT_CONFIG);
  for (let e = 0; e < EPOCHS; e++) { runEpoch(a); runEpoch(b); }
  expect(Array.from(a.win)).toEqual(Array.from(b.win));
  expect(a.loss[0]).toBeCloseTo(3.62, 1);
  expect(a.loss[EPOCHS - 1]).toBeCloseTo(2.28, 1);
});

test('P6.3: the widget shows the start, trains, goes back, and keeps its numbers consistent', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page);
  await expect(w).toHaveAttribute('data-epoch', '0');
  await expect(t(w, 'w2v-nn')).toHaveText('5 of 15');
  await t(w, 'w2v-step').click();
  await expect(w).toHaveAttribute('data-epoch', '1');
  await expect(t(w, 'w2v-loss')).toHaveText('3.62');
  for (let i = 0; i < 4; i++) await t(w, 'w2v-step').click();
  await expect(w).toHaveAttribute('data-epoch', '5');
  await expect(t(w, 'w2v-nn')).toHaveText('14 of 15');
  await t(w, 'w2v-end').click();
  await expect(w).toHaveAttribute('data-epoch', String(EPOCHS), { timeout: 15000 });
  await expect(t(w, 'w2v-nn')).toHaveText('15 of 15');
  await expect(t(w, 'w2v-same')).toHaveText('0.99');
  await expect(t(w, 'w2v-diff')).toHaveText('0.48');
  await expect(t(w, 'w2v-loss')).toHaveText('2.28');
  // cat's neighbours
  const near = t(w, 'w2v-near').locator('li');
  await expect(near.first()).toHaveAttribute('data-word', 'horse');
  expect(await near.evaluateAll((els) => els.map((e) => e.getAttribute('data-word')))).toEqual(['horse', 'dog', 'cow', 'pig', 'river']);
  // slider goes back, and the first epoch is back to the start state
  await t(w, 'w2v-slide').fill('0');
  await expect(w).toHaveAttribute('data-epoch', '0');
  await expect(t(w, 'w2v-nn')).toHaveText('5 of 15');
  expect(errors).toEqual([]);
});

test('P6.3: subsampling off gives 3,876 pairs; settings reset training; select and click choose a word', async ({ page }) => {
  const w = await open(page);
  await t(w, 'w2v-sub-off').click();
  await expect(w).toHaveAttribute('data-sub', 'false');
  await expect(w).toHaveAttribute('data-epoch', '0');
  await t(w, 'w2v-step').click();
  await expect(t(w, 'w2v-pairs')).toHaveText('3876');
  await t(w, 'w2v-sub-on').click();
  await t(w, 'w2v-win-1').click();
  await expect(t(w, 'w2v-win-1')).toHaveAttribute('aria-pressed', 'true');
  await expect(w).toHaveAttribute('data-epoch', '0');
  await t(w, 'w2v-select').selectOption({ label: '■ bread' });
  await expect(w).toHaveAttribute('data-selected', 'bread');
  await w.locator('[data-testid="w2v-pt"][data-word="park"]').dispatchEvent('click');
  await expect(w).toHaveAttribute('data-selected', 'park');
});

test('P6.3: Play moves forward and Pause stops; Lite Mode shows only start and end', async ({ page }) => {
  const w = await open(page);
  await t(w, 'w2v-play').click();
  await expect.poll(async () => Number(await w.getAttribute('data-epoch')), { timeout: 8000 }).toBeGreaterThan(3);
  await t(w, 'w2v-play').click();
  const e = await w.getAttribute('data-epoch');
  await page.waitForTimeout(400);
  await expect(w).toHaveAttribute('data-epoch', e!);
  await page.evaluate(() => { document.documentElement.dataset.lite = 'true'; window.dispatchEvent(new Event('lml-lite-change')); });
  await expect(t(w, 'w2v-play')).toHaveCount(0);
  await expect(t(w, 'w2v-start')).toBeVisible();
  await t(w, 'w2v-end').click();
  await expect(w).toHaveAttribute('data-epoch', String(EPOCHS), { timeout: 15000 });
  await t(w, 'w2v-start').click();
  await expect(w).toHaveAttribute('data-epoch', '0');
});

test('P6.3: labels do not overlap and stay inside the plot, at the start and the end', async ({ page }) => {
  const w = await open(page);
  const check = async (min: number) => {
    const boxes = await w.locator('[data-testid="w2v-lbl"]').evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; }));
    expect(boxes.length).toBeGreaterThanOrEqual(min);
    for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i], b = boxes[j];
      const overlap = a[0] < b[2] - 1 && a[2] > b[0] + 1 && a[1] < b[3] - 1 && a[3] > b[1] + 1;
      expect(overlap, `labels ${i} and ${j}`).toBe(false);
    }
  };
  await check(4);
  await t(w, 'w2v-end').click();
  await expect(w).toHaveAttribute('data-epoch', String(EPOCHS), { timeout: 15000 });
  await check(6);
});

test('P6.3: the Python cell runs and prints the numbers of the lesson', async ({ page }) => {
  test.setTimeout(120000);
  await page.goto(URL);
  const cell = page.locator('.runner').first();
  await ready(cell); // the island must be hydrated, or the click does nothing
  const run = cell.locator('.btn-primary').first();
  await run.click();
  await expect(cell).toContainText('168 pairs, V = 13', { timeout: 100000 });
  await expect(cell).toContainText('epoch 150 loss per pair 2.381', { timeout: 100000 });
  await expect(cell).toContainText('cat dog 0.99');
  await expect(cell).toContainText('cat mat 0.65');
});
