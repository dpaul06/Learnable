import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { PHONE_MS } from './phone-budget';

const URL = '/llm/efficiency-and-deployment/inference-serving/';
const LESSON = 'src/content/lessons/llm/efficiency-and-deployment/inference-serving/index.mdx';
const TRACES = JSON.parse(readFileSync('src/widgets/llm/specTraces.json', 'utf8'));
const SD = JSON.parse(readFileSync('scripts/p10-f3/sd_results.json', 'utf8'));
const EX = JSON.parse(readFileSync('scripts/p10-f3/exact_results.json', 'utf8'));
const EXR = JSON.parse(readFileSync('scripts/p10-f3/exact_repeat.json', 'utf8'));
const SIM = JSON.parse(readFileSync('scripts/p10-f3/sim_results.json', 'utf8'));
const PD = JSON.parse(readFileSync('scripts/p10-f3/pd_results.json', 'utf8'));
const RF = JSON.parse(readFileSync('scripts/p10-f3/roofline_results.json', 'utf8'));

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
const ss = (page: Page) => page.locator('[data-testid="ss-root"]');
const bl = (page: Page) => page.locator('[data-testid="bl-root"]');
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
const f = (x: number, d: number) => x.toFixed(d);
const geo = (a: number, k: number) => (1 - a ** (k + 1)) / (1 - a);

test.describe('P10.F3 arithmetic and data', () => {
  test('roofline numbers of the lesson', () => {
    const BW = 2039e9, PEAK = 312e12, N = 7_241_732_096, KV = 131_072, W = 2 * N;
    expect(f(W / 1e9, 2)).toBe('14.48');
    expect(f((1e3 * W) / BW, 1)).toBe('7.1');
    expect(Math.round(BW / W)).toBe(141);
    expect(f((1e3 * 2 * N) / PEAK, 3)).toBe('0.046');
    expect(f((100 * 2 * N) / PEAK / (W / BW), 2)).toBe('0.65');
    expect(Math.round(PEAK / BW)).toBe(153);
    expect(f((2 * N * 1000) / 1e12, 1)).toBe('14.5');
    expect(f((1e3 * 2 * N * 1000) / PEAK, 1)).toBe('46.4');
    const step = (B: number, T: number) => Math.max((W + B * T * KV) / BW, (2 * N * B) / PEAK);
    const rows: [number, string, number, number][] = [[1, '7.2', 140, 140], [8, '7.6', 1050, 131], [32, '9.2', 3493, 109], [64, '11.2', 5705, 89], [256, '23.6', 10866, 42]];
    for (const [B, ms, all, each] of rows) {
      expect(f(1e3 * step(B, 1000), 1), `B=${B}`).toBe(ms);
      expect(Math.round(B / step(B, 1000))).toBe(all);
      expect(Math.round(1 / step(B, 1000))).toBe(each);
    }
    expect(Math.round(64 / step(64, 1000) / (1 / step(1, 1000)))).toBe(41);
    expect(f(256 * 1000 * KV / 1e9, 1)).toBe('33.6');
    expect(Math.round((100 * 1 / step(256, 1000)) / (1 / step(1, 1000)))).toBe(30);
    expect(Math.round(256 / step(256, 1000) / (1 / step(1, 1000)))).toBe(78);
    // memory budget
    const room = 80e9 - W;
    expect(f(room / 1e9, 1)).toBe('65.5');
    expect(Math.round(room / KV)).toBe(499852);
    expect(Math.round(room / (4096 * KV))).toBe(122);
    expect(f((32768 * KV) / 1e9, 2)).toBe('4.29');
    expect(Math.floor(room / (32768 * KV))).toBe(15);
    expect(f((4096 * KV) / 1e6, 0)).toBe('537');
    expect(f((1000 * KV) / 1e6, 0)).toBe('131');
    // SmolLM2-360M and 4-bit
    expect(2 * 32 * 5 * 64 * 2).toBe(40960);
    expect(Math.round((100 * 40960) / KV)).toBe(31);
    expect(f(RF.moe_total_GB, 1)).toBe('93.4');
    expect(f((1e3 * 7.241732096e9 * 4.125) / 8 / BW, 1)).toBe('1.8');
    expect(f((7.241732096e9 * 4.125) / 8 / 1e9, 1)).toBe('3.7');
    expect(f(PD.params * 2 / 1e9, 2)).toBe('0.72');
    expect(Math.round(W / (PD.params * 2))).toBe(20);
    // mixture of experts, uniform routing
    const shared = 1_605_636_096, pexp = 176_160_768;
    for (const [B, share, gb, ms] of [[1, '25', '25.8', '12.6'], [4, '68', '64.9', '31.8'], [16, '99', '92.5', '45.4']] as [number, string, string, string][]) {
      const s = 1 - (1 - 2 / 8) ** B;
      expect(f(100 * s, 0)).toBe(share);
      const by = 2 * (shared + 32 * 8 * s * pexp);
      expect(f(by / 1e9, 1)).toBe(gb);
      expect(f((1e3 * by) / BW, 1)).toBe(ms);
    }
    expect(Math.round(16 / (92.5e9 / BW))).toBe(353);
    // exercise 1
    const by = W + 16 * 2000 * KV;
    expect(f(by / 1e9, 2)).toBe('18.68');
    expect(f((1e3 * by) / BW, 2)).toBe('9.16');
    expect(f((1e3 * 16 * 2 * N) / PEAK, 2)).toBe('0.74');
    expect(Math.round(16 / (by / BW))).toBe(1747);
    expect(Math.round(1 / (by / BW))).toBe(109);
  });

  test('the stored CPU measurements quoted in the text', () => {
    const pre = PD.prefill, dec = PD.decode_batch;
    expect(['1', '8', '32', '128', '512'].map((n) => f(1e3 * pre[n].seconds, 1))).toEqual(['64.8', '135.7', '175.1', '334.2', '930.1']);
    expect(['1', '8', '32', '128', '512'].map((n) => f(pre[n].ms_per_token, 1))).toEqual(['64.8', '17.0', '5.5', '2.6', '1.8']);
    expect(['1', '4', '16', '32'].map((n) => f(1e3 * dec[n].seconds, 1))).toEqual(['75.1', '91.2', '162.4', '169.9']);
    expect(['1', '4', '16', '32'].map((n) => f(dec[n].tokens_per_second, 1))).toEqual(['13.3', '43.9', '98.5', '188.4']);
    expect(f(dec['32'].seconds / dec['1'].seconds, 1)).toBe('2.3');
    expect(Math.round(dec['32'].tokens_per_second / dec['1'].tokens_per_second)).toBe(14);
  });

  test('speculative decoding: the stored run, the formula and the tables', () => {
    expect(SD.models.target).toContain('360M');
    expect(SD.models.draft).toContain('135M');
    expect(SD.n_new).toBe(48);
    expect(Object.keys(SD.prompts).length).toBe(6);
    const ag = SD.alpha.greedy.argmax_agree, as = SD.alpha.sample.beta_mean;
    expect(f(ag, 3)).toBe('0.767');
    expect(f(as, 3)).toBe('0.689');
    expect(SD.alpha.greedy.n).toBe(288);
    expect(SD.alpha.sample.n).toBe(576);
    const ks = ['1', '2', '3', '4', '5', '6'];
    expect(ks.map((k) => f(SD.greedy[k].tokens_per_pass, 2))).toEqual(['1.75', '2.29', '2.71', '3.05', '3.26', '3.42']);
    expect(ks.map((k) => f(geo(ag, +k), 2))).toEqual(['1.77', '2.36', '2.81', '3.15', '3.42', '3.63']);
    expect(ks.map((k) => f(SD.sample[k].tokens_per_pass, 2))).toEqual(['1.70', '2.10', '2.30', '2.71', '2.88', '3.07']);
    expect(ks.map((k) => f(geo(as, +k), 2))).toEqual(['1.69', '2.16', '2.49', '2.72', '2.87', '2.98']);
    expect(ks.map((k) => SD.greedy[k].same)).toEqual([6, 6, 6, 6, 6, 6]);
    expect(f(1e3 * SD.plain_greedy_s_per_token, 1)).toBe('77.8');
    expect(f(1 / SD.plain_greedy_s_per_token, 1)).toBe('12.8');
    expect(ks.map((k) => f(SD.plain_greedy_s_per_token / SD.greedy[k].wall_per_token, 2))).toEqual(['1.12', '1.01', '0.96', '0.86', '0.81', '0.74']);
    expect(ks.map((k) => f(SD.plain_sample_s_per_token / SD.sample[k].wall_per_token, 2))).toEqual(['1.10', '0.90', '0.76', '0.72', '0.69', '0.62']);
    const c = SD.c_ratio;
    expect(f(c, 2)).toBe('0.52');
    expect(f(1e3 * SD.pass_time_s.draft['1'], 1)).toBe('40.5');
    expect(f(1e3 * SD.pass_time_s.target['1'], 1)).toBe('77.8');
    expect(f(SD.pass_time_s.target['1'] / SD.pass_time_s.draft['1'], 1)).toBe('1.9');
    expect(['1', '2', '4', '7'].map((n) => f(1e3 * SD.pass_time_s.target[n], 1))).toEqual(['77.8', '103.3', '101.7', '142.6']);
    expect(ks.map((k) => f(geo(ag, +k) / (1 + c * +k), 2))).toEqual(['1.16', '1.15', '1.10', '1.02', '0.95', '0.88']);
  });

  test('the formulas, the worked example and the exercises', () => {
    expect(geo(0.5, 3)).toBeCloseTo(1.875, 10);
    expect(geo(0.8, 5) / (1 + 0.05 * 5)).toBeCloseTo(2.953, 2);
    const S = (a: number, c: number, k: number) => geo(a, k) / (1 + c * k);
    const best = (a: number, c: number) => [...Array(30).keys()].map((i) => i + 1).reduce((b, k) => (S(a, c, k) > S(a, c, b) ? k : b), 1);
    expect(best(0.8, 0.05)).toBe(8);
    expect(f(S(0.8, 0.05, 8), 2)).toBe('3.09');
    expect(best(0.8, 0.5)).toBe(2);
    expect(f(S(0.8, 0.5, 2), 2)).toBe('1.22');
    expect(f(geo(0.6, 4), 2)).toBe('2.31');
    expect(f(S(0.6, 0.1, 4), 2)).toBe('1.65');
    expect(1 / (1 - 0.8)).toBeCloseTo(5, 10);
    // three-token example: P(y) = min(p,q) + max(0,p-q) = p
    const p = [0.5, 0.3, 0.2], q = [0.2, 0.5, 0.3];
    const beta = p.reduce((a, x, i) => a + Math.min(x, q[i]), 0);
    expect(beta).toBeCloseTo(0.7, 10);
    expect(p.map((x, i) => Math.min(x, q[i]) + Math.max(0, x - q[i]))).toEqual(p.map((x) => expect.closeTo(x, 10)));
    expect(0.2 * 1 + 0.3).toBeCloseTo(0.5, 10);
    expect(0.5 * 0.6).toBeCloseTo(0.3, 10);
    expect(0.3 * (2 / 3)).toBeCloseTo(0.2, 10);
    // exercise 3
    const lens = [37, 50, 16];
    const blocks = lens.map((n) => Math.ceil(n / 16));
    expect(blocks).toEqual([3, 4, 1]);
    const slots = blocks.reduce((a, b) => a + b) * 16;
    expect(slots).toBe(128);
    expect(slots - 103).toBe(25);
    expect(f((100 * 25) / 128, 1)).toBe('19.5');
    expect(f((100 * 103) / 128, 1)).toBe('80.5');
    expect(f((100 * 103) / 6144, 1)).toBe('1.7');
    // copy-on-write example
    const per = Math.ceil(400 / 16);
    expect(4 * per).toBe(100);
    expect(18 + 4 * (per - 18)).toBe(46);
    expect(Math.round((1 - 46 / 100) * 100)).toBe(54);
  });

  test('the exactness check and the simulations as quoted', () => {
    const A = EX.A;
    expect(['austen', 'melville', 'chat_france'].map((n) => f(A[n].tv_p_q, 3))).toEqual(['0.860', '0.365', '0.253']);
    expect(['austen', 'melville', 'chat_france'].map((n) => f(A[n].tv_spec_p, 4))).toEqual(['0.0039', '0.0082', '0.0046']);
    expect(['austen', 'melville', 'chat_france'].map((n) => f(A[n].tv_direct_p, 4))).toEqual(['0.0032', '0.0085', '0.0044']);
    expect(['austen', 'melville', 'chat_france'].map((n) => f(A[n].tv_draft_p, 3))).toEqual(['0.860', '0.366', '0.253']);
    expect(['austen', 'melville', 'chat_france'].map((n) => f(A[n].spec.pvalue, 2))).toEqual(['0.51', '0.54', '0.01']);
    expect(f(A.chat_france.spec.pvalue, 4)).toBe('0.0087');
    expect(A.austen.top[0][0]).toBe(' must');
    expect(f(A.austen.top[0][1], 3)).toBe('0.527');
    expect(f(A.austen.top[0][2], 3)).toBe('0.004');
    expect(f(EX.B.pvalue, 2)).toBe('0.72');
    expect(EX.B.dof + 1).toBe(4);
    let spec = 0, direct = 0, total = 0;
    for (const c of Object.values(EXR) as any[]) { spec += c.spec_below_005; direct += c.direct_below_005; total += c.spec_pvalues.length; }
    expect([spec, direct, total]).toEqual([1, 3, 30]);
    // simulations
    expect(SIM.n_requests).toBe(4000);
    expect([SIM.output.median, f(SIM.output.mean, 1), SIM.output.max]).toEqual([122, '176.2', 1000]);
    const b32 = SIM.batching['32'], b8 = SIM.batching['8'];
    expect([b32.static_iterations, b32.continuous_iterations]).toEqual([92181, 22503]);
    expect(f(b32.speedup, 2)).toBe('4.10');
    expect([f(100 * b32.static_slot_utilisation, 1), f(100 * b32.continuous_slot_utilisation, 1)]).toEqual(['23.9', '97.9']);
    expect(f(b32.mean_service_static, 0)).toBe('737');
    expect([b8.static_iterations, b8.continuous_iterations, f(b8.speedup, 2)]).toEqual([238835, 88228, '2.71']);
    const m = SIM.memory['65536'];
    expect(f(m.contiguous.mean_batch, 1)).toBe('31.8');
    expect(f(m.paged.mean_batch, 1)).toBe('161.3');
    expect(f(100 * m.contiguous.memory_holding_tokens, 1)).toBe('19.1');
    expect(f(100 * m.paged.memory_holding_tokens, 1)).toBe('98.0');
    expect(m.paged.preemptions).toBe(0);
    expect(f(m.ratio, 2)).toBe('3.73');
    expect(f(SIM.memory['32768'].ratio, 2)).toBe('4.19');
    expect(SIM.memory['32768'].paged.preemptions).toBe(1);
    expect(f(SIM.mean_total_len, 0)).toBe('396');
    expect(SIM.cow.blocks_copied).toBe(100);
    expect(SIM.cow.blocks_shared).toBe(46);
  });

  test('the traces: every pass obeys the rule that the widget shows', () => {
    expect(TRACES.draft).toContain('135M');
    expect(TRACES.target).toContain('360M');
    for (const mode of ['greedy', 'sample']) {
      for (const k of ['1', '2', '3', '4', '5', '6']) {
        const tr = TRACES.modes[mode][k];
        expect(tr.passes).toBe(tr.rounds.length);
        let tokens = 0;
        for (const r of tr.rounds) {
          const ds = r.d;
          expect(ds.length + r.rest.length).toBe(+k);
          const nOk = ds.filter((x: any) => x.ok).length;
          if (r.kind === 'bonus') { expect(nOk).toBe(+k); expect(r.rest.length).toBe(0); } else {
            expect(ds.length).toBe(nOk + 1); // the drafts end at the first rejection
            expect(ds[ds.length - 1].ok).toBe(false);
          }
          for (const x of ds) {
            if (mode === 'greedy') expect(x.ok).toBe(x.t === x.top);
            else {
              expect(x.r).toBeLessThanOrEqual(1);
              if (x.q > 0.05) expect(x.r).toBeCloseTo(Math.min(1, x.p / x.q), 2);
              if (x.r < 1) expect(x.ok).toBe(x.u < x.r);
              else expect(x.ok).toBe(true);
            }
          }
          tokens += nOk + 1;
        }
        expect(tokens).toBe(tr.tokens);
        expect(tr.tokens).toBeGreaterThanOrEqual(TRACES.n_new);
        expect(tr.tokens).toBeLessThanOrEqual(TRACES.n_new + +k);
      }
    }
    const g4 = TRACES.modes.greedy['4'];
    expect([g4.tokens, g4.passes]).toEqual([35, 8]);
    expect(f(g4.tokens / g4.passes, 2)).toBe('4.38');
    const s4 = TRACES.modes.sample['4'].rounds[1].d[2];
    expect([s4.t, s4.ok, s4.u, s4.r]).toEqual([' with', false, 0.4839, 0.4759]);
    expect(f(s4.p, 4)).toBe('0.0033');
    expect(f(s4.q, 4)).toBe('0.0069');
    const fam = TRACES.modes.sample['4'].rounds[2].d[2];
    expect([fam.t, fam.ok, fam.r]).toEqual([' famous', true, 1]);
    expect(fam.p).toBeGreaterThan(fam.q);
    // greedy text is the same for every k up to the shorter length
    const texts = [1, 2, 3, 4, 5, 6].map((k) => TRACES.modes.greedy[String(k)].text.slice(0, 100));
    expect(new Set(texts).size).toBe(1);
  });

  test('the schedule helpers give the numbers of the widget text', async ({ page }) => {
    // run the same rules in the page's module graph through the widget; here, only the arithmetic of the memory view
    const used = 13 + 7 + 21 + 4;
    expect(used).toBe(45);
    expect(4 * 32).toBe(128);
    expect(f((100 * used) / 128, 1)).toBe('35.2');
    expect([13, 7, 21, 4].map((n) => Math.ceil(n / 4)).reduce((a, b) => a + b) * 4).toBe(52);
    expect(f((100 * used) / 52, 1)).toBe('86.5');
    expect(f((100 * 49) / 96, 1)).toBe('51.0');
    expect(f((100 * 49) / 64, 1)).toBe('76.6');
    expect(SIM.small).toEqual({ O: [6, 2, 9, 3, 4, 8, 2, 5, 3, 7], B: 4, static: 24, continuous: 16, tokens: 49 });
    void page;
  });
});

test.describe('P10.F3 speculative-decoding stepper', () => {
  test('starts empty, then draft and check steps show the stored trace (greedy, k = 4)', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(URL);
    const w = ss(page);
    await ready(w);
    await expect(t(w, 'ss-mode-greedy')).toHaveAttribute('aria-pressed', 'true');
    await expect(t(w, 'ss-k')).toHaveText('4');
    await expect(t(w, 'ss-passes')).toHaveText('0');
    await expect(t(w, 'ss-tokens')).toHaveText('0');
    await expect(t(w, 'ss-ratio')).toHaveText('–');
    await expect(t(w, 'ss-count')).toHaveText('Step 0 of 16.');
    await expect(t(w, 'ss-text')).toContainText('(nothing yet)');
    await expect(t(w, 'ss-note')).toContainText('35 tokens in 8 passes, 4.38 per pass');
    await t(w, 'ss-next').click();
    await expect(t(w, 'ss-say')).toContainText('Pass 1. The draft model proposes 4 tokens');
    for (let i = 0; i < 4; i++) await expect(t(w, `ss-d-${i}`)).toHaveAttribute('data-ok', 'unchecked');
    await expect(t(w, 'ss-d-0')).toContainText('The');
    await expect(t(w, 'ss-d-0')).toContainText('draft prob. 0.824');
    await expect(t(w, 'ss-extra')).toHaveCount(0);
    await t(w, 'ss-next').click();
    await expect(t(w, 'ss-say')).toContainText('4 accepted. It adds one more token, so this pass writes 5.');
    for (let i = 0; i < 4; i++) await expect(t(w, `ss-d-${i}`)).toHaveAttribute('data-ok', 'yes');
    await expect(t(w, 'ss-d-0')).toContainText('target prob. 0.615');
    await expect(t(w, 'ss-d-0')).toContainText('✓');
    await expect(t(w, 'ss-extra')).toContainText('·is');
    await expect(t(w, 'ss-extra')).toContainText('extra token');
    await expect(t(w, 'ss-passes')).toHaveText('1');
    await expect(t(w, 'ss-tokens')).toHaveText('5');
    await expect(t(w, 'ss-ratio')).toHaveText('5.00');
    await expect(t(w, 'ss-text')).toContainText('The capital of France is');
    // pass 3 has a rejection and a token that is not used
    for (let i = 0; i < 4; i++) await t(w, 'ss-next').click();
    await expect(t(w, 'ss-d-2')).toHaveAttribute('data-ok', 'no');
    await expect(t(w, 'ss-d-2')).toContainText('✗');
    await expect(t(w, 'ss-d-2')).toContainText('target’s likeliest: ·historical');
    await expect(t(w, 'ss-rest-0')).toContainText('not used');
    await expect(t(w, 'ss-extra')).toContainText('correction');
    await expect(t(w, 'ss-extra')).toContainText('·historical');
    await expect(t(w, 'ss-passes')).toHaveText('3');
    await expect(t(w, 'ss-tokens')).toHaveText(String(5 + 5 + 3));
    expect(errors).toEqual([]);
  });

  test('Show all, Back, Restart and the totals at the end of every trace', async ({ page }) => {
    await page.goto(URL);
    const w = ss(page);
    await ready(w);
    for (const mode of ['greedy', 'sample'] as const) {
      await t(w, `ss-mode-${mode}`).click();
      for (const k of [1, 2, 3, 4, 5, 6]) {
        await setRange(page, 'ss-k-slider', k);
        await expect(t(w, 'ss-k')).toHaveText(String(k));
        await expect(t(w, 'ss-count')).toHaveText(`Step 0 of ${2 * TRACES.modes[mode][k].passes}.`);
        await t(w, 'ss-end').click();
        const tr = TRACES.modes[mode][String(k)];
        await expect(t(w, 'ss-passes')).toHaveText(String(tr.passes));
        await expect(t(w, 'ss-tokens')).toHaveText(String(tr.tokens));
        await expect(t(w, 'ss-ratio')).toHaveText(f(tr.tokens / tr.passes, 2));
        await expect(t(w, 'ss-text')).toContainText(tr.text.slice(0, 40).replace(/\n/g, ' '));
        await expect(t(w, 'ss-end')).toBeDisabled();
        await expect(t(w, 'ss-next')).toHaveText('Restart');
      }
    }
    await t(w, 'ss-next').click();
    await expect(t(w, 'ss-count')).toContainText('Step 0 of');
    await t(w, 'ss-next').click();
    await t(w, 'ss-next').click();
    await t(w, 'ss-back').click();
    await expect(t(w, 'ss-count')).toContainText('Step 1 of');
    await t(w, 'ss-back').click();
    await expect(t(w, 'ss-back')).toBeDisabled();
  });

  test('the sampling rule shows u against the smaller of 1 and target over draft, as stored', async ({ page }) => {
    await page.goto(URL);
    const w = ss(page);
    await ready(w);
    await t(w, 'ss-mode-sample').click();
    await setRange(page, 'ss-k-slider', 4);
    for (let i = 0; i < 4; i++) await t(w, 'ss-next').click(); // pass 2, check step
    const d = t(w, 'ss-d-2');
    await expect(d).toContainText('·with');
    await expect(d).toContainText('draft prob. 0.007');
    await expect(d).toContainText('target prob. 0.003');
    await expect(d).toContainText('rejected');
    await expect(d).toContainText('u = 0.484 ≥ 0.476');
    await expect(d).toHaveAttribute('data-ok', 'no');
    await expect(t(w, 'ss-rest-0')).toContainText('·its');
    await expect(t(w, 'ss-extra')).toContainText('·and');
    // a token whose target probability is above the draft's is accepted at once
    await expect(t(w, 'ss-d-0')).toContainText('u = 0.825 < 1.000');
    await expect(t(w, 'ss-d-0')).toHaveAttribute('data-ok', 'yes');
    // every checked token of every sampled trace shows a verdict that agrees with its u and r
    const bad = await page.evaluate(() => {
      const out: string[] = [];
      for (const li of document.querySelectorAll('[data-testid^="ss-d-"]')) {
        const txt = li.textContent ?? '';
        const m = txt.match(/u = ([\d.]+) ([<≥]) ([\d.]+)/);
        if (m) { const lt = +m[1] < +m[3]; if (lt !== (m[2] === '<')) out.push(txt); if (lt !== (li.getAttribute('data-ok') === 'yes')) out.push('colour ' + txt); }
      }
      return out;
    });
    expect(bad).toEqual([]);
  });

  test('keyboard: tab to the controls, Enter on Next, arrows on the k slider', async ({ page }) => {
    await page.goto(URL);
    const w = ss(page);
    await ready(w);
    await t(w, 'ss-mode-greedy').focus();
    await page.keyboard.press('Tab');
    await expect(t(w, 'ss-mode-sample')).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(t(w, 'ss-k-slider')).toBeFocused();
    await page.keyboard.press('Home');
    await expect(t(w, 'ss-k')).toHaveText('1');
    await page.keyboard.press('ArrowRight');
    await expect(t(w, 'ss-k')).toHaveText('2');
    await page.keyboard.press('End');
    await expect(t(w, 'ss-k')).toHaveText('6');
    await t(w, 'ss-next').focus();
    await page.keyboard.press('Enter');
    await expect(t(w, 'ss-count')).toHaveText(/Step 1 of/);
    await expect(t(w, 'ss-next')).toBeFocused();
    await page.keyboard.press('Space');
    await expect(t(w, 'ss-count')).toHaveText(/Step 2 of/);
    // changing k or the mode goes back to the start
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Shift+Tab');
    await expect(t(w, 'ss-k-slider')).toBeFocused();
    await page.keyboard.press('ArrowLeft');
    await expect(t(w, 'ss-count')).toHaveText(/Step 0 of/);
  });

  test('nothing is wider than the widget at 360 px (all k, both modes, last step) and updates take under the phone budget at 4x slowdown, in dark mode', async ({ page }) => {
    test.slow(); // about 200 clicks: 47 to 60 s on the CI runner
    await page.setViewportSize({ width: 360, height: 800 });
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.goto(URL);
    const w = ss(page);
    await ready(w);
    for (const mode of ['greedy', 'sample'] as const) {
      await t(w, `ss-mode-${mode}`).click();
      for (const k of [1, 3, 4, 6]) {
        await setRange(page, 'ss-k-slider', k);
        for (let i = 0; i < 2 * TRACES.modes[mode][k].passes; i += 3) {
          await t(w, 'ss-end').click();
          await t(w, 'ss-next').click(); // restart
          for (let j = 0; j <= i; j++) await t(w, 'ss-next').click();
          expect(await wide(page, 'ss-root'), `${mode} ${k} ${i}`).toEqual([]);
        }
      }
    }
    await setRange(page, 'ss-k-slider', 6);
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    const click = (id: string) => page.evaluate(async (tid) => {
      const t0 = performance.now();
      (document.querySelector(`[data-testid="${tid}"]`) as HTMLElement).click();
      await new Promise((r) => requestAnimationFrame(() => r(null)));
      return performance.now() - t0;
    }, id);
    const slide = (id: string, v: number) => page.evaluate(async ([tid, x]) => {
      const el = document.querySelector(`[data-testid="${tid}"]`) as HTMLInputElement;
      const t0 = performance.now();
      el.value = String(x);
      el.dispatchEvent(new Event('input', { bubbles: true }));
      await new Promise((r) => requestAnimationFrame(() => r(null)));
      return performance.now() - t0;
    }, [id, v] as [string, number]);
    const d1 = await click('ss-next');
    const d2 = await click('ss-next');
    const d3 = await click('ss-end');
    const d4 = await slide('ss-k-slider', 2);
    const d5 = await click('ss-mode-sample');
    const d6 = await click('ss-back');
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    console.log(`P10.F3 stepper: next ${d1.toFixed(1)} and ${d2.toFixed(1)} ms, show all ${d3.toFixed(1)} ms, k ${d4.toFixed(1)} ms, mode ${d5.toFixed(1)} ms, back ${d6.toFixed(1)} ms at 4x slowdown`);
    for (const d of [d1, d2, d3, d4, d5, d6]) expect(d).toBeLessThan(PHONE_MS);
  });
});

test.describe('P10.F3 batching widget', () => {
  test('static view: 24 iterations, 49 tokens, 51.0% used; request 1 waits for request 3', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(URL);
    const w = bl(page);
    await ready(w);
    await expect(t(w, 'bl-static')).toHaveAttribute('aria-pressed', 'true');
    await expect(t(w, 'bl-total')).toHaveText('24 iterations, 51.0% used');
    await expect(t(w, 'bl-t')).toHaveText('24 of 24');
    await setRange(page, 'bl-t-slider', 24);
    await expect(t(w, 'bl-t')).toHaveText('24 of 24');
    await expect(t(w, 'bl-done')).toHaveText('10 of 10');
    await expect(t(w, 'bl-used')).toHaveText('49 of 96');
    await expect(t(w, 'bl-note')).toContainText('request 1 needs 6 iterations but waits for request 3 (9)');
    // request 1 (index 0) is in slot 1 for 6 iterations; the batch is not returned before iteration 9
    await setRange(page, 'bl-t-slider', 8);
    await expect(t(w, 'bl-done')).toHaveText('0 of 10');
    await setRange(page, 'bl-t-slider', 9);
    await expect(t(w, 'bl-done')).toHaveText('4 of 10');
    // slot 1 shows request 1 for 6 iterations and is idle for 3 + 4 + 4 more (its batches end at 9, 8 and 7 iterations)
    await setRange(page, 'bl-t-slider', 24);
    await expect(w.locator('rect[data-req="0"]')).toHaveCount(6);
    await expect(w.locator('[data-testid^="bl-idle-0-"]')).toHaveCount(11);
    await expect(w.locator('[data-testid^="bl-idle-"]')).toHaveCount(96 - 49);
    expect(errors).toEqual([]);
  });

  test('continuous view: 16 iterations, 76.6% used, request 1 returns at iteration 6', async ({ page }) => {
    await page.goto(URL);
    const w = bl(page);
    await ready(w);
    await t(w, 'bl-continuous').click();
    await expect(t(w, 'bl-continuous')).toHaveAttribute('aria-pressed', 'true');
    await expect(t(w, 'bl-total')).toHaveText('16 iterations, 76.6% used');
    await setRange(page, 'bl-t-slider', 16);
    await expect(t(w, 'bl-used')).toHaveText('49 of 64');
    await expect(t(w, 'bl-done')).toHaveText('10 of 10');
    await expect(t(w, 'bl-note')).toContainText('The same 49 tokens take 16 iterations instead of 24');
    await setRange(page, 'bl-t-slider', 5);
    await expect(t(w, 'bl-done')).toHaveText('2 of 10');
    await setRange(page, 'bl-t-slider', 6);
    await expect(t(w, 'bl-done')).toHaveText('4 of 10');
    // the slider keeps its value when the view changes (clamped to the new run)
    await t(w, 'bl-static').click();
    await expect(t(w, 'bl-t')).toHaveText('6 of 24');
    await setRange(page, 'bl-t-slider', 24);
    await t(w, 'bl-continuous').click();
    await expect(t(w, 'bl-t')).toHaveText('16 of 16');
    // no slot is idle during the first 11 iterations
    for (let i = 0; i < 11; i++) for (let j = 0; j < 4; j++) await expect(t(w, `bl-cell-${j}-${i}`)).toHaveCount(1);
  });

  test('memory view: 45 tokens, 128 reserved slots (35.2%), 52 paged slots (86.5%)', async ({ page }) => {
    await page.goto(URL);
    const w = bl(page);
    await ready(w);
    await t(w, 'bl-memory').click();
    await expect(t(w, 'bl-mem-used')).toHaveText('45');
    await expect(t(w, 'bl-mem-cont')).toHaveText('128, 35.2%');
    await expect(t(w, 'bl-mem-paged')).toHaveText('52, 86.5%');
    await expect(t(w, 'bl-mem-svg')).toHaveAttribute('aria-label', /Reserving 32 tokens each allocates 128 slots for 45 tokens\. Blocks of 4 allocate 52 slots\./);
    await expect(w.locator('.bl-fill')).toHaveCount(2 * 45);
  });

  test('keyboard, 360 px, dark mode and the phone budget at 4x slowdown', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.goto(URL);
    const w = bl(page);
    await ready(w);
    await t(w, 'bl-static').focus();
    await page.keyboard.press('Tab');
    await expect(t(w, 'bl-continuous')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(t(w, 'bl-continuous')).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    await expect(t(w, 'bl-t-slider')).toBeFocused();
    await page.keyboard.press('End');
    await expect(t(w, 'bl-t')).toHaveText('16 of 16');
    await page.keyboard.press('Home');
    await expect(t(w, 'bl-t')).toHaveText('1 of 16');
    for (const v of ['static', 'continuous', 'memory'] as const) {
      await t(w, `bl-${v}`).click();
      expect(await wide(page, 'bl-root'), v).toEqual([]);
    }
    await t(w, 'bl-static').click();
    await setRange(page, 'bl-t-slider', 24);
    expect(await wide(page, 'bl-root')).toEqual([]);
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    const click = (id: string) => page.evaluate(async (tid) => {
      const t0 = performance.now();
      (document.querySelector(`[data-testid="${tid}"]`) as HTMLElement).click();
      await new Promise((r) => requestAnimationFrame(() => r(null)));
      return performance.now() - t0;
    }, id);
    const slide = (id: string, v: number) => page.evaluate(async ([tid, x]) => {
      const el = document.querySelector(`[data-testid="${tid}"]`) as HTMLInputElement;
      const t0 = performance.now();
      el.value = String(x);
      el.dispatchEvent(new Event('input', { bubbles: true }));
      await new Promise((r) => requestAnimationFrame(() => r(null)));
      return performance.now() - t0;
    }, [id, v] as [string, number]);
    const d1 = await click('bl-continuous');
    const d2 = await slide('bl-t-slider', 7);
    const d3 = await slide('bl-t-slider', 16);
    const d4 = await click('bl-memory');
    const d5 = await click('bl-static');
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    console.log(`P10.F3 batching: view ${d1.toFixed(1)}, slider ${d2.toFixed(1)} and ${d3.toFixed(1)}, memory ${d4.toFixed(1)}, static ${d5.toFixed(1)} ms at 4x slowdown`);
    for (const d of [d1, d2, d3, d4, d5]) expect(d).toBeLessThan(PHONE_MS);
  });
});

test.describe('P10.F3 cells and page', () => {
  test('both cells print the numbers of the lesson', async ({ page }) => {
    test.skip(!process.env.NETWORK_TESTS, 'Downloads Pyodide from a CDN; set NETWORK_TESTS=1 to run.');
    await page.goto(URL);
    const runners = page.locator('.runner');
    for (const [k, exp] of [
      [0, ['accept 0.702', 'draft  [0.201 0.5   0.299]', 'output [0.499 0.301 0.199]', 'target [0.5 0.3 0.2]']],
      [1, ['1 1.8 1.71', '2 2.44 2.22', '5 3.69 2.95', '8 4.33 3.09']],
    ] as [number, string[]][]) {
      const r = runners.nth(k);
      await ready(r);
      await r.getByRole('button', { name: /Run/ }).click();
      for (const e of exp) await expect(r.locator('.runner-out')).toContainText(e, { timeout: 90_000 });
    }
  });

  test('no code line in a runnable cell is longer than 36 characters, and the second cell keeps its indentation', async ({ page }) => {
    await page.goto(URL);
    const info = await page.evaluate(() => {
      const out: { max: number; indented: boolean }[] = [];
      for (const ta of document.querySelectorAll('textarea')) {
        const lines = ta.value.split('\n');
        out.push({ max: Math.max(...lines.map((l) => l.length)), indented: lines.some((l) => /^ {2}\S/.test(l)) });
      }
      return out;
    });
    expect(info.length).toBe(2);
    for (const i of info) expect(i.max).toBeLessThanOrEqual(36);
    expect(info[1].indented).toBe(true);
  });

  test('source lines of the cells are at most 38 characters (36 after the strip of two spaces)', () => {
    const src = readFileSync(LESSON, 'utf8');
    const cells = [...src.matchAll(/code=\{`\n([\s\S]*?)`\}/g)].map((m) => m[1]);
    expect(cells.length).toBe(2);
    for (const c of cells) for (const l of c.split('\n')) expect(l.replace(/^ {2}/, '').length).toBeLessThanOrEqual(36);
  });

  test('every static code line fits (38 outside tabs, 33 inside)', async ({ page }) => {
    await page.goto(URL);
    const tab = page.getByRole('tab', { name: 'Code' });
    await tab.scrollIntoViewIfNeeded();
    await tab.click();
    const lens = await page.evaluate(() => Array.from(document.querySelectorAll('pre code')).map((c) => Math.max(...(c.textContent ?? '').split('\n').map((l) => l.length))));
    for (const l of lens) expect(l).toBeLessThanOrEqual(38);
    const inTab = await page.evaluate(() => Array.from(document.querySelectorAll('[role="tabpanel"] pre code')).map((c) => Math.max(...(c.textContent ?? '').split('\n').map((l) => l.length))));
    expect(inTab.length).toBeGreaterThan(0);
    for (const l of inTab) expect(l).toBeLessThanOrEqual(33);
  });

  test('numbers, names and quotations in the text match the plan', async ({ page }) => {
    await page.goto(URL);
    const text = ((await page.locator('main').textContent()) ?? '').replace(/−/g, '-').replace(/\s+/g, ' ');
    for (const s of ['14.48', '7.1', '0.046', '5,705', '89', '46.4', '153', '131,072', '33.6', '499,852', '122', '4.29', '36.9', '20.4%', '38.2%', '96.3%', '20–26%', '6.1%', '9.8%', '37.6%', '55.2%',
      '92,181', '22,503', '4.10', '23.9%', '97.9%', '737', '31.8', '161.3', '19.1%', '98.0%', '3.73', '51.0%', '76.6%', '40,960', '25.8', '64.9', '92.5', '353', '93.4',
      '2.6', '0.527', '0.860', '0.0039', '0.0032', '0.51', '0.54', '0.009', '0.72', '0.767', '0.689', '1.75', '3.42', '1.70', '3.07', '77.8', '40.5', '0.52', '1.12', '0.74', '0.62', '1.22', '3.09', '1.875',
      '2.31', '1.65', '1,747', '18.68', '9.16', '128', '19.5%', '1.7%', '4.38', '0.476', '0.484', '2.2', '2.8', '2.7', '3.5', '1.8',
      'Orca', 'Kwon', 'Leviathan', 'Chen', 'Zhong', 'Agrawal', 'Zheng', 'Medusa', 'EAGLE', 'Lookahead', 'vLLM', 'SGLang', 'PagedAttention', 'Sarathi-Serve', 'DistServe',
      'P10.A5', 'P10.B3', 'P10.B6', 'P10.B8', 'P10.C2', 'P10.C3', 'P10.C5', 'P10.C6', 'P10.C7', 'P10.C8', 'P10.D5', 'P10.F1', 'P10.F2', 'P10.F4', 'P10.G1']) {
      expect(text, s).toContain(s);
    }
    expect(text).not.toMatch(/\bI (checked|ran|measured|tried)\b|\bmy run\b/i);
    expect(text).not.toMatch(/adapter|LoRA/);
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
    console.log(`P10.F3 page height at 360 px: ${h} px`);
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
