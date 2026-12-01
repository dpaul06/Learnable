import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync, statSync } from 'node:fs';

// P2.6 PyTorch tensors and autograd: the page, the notebook it links to, and the one in-browser cell.
const URL = '/tools/pytorch-tensors-and-autograd/';
const NOTEBOOK = 'notebooks/P2.6-pytorch-tensors-and-autograd.ipynb';
const LESSON = 'src/content/lessons/tools/pytorch-tensors-and-autograd/index.mdx';

/** Scroll a widget into view and wait until its JavaScript has loaded (Astro removes `ssr` from the island). */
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

test('P2.6 notebook: valid, small, has outputs, runs without a GPU', () => {
  expect(statSync(NOTEBOOK).size, 'notebook stays small').toBeLessThan(200 * 1024);
  const nb = JSON.parse(readFileSync(NOTEBOOK, 'utf8'));
  const code = nb.cells.filter((c: any) => c.cell_type === 'code');
  expect(code.length).toBeGreaterThan(15);
  for (const c of code) {
    expect(c.outputs.length, `cell without saved output:\n${c.source.join('')}`).toBeGreaterThan(0);
    expect(c.outputs.every((o: any) => o.output_type !== 'error')).toBe(true);
  }
  // every use of cuda is guarded by torch.cuda.is_available()
  const src = code.map((c: any) => c.source.join('')).join('\n');
  expect(src).toContain('torch.cuda.is_available()');
  expect(src).not.toMatch(/\.cuda\(\)/);
});

test('P2.6 lesson: every printed output block comes from the notebook run', () => {
  const nb = JSON.parse(readFileSync(NOTEBOOK, 'utf8'));
  const printed: string = nb.cells
    .filter((c: any) => c.cell_type === 'code')
    .flatMap((c: any) => c.outputs.map((o: any) => o.text.join('')))
    .join('\n');
  const lesson = readFileSync(LESSON, 'utf8');
  const blocks = [...lesson.matchAll(/```text\n([\s\S]*?)```/g)].map((m) => m[1].trimEnd());
  expect(blocks.length).toBeGreaterThan(15);
  // the cross-device error is quoted from a run on a GPU machine; the notebook only runs it if CUDA exists
  for (const b of blocks) {
    if (b.startsWith('RuntimeError: Expected all tensors')) continue;
    for (const line of b.split('\n').filter((l) => l.trim())) expect(printed, `line not in the notebook: ${line}`).toContain(line);
  }
});

test('P2.6 lesson: links to the notebook and has the key numbers', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(URL, { waitUntil: 'networkidle' });
  const colab = page.locator('a[href="https://colab.research.google.com/github/dpaul06/Learnable/blob/main/notebooks/P2.6-pytorch-tensors-and-autograd.ipynb"]');
  await expect(colab.first()).toBeVisible();
  await expect(page.locator('a[href="https://github.com/dpaul06/Learnable/blob/main/notebooks/P2.6-pytorch-tensors-and-autograd.ipynb"]').first()).toBeVisible();
  const main = page.locator('main');
  for (const s of ['tensor(2.4624) tensor(0.8415)', 'tensor(-4.) tensor(-2.)', '-10.0 -4.0', 'after 200 steps: w=2.446 b=-0.876', 'w.grad=-14.533']) {
    await expect(main).toContainText(s);
  }
  expect(errors).toEqual([]);
});

test('P2.6 lesson: code blocks scroll inside their box and never widen the page', async ({ page }) => {
  await page.goto(URL, { waitUntil: 'networkidle' });
  await page.evaluate(() => {
    document.querySelectorAll('details').forEach((d) => d.setAttribute('open', ''));
  });
  const res = await page.evaluate(() => {
    const vw = document.documentElement.clientWidth;
    const bad = [...document.querySelectorAll('main pre')]
      .filter((p) => p.getBoundingClientRect().right > vw + 1)
      .map((p) => (p.textContent ?? '').slice(0, 40));
    const wide = [...document.querySelectorAll('main *')].filter((e) => e.getBoundingClientRect().right > vw + 1 && !e.closest('pre') && !e.closest('.katex-mathml') && !e.closest('math')).map((e) => e.tagName + '.' + e.className + ':' + (e.textContent ?? '').slice(0, 30)).slice(0, 6);
    return { bad, wide, over: document.documentElement.scrollWidth - vw };
  });
  expect(res.bad).toEqual([]);
  expect(res.wide).toEqual([]);
  expect(res.over).toBeLessThanOrEqual(0);
});

test('P2.6 lesson: the finite-difference cell prints (-10, -4)', async ({ page }) => {
  test.skip(!process.env.NETWORK_TESTS, 'Downloads the Python runtime from a CDN; set NETWORK_TESTS=1 to run.');
  await page.goto(URL);
  const r = page.locator('.runner').filter({ hasText: 'check the gradient' });
  await ready(r);
  await r.getByRole('button', { name: /Run/ }).click();
  await expect(r.locator('.runner-out')).toContainText('central differences: -10.0 -4.0', { timeout: 90_000 });
  await expect(r.locator('.runner-out')).toContainText('one-sided, h = 0.01: -9.9533');
});
