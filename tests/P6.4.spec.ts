import { test, expect, type Page, type Locator } from '@playwright/test';
import { statSync } from 'node:fs';
import { WORDS, GROUPS, INDEX, V, DIM, analogy, neighbours, pca, neighbourhoodKept, pairDirection, cosine, row, GENDER_PAIRS } from '../src/widgets/sequences/embFns';
import { JOBS, JOB_IDS, jobVectors, jobNearest, neighbourBiasCorr } from '../src/widgets/sequences/embBias';

const URL = '/sequences/exploring-embedding-space/';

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
async function open(page: Page, root: string) {
  await page.goto(URL);
  const w = page.locator(`[data-testid="${root}"]`);
  await ready(w);
  return w;
}
const ids = (ws: string[]) => ws.map((w) => INDEX.get(w)!);
const grp = (k: string) => GROUPS.find((g) => g.key === k)!.words;
const even = (ws: string[]) => ws.filter((_, i) => i % 2 === 0);
const odd = (ws: string[]) => ws.filter((_, i) => i % 2 === 1);

test('P6.4: the shipped data are small and have the shape the lesson describes', () => {
  expect(V).toBe(992);
  expect(DIM).toBe(50);
  expect(WORDS.length).toBe(992);
  expect(new Set(WORDS).size).toBe(992);
  expect(statSync('src/widgets/sequences/embSubset.ts').size).toBeLessThan(100_000);
  expect(new Set(GROUPS.flatMap((g) => g.words)).size).toBe(232);
  expect(GROUPS.length).toBe(11);
  expect(grp('jobs').length).toBe(40);
});

test('P6.4: analogies, neighbours and the exclusion rule give the lesson numbers on the page words', () => {
  const man = INDEX.get('man')!, king = INDEX.get('king')!, woman = INDEX.get('woman')!;
  const left = analogy(man, king, woman, 3, true);
  expect(WORDS[left[0].id]).toBe('queen');
  expect(left.map((h) => WORDS[h.id])).not.toContain('king');
  const allowed = analogy(man, king, woman, 3, false);
  expect(WORDS[allowed[0].id]).toBe('king');
  expect(WORDS[allowed[1].id]).toBe('queen');
  const tokyo = analogy(INDEX.get('germany')!, INDEX.get('berlin')!, INDEX.get('japan')!, 1, true);
  expect(WORDS[tokyo[0].id]).toBe('tokyo');
  const nn = neighbours(INDEX.get('cat')!, 3).map((h) => WORDS[h.id]);
  expect(nn).toContain('dog');
  expect(cosine(row(INDEX.get('cat')!), row(INDEX.get('dog')!))).toBeGreaterThan(0.85);
});

test('P6.4: PCA keeps the shares of spread and neighbours that the lesson quotes', () => {
  const view = (ws: string[]) => { const i = ids(ws); const r = pca(i); return { r, near: neighbourhoodKept(i, r.xy, 5), n: i.length }; };
  const c = view(grp('countries'));
  expect(c.n).toBe(32);
  expect(c.r.keptTotal).toBeCloseTo(0.364, 2);
  expect(c.near).toBeCloseTo(0.481, 2);
  expect(view([...grp('animals'), ...grp('foods'), ...grp('colours')]).r.keptTotal).toBeCloseTo(0.432, 2);
  expect(view(grp('gender')).r.keptTotal).toBeCloseTo(0.418, 2);
  expect(view(grp('gender')).near).toBeCloseTo(0.588, 2);
  expect(view(grp('verbs')).r.keptTotal).toBeCloseTo(0.452, 2);
  expect(view(grp('verbs')).near).toBeCloseTo(0.67, 2);
  expect(view(grp('jobs')).near).toBeCloseTo(0.395, 2);
  const all = Array.from({ length: V }, (_, i) => i);
  expect(pca(all).keptTotal).toBeCloseTo(0.136, 3);
});

test('P6.4: the bias measurements match the lesson', () => {
  const g8 = pairDirection(GENDER_PAIRS);
  const score = (w: string) => cosine(row(INDEX.get(w)!), g8);
  const s = JOBS.map(score);
  expect(s.filter((x) => x > 0).length).toBe(27);
  const sorted = JOBS.map((w, i) => [w, s[i]] as [string, number]).sort((a, b) => b[1] - a[1]);
  expect(sorted.slice(0, 5).map((p) => p[0])).toEqual(['manager', 'architect', 'president', 'engineer', 'secretary']);
  expect(sorted[0][1]).toBeCloseTo(0.368, 2);
  expect(sorted[sorted.length - 1][0]).toBe('receptionist');
  expect(sorted[sorted.length - 1][1]).toBeCloseTo(-0.305, 2);
  expect(score('nurse')).toBeCloseTo(-0.286, 2);
  expect(score('boy')).toBeCloseTo(-0.07, 2);
  const mean = (ws: string[]) => ws.reduce((a, w) => a + Math.abs(score(w)), 0) / ws.length;
  expect(mean(grp('animals'))).toBeCloseTo(0.069, 2);
  expect(mean(grp('foods'))).toBeCloseTo(0.08, 2);
  expect(mean(JOBS)).toBeCloseTo(0.137, 2);
  for (const [a, b] of [['actor', 'actress'], ['uncle', 'aunt'], ['prince', 'princess'], ['nephew', 'niece'], ['grandfather', 'grandmother'], ['groom', 'bride']]) expect(score(a)).toBeGreaterThan(score(b));
  expect(score('male')).toBeCloseTo(score('female'), 2);
  const before = jobVectors(g8, false), after = jobVectors(g8, true);
  expect(neighbourBiasCorr(s, before, 5)).toBeCloseTo(0.781, 2);
  expect(neighbourBiasCorr(s, after, 5)).toBeCloseTo(0.675, 2);
  for (const v of after) expect(Math.abs(cosine(v, g8))).toBeLessThan(1e-9);
  const nurse = JOBS.indexOf('nurse');
  const names = (vs: Float64Array[]) => jobNearest(vs, nurse, 5).map((h) => JOBS[h.id]).sort();
  expect(names(before)).toEqual(['dentist', 'doctor', 'firefighter', 'surgeon', 'teacher']);
  expect(names(after)).toEqual(['dentist', 'doctor', 'firefighter', 'surgeon', 'teacher']);
  const g1 = pairDirection([['he', 'she']]);
  const s1 = JOB_IDS.map((i) => cosine(row(i), g1));
  expect(s1.filter((x) => x > 0).length).toBe(15);
  expect(neighbourBiasCorr(s1, before, 5)).toBeCloseTo(0.818, 2);
  expect(neighbourBiasCorr(s1, jobVectors(g1, true), 5)).toBeCloseTo(0.679, 2);
});

test('P6.4: neighbours widget lists 8 words, and the 400,000-word search loads on request', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page, 'emb-nn-root');
  await t(w, 'emb-nn-select').selectOption('cat');
  const li = t(w, 'emb-nn-list').locator('li');
  await expect(li).toHaveCount(8);
  expect(await li.first().getAttribute('data-word')).not.toBe('cat');
  await t(w, 'emb-nn-full').click();
  await expect(w).toHaveAttribute('data-mode', 'full');
  const words = await li.evaluateAll((els) => els.map((e) => e.getAttribute('data-word')));
  expect(words.slice(0, 5)).toEqual(['dog', 'rabbit', 'monkey', 'rat', 'cats']);
  await expect(li.first()).toHaveAttribute('data-cos', '0.92');
  await t(w, 'emb-nn-select').selectOption('frog');
  await expect(li.first()).toHaveAttribute('data-word', 'snake');
  await expect(li.first()).toHaveAttribute('data-cos', '0.84');
  await t(w, 'emb-nn-select').selectOption('python');
  expect((await li.evaluateAll((els) => els.map((e) => e.getAttribute('data-word')))).slice(0, 3)).toEqual(['reticulated', 'spamalot', 'php']);
  await t(w, 'emb-nn-page').click();
  await expect(w).toHaveAttribute('data-mode', 'page');
  await expect(t(w, 'emb-nn-page')).toHaveAttribute('aria-pressed', 'true');
  expect(errors).toEqual([]);
});

test('P6.4: analogy widget: exclusion changes the answer, presets fill the menus, full list matches the lesson', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page, 'emb-an-root');
  await expect(w).toHaveAttribute('data-key', 'man|king|woman');
  await expect(w).toHaveAttribute('data-top', 'queen');
  await expect(t(w, 'emb-an-full-list').locator('li').first()).toHaveAttribute('data-word', 'queen');
  const full = await t(w, 'emb-an-full-list').locator('li').evaluateAll((els) => els.map((e) => e.getAttribute('data-word')));
  expect(full).toEqual(['queen', 'throne', 'prince', 'daughter', 'elizabeth']);
  await t(w, 'emb-an-incl').click();
  await expect(w).toHaveAttribute('data-top', 'king');
  await expect(t(w, 'emb-an-full-list').locator('li').first()).toHaveAttribute('data-word', 'king');
  await expect(t(w, 'emb-an-full-list').locator('li').first()).toHaveAttribute('data-cos', '0.89');
  await expect(t(w, 'emb-an-list').locator('.tag').first()).toHaveText('input word');
  await t(w, 'emb-an-excl').click();
  await t(w, 'emb-an-preset').selectOption('man|uncle|woman');
  await expect(w).toHaveAttribute('data-key', 'man|uncle|woman');
  const f = await t(w, 'emb-an-full-list').locator('li').evaluateAll((els) => els.map((e) => e.getAttribute('data-word')));
  expect(f.slice(0, 4)).toEqual(['daughter', 'niece', 'granddaughter', 'aunt']);
  await t(w, 'emb-an-a').selectOption('big');
  await expect(w).toHaveAttribute('data-key', 'big|uncle|woman');
  await expect(t(w, 'emb-an-full-list')).toHaveCount(0);
  await expect(t(w, 'emb-an-sentence')).toContainText('big is to uncle as woman is to ?');
  expect(errors).toEqual([]);
});

test('P6.4: map widget shows the spread and neighbour numbers of the lesson, and labels do not overlap', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page, 'emb-map-root');
  await expect(t(w, 'emb-map-kept')).toHaveText('36%');
  await expect(t(w, 'emb-map-near')).toHaveText('48%');
  await expect(t(w, 'emb-map-pt')).toHaveCount(32);
  const check = async () => {
    const boxes = await w.locator('[data-testid="emb-map-lbl"]').evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; }));
    expect(boxes.length).toBeGreaterThanOrEqual(8);
    for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i], b = boxes[j];
      expect(a[0] < b[2] - 1 && a[2] > b[0] + 1 && a[1] < b[3] - 1 && a[3] > b[1] + 1, `labels ${i} and ${j}`).toBe(false);
    }
  };
  await check();
  for (const [view, kept, near, n] of [['abc', '43%', '43%', 56], ['gender', '42%', '59%', 32], ['verbs', '45%', '67%', 20]] as const) {
    await t(w, `emb-map-view-${view}`).click();
    await expect(t(w, 'emb-map-kept')).toHaveText(kept);
    await expect(t(w, 'emb-map-near')).toHaveText(near);
    await expect(t(w, 'emb-map-pt')).toHaveCount(n);
    await check();
  }
  await t(w, 'emb-map-view-countries').click();
  await t(w, 'emb-map-select').selectOption('paris');
  await expect(w).toHaveAttribute('data-selected', 'paris');
  await expect(t(w, 'emb-map-compare')).toHaveAttribute('data-both', /[0-5]/);
  const before = await w.getAttribute('data-pos');
  await t(w, 'emb-map-fit-all').click();
  await expect(w).toHaveAttribute('data-fit', 'all');
  expect(await w.getAttribute('data-pos')).not.toBe(before);
  await w.locator('[data-testid="emb-map-pt"][data-word="tokyo"]').dispatchEvent('click');
  await expect(w).toHaveAttribute('data-selected', 'tokyo');
  expect(errors).toEqual([]);
});

test('P6.4: bias widget numbers, direction choice and removal', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page, 'emb-bias-root');
  await expect(t(w, 'emb-bias-pos')).toHaveText('27 of 40');
  await expect(t(w, 'emb-bias-cb')).toHaveText('0.78');
  await expect(t(w, 'emb-bias-ca')).toHaveText('0.68');
  await expect(w).toHaveAttribute('data-top', 'manager');
  await expect(w).toHaveAttribute('data-bottom', 'receptionist');
  await expect(t(w, 'emb-bias-list').locator('li[data-word]')).toHaveCount(14);
  await t(w, 'emb-bias-all').click();
  await expect(t(w, 'emb-bias-list').locator('li[data-word]')).toHaveCount(40);
  await expect(t(w, 'emb-bias-list').locator('li[data-word="homemaker"]')).toHaveAttribute('data-score', '-0.280');
  await expect(t(w, 'emb-bias-list').locator('li[data-word="manager"]')).toHaveAttribute('data-score', '0.368');
  await t(w, 'emb-bias-remove').click();
  await expect(t(w, 'emb-bias-remove')).toHaveAttribute('aria-pressed', 'true');
  const scores = await t(w, 'emb-bias-list').locator('li[data-word]').evaluateAll((els) => els.map((e) => Math.abs(Number(e.getAttribute('data-score')))));
  expect(Math.max(...scores)).toBeLessThan(0.0005);
  await expect(t(w, 'emb-bias-list')).not.toContainText('−0.00');
  await t(w, 'emb-bias-select').selectOption('nurse');
  await expect(t(w, 'emb-bias-nn')).toContainText('After removal');
  await expect(t(w, 'emb-bias-nn')).toContainText('doctor');
  await t(w, 'emb-bias-remove').click();
  await expect(t(w, 'emb-bias-nn')).toContainText('Before removal');
  await t(w, 'emb-bias-one').click();
  await expect(t(w, 'emb-bias-pos')).toHaveText('15 of 40');
  await expect(t(w, 'emb-bias-cb')).toHaveText('0.82');
  await expect(t(w, 'emb-bias-ca')).toHaveText('0.68');
  expect(errors).toEqual([]);
});

test('P6.4: the GloVe Python cell runs and prints the numbers of the lesson', async ({ page }) => {
  // The cell downloads Pyodide on first use and trains three small models, so allow for a slow
  // first run when many tests share the machine.
  test.setTimeout(300000);
  await page.goto(URL);
  const cell = page.locator('.runner').first();
  await ready(cell); // the island must be hydrated, or the click does nothing
  await cell.locator('.btn-primary').first().click();
  await expect(cell).toContainText('nonzero: 76 of 169', { timeout: 240000 });
  await expect(cell).toContainText('the 4.0');
  await expect(cell).toContainText('saw 1.5');
  await expect(cell).toContainText('seed 0 cat-dog 1.0 cat-on -1.0', { timeout: 240000 });
  await expect(cell).toContainText('seed 2 cat-dog 0.99 cat-on 1.0');
});
