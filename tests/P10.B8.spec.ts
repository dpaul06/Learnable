import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DEVICES, ops, ridge, attainable, peakOf } from '../src/widgets/llm/RooflineMath';

const measured = JSON.parse(readFileSync(join(process.cwd(), 'src/widgets/llm/rooflineMeasured.json'), 'utf8'));
const URL = '/llm/pretraining/hardware-for-deep-learning/';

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

test('P10.B8 numbers: ridge points and counts match the lesson', () => {
  const d = (id: string) => DEVICES.find((q) => q.id === id)!;
  expect(ridge(d('a100'), 'bf16')).toBeCloseTo(153.0, 1);
  expect(ridge(d('a100'), 'fp32')).toBeCloseTo(9.56, 1);
  expect(ridge(d('h100'), 'bf16')).toBeCloseTo(295.2, 1);
  expect(ridge(d('h100'), 'fp8')).toBeCloseTo(590.7, 1);
  expect(ridge(d('tpu'), 'bf16')).toBeCloseTo(166.0, 1);
  expect(ridge(d('rtx4090'), 'bf16')).toBeCloseTo(163.9, 1);
  const p = ops(4096, 1, 2048, 2);
  const get = (k: string) => p.find((q) => q.key === k)!;
  expect(get('add').I).toBeCloseTo(1 / 6, 9);
  expect(get('matmul').I).toBeCloseTo(4096 / 3, 6);
  expect(get('layernorm').I).toBeCloseTo(2, 9);
  expect(get('softmax').I).toBeCloseTo(1.25, 9);
  expect(get('decode').I).toBeCloseTo(0.9995, 3);
  const a = attainable(d('a100'), 'bf16', 1 / 6);
  expect(a / 1e9).toBeCloseTo(339.8, 1);
  expect(a / peakOf(d('a100'), 'bf16')).toBeCloseTo(0.00109, 5);
  // fp32 matmul intensity is n/6 as in P1.G4
  expect(ops(1000, 1, 128, 4).find((q) => q.key === 'matmul')!.I).toBeCloseTo(1000 / 6, 6);
});

test('P10.B8 widget: classification follows the ridge', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(URL);
  const w = page.getByTestId('rfl-root');
  await ready(w);
  await expect(w).toHaveAttribute('data-ridge', /^153\.0/);
  const bound = async (k: string) => page.getByTestId(`rfl-row-${k}`).getAttribute('data-bound');
  expect(await bound('matmul')).toBe('compute');
  expect(await bound('add')).toBe('memory');
  expect(await bound('layernorm')).toBe('memory');
  expect(await bound('attn')).toBe('memory');
  expect(await bound('flash')).toBe('compute');
  expect(await bound('decode')).toBe('memory');
  // decode batch 256 passes the A100 ridge
  await page.locator('input[type=range]').nth(1).fill('8');
  expect(await bound('decode')).toBe('compute');
  // small matrices are memory-bound
  await page.locator('input[type=range]').nth(0).fill('7');
  expect(await bound('matmul')).toBe('memory');
  // FP32 moves the ridge left
  await page.getByTestId('rfl-prec-fp32').click();
  await expect(w).toHaveAttribute('data-ridge', /^9\.5/);
  expect(await bound('matmul')).toBe('compute');
  expect(errors).toEqual([]);
});

test('P10.B8 widget: devices, formats and measured points', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(URL);
  const w = page.getByTestId('rfl-root');
  await ready(w);
  await page.getByTestId('rfl-dev-tpu').click();
  await expect(page.getByTestId('rfl-prec-fp32')).toHaveCount(0);
  await expect(w).toHaveAttribute('data-prec', 'bf16');
  await page.getByTestId('rfl-dev-h100').click();
  await page.getByTestId('rfl-prec-fp8').click();
  await expect(w).toHaveAttribute('data-ridge', /^590\./);
  await page.getByTestId('rfl-dev-rtx3050ti').click();
  await expect(w).toHaveAttribute('data-prec', 'fp32');
  await expect(page.getByTestId('rfl-meas')).toBeChecked();
  await expect(w.locator('path.meas').first()).toBeVisible();
  await page.getByTestId('rfl-meas').uncheck();
  await expect(w.locator('path.meas')).toHaveCount(0);
  // no horizontal overflow of the widget at the phone width
  const box = await w.boundingBox();
  const vw = page.viewportSize()!.width;
  expect(box!.x + box!.width).toBeLessThanOrEqual(vw + 1);
  const txt = await w.innerText();
  expect(txt).not.toMatch(/NaN|Infinity/);
  expect(errors).toEqual([]);
});

test('P10.B8 widget: update time stays small', async ({ page }) => {
  await page.goto(URL);
  const w = page.getByTestId('rfl-root');
  await ready(w);
  const ms = await page.evaluate(async () => {
    const r = document.querySelectorAll('[data-testid=rfl-root] input[type=range]')[0] as HTMLInputElement;
    const t0 = performance.now();
    for (let i = 0; i < 9; i++) {
      r.value = String(6 + i);
      r.dispatchEvent(new Event('input', { bubbles: true }));
      await new Promise((res) => requestAnimationFrame(() => res(null)));
    }
    return (performance.now() - t0) / 9;
  });
  expect(ms).toBeLessThan(150);
});

test('P10.B8 measured data: the decode claims in the lesson match the shipped JSON', () => {
  const dec = (B: number) => measured.decode.find((r: any) => r.B === B)!;
  expect(dec(1).us / 1000).toBeCloseTo(1.73, 2);
  expect(dec(256).us / 1000).toBeCloseTo(1.99, 2);
  expect(dec(256).us / dec(1).us).toBeCloseTo(1.15, 2);
  expect(dec(256).gflops / dec(1).gflops).toBeGreaterThan(200);
  expect(dec(32).us / 1000).toBeCloseTo(2.59, 2);
  expect(dec(512).us / 1000).toBeCloseTo(7.86, 2);
  expect(dec(512).us / 512).toBeGreaterThan(dec(256).us / 256);
  const mm = (dt: string, n: number) => measured.matmul.find((r: any) => r.dtype === dt && r.n === n)!;
  expect(mm('fp32', 6144).gflops / 1000).toBeCloseTo(2.4, 1);
  expect(mm('fp16', 4096).gflops / mm('fp32', 4096).gflops).toBeCloseTo(2.3, 1);
  expect(mm('fp32', 64).ms * 1000).toBeLessThan(10);
});
