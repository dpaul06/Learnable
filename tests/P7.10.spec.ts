import { test, expect, type Page, type Locator } from '@playwright/test';
import { masksFor, objectiveFor, readCount, causalMask, prefixMask, fullMask, WORDS, FAMILIES } from '../src/widgets/transformers/familiesFns';

const URL = '/transformers/three-families/';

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
const count = (m: boolean[][]) => m.flat().filter(Boolean).length;

async function open(page: Page) {
  await page.goto(URL);
  const w = page.locator('[data-testid="fc-root"]');
  await ready(w);
  return w;
}

test('P7.10: the masks and the objective counts of the lesson', () => {
  expect(WORDS.length).toBe(10);
  expect(count(fullMask(6))).toBe(36);
  expect(count(causalMask(6))).toBe(21);
  expect(count(prefixMask(6, 3))).toBe(24);
  expect(count(fullMask(4, 6))).toBe(24);
  // prefix of 3: positions 1-3 read 3, then 4, 5, 6
  expect(prefixMask(6, 3).map((r) => r.filter(Boolean).length)).toEqual([3, 3, 3, 4, 5, 6]);
  // encoder-decoder has three pictures; cross is 4 by 6
  const ed = masksFor('encdec');
  expect(ed.map((p) => [p.rows, p.cols])).toEqual([[6, 6], [4, 4], [4, 6]]);
  expect(readCount(ed[1], 2)).toBe(3);
  expect(readCount(ed[2], 0)).toBe(6);
  expect(readCount(ed[1], 5)).toBeNull();
  // loss counts: BERT 2 of 10, GPT 10 of 10, T5 6 of 6, prefix 5 of 10
  const want: Record<string, [number, number]> = { encoder: [2, 10], decoder: [10, 10], encdec: [6, 6], prefix: [5, 10] };
  for (const f of FAMILIES) {
    const o = objectiveFor(f);
    expect([o.lossCount, o.of]).toEqual(want[f]);
    const last = o.rows[o.rows.length - 1];
    expect(last.chips.filter((c) => c.loss).length).toBe(o.lossCount);
    // only the last row carries loss frames
    o.rows.slice(0, -1).forEach((r) => expect(r.chips.some((c) => c.loss)).toBe(false));
  }
  // GPT target is the sentence, the input is shifted right by one with a start token
  const g = objectiveFor('decoder');
  expect(g.rows[0].chips.map((c) => c.text)).toEqual(['<s>', ...WORDS.slice(0, 9)]);
  expect(g.rows[1].chips.map((c) => c.text)).toEqual(WORDS);
  // BERT: position 2 is [MASK] and position 9 is a random word
  const b = objectiveFor('encoder');
  expect(b.rows[0].chips[1].text).toBe('[MASK]');
  expect(b.rows[0].chips[8].text).not.toBe(WORDS[8]);
  // T5: encoder input 9 tokens, target 6 tokens ending with the final sentinel
  const t5 = objectiveFor('encdec');
  expect(t5.rows[0].chips.length).toBe(9);
  expect(t5.rows[2].chips.map((c) => c.text)).toEqual(['<X>', 'old', 'cat', '<Y>', 'mat', '<Z>']);
});

test('P7.10: widget families, positions and objective, by mouse and keyboard', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page);
  // encoder-only is the start: one full picture, position 3 reads 6 of 6
  await expect(w).toHaveAttribute('data-family', 'encoder');
  await expect(w.locator('[data-testid^="fc-pic-"]')).toHaveCount(1);
  await expect(w.locator('[data-allowed="false"]')).toHaveCount(0);
  await expect(t(w, 'fc-status')).toContainText('position 3 reads 6 of 6');
  await expect(t(w, 'fc-loss')).toHaveAttribute('data-loss', '2');
  await expect(w.locator('.fc-chip[data-loss="true"]')).toHaveCount(2);
  await expect(w.locator('.fc-chip.changed')).toHaveCount(2);
  // decoder-only: 15 hatched cells, position 3 reads 3 of 6, all 10 positions give a loss
  await t(w, 'fc-fam-decoder').click();
  await expect(t(w, 'fc-fam-decoder')).toHaveAttribute('aria-pressed', 'true');
  await expect(w.locator('[data-allowed="false"]')).toHaveCount(15);
  await expect(t(w, 'fc-status')).toContainText('position 3 reads 3 of 6');
  await expect(t(w, 'fc-loss')).toHaveAttribute('data-loss', '10');
  await expect(w.locator('.fc-chip[data-loss="true"]')).toHaveCount(10);
  // encoder-decoder: three pictures, the last is 4 by 6 and has no hatched cell
  await t(w, 'fc-fam-encdec').click();
  await expect(w.locator('[data-testid^="fc-pic-"]')).toHaveCount(3);
  await expect(t(w, 'fc-pic-2').locator('[data-allowed="false"]')).toHaveCount(0);
  await expect(t(w, 'fc-pic-2').locator('rect.fc-c')).toHaveCount(24);
  await expect(t(w, 'fc-loss')).toHaveAttribute('data-loss', '6');
  // position by keyboard: focus 3, ArrowRight to 4, status follows
  await t(w, 'fc-q-2').focus();
  await page.keyboard.press('ArrowRight');
  await expect(w).toHaveAttribute('data-q', '3');
  await expect(t(w, 'fc-q-3')).toBeFocused();
  await expect(t(w, 'fc-status')).toContainText('position 4 reads 4 of 4');
  // prefix LM
  await t(w, 'fc-fam-prefix').click();
  await t(w, 'fc-q-0').click();
  await expect(t(w, 'fc-status')).toContainText('position 1 reads 3 of 6');
  await expect(t(w, 'fc-loss')).toHaveAttribute('data-of', '10');
  expect(errors).toEqual([]);
});

test('P7.10: the text quotes the numbers of the lesson', async ({ page }) => {
  await page.goto(URL);
  const body = (await page.locator('main').innerText()).replace(/\s+/g, ' ');
  for (const s of ['110 million', '340 million', '117M', '1542M', 'about 220M', '2,500M words', '124M']) expect(body).toContain(s);
});

test('P7.10: Python cells print the numbers of the lesson', async ({ page }) => {
  test.skip(!process.env.NETWORK_TESTS, 'Downloads Pyodide from a CDN; set NETWORK_TESTS=1 to run.');
  await page.goto(URL);
  const runners = page.locator('.runner');
  await ready(runners.nth(0));
  await runners.nth(0).getByRole('button', { name: /Run/ }).click();
  const o0 = runners.nth(0).locator('.runner-out');
  await expect(o0).toContainText('causal reads allowed: 21 of 36', { timeout: 90_000 });
  await expect(o0).toContainText('prefix reads allowed: 24 of 36');
  await ready(runners.nth(1));
  await runners.nth(1).getByRole('button', { name: /Run/ }).click();
  const o1 = runners.nth(1).locator('.runner-out');
  await expect(o1).toContainText('loss on 2 of 10 tokens', { timeout: 90_000 });
  await expect(o1).toContainText('position 2: mask');
  await ready(runners.nth(2));
  await runners.nth(2).getByRole('button', { name: /Run/ }).click();
  const o2 = runners.nth(2).locator('.runner-out');
  await expect(o2).toContainText('loss on 10 of 10 tokens', { timeout: 90_000 });
  await expect(o2).toContainText('T5 target:        <X> old cat <Y> mat <Z>');
});
