import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { parse, buildGraph, allGrads, finiteDifferenceCheck, layout, backwardPlan, gradsAfter, variables, ExprError } from '../src/widgets/neural-networks/autogradFns';

const URL = '/neural-networks/build-an-autograd-engine-from-scratch/';
// The lesson's engine run on the widget's expressions (tests/data/P4.9-reference.py).
const EXPECTED: { expr: string; vals: Record<string, number>; value: number; grads: Record<string, number> }[] =
  JSON.parse(readFileSync('tests/data/P4.9-expected.json', 'utf8'));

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
  const w = page.locator('[data-testid="ag-root"]');
  await ready(w);
  return w;
}
const t = (w: Locator, id: string) => w.locator(`[data-testid="${id}"]`);

test('P4.9 graph logic: values and gradients match the Python engine, and central differences', () => {
  for (const c of EXPECTED) {
    const ast = parse(c.expr);
    const g = buildGraph(ast, c.vals);
    expect(g.nodes[g.root].value, c.expr).toBeCloseTo(c.value, 10);
    const grads = allGrads(g);
    for (const name of variables(ast)) {
      const id = g.nodes.findIndex((n) => n.op === 'var' && n.label === name);
      expect(grads[id], `${c.expr} d/d${name}`).toBeCloseTo(c.grads[name], 9);
    }
    if (g.nodes.length <= 14) layout(g); // drawable on a phone (bigger graphs are refused with a message)
    const chk = finiteDifferenceCheck(ast, g, c.vals);
    if (!chk.kink) expect(chk.worst, c.expr).toBeLessThan(1e-6);
  }
});

test('P4.9 parser: precedence, errors, no eval', () => {
  const val = (s: string, v: Record<string, number> = {}) => { const g = buildGraph(parse(s), v); return g.nodes[g.root].value; };
  expect(val('-x**2', { x: 3 })).toBe(-9);
  expect(val('2*3 + 4', {})).toBe(10);
  expect(val('(1 + 2)**2', {})).toBe(9);
  expect(val('x**-1', { x: 4 })).toBe(0.25);
  expect(val('8/2/2', {})).toBe(2);
  expect(val('10 - 3 - 2', {})).toBe(5);
  for (const bad of ['x ^ 2', 'x**y', 'alert(1)', 'x +', '(x', 'x $ 2', '', 'longname + 1']) {
    expect(() => buildGraph(parse(bad), { x: 1, y: 1, alert: 1, longname: 1 }), bad).toThrow(ExprError);
  }
  expect(() => buildGraph(parse('log(x)'), { x: 0 })).toThrow(ExprError);
  expect(() => buildGraph(parse('1/x'), { x: 0 })).toThrow(ExprError);
  expect(() => buildGraph(parse('x'), { x: 1 })).toThrow(ExprError);
  // the backward plan: seed, then every non-leaf node in reverse topological order
  const g = buildGraph(parse('(w*x + b - y)**2'), { w: 1.5, x: 2, b: -1, y: 3 });
  expect(g.nodes.map((n) => n.label)).toEqual(['w', 'x', '×', 'b', '+', 'y', '−', '^2']);
  expect(backwardPlan(g).map((s) => s.node)).toEqual([null, 7, 6, 4, 2]);
  const mid = gradsAfter(g, 2); // after the seed and the square
  expect(mid.grad[6]).toBeCloseTo(-2, 12);
});

test('P4.9 widget: P4.8 example, step by step', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page);
  await expect(w).toHaveAttribute('data-step', '0');
  await expect(w).toHaveAttribute('data-total', '5');
  await expect(t(w, 'ag-val-8')).toHaveText('1');
  await expect(t(w, 'ag-val-7')).toHaveText('−1');
  await expect(t(w, 'ag-grad-8')).toHaveCount(0);
  await expect(t(w, 'ag-back')).toBeDisabled();
  await t(w, 'ag-next').click();
  await expect(t(w, 'ag-grad-8')).toHaveText('∂=1');
  await t(w, 'ag-next').click();
  await expect(t(w, 'ag-grad-7')).toHaveText('∂=−2');
  await t(w, 'ag-next').click();
  await expect(t(w, 'ag-grad-6')).toHaveText('∂=2'); // y
  await t(w, 'ag-next').click();
  await expect(t(w, 'ag-grad-4')).toHaveText('∂=−2'); // b
  await expect(t(w, 'ag-grad-3')).toHaveText('∂=−2'); // u
  await expect(w).toHaveAttribute('data-done', 'false');
  await t(w, 'ag-next').click();
  await expect(t(w, 'ag-grad-1')).toHaveText('∂=−4'); // w
  await expect(t(w, 'ag-grad-2')).toHaveText('∂=−3'); // x
  await expect(w).toHaveAttribute('data-done', 'true');
  await expect(w).toHaveAttribute('data-ok', 'true');
  await expect(t(w, 'ag-check')).toContainText('they agree');
  await expect(t(w, 'ag-next')).toHaveText('Start over');
  await expect(t(w, 'ag-next')).toBeEnabled(); // focus stays on a usable control
  await t(w, 'ag-next').click();
  await expect(w).toHaveAttribute('data-step', '0');
  expect(errors).toEqual([]);
});

test('P4.9 widget: a value used twice gets two contributions that add', async ({ page }) => {
  const w = await open(page);
  await t(w, 'ag-preset-aa').click();
  await expect(t(w, 'ag-preset-aa')).toHaveAttribute('aria-pressed', 'true');
  await expect(w).toHaveAttribute('data-total', '2');
  await t(w, 'ag-next').click();
  await t(w, 'ag-next').click();
  await expect(t(w, 'ag-explain')).toContainText('a += 1 × 1 = 1  (now 1)');
  await expect(t(w, 'ag-explain')).toContainText('a += 1 × 1 = 1  (now 2)');
  await expect(t(w, 'ag-grad-1')).toHaveText('∂=2');
  await t(w, 'ag-preset-xx').click();
  await t(w, 'ag-all').click();
  await expect(t(w, 'ag-grad-1')).toHaveText('∂=7');
  await expect(w).toHaveAttribute('data-ok', 'true');
  // a partly finished gradient carries a dots sign
  await t(w, 'ag-preset-xx').click();
  await t(w, 'ag-next').click(); // seed
  await t(w, 'ag-next').click(); // the add node: x gets 1 (more to come)
  await expect(t(w, 'ag-grad-1')).toHaveText('∂=1…');
});

test('P4.9 widget: typed expressions, edited values and friendly errors', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page);
  await t(w, 'ag-expr').fill('sigmoid(a*b) + relu(a)');
  await expect(t(w, 'ag-preset-p48')).toHaveAttribute('aria-pressed', 'false');
  await t(w, 'ag-var-a').fill('0.5');
  await t(w, 'ag-var-b').fill('2');
  await t(w, 'ag-all').click();
  await expect(w).toHaveAttribute('data-ok', 'true');
  await expect(t(w, 'ag-check')).toContainText('they agree');
  await t(w, 'ag-expr').fill('log(a)');
  await t(w, 'ag-var-a').fill('0');
  await expect(t(w, 'ag-error')).toContainText('not a finite number');
  await t(w, 'ag-var-a').fill('2');
  await expect(t(w, 'ag-error')).toHaveCount(0);
  await t(w, 'ag-expr').fill('x ^ 2');
  await expect(t(w, 'ag-error')).toContainText('x**2');
  await t(w, 'ag-expr').fill('relu(x)');
  await t(w, 'ag-var-x').fill('0');
  await t(w, 'ag-all').click();
  await expect(t(w, 'ag-check')).toContainText('kink');
  await expect(w).toHaveAttribute('data-ok', 'kink');
  expect(errors).toEqual([]);
});

test('P4.9 widget: fits the screen, nothing overflows its box, keyboard operable', async ({ page }) => {
  const w = await open(page);
  for (const id of ['p48', 'aa', 'xx', 'neuron']) {
    await t(w, `ag-preset-${id}`).click();
    await t(w, 'ag-all').click();
    const box = await w.boundingBox();
    expect(box!.x + box!.width, id).toBeLessThanOrEqual(page.viewportSize()!.width + 1);
    const bad = await w.evaluate((el) => {
      const s = el.querySelector('svg')!.getBoundingClientRect();
      let outside = 0, overBox = 0, overlap = 0;
      el.querySelectorAll('.node').forEach((n) => {
        const b = n.querySelector('rect')!.getBoundingClientRect();
        n.querySelectorAll('text').forEach((tx) => {
          const r = tx.getBoundingClientRect();
          if (r.left < s.left - 1 || r.right > s.right + 1) outside++;
          if (r.left < b.left - 0.5 || r.right > b.right + 0.5) overBox++;
        });
      });
      const rects = [...el.querySelectorAll('.node rect')].map((r) => r.getBoundingClientRect());
      for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) {
        const a = rects[i], c = rects[j];
        if (a.left < c.right - 1 && c.left < a.right - 1 && a.top < c.bottom - 1 && c.top < a.bottom - 1) overlap++;
      }
      return { outside, overBox, overlap };
    });
    expect(bad, id).toEqual({ outside: 0, overBox: 0, overlap: 0 });
  }
  await t(w, 'ag-preset-p48').click();
  await t(w, 'ag-next').focus();
  await page.keyboard.press('Enter');
  await expect(t(w, 'ag-grad-8')).toHaveText('∂=1');
  await page.keyboard.press('Enter');
  await expect(t(w, 'ag-grad-7')).toHaveText('∂=−2');
});

test('P4.9 widget: a long typed expression fits (up to the node limit)', async ({ page }) => {
  const w = await open(page);
  await t(w, 'ag-expr').fill('tanh(a*b) + exp(a - b)/log(1 + a*a)');
  await t(w, 'ag-var-a').fill('0.7');
  await t(w, 'ag-var-b').fill('-1.3');
  await t(w, 'ag-all').click();
  await expect(w).toHaveAttribute('data-ok', 'true');
  const box = await w.boundingBox();
  expect(box!.x + box!.width).toBeLessThanOrEqual(page.viewportSize()!.width + 1);
  await t(w, 'ag-expr').fill('a*b*c*d*e*f*g*h*i*j*k*l*m*n*o*p*q*r*s');
  await expect(t(w, 'ag-error')).toContainText('more than');
  await t(w, 'ag-expr').fill('tanh(a*b) + exp(a - b)/log(1 + a*a) + sigmoid(b)*relu(a)**2');
  await expect(t(w, 'ag-error')).toContainText(/too wide|more than/);
});

test('P4.9 lesson: the cells run in Python and print what the text says', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(URL, { waitUntil: 'networkidle' });
  const cells = page.locator('.runner-code');
  await expect(cells).toHaveCount(3);
  const src = await cells.evaluateAll((els) => els.map((e) => (e as HTMLTextAreaElement).value));
  const py = (code: string) => execFileSync('python3', ['-I', '-c', code], { encoding: 'utf8', timeout: 60000 });

  const mini = py(src[0]);
  expect(mini).toContain('loss = 1.0  dL/dw = -4.0  dL/db = -2.0');
  expect(mini).toContain('wrong order: dL/dw = 0.0  dL/db = 0.0');
  expect(mini).toContain("with '=':    dL/dw = -2.0  dL/db = -1.0");

  const full = py(src[1]);
  const lines = full.split('\n');
  expect(lines.filter((l) => l.includes('losses:'))).toEqual(['  losses: [1.0, 0.25, 0.0625, 4e-06]', '  losses: [1.0, 0.25, 0.0625, 0.796696]']);
  expect(full).toContain('  w = 1.8996, b = -0.8002');
  expect(full).toMatch(/p0: -25\.45366 vs -25\.45366 \(\d\.\de-1\d\)/);
  expect(full).toMatch(/p1: -18\.11089 vs -18\.11089 \(\d\.\de-1\d\)/);
  expect(full).toContain('p0: 5.15158 vs 6.76510 (2.4e-01)');
  expect(full).toContain('p1: -6.18426 vs -7.05308 (1.2e-01)');
  // the printed lines are short enough for a phone
  for (const l of [...mini.split('\n'), ...lines]) expect(l.length, l).toBeLessThanOrEqual(42);

  const net = py(src[2]);
  expect(net).toContain('parameters: 33');
  const rows = net.split('\n').filter((l) => l.startsWith('step'));
  expect(rows).toEqual([
    'step   0: loss = 1.4248, 8/16 right',
    'step  20: loss = 0.7260, 12/16 right',
    'step  40: loss = 0.5060, 15/16 right',
    'step  60: loss = 0.3434, 16/16 right',
    'step  80: loss = 0.2672, 16/16 right',
    'step 100: loss = 0.2328, 16/16 right',
  ]);
  // the engine is the same in the second and third cell, and about 100 lines
  const engine = src[1].split('# ---------- Checks')[0].trim();
  expect(src[2].startsWith(engine)).toBe(true);
  const n = engine.split('\n').length;
  expect(n).toBeGreaterThan(95);
  expect(n).toBeLessThan(115);
  expect(errors).toEqual([]);
});

test('P4.9 lesson: no sideways overflow with every box and tab open', async ({ page }) => {
  await page.goto(URL, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.querySelectorAll('details').forEach((d) => ((d as HTMLDetailsElement).open = true)));
  const tabs = await page.locator('[role="tab"]').count();
  for (let i = 0; i < tabs; i++) {
    await page.evaluate((k) => (document.querySelectorAll('[role="tab"]')[k] as HTMLElement).click(), i);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, `tab ${i}`).toBeLessThanOrEqual(0);
  }
});
