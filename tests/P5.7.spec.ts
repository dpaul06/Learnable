import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';

const URL = '/vision/build-a-cnn/';
// Reference made with real PyTorch layers (nn.Conv2d, BatchNorm2d, MaxPool2d, Linear) on a 3x32x32 input:
// total parameters and the shape before the head, or an error when a layer does not fit.
const EXP: { cfg: { widths: number[]; convs: number; k: number; pad: string; bn: boolean; head: string }; error: boolean; total?: number; final?: number[] }[] =
  JSON.parse(readFileSync('tests/data/P5.7-expected.json', 'utf8'));
const WIDTHS = [8, 16, 32, 64, 128, 256];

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
async function open(page: Page, id = 'cb-root') {
  await page.goto(URL);
  const w = page.locator(`[data-testid="${id}"]`);
  await ready(w);
  return w;
}
const t = (w: Locator, id: string) => w.locator(`[data-testid="${id}"]`);
const num = async (w: Locator, a: string) => Number(await w.getAttribute(a));

test('P5.7: parameter counts and shapes match PyTorch for 192 networks', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page);
  const results: { total: number; error: string; final: number[] }[] = await w.evaluate(async (root, cases) => {
    const widths = [8, 16, 32, 64, 128, 256];
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
    const slider = (label: string) => [...root.querySelectorAll('.slider')].find((sl) => sl.querySelector('span')!.textContent === label)?.querySelector('input') ?? null;
    const setRange = async (label: string, v: number) => {
      const el = slider(label)!;
      setter.call(el, String(v)); el.dispatchEvent(new Event('input', { bubbles: true }));
      await new Promise((r) => setTimeout(r, 0));
    };
    const press = async (id: string, want?: boolean) => {
      const b = root.querySelector(`[data-testid="${id}"]`) as HTMLButtonElement;
      if (want !== undefined && (b.getAttribute('aria-pressed') === 'true') === want) return;
      b.click(); await new Promise((r) => setTimeout(r, 0));
    };
    const res: any[] = [];
    for (const c of cases as any[]) {
      const g = c.cfg;
      await setRange('Blocks', g.widths.length);
      await setRange('Convolutions per block', g.convs);
      for (let b = 0; b < g.widths.length; b++) await setRange(`Channels, block ${b + 1}`, widths.indexOf(g.widths[b]));
      await press(`cb-k${g.k}`);
      await press(g.pad === 'same' ? 'cb-same' : 'cb-valid');
      await press('cb-bn', g.bn);
      await press(g.head === 'gap' ? 'cb-gap' : 'cb-flat');
      res.push({ total: Number(root.getAttribute('data-total')), error: root.getAttribute('data-error'), final: root.getAttribute('data-final')!.split(',').map(Number) });
    }
    return res;
  }, EXP);
  expect(results.length).toBe(EXP.length);
  let errorCases = 0;
  results.forEach((r, i) => {
    const e = EXP[i];
    if (e.error) {
      errorCases++;
      expect(r.error, `PyTorch rejects ${JSON.stringify(e.cfg)}`).toBe('yes');
    } else {
      expect(r.error, `PyTorch accepts ${JSON.stringify(e.cfg)}`).toBe('no');
      expect(r.total, `parameters of ${JSON.stringify(e.cfg)}`).toBe(e.total);
      expect(r.final, `final shape of ${JSON.stringify(e.cfg)}`).toEqual(e.final);
    }
  });
  expect(errorCases).toBeGreaterThan(20);
  expect(await w.innerText()).not.toMatch(/NaN|Infinity|undefined/);
  expect(errors).toEqual([]);
  expect(WIDTHS.length).toBe(6);
});

test('P5.7: the lesson model, the flatten head and the padding error', async ({ page }) => {
  const w = await open(page);
  expect(await num(w, 'data-total')).toBe(288746);
  expect(await num(w, 'data-macs')).toBe(38634752);
  expect(await num(w, 'data-mlp')).toBe(1707274);
  expect(await w.getAttribute('data-final')).toBe('128,4,4');
  const rows = await t(w, 'cb-row').evaluateAll((els) => els.map((e) => [e.getAttribute('data-shape'), e.getAttribute('data-params')]));
  expect(rows[0]).toEqual(['3,32,32', '0']);
  expect(rows[1]).toEqual(['32,32,32', '928']); // 864 convolution weights + 64 BatchNorm
  expect(rows[rows.length - 1]).toEqual(['10', '1290']);
  await expect(t(w, 'cb-readout')).toContainText('5.9');
  await t(w, 'cb-flat').click();
  expect(await num(w, 'data-total')).toBe(288746 - 1290 + 20490);
  await t(w, 'cb-gap').click();
  await t(w, 'cb-valid').click();
  // valid 3x3 convolutions: 32 -> 30 -> 28, pool 14, 12 -> 10, pool 5, 3 -> 1, and a 1x1 map cannot be pooled
  expect(await w.getAttribute('data-error')).toBe('yes');
  await expect(t(w, 'cb-error')).toContainText('too small for a 2×2 max pool');
  await w.getByRole('slider', { name: 'Blocks', exact: true }).fill('2');
  expect(await w.getAttribute('data-error')).toBe('no');
  expect(await w.getAttribute('data-final')).toBe('64,5,5');
  await t(w, 'cb-k5').click();
  await w.getByRole('slider', { name: 'Blocks', exact: true }).fill('3');
  expect(await w.getAttribute('data-error')).toBe('yes');
  await expect(t(w, 'cb-error')).toContainText('PyTorch raises an error');
  await t(w, 'cb-preset').first().click();
  expect(await num(w, 'data-total')).toBe(288746);
  expect(await w.innerText()).not.toMatch(/NaN|Infinity|undefined/);
});

test('P5.7: widget works by keyboard and shows a layer list inside 360 px', async ({ page }) => {
  const w = await open(page);
  const slider = w.getByRole('slider', { name: 'Blocks', exact: true });
  await slider.focus();
  await page.keyboard.press('ArrowRight');
  expect(await w.getAttribute('data-rows')).not.toBe('0');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  expect(await w.getAttribute('data-final')).toBe('32,16,16');
  const box = await w.boundingBox();
  const vw = page.viewportSize()!.width;
  expect(box!.x + box!.width).toBeLessThanOrEqual(vw + 1);
  const scroll = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
  expect(scroll).toBe(true);
});

test('P5.7: run curves and the confusion matrix show the logged runs', async ({ page }) => {
  const errors = watchErrors(page);
  const c = await open(page, 'rc-root');
  const runs = await t(c, 'rc-run').count();
  expect(runs).toBe(4);
  const names: string[] = [];
  for (let i = 0; i < runs; i++) {
    await t(c, 'rc-run').nth(i).click();
    names.push((await c.getAttribute('data-run'))!);
    expect(await num(c, 'data-epochs')).toBe(20);
    const test = await num(c, 'data-test');
    expect(test).toBeGreaterThan(0.1);
    expect(test).toBeLessThan(1);
    await expect(t(c, 'rc-readout')).toContainText('After 20 epochs');
  }
  expect(names).toEqual(['Lesson CNN', 'No augmentation', 'No BatchNorm', 'MLP']);
  const m = page.locator('[data-testid="cm-root"]');
  await ready(m);
  expect(await num(m, 'data-total')).toBe(10000);
  await m.locator('[data-testid="cm-select"]').selectOption('3');
  await expect(t(m, 'cm-readout')).toContainText('1,000 test images of class cat');
  await m.locator('[data-testid="cm-select"]').selectOption('0');
  await expect(t(m, 'cm-readout')).toContainText('class airplane');
  expect(await page.locator('body').innerText()).not.toMatch(/NaN|Infinity|undefined/);
  expect(errors).toEqual([]);
});

test('P5.7: the page links the Colab notebook and states the dataset facts', async ({ page }) => {
  await page.goto(URL);
  const link = page.locator('a[href*="colab.research.google.com"][href*="P5.7-build-a-cnn.ipynb"]').first();
  await expect(link).toBeVisible();
  const text = await page.locator('main').innerText();
  expect(text).toContain('60,000');
  expect(text).toContain('50,000');
  expect(text).toContain('288,746');
  expect(text).toContain('1,707,274');
});
