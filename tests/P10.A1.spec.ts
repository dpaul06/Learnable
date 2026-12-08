import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';

const URL = '/llm/building-blocks/what-is-a-large-language-model/';
const DATA = JSON.parse(readFileSync('src/widgets/llm/tokenProbData.json', 'utf8'));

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
const root = (page: Page) => page.locator('[data-testid="tp-root"]');
const t = (w: Locator, id: string) => w.locator(`[data-testid="${id}"]`);

const tokOf = (id: number) => DATA.vocab[String(id)] as string;
const prompt = (id: string) => DATA.prompts.find((p: any) => p.id === id);
const at = (id: string, path: number[]) => prompt(id).nodes[path.join(',')];

test('P10.A1: the precomputed data holds the numbers quoted in the lesson', () => {
  expect(DATA.model).toBe('openai-community/gpt2');
  expect(DATA.prompts.map((p: any) => p.id)).toEqual(['capital', 'story', 'qa', 'instruction', 'code', 'sum']);
  const cap = prompt('capital');
  expect(cap.ids).toEqual([464, 3139, 286, 4881, 318]);
  const r = at('capital', []);
  expect(r.i.slice(0, 5).map(tokOf)).toEqual([' the', ' now', ' a', ' France', ' Paris']);
  expect(r.p[0]).toBeCloseTo(0.0846, 3);
  expect(r.p[1]).toBeCloseTo(0.0479, 3);
  expect(r.p[2]).toBeCloseTo(0.0462, 3);
  expect(r.p[4]).toBeCloseTo(0.0322, 3);
  const top8 = r.p.reduce((s: number, v: number) => s + v, 0);
  expect(top8).toBeCloseTo(0.3202, 3);
  expect(Math.exp(r.h)).toBeCloseTo(402.8, 0);
  // the greedy path of six tokens and its probabilities
  const path: number[] = [];
  const probs: number[] = [];
  for (let k = 0; k < 6; k++) {
    const n = at('capital', path);
    probs.push(n.p[0]);
    path.push(n.i[0]);
  }
  expect(path.map(tokOf).join('')).toBe(' the capital of the French Republic');
  expect(probs.map((p) => +p.toFixed(3))).toEqual([0.085, 0.17, 0.927, 0.283, 0.137, 0.301]);
  expect(probs.reduce((a, b) => a * b, 1)).toBeCloseTo(1.55e-4, 6);
  // the other prompts
  expect(at('qa', []).i.slice(0, 3).map(tokOf)).toEqual([' The', ' It', ' France']);
  expect(at('qa', []).p[6]).toBeCloseTo(0.0177, 3);
  expect(tokOf(at('qa', []).i[6])).toBe(' Paris');
  expect(tokOf(at('instruction', []).i[0])).toBe('\n');
  expect(at('instruction', []).p[0]).toBeCloseTo(0.2561, 3);
  expect(at('sum', []).p[4]).toBeCloseTo(0.055, 3);
  expect(tokOf(at('sum', []).i[4])).toBe(' 4');
  expect(at('story', []).p[0]).toBeCloseTo(0.4269, 3);
  // every node: probabilities sorted, sum below 1, entropy positive
  for (const p of DATA.prompts) {
    for (const n of Object.values(p.nodes) as any[]) {
      expect(n.i).toHaveLength(8);
      for (let k = 1; k < 8; k++) expect(n.p[k]).toBeLessThanOrEqual(n.p[k - 1]);
      expect(n.p.reduce((s: number, v: number) => s + v, 0)).toBeLessThan(1.0001);
      expect(n.h).toBeGreaterThanOrEqual(0);
    }
  }
});

test('P10.A1: the numbers of the worked example', () => {
  const cat = [0.0377, 9.883e-5, 0.001065, 0.2248, 0.4191, 0.003147, 0.05552];
  const mat = [0.0377, 1.606e-5, 3.899e-5, 0.1608, 0.4762, 0.0002184, 0.004646];
  const stats = (ps: number[]) => {
    const nll = ps.map((p) => -Math.log(p));
    const s = nll.reduce((a, b) => a + b, 0);
    return { s, mean: s / ps.length, ppl: Math.exp(s / ps.length) };
  };
  const a = stats(cat);
  expect(a.s).toBeCloseTo(30.36, 1);
  expect(a.mean).toBeCloseTo(4.337, 2);
  expect(a.mean / Math.LN2).toBeCloseTo(6.257, 2);
  expect(a.ppl).toBeCloseTo(76.5, 0);
  const b = stats(mat);
  expect(b.mean).toBeCloseTo(5.834, 2);
  expect(b.ppl).toBeCloseTo(341.8, 0);
  expect(Math.log(50257)).toBeCloseTo(10.825, 3);
  const params = (V: number, T: number, d: number, L: number) => V * d + T * d + L * (12 * d * d + 13 * d) + 2 * d;
  expect(params(50257, 1024, 768, 12)).toBe(124439808);
  expect(params(50257, 1024, 1600, 48)).toBe(1557611200);
  expect(params(100, 16, 8, 2)).toBe(2688);
});

test('P10.A1: the viewer steps along the most likely path, undoes and resets', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(URL);
  const w = root(page);
  await ready(w);
  await expect(w).toHaveAttribute('data-ready', '1');
  await expect(t(w, 'tp-prompt')).toHaveCount(6);
  await expect(t(w, 'tp-row')).toHaveCount(8);
  await expect(t(w, 'tp-row').first()).toHaveAttribute('data-tok', ' the');
  await expect(t(w, 'tp-eff')).toHaveText('403');
  await expect(t(w, 'tp-last')).toHaveCount(0);
  for (let k = 0; k < 6; k++) await t(w, 'tp-best').click();
  await expect(w).toHaveAttribute('data-added', ' the capital of the French Republic');
  await expect(t(w, 'tp-last')).toContainText('probability 0.301');
  await t(w, 'tp-undo').click();
  await expect(w).toHaveAttribute('data-added', ' the capital of the French');
  await t(w, 'tp-reset').click();
  await expect(w).toHaveAttribute('data-added', '');
  await expect(t(w, 'tp-undo')).toBeDisabled();
  expect(errors).toEqual([]);
});

test('P10.A1: the viewer shows only tokens that have data and ends a branch honestly', async ({ page }) => {
  await page.goto(URL);
  const w = root(page);
  await ready(w);
  // choose the 4th token (" France"): allowed; the 5th (" Paris") has no precomputed branch
  const rows = t(w, 'tp-row');
  await expect(rows.nth(3)).toBeEnabled();
  await expect(rows.nth(4)).toBeDisabled();
  await rows.nth(3).click();
  await expect(w).toHaveAttribute('data-added', ' France');
  // four levels of branches
  for (let k = 0; k < 3; k++) await rows.nth(1).click();
  await expect(w).toHaveAttribute('data-path', /^\d+(,\d+){3}$/);
  // off the greedy path at depth 4: nothing can be added any more
  await expect(t(w, 'tp-end')).toBeVisible();
  await expect(t(w, 'tp-best')).toBeDisabled();
  for (const r of await rows.all()) await expect(r).toBeDisabled();
  await t(w, 'tp-undo').click();
  await expect(t(w, 'tp-end')).toHaveCount(0);
  // a second prompt starts from its own text
  await t(w, 'tp-prompt').nth(3).click();
  await expect(w).toHaveAttribute('data-prompt', 'instruction');
  await expect(w).toHaveAttribute('data-added', '');
  await expect(t(w, 'tp-row').first()).toHaveAttribute('data-tok', '\n');
  // the rest row and the probabilities add up
  const ps = await t(w, 'tp-row').evaluateAll((els) => els.map((e) => Number(e.getAttribute('data-p'))));
  const rest = Number(await t(w, 'tp-rest').getAttribute('data-p'));
  expect(ps.reduce((a, b) => a + b, 0) + rest).toBeCloseTo(1, 4);
});

test('P10.A1: the viewer works by keyboard and keeps focus on a usable control', async ({ page }) => {
  await page.goto(URL);
  const w = root(page);
  await ready(w);
  await t(w, 'tp-best').focus();
  await page.keyboard.press('Enter');
  await expect(w).toHaveAttribute('data-added', ' the');
  await expect(t(w, 'tp-best')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(w).toHaveAttribute('data-added', ' the capital');
  // a row is a real button: focus it and press Enter
  await t(w, 'tp-row').nth(1).focus();
  await page.keyboard.press('Enter');
  await expect(w).toHaveAttribute('data-path', /^\d+,\d+,\d+$/);
  await t(w, 'tp-undo').click();
  await expect(w).toHaveAttribute('data-added', ' the capital');
  // no horizontal overflow
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(over).toBeLessThanOrEqual(0);
  const box = await w.boundingBox();
  const vw = page.viewportSize()!.width;
  expect(box!.x + box!.width).toBeLessThanOrEqual(vw + 1);
});

test('P10.A1: focus stays on a usable control after picking rows, also at the branch end', async ({ page }) => {
  await page.goto(URL);
  const w = root(page);
  await ready(w);
  const rows = t(w, 'tp-row');
  await rows.nth(3).focus();
  await page.keyboard.press('Enter');
  for (let k = 0; k < 3; k++) {
    await expect(t(w, 'tp-best')).toBeFocused();
    await rows.nth(1).focus();
    await page.keyboard.press('Enter');
  }
  // the branch has ended: all rows and the best button are disabled, so focus is on Undo
  await expect(t(w, 'tp-end')).toBeVisible();
  await expect(t(w, 'tp-undo')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(t(w, 'tp-end')).toHaveCount(0);
  await expect(t(w, 'tp-undo')).toBeFocused();
});
