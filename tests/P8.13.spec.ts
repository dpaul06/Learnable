import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';
import {
  imageEmbedding, textEmbedding, ensembleEmbedding, heldPixels, heldLabel, heldOutAccuracy, fillTemplate, parsePrompt, clipLoss,
  TEMPLATES, UNSEEN_TEMPLATES, LOGIT_SCALE, N_HELD, dot, VOCAB, WORDS,
} from '../src/widgets/generative/clipFns';

const URL = '/generative/clip-and-contrastive-image-text-learning/';
const ref = JSON.parse(readFileSync('tests/data/P8.13-reference.json', 'utf8')) as {
  imgs: { k: number; emb: number[] }[];
  texts: { s: string; emb: number[] }[];
};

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

test('P8.13: the TypeScript forward pass matches the NumPy reference of the stored weights', () => {
  for (const r of ref.imgs) {
    const e = imageEmbedding(heldPixels(r.k));
    r.emb.forEach((v, i) => expect(e[i]).toBeCloseTo(v, 4));
    expect(Math.hypot(...e)).toBeCloseTo(1, 6);
  }
  for (const r of ref.texts) {
    const e = textEmbedding(r.s)!;
    r.emb.forEach((v, i) => expect(e[i]).toBeCloseTo(v, 4));
  }
});

test('P8.13: the held-out accuracies quoted in the lesson', () => {
  expect(N_HELD).toBe(360);
  expect(LOGIT_SCALE).toBeCloseTo(19.273, 3);
  expect(TEMPLATES).toHaveLength(6);
  const counts = TEMPLATES.map((tp) => Math.round(heldOutAccuracy([tp]) * 360));
  expect(counts).toEqual([353, 353, 351, 353, 352, 347]);
  expect(Math.round(heldOutAccuracy(TEMPLATES) * 360)).toBe(353);
  expect(UNSEEN_TEMPLATES.map((tp) => Math.round(heldOutAccuracy([tp]) * 360))).toEqual([351, 350]);
  expect(VOCAB).toHaveLength(29);
});

test('P8.13: unknown words, swapped prompts and the prompt-collision exercise', () => {
  expect(parsePrompt('a big seven').unknown).toEqual(['big']);
  const a = textEmbedding('a big seven')!, b = textEmbedding('a seven')!;
  a.forEach((v, i) => expect(v).toBeCloseTo(b[i], 10));
  expect(textEmbedding('zzz qqq')).toBeNull();
  // exercise 4: class 7 = "the digit 7", class 1 = "seven", the other classes "a handwritten {w}"
  const T = WORDS.map((w, c) => textEmbedding(fillTemplate('a handwritten {w}', c))!);
  T[7] = textEmbedding('the digit 7')!;
  T[1] = textEmbedding('seven')!;
  let sevens = 0, sevenAs7 = 0, sevenAs1 = 0, ones = 0, onesAs1 = 0;
  for (let k = 0; k < N_HELD; k++) {
    const s = T.map((e) => dot(imageEmbedding(heldPixels(k)), e));
    const pick = s.indexOf(Math.max(...s));
    if (heldLabel(k) === 7) { sevens++; if (pick === 7) sevenAs7++; if (pick === 1) sevenAs1++; }
    if (heldLabel(k) === 1) { ones++; if (pick === 1) onesAs1++; }
  }
  expect([sevens, sevenAs7, sevenAs1, ones, onesAs1]).toEqual([27, 14, 13, 37, 0]);
  // an ensemble embedding has length 1
  const ens = ensembleEmbedding(TEMPLATES.map((tp) => textEmbedding(fillTemplate(tp, 4))!));
  expect(Math.hypot(...ens)).toBeCloseTo(1, 6);
});

test('P8.13: the worked 3 by 3 example', () => {
  const C = [[0.8, 0.3, 0.1], [0.4, 0.5, 0.2], [0.0, 0.6, 0.7]];
  const r = clipLoss(C, 5);
  expect(r.rows.map((v) => +v.toFixed(3))).toEqual([0.106, 0.604, 0.493]);
  expect(r.cols.map((v) => +v.toFixed(3))).toEqual([0.143, 1.104, 0.124]);
  expect(r.loss).toBeCloseTo(0.429, 3);
  expect(clipLoss(C, 1).loss).toBeCloseTo(0.864, 3);
  const r20 = clipLoss(C, 20);
  expect(r20.cols.reduce((a, b) => a + b, 0) / 3).toBeCloseTo(0.71, 2);
  expect(clipLoss(C.map((row) => row.map(() => 0.3)), 5).loss).toBeCloseTo(Math.log(3), 6);
});

test('P8.13: zero-shot view (held-out digits, templates, unknown words, scale, draw pad)', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(URL);
  const w = page.locator('[data-testid="cz-root"]');
  await ready(w);
  await expect(w).toHaveAttribute('data-view', 'zs');
  await expect(t(w, 'cz-held-info')).toContainText('of 360');
  // digit 8 of the list (k = 7) has label 5 and is classified as 5
  await expect(t(w, 'cz-true')).toHaveText(String(heldLabel(7)));
  await expect(t(w, 'cz-pred')).toContainText('The model picks');
  await expect(t(w, 'cz-acc')).toContainText('353 of 360');
  await expect(t(w, 'cz-in-7')).toHaveValue('a handwritten seven');
  // exactly one best row
  await expect(w.locator('.crow.win')).toHaveCount(1);

  // template buttons and ensemble
  await t(w, 'cz-tmpl-5').click();
  await expect(t(w, 'cz-in-3')).toHaveValue('an image of the digit 3');
  await expect(t(w, 'cz-acc')).toContainText('347 of 360');
  await t(w, 'cz-tmpl-ens').click();
  await expect(w).toHaveAttribute('data-mode', 'ens');
  await expect(t(w, 'cz-acc')).toContainText('353 of 360');
  await expect(t(w, 'cz-in-3')).toHaveAttribute('readonly', '');

  // custom prompts, unknown words
  await t(w, 'cz-tmpl-0').click();
  await t(w, 'cz-in-7').fill('a big seven');
  await expect(w).toHaveAttribute('data-mode', 'custom');
  await expect(t(w, 'cz-unk-7')).toContainText('big');
  await t(w, 'cz-in-2').fill('qqq');
  await expect(t(w, 'cz-none-2')).toBeVisible();
  await expect(t(w, 'cz-acc')).toContainText('Give all ten classes');
  await t(w, 'cz-in-2').fill('two');
  await expect(t(w, 'cz-acc')).toContainText('of 360');

  // swapping two prompts follows the text
  await t(w, 'cz-next').click();
  await expect(t(w, 'cz-held-info')).toContainText('Held-out digit 9 of 360');
  expect(Number(await w.getAttribute('data-best'))).toBeGreaterThanOrEqual(0);

  // scale slider: probabilities change, the best class does not
  const best0 = await w.getAttribute('data-best');
  const row = t(w, `cz-row-${best0}`);
  const p0 = Number(await row.getAttribute('data-prob'));
  await t(w, 'cz-scale').fill('1');
  const p1 = Number(await row.getAttribute('data-prob'));
  expect(p1).toBeLessThan(p0);
  expect(await w.getAttribute('data-best')).toBe(best0);
  await t(w, 'cz-scale-reset').click();
  await expect(t(w, 'cz-scale-out')).toHaveText(LOGIT_SCALE.toFixed(1));

  // random digit button and previous
  await t(w, 'cz-prev').click();
  await t(w, 'cz-random').click();
  await expect(t(w, 'cz-held-info')).toContainText('of 360');

  // draw pad by keyboard
  await t(w, 'cz-src-draw').click();
  const pad = t(w, 'cz-pad');
  await expect(pad).toBeVisible();
  await t(w, 'cz-clear').click();
  const ink0 = await w.getAttribute('data-ink');
  expect(Number(ink0)).toBe(0);
  await pad.focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Space');
  await expect(w).toHaveAttribute('data-ink', '1.00');
  await page.keyboard.press('Space');
  await expect(w).toHaveAttribute('data-ink', '0.00');
  // pointer drawing
  const box = (await pad.boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.2, box.y + box.height * 0.2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.8, box.y + box.height * 0.2, { steps: 8 });
  await page.mouse.up();
  expect(Number(await w.getAttribute('data-ink'))).toBeGreaterThanOrEqual(4);
  await expect(t(w, 'cz-pred')).toContainText('The model picks');
  expect(errors).toEqual([]);
});

test('P8.13: training-batch view (matrix, outlined diagonal, losses, scale)', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(URL);
  const w = page.locator('[data-testid="cz-root"]');
  await ready(w);
  await t(w, 'cz-view-batch').click();
  await expect(w).toHaveAttribute('data-view', 'batch');
  await expect(w.locator('.mc')).toHaveCount(64);
  await expect(w.locator('.mc.diag')).toHaveCount(8);
  await expect(t(w, 'cz-caps').locator('li')).toHaveCount(8);
  await expect(t(w, 'cz-bscale-out')).toHaveText('5.0');
  const loss5 = Number(await t(w, 'cz-loss').innerText());
  await t(w, 'cz-bscale-reset').click();
  const loss0 = Number(await t(w, 'cz-loss').innerText());
  expect(loss0).toBeLessThan(loss5);
  expect(loss0).toBeLessThan(0.3);
  await t(w, 'cz-bscale').fill('1');
  const loss1 = Number(await t(w, 'cz-loss').innerText());
  expect(loss1).toBeGreaterThan(loss5);
  expect(loss1).toBeLessThan(2.08);
  await t(w, 'cz-bscale-reset').click();
  // cell display modes
  const cell = t(w, 'cz-cell-0-0');
  const cosText = await cell.innerText();
  expect(cosText).toMatch(/^[−0-9.]+$/);
  await t(w, 'cz-show-row').click();
  expect(await cell.innerText()).toMatch(/^\d+$/);
  await t(w, 'cz-show-col').click();
  expect(await cell.innerText()).toMatch(/^\d+$/);
  // a new batch changes the captions
  await t(w, 'cz-show-cos').click();
  const caps0 = await t(w, 'cz-caps').innerText();
  await t(w, 'cz-newbatch').click();
  expect(await t(w, 'cz-caps').innerText()).not.toBe(caps0);
  expect(errors).toEqual([]);
});

test('P8.13: the widget fits a phone and its labels do not overlap or overflow', async ({ page }) => {
  await page.goto(URL);
  const w = page.locator('[data-testid="cz-root"]');
  await ready(w);
  expect(await w.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
  // each prompt row's input and bars stay inside the row
  for (const c of [0, 5, 9]) {
    const r = t(w, `cz-row-${c}`);
    expect(await r.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
  }
  await t(w, 'cz-view-batch').click();
  expect(await w.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
  // no matrix cell clips its own number
  const clipped = await w.locator('.mc').evaluateAll((els) => els.filter((e) => e.scrollWidth > e.clientWidth).length);
  expect(clipped).toBe(0);
  await expect(t(w, 'cz-loss-read')).toBeVisible();
});

test('P8.13: Figure 3 code block, NumPy cells and Code tab are on the page', async ({ page }) => {
  await page.goto(URL);
  await expect(page.getByText('The 3 by 3 loss, then three scales')).toBeVisible();
  await expect(page.getByText('Train a smaller CLIP in NumPy').first()).toBeAttached();
  await expect(page.locator('pre', { hasText: 'loss_t = cross_entropy_loss' }).first()).toBeVisible();
  await expect(page.locator('pre', { hasText: 'd loss / d t: 0.08' }).first()).toBeAttached();
});
