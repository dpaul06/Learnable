import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { PHONE_MS } from './phone-budget';
import { allCfgs, cfgKey, lenientLetter, pick, shown, strictLetter, wilson, type Cfg, type Item } from '../src/widgets/llm/benchEvalFns';

const URL = '/llm/evaluation-safety-and-interpretability/evaluating-llms/';
const LESSON = 'src/content/lessons/llm/evaluation-safety-and-interpretability/evaluating-llms/index.mdx';
const DATA = JSON.parse(readFileSync('src/widgets/llm/benchEvalData.json', 'utf8'));
const STATS = JSON.parse(readFileSync('scripts/p10-g1/results_stats.json', 'utf8'));
const ITEMS = DATA.items as Item[];
const N = ITEMS.length;
type Model = { id: string; label: string; cl: Record<string, number[][]>; mc: Record<string, number[][]>; gen: Record<string, string[]> };
const MODELS = DATA.models as Model[];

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
const ba = (page: Page) => page.locator('[data-testid="ba-root"]');
const f1 = (x: number) => (x * 100).toFixed(1);
const model = (id: string) => MODELS.find((m) => m.id === id)!;

function correctCount(m: Model, c: Cfg): { k: number; flags: boolean[]; none: number } {
  const flags: boolean[] = [];
  let none = 0;
  for (let i = 0; i < N; i++) {
    const sh = shown(ITEMS[i], c.rev);
    const row = c.fmt === 'cloze' ? m.cl[String(c.shots)][i] : c.rule === 'strict' || c.rule === 'lenient' ? m.gen[String(c.shots)][i] : m.mc[`${c.shots}${c.rev ? 'r' : 'o'}`][i];
    const got = pick(row, sh.c, c);
    if (got < 0) none++;
    flags.push(got === sh.key);
  }
  return { k: flags.filter(Boolean).length, flags, none };
}
const cfg = (fmt: 'cloze' | 'letters', shots: 0 | 5, rule: Cfg['rule'], rev = false): Cfg => ({ fmt, shots, rule, rev });
const acc = (id: string, c: Cfg) => f1(correctCount(model(id), c).k / N);
const wide = (page: Page, rootId: string) => page.evaluate((rid) => {
  const r0 = document.querySelector(`[data-testid="${rid}"]`) as HTMLElement;
  const box = r0.getBoundingClientRect();
  const out: string[] = [];
  for (const el of r0.querySelectorAll<HTMLElement>('*')) {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && (r.right > box.right + 0.5 || r.left < box.left - 0.5)) out.push(String(el.className?.baseVal ?? el.className ?? el.tagName));
  }
  return out;
}, rootId);
const binom = (n: number, k: number) => { let r = 1; for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i; return r; };

test.describe('P10.G1 numbers of the lesson', () => {
  test('hook, reading rules, order and examples (SmolLM2-135M and its relatives)', () => {
    const b = 'smollm2-135m', ins = 'smollm2-135m-instruct', big = 'smollm2-360m-instruct';
    expect(N).toBe(200);
    expect(acc(b, cfg('cloze', 0, 'sum'))).toBe('65.0');
    expect(acc(b, cfg('cloze', 0, 'token'))).toBe('61.0');
    expect(acc(b, cfg('cloze', 0, 'char'))).toBe('57.5');
    expect(acc(b, cfg('letters', 0, 'logit'))).toBe('25.5');
    expect(correctCount(model(b), cfg('letters', 0, 'logit')).k).toBe(51);
    expect(acc(b, cfg('letters', 0, 'logit', true))).toBe('23.5');
    expect(acc(ins, cfg('letters', 0, 'logit'))).toBe('29.0');
    expect(acc(ins, cfg('letters', 0, 'logit', true))).toBe('19.0');
    expect(acc('gpt2', cfg('letters', 0, 'logit'))).toBe('29.5');
    expect(acc('gpt2', cfg('letters', 0, 'logit', true))).toBe('19.0');
    expect(acc(ins, cfg('cloze', 0, 'sum'))).toBe('47.5');
    expect(acc(ins, cfg('cloze', 5, 'sum'))).toBe('58.0');
    expect(acc(ins, cfg('letters', 0, 'strict'))).toBe('17.0');
    expect(acc(ins, cfg('letters', 5, 'strict'))).toBe('29.0');
    expect(model(ins).gen['0'].filter((g) => g === '').length).toBe(108);
    expect(model(ins).gen['5'].filter((g) => g.trim().startsWith('C')).length).toBe(198);
    expect(acc(big, cfg('letters', 0, 'logit'))).toBe('21.0');
    expect(acc(big, cfg('letters', 0, 'strict'))).toBe('2.5');
    expect(acc(big, cfg('letters', 0, 'lenient'))).toBe('4.5');
    expect(acc(big, cfg('cloze', 0, 'sum'))).toBe('55.5');
    expect(model(big).gen['0'].filter((g) => g === '').length).toBe(160);
    expect(acc('gpt2', cfg('cloze', 0, 'sum'))).toBe('43.0');
    expect(acc('gpt2', cfg('letters', 0, 'strict'))).toBe('4.0');
    expect(acc('gpt2', cfg('letters', 0, 'lenient'))).toBe('4.0');
    // loss section: the order by accuracy equals the order by bits per byte
    const order = ['smollm2-135m', 'smollm2-360m-instruct', 'smollm2-135m-instruct', 'gpt2'];
    const bpb = order.map((id) => STATS[id].bpb as number);
    expect([...bpb].sort((x, y) => x - y)).toEqual(bpb);
    expect(order.map((id) => acc(id, cfg('cloze', 0, 'sum')))).toEqual(['65.0', '55.5', '47.5', '43.0']);
    expect(order.map((id) => STATS[id].bpb.toFixed(3))).toEqual(['0.890', '0.968', '1.028', '1.146']);
    expect([STATS.gpt2.ppl_tok, STATS['smollm2-135m'].ppl_tok, STATS['smollm2-360m-instruct'].ppl_tok, STATS['smollm2-135m-instruct'].ppl_tok].map((x: number) => x.toFixed(1))).toEqual(['49.5', '21.5', '28.0', '34.5']);
    expect([STATS.gpt2.ntok, STATS['smollm2-135m'].ntok, STATS.gpt2.nbytes]).toEqual([6834, 6753, 33554]);
    // the lettered format is guessing level for all four models
    for (const id of order) { const a = Number(acc(id, cfg('letters', 0, 'logit'))); expect(a).toBeGreaterThanOrEqual(21); expect(a).toBeLessThanOrEqual(29.5); }
  });

  test('the always-A habit, the key shares and the letter shares', () => {
    const share = (rev: boolean) => ITEMS.filter((it) => shown(it, rev).key === 0).length / N;
    expect(f1(share(false))).toBe('29.5');
    expect(f1(share(true))).toBe('19.0');
    expect(STATS['smollm2-135m-instruct'].mcshare_0_orig[0]).toBe(0.995);
    expect(STATS['smollm2-135m-instruct'].mcletter_0_orig).toBe(0.455);
    expect(STATS['smollm2-360m-instruct'].mcletter_0_orig).toBe(0.105);
    expect(STATS['smollm2-135m'].mcshare_0_orig.map((x: number) => Math.round(x * 100))).toEqual([20, 2, 43, 35]);
  });

  test('spread over the 14 settings, intervals and the paired test', () => {
    const spread = (id: string) => allCfgs().map((c) => correctCount(model(id), c).k / N);
    expect(allCfgs().length).toBe(14);
    expect([Math.min(...spread('smollm2-135m')), Math.max(...spread('smollm2-135m'))].map(f1)).toEqual(['23.5', '68.5']);
    expect([Math.min(...spread('gpt2')), Math.max(...spread('gpt2'))].map(f1)).toEqual(['4.0', '43.0']);
    expect(acc('smollm2-135m', cfg('cloze', 5, 'token'))).toBe('68.5');
    const w = (k: number) => wilson(k, 200).map((x) => (x * 100).toFixed(1));
    expect(w(130)).toEqual(['58.2', '71.3']);
    expect(w(100)).toEqual(['43.1', '56.9']);
    expect(w(51)).toEqual(['20.0', '32.0']);
    expect(w(95)).toEqual(['40.7', '54.4']);
    expect(w(111)).toEqual(['48.6', '62.2']);
    const a = correctCount(model('smollm2-360m-instruct'), cfg('cloze', 0, 'sum')).flags;
    const b = correctCount(model('smollm2-135m-instruct'), cfg('cloze', 0, 'sum')).flags;
    const n10 = a.filter((x, i) => x && !b[i]).length, n01 = b.filter((x, i) => x && !a[i]).length;
    expect([n10, n01]).toEqual([33, 17]);
    let tail = 0;
    for (let i = 0; i <= 17; i++) tail += binom(50, i);
    expect(((2 * tail) / 2 ** 50).toFixed(3)).toBe('0.033');
    // the two reading rules of the 135M model: 3 points apart, not distinguishable
    const x = correctCount(model('smollm2-135m'), cfg('cloze', 0, 'token')).flags, y = correctCount(model('smollm2-135m'), cfg('cloze', 0, 'char')).flags;
    expect([x.filter((v, i) => v && !y[i]).length, y.filter((v, i) => v && !x[i]).length]).toEqual([32, 25]);
    let t2 = 0;
    for (let i = 0; i <= 25; i++) t2 += binom(57, i);
    expect(((2 * t2) / 2 ** 57).toFixed(2)).toBe('0.43');
  });

  test('item 81: the three rules, and the strict and lenient readers', () => {
    const it = ITEMS[80];
    expect(it.q).toBe('Great distances in space are measured in');
    expect(it.c).toEqual(['kilometers.', 'light years.', 'megameters.', 'astronomical units.']);
    expect(it.a).toBe(1);
    const row = model('smollm2-135m').cl['0'][80];
    expect([...row.slice(0, 4).map((v) => Math.round(v * 100) / 100), ...row.slice(4)]).toEqual([-7.74, -7.92, -14.42, -9.53, 2, 3, 4, 3]);
    expect(pick(row, it.c, cfg('cloze', 0, 'sum'))).toBe(0);
    expect(pick(row, it.c, cfg('cloze', 0, 'token'))).toBe(1);
    expect(pick(row, it.c, cfg('cloze', 0, 'char'))).toBe(3);
    expect(strictLetter(' C\n\nQuestion')).toBe(2);
    expect(strictLetter('[C]')).toBe(-1);
    expect(lenientLetter('[C]')).toBe(2);
    expect(strictLetter('The answer')).toBe(-1);
    expect(strictLetter('')).toBe(-1);
    expect(lenientLetter(' A student wants')).toBe(0);
    expect(lenientLetter('ABC')).toBe(-1);
  });

  test('pass@k, Elo and the exercises', () => {
    const pk = (n: number, c: number, k: number) => (n - c < k ? 1 : 1 - binom(n - c, k) / binom(n, k));
    expect([1, 3, 5].map((k) => pk(10, 3, k).toFixed(3))).toEqual(['0.300', '0.708', '0.917']);
    expect((1 - 0.7 ** 3).toFixed(3)).toBe('0.657');
    expect(pk(200, 20, 1).toFixed(3)).toBe('0.100');
    expect(pk(200, 20, 10).toFixed(3)).toBe('0.660');
    expect((1 - 0.9 ** 10).toFixed(3)).toBe('0.651');
    let u = 0, s = 0;
    for (let c = 0; c <= 10; c++) { const wgt = binom(10, c) * 0.3 ** c * 0.7 ** (10 - c); u += wgt * pk(10, c, 5); s += wgt * (1 - (1 - c / 10) ** 5); }
    expect([u.toFixed(4), s.toFixed(4), (1 - 0.7 ** 5).toFixed(4)]).toEqual(['0.8319', '0.7597', '0.8319']);
    const E = (d: number) => 1 / (1 + 10 ** (-d / 400));
    expect(E(100).toFixed(3)).toBe('0.640');
    expect(E(50).toFixed(3)).toBe('0.571');
    expect([1100 + 32 * (1 - E(100)), 1000 - 32 * (1 - E(100)), 1100 - 32 * E(100), 1000 + 32 * E(100)].map((x) => x.toFixed(1))).toEqual(['1111.5', '988.5', '1079.5', '1020.5']);
    expect((32 * (1 - E(100))).toFixed(1)).toBe('11.5');
    expect((32 * E(100)).toFixed(1)).toBe('20.5');
    expect((400 / Math.log(10)).toFixed(1)).toBe('173.7');
  });

  test('every number the lesson text claims about the widget is in the text', () => {
    const src = readFileSync(LESSON, 'utf8');
    for (const x of ['$65.0\\%$', '$25.5\\%$', '$61.0\\%$', '$57.5\\%$', '$23.5\\%$ to $68.5\\%$', '$4.0\\%$ to $43.0\\%$', '$p=0.033$', '$6.49\\%$', '$240{,}000$', '$0.8319$', '$0.7597$']) expect(src, x).toContain(x);
  });
});

test.describe('P10.G1 widget', () => {
  test('default state, readout and score', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(URL);
    const w = ba(page);
    await ready(w);
    await expect(t(w, 'ba-item')).toHaveValue('81');
    await expect(t(w, 'ba-question')).toHaveText('Great distances in space are measured in');
    await expect(t(w, 'ba-acc')).toContainText('25.5%');
    await expect(t(w, 'ba-acc')).toContainText('51 of 200');
    await expect(t(w, 'ba-ci')).toContainText('20.0% to 32.0%');
    await expect(t(w, 'ba-prompt')).toContainText('A. kilometers.⏎');
    await expect(t(w, 'ba-readout')).toContainText('Read as C; the key is B. Counted wrong.');
    await expect(t(w, 'ba-range')).toContainText('23.5% to 68.5% over 14 settings');
    expect(errors).toEqual([]);
  });

  test('every model and setting shows the score computed from the stored data', async ({ page }) => {
    await page.goto(URL);
    const w = ba(page);
    await ready(w);
    const press = async (id: string) => { await t(w, id).scrollIntoViewIfNeeded(); await t(w, id).click(); };
    const cases: [string, 'cloze' | 'letters', 0 | 5, Cfg['rule'], boolean][] = [
      ['smollm2-135m', 'cloze', 0, 'sum', false], ['smollm2-135m', 'cloze', 0, 'token', false], ['smollm2-135m', 'cloze', 0, 'char', false],
      ['smollm2-135m', 'cloze', 5, 'token', false], ['smollm2-135m-instruct', 'letters', 0, 'logit', true], ['smollm2-135m-instruct', 'letters', 0, 'strict', false],
      ['smollm2-360m-instruct', 'letters', 0, 'lenient', false], ['smollm2-360m-instruct', 'letters', 5, 'logit', true], ['gpt2', 'cloze', 5, 'sum', false], ['gpt2', 'letters', 0, 'strict', false],
    ];
    for (const [id, fmt, shots, rule, rev] of cases) {
      await press(`ba-model-${id}`);
      await press(`ba-fmt-${fmt}`);
      await press(`ba-shots-${shots}`);
      await press(`ba-rule-${rule}`);
      if (fmt === 'letters' && rule === 'logit') await press(rev ? 'ba-order-rev' : 'ba-order-orig');
      const c = cfg(fmt, shots, rule, rev);
      const cc = correctCount(model(id), c);
      await expect(t(w, 'ba-acc')).toContainText(`${f1(cc.k / N)}%`);
      await expect(t(w, 'ba-acc')).toContainText(`${cc.k} of 200`);
      await expect(w).toHaveAttribute('data-key', cfgKey(c));
      const [lo, hi] = wilson(cc.k, N);
      await expect(t(w, 'ba-ci')).toContainText(`${(lo * 100).toFixed(1)}% to ${(hi * 100).toFixed(1)}%`);
    }
  });

  test('prompt text, solved examples, and the generated-answer card', async ({ page }) => {
    await page.goto(URL);
    const w = ba(page);
    await ready(w);
    await t(w, 'ba-shots-5').click();
    await w.locator('summary').first().click();
    await expect(t(w, 'ba-shots-text')).toContainText('Answer: B⏎\n⏎\nQuestion:');
    expect((await t(w, 'ba-shots-text').textContent())!.match(/Answer: [A-D]/g)!.length).toBe(5);
    await t(w, 'ba-fmt-cloze').click();
    await expect(t(w, 'ba-prompt')).toHaveText('Question: Great distances in space are measured in⏎\nAnswer:');
    await expect(t(w, 'ba-table')).toContainText('Chars');
    await expect(t(w, 'ba-readout')).toContainText('Read as');
    await t(w, 'ba-fmt-letters').click();
    await t(w, 'ba-shots-0').click();
    await t(w, 'ba-model-smollm2-135m-instruct').click();
    await t(w, 'ba-rule-strict').click();
    await expect(t(w, 'ba-order-rev')).toBeDisabled();
    await expect(t(w, 'ba-gen')).toBeVisible();
    await t(w, 'ba-item').fill('1');
    await t(w, 'ba-item').dispatchEvent('change');
    await expect(t(w, 'ba-item')).toHaveValue('1');
    await expect(t(w, 'ba-question')).toHaveText(ITEMS[0].q);
    await expect(t(w, 'ba-readout')).toContainText('Read as');
  });

  test('reversed order shows the options reversed, with the key moved', async ({ page }) => {
    await page.goto(URL);
    const w = ba(page);
    await ready(w);
    await t(w, 'ba-order-rev').click();
    await expect(t(w, 'ba-prompt')).toContainText('A. astronomical units.');
    await expect(t(w, 'ba-prompt')).toContainText('D. kilometers.');
    await expect(t(w, 'ba-readout')).toContainText('the key is C');
    await expect(t(w, 'ba-order-rev')).toHaveAttribute('aria-pressed', 'true');
  });

  test('keyboard: buttons are reachable, space presses, and previous and next wrap', async ({ page }) => {
    await page.goto(URL);
    const w = ba(page);
    await ready(w);
    await t(w, 'ba-model-smollm2-135m').focus();
    await page.keyboard.press('Tab');
    await expect(t(w, 'ba-model-smollm2-135m-instruct')).toBeFocused();
    await page.keyboard.press('Space');
    await expect(t(w, 'ba-model-smollm2-135m-instruct')).toHaveAttribute('aria-pressed', 'true');
    await expect(t(w, 'ba-model-smollm2-135m-instruct')).toBeFocused();
    await t(w, 'ba-prev').focus();
    await page.keyboard.press('Enter');
    await expect(t(w, 'ba-item')).toHaveValue('80');
    await expect(t(w, 'ba-prev')).toBeFocused();
    await t(w, 'ba-item').fill('200');
    await t(w, 'ba-item').dispatchEvent('change');
    await t(w, 'ba-next').click();
    await expect(t(w, 'ba-item')).toHaveValue('1');
  });

  test('360 px, dark mode, no animation, every update within the phone budget at 4x slowdown', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.goto(URL);
    const w = ba(page);
    await ready(w);
    for (const [id, fmt, shots, rule] of [['smollm2-360m-instruct', 'cloze', 5, 'char'], ['gpt2', 'letters', 5, 'lenient'], ['smollm2-135m-instruct', 'letters', 0, 'logit']] as const) {
      await t(w, `ba-model-${id}`).click();
      await t(w, `ba-fmt-${fmt}`).click();
      await t(w, `ba-shots-${shots}`).click();
      await t(w, `ba-rule-${rule}`).click();
      expect(await wide(page, 'ba-root'), `${id} ${fmt} ${shots} ${rule}`).toEqual([]);
    }
    const anim = await page.evaluate(() => document.getAnimations().length);
    expect(anim).toBe(0);
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    const act = (id: string) => page.evaluate(async (tid) => {
      const el = document.querySelector(`[data-testid="${tid}"]`) as HTMLElement;
      const t0 = performance.now();
      el.click();
      await new Promise((r) => requestAnimationFrame(() => r(null)));
      return performance.now() - t0;
    }, id);
    const ds = [await act('ba-model-smollm2-135m'), await act('ba-fmt-cloze'), await act('ba-shots-5'), await act('ba-rule-token'), await act('ba-fmt-letters'), await act('ba-rule-strict'), await act('ba-next'), await act('ba-prev')];
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    console.log(`P10.G1 widget updates at 4x slowdown: ${ds.map((d) => d.toFixed(1)).join(', ')} ms (budget ${PHONE_MS})`);
    for (const d of ds) expect(d).toBeLessThan(PHONE_MS);
  });
});

test.describe('P10.G1 cells and page', () => {
  test('the four cells print the numbers of the lesson', async ({ page }) => {
    test.skip(!process.env.NETWORK_TESTS, 'Downloads Pyodide from a CDN; set NETWORK_TESTS=1 to run.');
    test.setTimeout(240_000);
    await page.goto(URL);
    const cells = page.locator('.runner');
    expect(await cells.count()).toBe(3);
    const expected: string[][] = [
      ['1 0.3 0.3', '3 0.708 0.657', '5 0.917 0.832'],
      ['n-gram size 2', 'copied    14/14', 'reworded  4/9', 'unrelated 0/6', 'n-gram size 5', 'copied    11/11', 'reworded  0/6', 'unrelated 0/3', 'n-gram size 8', 'copied    8/8', 'reworded  0/3', 'unrelated 0/0'],
      ['true   [1091. 1022.  970.  917.]', 'BT     [1090. 1008.  968.  934.]', 'Elo    [1054.  969. 1000.  978.]', 'Elo 0 [1129. 1063.  915.  893.]', 'Elo 1 [1129. 1061.  883.  926.]', 'A 1052.0 1139.0', 'B 966.0 1044.0', 'C 928.0 1014.0', 'D 887.0 983.0'],
    ];
    for (let i = 0; i < 3; i++) {
      const r = cells.nth(i);
      await ready(r);
      await r.getByRole('button', { name: /Run/ }).click();
      for (const e of expected[i]) await expect(r.locator('.runner-out')).toContainText(e, { timeout: 120_000 });
    }
  });

  test('no line of a cell is longer than 36 characters or prints 40 or more; static code fits', async ({ page }) => {
    await page.goto(URL);
    const info = await page.evaluate(() => Array.from(document.querySelectorAll('textarea')).map((ta) => Math.max(...ta.value.split('\n').map((l) => l.length))));
    expect(info.length).toBe(3);
    for (const i of info) expect(i).toBeLessThanOrEqual(36);
    const src = readFileSync(LESSON, 'utf8');
    const cells = [...src.matchAll(/code=\{`\n([\s\S]*?)`\}/g)].map((m) => m[1]);
    expect(cells.length).toBe(3);
    for (const c of cells) for (const l of c.split('\n')) expect(l.replace(/^ {2}/, '').length).toBeLessThanOrEqual(36);
    await page.getByRole('tab', { name: 'Code' }).click();
    const inTab = await page.evaluate(() => Array.from(document.querySelectorAll('[role="tabpanel"] pre code')).map((c) => Math.max(...(c.textContent ?? '').split('\n').map((l) => l.length))));
    expect(inTab.length).toBeGreaterThan(0);
    for (const l of inTab) expect(l).toBeLessThanOrEqual(33);
  });

  test('the Code tab prints the numbers of the widget item', async ({ page }) => {
    await page.goto(URL);
    await page.getByRole('tab', { name: 'Code' }).click();
    const txt = await page.locator('[role="tabpanel"]').filter({ hasText: 'astronomical units.' }).first().textContent();
    for (const e of ['-7.74 2', '-7.92 3', '-14.42 4', '-9.53 3']) expect(txt).toContain(e);
  });
});
