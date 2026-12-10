import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { PHONE_MS } from './phone-budget';
import { plan, kvBytesPerToken, weightsGB, CTX_STEPS, type Model } from '../src/widgets/llm/localFits';

const URL = '/llm/efficiency-and-deployment/running-llms-locally/';
const LESSON = 'src/content/lessons/llm/efficiency-and-deployment/running-llms-locally/index.mdx';
const DATA = JSON.parse(readFileSync('src/widgets/llm/localModels.json', 'utf8'));
const MODELS = DATA.models as (Model & { id: string })[];
const QUANTS = DATA.quants as { id: string; bpw: number }[];
const BW = JSON.parse(readFileSync('scripts/p10-f4/bandwidth_results.json', 'utf8'));
const KV = JSON.parse(readFileSync('scripts/p10-f4/kv_growth_results.json', 'utf8'));
const DEC = readFileSync('scripts/p10-f4/decode_results.jsonl', 'utf8').trim().split('\n').map((l) => JSON.parse(l));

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
const lf = (page: Page) => page.locator('[data-testid="lf-root"]');
const f = (x: number, d: number) => x.toFixed(d);
const model = (id: string) => MODELS.find((m) => m.id === id)!;
const bpw = (id: string) => QUANTS.find((q) => q.id === id)!.bpw;
const setRange = (page: Page, id: string, v: number) => page.evaluate(([i, x]) => {
  const el = document.querySelector(`[data-testid="${i}"]`) as HTMLInputElement;
  el.value = String(x);
  el.dispatchEvent(new Event('input', { bubbles: true }));
}, [id, v] as [string, number]);
const wide = (page: Page, rootId: string) => page.evaluate((rid) => {
  const r0 = document.querySelector(`[data-testid="${rid}"]`) as HTMLElement;
  const box = r0.getBoundingClientRect();
  const out: string[] = [];
  for (const el of r0.querySelectorAll<HTMLElement>('*')) {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && (r.right > box.right + 0.5 || r.left < box.left - 0.5)) out.push(String(el.className?.baseVal ?? el.className ?? el.tagName));
    if (el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).display !== 'inline') out.push('text overflow: ' + String(el.className?.baseVal ?? el.className ?? el.tagName));
  }
  return out;
}, rootId);
const base = { kv8: false, kind: 'gpu' as const, mem: 24, bw: 1008, reserve: 4, overhead: 1, ramGB: 32, ramBw: 51 };
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

test.describe('P10.F4 arithmetic and data', () => {
  test('hook, tables and the worked examples of the lesson', () => {
    const mi = model('mistral-7b-v0.3');
    expect(mi.params).toBe(7_248_023_552);
    expect(f(weightsGB(mi.params, 16), 2)).toBe('14.50');
    expect(f(weightsGB(mi.params, bpw('q4_k_m')), 2)).toBe('4.43');
    expect(kvBytesPerToken(mi)).toBe(131_072);
    const p = plan({ model: mi, bpw: bpw('q4_k_m'), ctx: 8192, ...base });
    expect(f(p.kv, 2)).toBe('1.07');
    expect(f(p.total, 2)).toBe('6.51');
    expect(f(p.readGB, 2)).toBe('5.51');
    expect([51, 120, 1008].map((b) => f(b / p.readGB, 1))).toEqual(['9.3', '21.8', '183.0']);
    // weights table
    const w72 = model('qwen2.5-72b');
    expect(w72.params).toBe(72_706_203_648);
    const rows: [string, string, string][] = [['f16', '14.50', '145.42'], ['q8_0', '7.70', '77.26'], ['q6_k', '5.95', '59.65'], ['q5_k_m', '5.17', '51.84'], ['q4_k_m', '4.43', '44.48'], ['q3_k_m', '3.62', '36.32'], ['q2_k', '2.86', '28.71']];
    for (const [q, a, b] of rows) {
      expect(f(weightsGB(mi.params, bpw(q)), 2), q).toBe(a);
      expect(f(weightsGB(w72.params, bpw(q)), 2), q).toBe(b);
    }
    // the real Q8_0 file of SmolLM2-360M against the prediction
    const s360 = model('smollm2-360m-instruct');
    expect(s360.params).toBe(361_821_120);
    expect(f((386_404_992 / (s360.params * 8.5008 / 8) - 1) * 100, 1)).toBe('0.5');
    expect(f(386_404_992 / 1e6, 1)).toBe('386.4');
    expect(f(563_036_064 * 8 / 772_845_888, 2)).toBe('5.83');
    expect(f(833_590_240 * 8 / 772_845_888, 2)).toBe('8.63');
    expect(f(833_590_240 / 1e9, 2)).toBe('0.83');
    // cache table
    const tab: [string, number, number, string, string][] = [['smollm2-1.7b-instruct', 32, 196_608, '1.61', '6.44'], ['mistral-7b-v0.3', 8, 131_072, '1.07', '4.29'], ['qwen2.5-7b', 4, 57_344, '0.47', '1.88'], ['qwen2.5-72b', 8, 327_680, '2.68', '10.74']];
    for (const [id, kvh, per, g8, g32] of tab) {
      const m = model(id);
      expect(m.kvHeads, id).toBe(kvh);
      expect(kvBytesPerToken(m), id).toBe(per);
      expect(f((per * 8192) / 1e9, 2), id).toBe(g8);
      expect(f((per * 32768) / 1e9, 2), id).toBe(g32);
    }
    expect(f(196_608 / 57_344, 1)).toBe('3.4');
    const sm = model('smollm2-1.7b-instruct');
    expect(f(weightsGB(sm.params, bpw('q4_k_m')), 2)).toBe('1.05');
    expect(model('qwen2.5-72b').licence).toBe('other');
    for (const id of ['smollm2-360m-instruct', 'smollm2-1.7b-instruct', 'mistral-7b-v0.3', 'qwen2.5-7b', 'qwen2.5-14b', 'qwen2.5-32b']) expect(model(id).licence, id).toBe('apache-2.0');
    expect(f(2 * 8 * 4.8, 1)).toBe('76.8');
    expect(f(8.5 / 16 * 100, 0)).toBe('53');
    // context: 131 MB per 1,000 tokens; 32K cache against the weights; ceiling on an M4 Pro
    expect(f((131_072 * 1000) / 1e6, 0)).toBe('131');
    const c32 = plan({ model: mi, bpw: bpw('q4_k_m'), ctx: 32768, ...base });
    expect(f(c32.kv, 2)).toBe('4.29');
    expect(f(273 / p.readGB, 1)).toBe('49.6');
    expect(f(273 / c32.readGB, 1)).toBe('31.3');
    expect(f((1 - 273 / c32.readGB / (273 / p.readGB)) * 100, 0)).toBe('37');
  });

  test('offload: Qwen2.5 72B at Q4_K_M on a 24 GB card, and the exercises', () => {
    const q = model('qwen2.5-72b');
    const p = plan({ model: q, bpw: bpw('q4_k_m'), ctx: 8192, ...base });
    expect(p.verdict).toBe('offload');
    expect(f(p.w, 2)).toBe('44.48');
    expect(f(p.kv, 2)).toBe('2.68');
    expect(f(p.readGB, 2)).toBe('47.17');
    expect(f(p.readGB / 80, 3)).toBe('0.590');
    expect(p.layersOnGpu).toBe(39);
    expect(f(39 * p.readGB / 80, 1)).toBe('23.0');
    const rest = p.readGB - 39 * p.readGB / 80;
    expect(f(rest, 2)).toBe('24.17');
    const gpuS = 39 * p.readGB / 80 / 1008;
    const ramS = rest / 51;
    expect(f(gpuS, 3)).toBe('0.023');
    expect(f(ramS, 3)).toBe('0.474');
    expect(f(gpuS + ramS, 3)).toBe('0.497');
    expect(f(p.tokPerS!, 1)).toBe('2.0');
    expect(f((ramS / (gpuS + ramS)) * 100, 0)).toBe('95');
    expect(f(51 / p.readGB, 1)).toBe('1.1');
    // exercise 1
    const e1 = plan({ model: model('qwen2.5-14b'), bpw: bpw('q4_k_m'), ctx: 8192, ...base, kind: 'cpu', mem: 16, bw: 51 });
    expect(e1.verdict).toBe('fits');
    expect(f(e1.w, 2)).toBe('9.04');
    expect(f(e1.kv, 2)).toBe('1.61');
    expect(f(e1.total, 2)).toBe('11.65');
    expect(kvBytesPerToken(model('qwen2.5-14b'))).toBe(196_608);
    // Try it 3
    const t16 = plan({ model: model('qwen2.5-14b'), bpw: bpw('q4_k_m'), ctx: 16384, ...base, kind: 'cpu', mem: 16, bw: 51 });
    expect(t16.verdict).toBe('no');
    expect(f(t16.kv, 2)).toBe('3.22');
    expect(f(t16.total, 2)).toBe('13.26');
    const t16b = plan({ model: model('qwen2.5-14b'), bpw: bpw('q4_k_m'), ctx: 16384, ...base, kind: 'cpu', mem: 16, bw: 51, kv8: true });
    expect(t16b.verdict).toBe('fits');
    expect(f(t16b.kv, 2)).toBe('1.71');
    expect(f(t16b.total, 2)).toBe('11.75');
    // exercise 3
    const e3 = plan({ model: model('mistral-7b-v0.3'), bpw: bpw('q8_0'), ctx: 8192, ...base, mem: 8, bw: 300 });
    expect(e3.verdict).toBe('offload');
    expect(f(e3.readGB, 2)).toBe('8.78');
    expect(f(e3.readGB / 32, 3)).toBe('0.274');
    expect(e3.layersOnGpu).toBe(25);
    expect(f(25 * e3.readGB / 32, 2)).toBe('6.86');
    expect(f(e3.readGB - 25 * e3.readGB / 32, 2)).toBe('1.92');
    expect(f(e3.tokPerS!, 1)).toBe('16.5');
    expect(f(300 / e3.readGB, 1)).toBe('34.2');
    const ramShare = (e3.readGB - 25 * e3.readGB / 32) / 51 / (1 / e3.tokPerS!);
    expect(f(ramShare * 100, 0)).toBe('62');
    // quiz 2
    expect(f(((0.6 / 50) / (0.6 / 50 + 0.4 / 1000)) * 100, 0)).toBe('97');
    // not fitting anywhere: weights alone beat GPU memory plus RAM
    const big = plan({ model: q, bpw: bpw('f16'), ctx: 8192, ...base });
    expect(big.verdict).toBe('no');
    // the context steps
    expect(CTX_STEPS).toEqual([1024, 2048, 4096, 8192, 16384, 32768, 65536, 131072]);
  });

  test('measured results quoted in the lesson', () => {
    expect(f(BW.torch_sum_read_8threads.best_GBps, 1)).toBe('50.6');
    expect(f(BW.torch_sum_read_2threads.best_GBps, 1)).toBe('50.0');
    expect(f(BW.torch_sum_read_16threads.best_GBps, 1)).toBe('49.7');
    expect(f(BW.numpy_sum_read.best_GBps, 1)).toBe('25.3');
    expect(f(BW.numpy_copy_read_plus_write.best_GBps, 1)).toBe('41.5');
    expect(BW.array_bytes).toBe(512 * 1024 * 1024);
    expect(BW.reps).toBe(7);
    const key = (m: string, d: string) => DEC.filter((r) => r.model.endsWith(m) && r.dtype === d);
    const exp: [string, string, string, string, string, string, string][] = [
      // model, dtype, GB read, tokens/s, ceiling, share, peak RSS
      ['SmolLM2-135M-Instruct', 'float32', '0.538', '30.6', '94.1', '0.33', '1.65'],
      ['SmolLM2-135M-Instruct', 'bfloat16', '0.269', '74.2', '188.2', '0.39', '1.12'],
      ['SmolLM2-360M-Instruct', 'float32', '1.447', '15.8', '35.0', '0.45', '3.01'],
      ['SmolLM2-360M-Instruct', 'bfloat16', '0.724', '42.1', '70.0', '0.60', '1.57'],
      ['gpt2', 'float32', '0.498', '40.3', '101.7', '0.40', '1.46'],
      ['gpt2', 'bfloat16', '0.249', '6.4', '203.4', '0.03', '1.65'],
    ];
    const ref = BW.torch_sum_read_8threads.best_GBps;
    const toks: Record<string, number> = {};
    for (const [m, d, gb, tok, ceil, share, rss] of exp) {
      const rs = key(m, d);
      expect(rs.length, m + d).toBe(2);
      const ms = mean(rs.map((r) => r.decode_median_ms));
      const read = rs[0].read_bytes_per_step / 1e9;
      expect(f(read, 3), m + d).toBe(gb);
      expect(f(1000 / ms, 1), m + d).toBe(tok);
      expect(f(ref / read, 1), m + d).toBe(ceil);
      expect(f(1000 / ms / (ref / read), 2), m + d).toBe(share);
      expect(f(Math.max(...rs.map((r) => r.peak_rss_end_GB)), 2), m + d).toBe(rss);
      expect(Math.abs(rs[0].decode_median_ms / rs[1].decode_median_ms - 1)).toBeLessThan(0.05);
      toks[m + d] = 1000 / ms;
    }
    expect(f(toks['SmolLM2-135M-Instructbfloat16'] / toks['SmolLM2-135M-Instructfloat32'], 1)).toBe('2.4');
    expect(f(toks['SmolLM2-360M-Instructbfloat16'] / toks['SmolLM2-360M-Instructfloat32'], 1)).toBe('2.7');
    expect(f(toks['gpt2float32'] / toks['gpt2bfloat16'], 0)).toBe('6');
    // peak minus baseline minus weights
    const ex: [string, string, string][] = [['SmolLM2-135M-Instruct', 'float32', '0.33'], ['SmolLM2-135M-Instruct', 'bfloat16', '0.07'], ['SmolLM2-360M-Instruct', 'float32', '0.78'], ['SmolLM2-360M-Instruct', 'bfloat16', '0.07'], ['gpt2', 'float32', '0.18'], ['gpt2', 'bfloat16', '0.62']];
    for (const [m, d, e] of ex) {
      const rs = key(m, d);
      expect(f(Math.max(...rs.map((r) => r.peak_rss_end_GB)) - rs[0].rss_before_GB - rs[0].weight_bytes / 1e9, 2), m + d).toBe(e);
      expect(f(rs[0].rss_before_GB, 2)).toBe('0.78');
    }
    const m135 = key('SmolLM2-135M-Instruct', 'bfloat16')[0];
    expect(f(m135.rss_after_load_GB, 2)).toBe('0.86');
    expect(f(m135.rss_end_GB, 2)).toBe('1.12');
    // cache growth
    expect(KV.bytes_per_token).toBe(40_960);
    expect(KV.rows.map((r: any) => r.measured_bytes)).toEqual([5_242_880, 20_971_520, 41_943_040, 83_886_080]);
    for (const r of KV.rows) expect(r.measured_bytes).toBe(r.formula_bytes);
    expect(KV.rows.map((r: any) => f(r.decode_median_ms, 1))).toEqual(['24.9', '28.9', '34.0', '43.9']);
    expect(f((KV.rows[3].decode_median_ms / KV.rows[0].decode_median_ms - 1) * 100, 0)).toBe('76');
    expect(f((KV.rows[3].measured_bytes / 723_674_912) * 100, 0)).toBe('12');
    expect(f((KV.rows[0].prefill_s / 128) * 1000, 1)).toBe('6.8');
    expect(f((KV.rows[3].prefill_s / 2048) * 1000, 1)).toBe('7.4');
    expect(2 * 32 * 5 * 64 * 2).toBe(40_960);
  });
});

test.describe('P10.F4 sizing widget', () => {
  test('default: Mistral 7B at Q4_K_M, 8,192 tokens, RTX 4090 fits; the numbers match the lesson', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(URL);
    const w = lf(page);
    await ready(w);
    await expect(t(w, 'lf-verdict')).toContainText('Fits');
    await expect(t(w, 'lf-verdict')).toHaveAttribute('data-v', 'fits');
    await expect(t(w, 'lf-w')).toHaveText('4.43 GB');
    await expect(t(w, 'lf-k')).toHaveText('1.07 GB');
    await expect(t(w, 'lf-o')).toHaveText('1.00 GB');
    await expect(t(w, 'lf-total')).toHaveText('6.51 GB');
    await expect(t(w, 'lf-budget')).toHaveText('24.0 GB');
    await expect(t(w, 'lf-kvtok')).toContainText('131,072');
    await expect(t(w, 'lf-read')).toHaveText('5.51 GB');
    await expect(t(w, 'lf-tok')).toHaveText('183 tokens/s');
    await expect(t(w, 'lf-ctx')).toHaveText('8,192 tokens');
    expect(errors).toEqual([]);
  });

  test('Qwen2.5 72B: partial offload, 39 of 80 layers, 2.0 tokens per second', async ({ page }) => {
    await page.goto(URL);
    const w = lf(page);
    await ready(w);
    await t(w, 'lf-model').selectOption('qwen2.5-72b');
    await expect(t(w, 'lf-verdict')).toContainText('partial offload');
    await expect(t(w, 'lf-verdict')).toHaveAttribute('data-v', 'offload');
    await expect(t(w, 'lf-offload')).toContainText('39 of 80 layers');
    await expect(t(w, 'lf-offload')).toContainText('41 are read from system RAM at 51 GB/s');
    await expect(t(w, 'lf-tok')).toHaveText('2.0 tokens/s');
    await expect(t(w, 'lf-read')).toHaveText('47.17 GB');
    // F16 weights (145 GB) cannot fit GPU plus RAM
    await t(w, 'lf-quant').selectOption('f16');
    await expect(t(w, 'lf-verdict')).toContainText('Does not fit');
    await expect(t(w, 'lf-tok')).toHaveText('none');
    await expect(t(w, 'lf-no')).toBeVisible();
    // an A100 holds the 72B at Q4_K_M
    await t(w, 'lf-quant').selectOption('q4_k_m');
    await t(w, 'lf-machine').selectOption('a100');
    await expect(t(w, 'lf-verdict')).toContainText('Fits');
    await expect(t(w, 'lf-mem')).toHaveValue('80');
    await expect(t(w, 'lf-bw')).toHaveValue('2039');
    await expect(t(w, 'lf-tok')).toHaveText('43.2 tokens/s');
  });

  test('cache: GQA against full heads, the context note, the 8-bit cache', async ({ page }) => {
    await page.goto(URL);
    const w = lf(page);
    await ready(w);
    await setRange(page, 'lf-ctx-slider', 5);
    await expect(t(w, 'lf-ctx')).toHaveText('32,768 tokens');
    await t(w, 'lf-model').selectOption('smollm2-1.7b-instruct');
    await expect(t(w, 'lf-k')).toHaveText('6.44 GB');
    await expect(t(w, 'lf-beyond')).toContainText('8,192');
    await t(w, 'lf-model').selectOption('qwen2.5-7b');
    await expect(t(w, 'lf-k')).toHaveText('1.88 GB');
    await expect(t(w, 'lf-beyond')).toHaveCount(0);
    await t(w, 'lf-model').selectOption('qwen2.5-14b');
    await t(w, 'lf-machine').selectOption('cpu');
    await setRange(page, 'lf-ctx-slider', 4);
    await expect(t(w, 'lf-verdict')).toContainText('Does not fit');
    await expect(t(w, 'lf-verdict')).toHaveAttribute('data-v', 'no');
    await expect(t(w, 'lf-total')).toHaveText('13.26 GB');
    await expect(t(w, 'lf-budget')).toHaveText('12.0 GB');
    await t(w, 'lf-kv8').click();
    await expect(t(w, 'lf-kv8')).toHaveAttribute('aria-pressed', 'true');
    await expect(t(w, 'lf-k')).toHaveText('1.71 GB');
    await expect(t(w, 'lf-total')).toHaveText('11.75 GB');
    await expect(t(w, 'lf-verdict')).toContainText('Fits');
    await expect(t(w, 'lf-tok')).toHaveText('4.7 tokens/s');
  });

  test('machines set memory and bandwidth, the numbers can be edited, and the assumptions apply', async ({ page }) => {
    await page.goto(URL);
    const w = lf(page);
    await ready(w);
    for (const [id, mem, bw] of [['m4', '32', '120'], ['m4pro', '64', '273'], ['m4max', '128', '546'], ['rtx4090', '24', '1008'], ['cpu', '16', '51'], ['mygpu', '8', '300'], ['myunified', '16', '100']]) {
      await t(w, 'lf-machine').selectOption(id);
      await expect(t(w, 'lf-mem')).toHaveValue(mem);
      await expect(t(w, 'lf-bw')).toHaveValue(bw);
      await expect(t(w, 'lf-note')).not.toBeEmpty();
    }
    // own bandwidth changes the ceiling: Mistral Q4_K_M 8K on 100 GB/s
    await expect(t(w, 'lf-tok')).toHaveText('18.2 tokens/s');
    await t(w, 'lf-bw').fill('200');
    await expect(t(w, 'lf-tok')).toHaveText('36.3 tokens/s');
    // the system share and the overhead apply to a shared-memory machine: 16 - 4 = 12 GB budget
    await expect(t(w, 'lf-budget')).toHaveText('12.0 GB');
    await t(w, 'lf-mem').fill('7');
    await expect(t(w, 'lf-verdict')).toContainText('Does not fit');
    await expect(t(w, 'lf-budget')).toHaveText('3.0 GB');
    await t(w, 'lf-mem').fill('11');
    await expect(t(w, 'lf-budget')).toHaveText('7.0 GB');
    await expect(t(w, 'lf-verdict')).toContainText('Fits');
    await t(w, 'lf-mem').fill('10');
    await expect(t(w, 'lf-budget')).toHaveText('6.0 GB');
    await expect(t(w, 'lf-verdict')).toContainText('Does not fit');
    await page.getByText('Assumptions you can change').click();
    await t(w, 'lf-reserve').fill('0');
    await expect(t(w, 'lf-budget')).toHaveText('10.0 GB');
    await expect(t(w, 'lf-verdict')).toContainText('Fits');
    await t(w, 'lf-over').fill('6');
    await expect(t(w, 'lf-total')).toHaveText('11.51 GB');
    await expect(t(w, 'lf-verdict')).toContainText('Does not fit');
    // empty or silly input never shows NaN
    await t(w, 'lf-bw').fill('');
    await t(w, 'lf-mem').fill('');
    const txt = (await w.textContent()) ?? '';
    expect(txt).not.toMatch(/NaN|Infinity/);
    // GPU machines show the system RAM fields, and they change the offload
    await t(w, 'lf-machine').selectOption('mygpu');
    await t(w, 'lf-model').selectOption('mistral-7b-v0.3');
    await t(w, 'lf-quant').selectOption('q8_0');
    await t(w, 'lf-over').fill('1');
    await t(w, 'lf-reserve').fill('4');
    await expect(t(w, 'lf-verdict')).toContainText('partial offload');
    await expect(t(w, 'lf-offload')).toContainText('25 of 32 layers');
    await expect(t(w, 'lf-tok')).toHaveText('16.5 tokens/s');
    await t(w, 'lf-rambw').fill('102');
    await expect(t(w, 'lf-tok')).toHaveText('24.0 tokens/s');
    await t(w, 'lf-ram').fill('4');
    await expect(t(w, 'lf-verdict')).toContainText('Does not fit');
  });

  test('colour: green and red only for fits and does not fit; every state also has a mark and words', async ({ page }) => {
    await page.goto(URL);
    const w = lf(page);
    await ready(w);
    const border = async () => (await t(w, 'lf-verdict').evaluate((el) => getComputedStyle(el).borderTopColor));
    const probe = await page.evaluate(() => {
      const d = document.createElement('div');
      document.body.appendChild(d);
      const out: Record<string, string> = {};
      for (const v of ['--c-good', '--c-bad', '--c-neutral']) { d.style.color = `var(${v})`; out[v] = getComputedStyle(d).color; }
      d.remove();
      return out;
    });
    expect(await border()).toBe(probe['--c-good']);
    await expect(t(w, 'lf-verdict')).toContainText('✓');
    await t(w, 'lf-model').selectOption('qwen2.5-72b');
    expect(await border()).toBe(probe['--c-neutral']);
    await expect(t(w, 'lf-verdict')).toContainText('◐');
    await t(w, 'lf-quant').selectOption('f16');
    expect(await border()).toBe(probe['--c-bad']);
    await expect(t(w, 'lf-verdict')).toContainText('✕');
  });

  test('keyboard: tab through the controls, arrow keys on the context slider, Space on the cache button', async ({ page }) => {
    await page.goto(URL);
    const w = lf(page);
    await ready(w);
    await t(w, 'lf-model').focus();
    await page.keyboard.press('Tab');
    await expect(t(w, 'lf-quant')).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(t(w, 'lf-machine')).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(t(w, 'lf-ctx-slider')).toBeFocused();
    await page.keyboard.press('ArrowRight');
    await expect(t(w, 'lf-ctx')).toHaveText('16,384 tokens');
    await page.keyboard.press('End');
    await expect(t(w, 'lf-ctx')).toHaveText('131,072 tokens');
    await page.keyboard.press('Home');
    await expect(t(w, 'lf-ctx')).toHaveText('1,024 tokens');
    await page.keyboard.press('Tab');
    await expect(t(w, 'lf-kv8')).toBeFocused();
    await page.keyboard.press('Space');
    await expect(t(w, 'lf-kv8')).toHaveAttribute('aria-pressed', 'true');
    await expect(t(w, 'lf-kv8')).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(t(w, 'lf-mem')).toBeFocused();
  });

  test('360 px, dark mode, no animation, and every update is within the phone budget at 4x slowdown', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.goto(URL);
    const w = lf(page);
    await ready(w);
    await page.getByText('Assumptions you can change').click();
    for (const [m, q, ctx, mach] of [['mistral-7b-v0.3', 'q4_k_m', 3, 'rtx4090'], ['qwen2.5-72b', 'q4_k_m', 3, 'rtx4090'], ['qwen2.5-72b', 'f16', 7, 'rtx4090'], ['smollm2-1.7b-instruct', 'q2_k', 7, 'cpu'], ['qwen2.5-14b', 'q8_0', 4, 'm4'], ['qwen2.5-32b', 'q5_k_m', 0, 'mygpu']] as [string, string, number, string][]) {
      await t(w, 'lf-model').selectOption(m);
      await t(w, 'lf-quant').selectOption(q);
      await t(w, 'lf-machine').selectOption(mach);
      await setRange(page, 'lf-ctx-slider', ctx);
      expect(await wide(page, 'lf-root'), `${m} ${q} ${mach}`).toEqual([]);
    }
    const anim = await page.evaluate(() => document.getAnimations().length);
    expect(anim).toBe(0);
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    const act = (fn: string, id: string, v?: string | number) => page.evaluate(async ([kind, tid, x]) => {
      const el = document.querySelector(`[data-testid="${tid}"]`) as HTMLElement;
      const t0 = performance.now();
      if (kind === 'click') el.click();
      else if (kind === 'select') { (el as HTMLSelectElement).value = String(x); el.dispatchEvent(new Event('change', { bubbles: true })); }
      else { (el as HTMLInputElement).value = String(x); el.dispatchEvent(new Event('input', { bubbles: true })); }
      await new Promise((r) => requestAnimationFrame(() => r(null)));
      return performance.now() - t0;
    }, [fn, id, v] as [string, string, string | number | undefined]);
    const ds = [
      await act('select', 'lf-model', 'mistral-7b-v0.3'),
      await act('select', 'lf-quant', 'q8_0'),
      await act('select', 'lf-machine', 'm4pro'),
      await act('range', 'lf-ctx-slider', 6),
      await act('click', 'lf-kv8'),
      await act('input', 'lf-bw', 500),
      await act('input', 'lf-over', 3),
    ];
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    console.log(`P10.F4 widget updates at 4x slowdown: ${ds.map((d) => d.toFixed(1)).join(', ')} ms (budget ${PHONE_MS})`);
    for (const d of ds) expect(d).toBeLessThan(PHONE_MS);
  });
});

test.describe('P10.F4 cell and page', () => {
  test('the cell prints the numbers of the lesson', async ({ page }) => {
    test.skip(!process.env.NETWORK_TESTS, 'Downloads Pyodide from a CDN; set NETWORK_TESTS=1 to run.');
    await page.goto(URL);
    const r = page.locator('.runner').first();
    await ready(r);
    await r.getByRole('button', { name: /Run/ }).click();
    for (const e of ['4.43 GB weights', '1.07 GB cache', '6.51 GB total', '51 GB/s 9.3', '120 GB/s 21.8', '1008 GB/s 183.0']) await expect(r.locator('.runner-out')).toContainText(e, { timeout: 90_000 });
  });

  test('no line of the cell is longer than 36 characters or prints 40 or more', async ({ page }) => {
    await page.goto(URL);
    const info = await page.evaluate(() => Array.from(document.querySelectorAll('textarea')).map((ta) => Math.max(...ta.value.split('\n').map((l) => l.length))));
    expect(info.length).toBe(1);
    for (const i of info) expect(i).toBeLessThanOrEqual(36);
    const src = readFileSync(LESSON, 'utf8');
    const cells = [...src.matchAll(/code=\{`\n([\s\S]*?)`\}/g)].map((m) => m[1]);
    expect(cells.length).toBe(1);
    for (const c of cells) for (const l of c.split('\n')) expect(l.replace(/^ {2}/, '').length).toBeLessThanOrEqual(36);
  });

  test('every static code line fits (38 outside tabs, 33 inside)', async ({ page }) => {
    await page.goto(URL);
    const tab = page.getByRole('tab', { name: 'Code' });
    await tab.scrollIntoViewIfNeeded();
    await tab.click();
    const lens = await page.evaluate(() => Array.from(document.querySelectorAll('pre code')).map((c) => Math.max(...(c.textContent ?? '').split('\n').map((l) => l.length))));
    expect(lens.length).toBeGreaterThan(4);
    for (const l of lens) expect(l).toBeLessThanOrEqual(38);
    const inTab = await page.evaluate(() => Array.from(document.querySelectorAll('[role="tabpanel"] pre code')).map((c) => Math.max(...(c.textContent ?? '').split('\n').map((l) => l.length))));
    expect(inTab.length).toBeGreaterThan(0);
    for (const l of inTab) expect(l).toBeLessThanOrEqual(33);
  });

  test('the commands of the guided setup are the ones of the plan, and nothing pipes a script into a shell', () => {
    const src = readFileSync(LESSON, 'utf8');
    const blocks = [...src.matchAll(/```sh\n([\s\S]*?)```/g)].map((m) => m[1]);
    expect(blocks).toEqual([
      'llama cli -hf \\\n  ggml-org/Qwen3.5-0.8B-GGUF:Q8_0\n',
      'ollama run smollm2:360m\n',
      'pip install mlx-lm\nmlx_lm.generate --prompt \\\n  "How tall is Mt Everest?"\n',
      'uv pip install vllm\nvllm serve Qwen/Qwen2.5-1.5B-Instruct\n',
      'llama cli -hf \\\n  ggml-org/Qwen3.5-0.8B-GGUF:Q8_0 \\\n  -c 4096\n',
    ]);
    for (const b of blocks) expect(b).not.toMatch(/\|\s*(sh|bash)|curl|irm/);
    expect(src).toContain('`brew install llama.cpp`');
    expect(src).toContain('`winget install llama.cpp`');
    expect(src).toContain('`ollama ps`');
    expect(src).toContain('/set parameter num_ctx 4096');
    expect(src).not.toMatch(/curl -|\| sh|\| bash/);
  });

  test('numbers, names and quotations in the text match the plan', async ({ page }) => {
    await page.goto(URL);
    const text = ((await page.locator('main').textContent()) ?? '').replace(/−/g, '-').replace(/\s+/g, ' ');
    for (const s of ['7.248', '14.50', '4.43', '1.07', '6.51', '5.51', '183', '1,008', '120', '51', '145.42', '77.26', '59.65', '51.84', '44.48', '36.32', '28.71', '386.4', '5.83', '8.63', '772.8',
      '196,608', '131,072', '57,344', '327,680', '1.61', '6.44', '0.47', '1.88', '2.68', '10.74', '3.4 times', '1.05', '0.78', '0.33', '0.62', '3.01', '1.57', '1.65', '1.12', '0.86', '76.8', '273', '546',
      '47.17', '0.590', '39 layers', '24.17', '0.023', '0.474', '0.497', '95%', '1.1 tokens', '50.6', '25.3', '41.5', '49.7', '30.6', '94.1', '74.2', '188.2', '15.8', '35.0', '42.1', '70.0', '40.3', '101.7', '203.4',
      '2.4 and 2.7', '5,242,880', '83,886,080', '40,960', '24.9', '43.9', '12%', '76%', '6.8 ms', '7.4 ms', '49.6', '31.3', '0.83', '726', '1.81', '3.09', '4,096', '262,144', '11434',
      '13.26', '11.75', '11.65', '16.5', '34.2', '62%', '97%', '9.04', '35,000', 'September 19, 2024', '100 million', 'Dettmers', 'Zettlemoyer', 'llama.cpp', 'Ollama', 'LM Studio', 'vLLM', 'MLX LM', 'transformers',
      'GGUF', 'safetensors', 'pickle', 'Apache-2.0', 'Open Source AI Definition', 'P10.F1', 'P10.F3', 'P10.C2', 'P10.C3', 'P10.C5', 'P10.G1']) {
      expect(text, s).toContain(s);
    }
    expect(text).not.toMatch(/\bI (checked|ran|measured|tried)\b|\bmy run\b|\bwe\b/i);
  });

  test('tables and code never make the lesson body scroll sideways at 360 px, and the page is within the height limit', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto(URL);
    const over = await page.evaluate(() => {
      const out: string[] = [];
      const vw = document.documentElement.clientWidth;
      for (const el of document.querySelectorAll<HTMLElement>('main table, main pre, main .runner')) {
        const r = el.getBoundingClientRect();
        if (r.right > vw + 0.5 || el.scrollWidth > el.clientWidth + 1) out.push(el.tagName + ' ' + el.className + ' ' + Math.round(r.right) + ' ' + el.scrollWidth + '/' + el.clientWidth);
      }
      return out;
    });
    expect(over).toEqual([]);
    const h = await page.evaluate(() => document.documentElement.scrollHeight);
    console.log(`P10.F4 page height at 360 px: ${h} px`);
    expect(h).toBeLessThanOrEqual(28900);
  });

  test('quiz options: the correct option is neither the longest (ties count) nor the shortest, and no explanation uses a position word', () => {
    const src = readFileSync(LESSON, 'utf8');
    const quiz = src.slice(src.indexOf('<Quiz'), src.indexOf(']} />'));
    const blocks = quiz.split('options: [').slice(1);
    expect(blocks.length).toBe(3);
    for (const blk of blocks) {
      const opts = [...blk.split('],')[0].matchAll(/^\s+"(.*)",\s*$/gm)].map((m) => m[1].length);
      expect(opts.length).toBe(4);
      const c = opts[0];
      expect(c).toBeLessThan(Math.max(...opts));
      expect(c).toBeGreaterThan(Math.min(...opts));
      expect(opts.filter((x) => x === c).length).toBe(1);
    }
    expect(quiz).not.toMatch(/\b(first|second|third|fourth|last) option\b/i);
    expect(quiz).not.toMatch(/\b(both|all of the above)\b/i);
  });
});
