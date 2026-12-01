import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { parseSpec, evaluate } from '../src/widgets/tools/einsum';
const presets = JSON.parse(readFileSync('src/widgets/tools/einsumPresets.json', 'utf8')) as { id: string; spec: string; shape: number[]; expected: number[]; equals: string }[];

const URL = '/tools/numpy-broadcasting-and-einsum/';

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
  const w = page.locator('[data-testid="ev-root"]');
  await ready(w);
  return w;
}
const t = (w: Locator, id: string) => w.locator(`[data-testid="${id}"]`);
async function typeSpec(w: Locator, s: string) {
  await t(w, 'ev-spec').fill(s);
}

// ---- the engine, against NumPy (expected values computed in python3 by the same generator) ----
test('P2.3: the einsum engine equals NumPy for 33 specs and sizes', () => {
  const cases = JSON.parse(readFileSync('tests/data/P2.3-einsum-cases.json', 'utf8')) as { spec: string; sizes: Record<string, number>; shape: number[]; data: number[] }[];
  expect(cases.length).toBe(33);
  for (const c of cases) {
    const p = parseSpec(c.spec);
    expect(p.ok, c.spec).toBe(true);
    if (!p.ok) continue;
    const r = evaluate(p, c.sizes);
    expect(r.shape, `${c.spec} shape`).toEqual(c.shape);
    expect(r.data, `${c.spec} values`).toEqual(c.data);
  }
});

test('P2.3: the spec parser follows NumPy and rejects what it cannot show', () => {
  const ok = (s: string) => { const p = parseSpec(s); if (!p.ok) throw new Error(p.error); return p; };
  expect(ok('ij,jk').out).toEqual(['i', 'k']);          // implicit: letters that appear once, sorted
  expect(ok('ik,kj').explicit).toBe('ik,kj->ij');
  expect(ok('ba').out).toEqual(['a', 'b']);             // implicit mode sorts: a transpose
  expect(ok('ii').out).toEqual([]);                      // a repeated letter is summed
  expect(ok('ij,ij').out).toEqual([]);
  expect(ok('i, j ->ij').out).toEqual(['i', 'j']);      // spaces are ignored
  expect(ok('ij,jk->ik').summed).toEqual(['j']);
  const bad = (s: string) => { const p = parseSpec(s); return p.ok ? 'OK' : p.error; };
  expect(bad('')).toMatch(/Type a spec/);
  expect(bad('...ij->...ji')).toMatch(/ellipsis/);
  expect(bad('iJ->i')).toMatch(/not allowed/);
  expect(bad('ij->ijk')).toMatch(/never appears in an input/);
  expect(bad('ij->ii')).toMatch(/twice/);
  expect(bad('i,j,k,l')).toMatch(/at most 3 inputs/);
  expect(bad('ijkl->ij')).toMatch(/at most 3 per array/);
  expect(bad('i,,j')).toMatch(/Input 2 has no letters/);
  expect(bad('ij->->i')).toMatch(/Only one/);
  expect(bad('ij>i')).toMatch(/on its own/);
  expect(bad('ik,kj->ij,')).toMatch(/Only letters may follow/);
  expect(bad('ij->i j,')).toMatch(/Only letters may follow/);
});

// ---- the widget ----
test('P2.3: the default (matrix product) shows the sum of products for the selected cell, checked against NumPy', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page);
  await expect(t(w, 'ev-spec')).toHaveValue('ik,kj->ij');
  await expect(t(w, 'ev-call')).toContainText("np.einsum('ik,kj->ij', A, B)");
  await expect(t(w, 'ev-call')).toContainText('A @ B');
  // A = [[1,2,3],[4,5,6]], B = [[2,5],[3,1],[4,2]]; result [[20,13],[47,37]]; selected cell is (i=0, j=1)
  for (const [i, v] of ['20', '13', '47', '37'].entries()) await expect(t(w, `ev-out-${i}`)).toHaveText(v);
  await expect(t(w, 'ev-terms')).toHaveText('1 × 5 + 2 × 1 + 3 × 2 = 13');
  await expect(t(w, 'ev-axes')).toContainText('Kept: i, j');
  await expect(t(w, 'ev-axes')).toContainText('Summed away: k');
  await expect(t(w, 'ev-verdict')).toContainText('Same numbers as NumPy');
  // the whole first row of A (cells 0,1,2) and the second column of B (cells 1,3,5) are marked
  for (const f of [0, 1, 2]) await expect(t(w, `ev-in-A-${f}`)).toHaveAttribute('data-hi', '1');
  for (const f of [3, 4, 5]) await expect(t(w, `ev-in-A-${f}`)).toHaveAttribute('data-hi', '0');
  for (const f of [1, 3, 5]) await expect(t(w, `ev-in-B-${f}`)).toHaveAttribute('data-hi', '1');
  for (const f of [0, 2, 4]) await expect(t(w, `ev-in-B-${f}`)).toHaveAttribute('data-hi', '0');
  // select the bottom-left result cell (i=1, j=0): 4*2 + 5*3 + 6*4 = 47
  await t(w, 'ev-out-2').click();
  await expect(t(w, 'ev-terms')).toHaveText('4 × 2 + 5 × 3 + 6 × 4 = 47');
  await expect(t(w, 'ev-out-2')).toHaveAttribute('aria-pressed', 'true');
  expect(errors).toEqual([]);
});

test('P2.3: every preset gives the NumPy result (stored from python) and the "same numbers as NumPy" badge', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page);
  expect(presets.length).toBe(9);
  for (const p of presets) {
    await t(w, `ev-preset-${p.id}`).click();
    await expect(t(w, 'ev-spec')).toHaveValue(p.spec);
    await expect(t(w, 'ev-pic')).toHaveAttribute('data-shape', p.shape.join('x'));
    for (const [i, v] of p.expected.entries()) await expect(t(w, `ev-out-${i}`), `${p.id} cell ${i}`).toHaveText(String(v));
    await expect(t(w, 'ev-verdict')).toContainText('Same numbers as NumPy');
    await expect(t(w, 'ev-call')).toContainText(p.equals);
  }
  expect(errors).toEqual([]);
});

test('P2.3: dot product, outer product and trace mark the right input cells', async ({ page }) => {
  const w = await open(page);
  await t(w, 'ev-preset-dot').click();            // a = (1,2,3), b = (2,5,3): 2 + 10 + 9 = 21
  await expect(t(w, 'ev-terms')).toHaveText('1 × 2 + 2 × 5 + 3 × 3 = 21');
  await expect(w.locator('[data-hi="1"]')).toHaveCount(6);
  await t(w, 'ev-preset-outer').click();          // 6 result cells, each one product of one pair
  await t(w, 'ev-out-4').click();                 // i=2, j=0: 3 × 2 = 6 ... a_2 * b_0
  await expect(t(w, 'ev-terms')).toContainText('=');
  await expect(w.locator('[data-hi="1"]')).toHaveCount(2);
  await t(w, 'ev-preset-trace').click();          // 3x3 matrix 1..9: diagonal 1, 5, 9
  await expect(t(w, 'ev-terms')).toHaveText('1 + 5 + 9 = 15');
  await expect(w.locator('[data-hi="1"]')).toHaveCount(3);
  for (const f of [0, 4, 8]) await expect(t(w, `ev-in-A-${f}`)).toHaveAttribute('data-hi', '1');
});

test('P2.3: implicit mode is explained, "ba" is a transpose, and a typed spec is not claimed to be checked', async ({ page }) => {
  const w = await open(page);
  await typeSpec(w, 'ik,kj');
  await expect(t(w, 'ev-mode')).toContainText('implicit');
  await expect(t(w, 'ev-mode')).toContainText('ik,kj->ij');
  await expect(t(w, 'ev-verdict')).toContainText('Not checked against NumPy');
  await expect(t(w, 'ev-out-0')).toHaveText('20');
  await t(w, 'ev-preset-transpose').click();      // sizes i = 2, j = 3
  await typeSpec(w, 'ji');                         // j is the first axis (size 3), i the second (size 2); output sorted: (i, j)
  await expect(t(w, 'ev-pic')).toHaveAttribute('data-shape', '2x3');
  await expect(t(w, 'ev-mode')).toContainText('ji->ij');
  await typeSpec(w, 'ji->ji');
  await expect(t(w, 'ev-pic')).toHaveAttribute('data-shape', '3x2');
  await expect(t(w, 'ev-mode')).toContainText('Explicit');
});

test('P2.3: invalid specs show a clear message and no arrays; fixing the spec brings them back', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page);
  const cases: [string, RegExp][] = [
    ['', /Type a spec/],
    ['ij->ijk', /never appears in an input/],
    ['ij,jk->ikk', /twice/],
    ['...ij->...ji', /ellipsis/],
    ['i,j,k,l', /at most 3 inputs/],
    ['ijkl', /at most 3 per array/],
    ['IJ', /not allowed/],
    ['ik,kj->ij,', /Only letters may follow/],
  ];
  for (const [spec, msg] of cases) {
    await typeSpec(w, spec);
    await expect(t(w, 'ev-error')).toContainText(msg);
    await expect(w).toHaveAttribute('data-valid', '0');
    await expect(t(w, 'ev-pic')).toHaveCount(0);
  }
  await typeSpec(w, 'ik->ki');
  await expect(w).toHaveAttribute('data-valid', '1');
  await expect(t(w, 'ev-error')).toHaveCount(0);
  await expect(t(w, 'ev-pic')).toHaveAttribute('data-shape', '3x2');
  expect(errors).toEqual([]);
});

test('P2.3: letter sizes change the shapes and the number of products', async ({ page }) => {
  const w = await open(page);
  await expect(t(w, 'ev-size-k')).toHaveText('3');
  await t(w, 'ev-inc-k').click();
  await expect(t(w, 'ev-size-k')).toHaveText('4');
  await expect(t(w, 'ev-inc-k')).toBeDisabled();
  await expect(w.locator('[data-testid="ev-explain"] .sel')).toContainText('4 products');
  await t(w, 'ev-dec-i').click();
  await expect(t(w, 'ev-size-i')).toHaveText('1');
  await expect(t(w, 'ev-dec-i')).toBeDisabled();
  await expect(t(w, 'ev-pic')).toHaveAttribute('data-shape', '1x2');
  await expect(t(w, 'ev-verdict')).toContainText('Not checked against NumPy');   // changed sizes: no claim
});

test('P2.3: the result cells and steppers work by keyboard', async ({ page }) => {
  const w = await open(page);
  await t(w, 'ev-out-3').focus();
  await page.keyboard.press('Enter');
  await expect(t(w, 'ev-out-3')).toHaveAttribute('aria-pressed', 'true');
  await expect(t(w, 'ev-terms')).toHaveText('4 × 5 + 5 × 1 + 6 × 2 = 37');
  await t(w, 'ev-inc-j').focus();
  await page.keyboard.press('Space');
  await expect(t(w, 'ev-size-j')).toHaveText('3');
  await t(w, 'ev-spec').focus();
  await expect(t(w, 'ev-spec')).toBeFocused();
});

test('P2.3: widget fits the screen and no labels overlap, for every preset and a crowded spec', async ({ page }) => {
  const w = await open(page);
  const check = async (label: string) => {
    const bad = await page.evaluate(() => {
      const root = document.querySelector('[data-testid="ev-root"]') as HTMLElement;
      const rr = root.getBoundingClientRect();
      const problems: string[] = [];
      if (root.scrollWidth > root.clientWidth + 1) problems.push(`widget scrolls sideways: ${root.scrollWidth} > ${root.clientWidth}`);
      root.querySelectorAll('*').forEach((el) => {
        const r = (el as HTMLElement).getBoundingClientRect();
        if (r.width > 0 && (r.right > rr.right + 1 || r.left < rr.left - 1)) problems.push(`outside: ${el.tagName}.${(el as HTMLElement).className} ${Math.round(r.left)}..${Math.round(r.right)} vs ${Math.round(rr.left)}..${Math.round(rr.right)}`);
      });
      root.querySelectorAll('.g').forEach((g) => {
        const kids = [...g.children].map((c) => c.getBoundingClientRect());
        for (let i = 0; i < kids.length; i++) for (let j = i + 1; j < kids.length; j++) {
          const a = kids[i], b = kids[j];
          if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 0.5 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 0.5) problems.push(`overlap in grid: ${i} and ${j}`);
        }
        // text must fit inside its own cell
        g.querySelectorAll(':scope > *').forEach((c) => { const e = c as HTMLElement; if (e.scrollWidth > e.clientWidth + 1) problems.push(`text clipped: "${e.textContent}"`); });
      });
      return problems;
    });
    expect(bad, label).toEqual([]);
  };
  for (const p of presets) { await t(w, `ev-preset-${p.id}`).click(); await check(p.id); }
  // the biggest case: three inputs, three axes each, all sizes 4
  await typeSpec(w, 'abc,bcd,cda->abd');
  for (const c of ['a', 'b', 'c', 'd']) for (let n = 0; n < 3; n++) if (await t(w, `ev-inc-${c}`).isEnabled()) await t(w, `ev-inc-${c}`).click();
  await check('abc,bcd,cda->abd at size 4');
  await typeSpec(w, 'ii->i');
  await check('ii->i');
});

test('P2.3: Python cells run in the browser', async ({ page }) => {
  test.skip(!process.env.NETWORK_TESTS, 'Downloads ~9 MB from a CDN; set NETWORK_TESTS=1 to run.');
  await page.goto(URL);
  const runners = page.locator('.runner');
  const n = await runners.count();
  expect(n).toBe(4);
  const expectations: (string | RegExp)[][] = [
    ['X.shape: (4, 3)', 'mean: [171.25  67.5   32.5 ]', 'constant column -> [nan nan nan nan]', 'norms.shape: (3, 1)', 'without keepdims -> ValueError'],
    ['diff.shape: (3, 2, 2)  entries: 12', 'same: True', /negative entries: [1-9]/, 'sqrt has nan without clipping: True', 'after np.maximum(trick, 0), nan: False'],
    ['bug  : (4, 4) 4.5', 'fixed: 0.75', 'the assert says: ((4, 1), (4,))', '(4, 4) (5, 4, 3)'],
    ['dot    : 32 32', 'trace  : 5 5', 'ba    : shape (3, 2)', 'bik,bkj->bij: (2, 2, 2) True', 'scores: (2, 5, 6) True', 'ellipsis: True'],
  ];
  for (const [k, lines] of expectations.entries()) {
    await ready(runners.nth(k));
    await runners.nth(k).getByRole('button', { name: /Run/ }).click();
    const o = runners.nth(k).locator('.runner-out');
    for (const l of lines) await expect(o).toContainText(l, { timeout: 120_000 });
  }
});
