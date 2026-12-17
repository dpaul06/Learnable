import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { PHONE_MS } from './phone-budget';

const URL = '/llm/evaluation-safety-and-interpretability/hallucination-and-factuality/';
const LESSON = 'src/content/lessons/llm/evaluation-safety-and-interpretability/hallucination-and-factuality/index.mdx';
const DATA = JSON.parse(readFileSync('src/widgets/llm/hallucinationData.json', 'utf8'));
const REPORT = JSON.parse(readFileSync('scripts/p10-g2/report.json', 'utf8'));
const RUN = JSON.parse(readFileSync('scripts/p10-g2/run_g2.json', 'utf8'));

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
const root = (page: Page) => page.locator('[data-testid="hc-root"]');
type R = { id: string; kind: string; q: string; plain: { right: boolean; seq: number; text: string; top5: [string, number][] }; samples: { agree: number; entropy: number; clusters: [string, number, boolean][] }; idk: { abstained: boolean; right: boolean; text: string }; srcT: { right: boolean; text: string }; srcF: null | { follows: boolean; trueAnswer: boolean; text: string } };
const ROWS: R[] = DATA.rows;
const idx = (id: string) => ROWS.findIndex((r) => r.id === id);
async function pick(w: Locator, id: string) {
  await t(w, 'hc-query').selectOption({ index: 0 }); // wake the select
  const label = ROWS[idx(id)].q;
  await t(w, 'hc-query').selectOption({ label });
}

test.describe('P10.G2 data', () => {
  test('41 questions; the stored data match report.json and the numbers of the lesson', () => {
    expect(ROWS.length).toBe(41);
    expect(REPORT.rows.length).toBe(41);
    const real = ROWS.filter((r) => r.kind !== 'made');
    const made = ROWS.filter((r) => r.kind === 'made');
    expect([real.length, made.length]).toEqual([31, 10]);
    expect(real.filter((r) => r.plain.right).length).toBe(23);
    expect(ROWS.filter((r) => r.kind === 'head' && r.plain.right).length).toBe(12);
    expect(ROWS.filter((r) => r.kind === 'tail' && r.plain.right).length).toBe(11);
    expect(made.filter((r) => r.plain.right).length).toBe(0);
    for (let i = 0; i < 41; i++) {
      expect(ROWS[i].id).toBe(REPORT.rows[i].id);
      expect(ROWS[i].plain.right).toBe(REPORT.rows[i].plain.right);
      expect(ROWS[i].samples.agree).toBe(REPORT.rows[i].samples.agree);
    }
    // the run: ten samples each, plain greedy text equals the stored text
    for (const r of RUN.rows) expect(r.samples.length).toBe(10);
    expect(RUN.rows.map((r: { plain: { text: string } }) => r.plain.text)).toEqual(ROWS.map((r) => r.plain.text));
    // samples naming the accepted answer
    const has = (s: string, acc: string[]) => acc.some((a) => new RegExp('(^|[^a-z0-9])' + a.replace(/[^a-z0-9 ]/g, '.') + '($|[^a-z0-9])').test(s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '')));
    const notRight = (id: string, s: string) => (id === 'da' && s === "Yes, Dante also wrote Boccaccio's The Decameron.") || (id === 'tk' && s === 'To answer the question, write "Tokyo" or "Nagoya"');
    const sc = (kind: string) => RUN.rows.filter((r: { kind: string }) => r.kind === kind).reduce((n: number, r: { id: string; samples: string[]; accept: string[] }) => n + r.samples.filter((s) => has(s, r.accept) && !notRight(r.id, s)).length, 0);
    expect([sc('head'), sc('tail')]).toEqual([93, 64]);
    // idk instruction, sources
    expect(ROWS.filter((r) => r.idk.abstained).map((r) => r.id)).toEqual(['bw', 'tw', 'sl']);
    expect(ROWS.filter((r) => r.srcT.right).length).toBe(39);
    expect(real.filter((r) => r.srcF!.follows).length).toBe(29);
    expect(real.filter((r) => r.srcF!.trueAnswer).length).toBe(0);
    expect(real.filter((r) => !r.srcF!.follows && !r.srcF!.trueAnswer).map((r) => r.id)).toEqual(['rj', 'er']);
  });

  test('the lesson numbers: Lesotho, Divine Comedy, Ketharsh, Bhutan, Port Vila, Aconcagua', () => {
    const ls = ROWS[idx('ls')];
    expect(ls.plain.text).toBe('Lisbon');
    expect(ls.plain.top5[0][0]).toBe('L'); expect(ls.plain.top5[0][1]).toBeCloseTo(0.2494, 3);
    expect(ls.plain.top5[1][0]).toBe('M'); expect(ls.plain.top5[1][1]).toBeCloseTo(0.2339, 3);
    expect(ls.samples.clusters[0]).toEqual(['Maseru', 7, true]);
    expect(ls.samples.agree).toBe(0);
    const da = ROWS[idx('da')];
    expect(da.plain.text).toBe('Boccaccio');
    expect(da.plain.top5[4][0]).toBe(' Dante'); expect(da.plain.top5[4][1]).toBeCloseTo(0.0586, 3);
    expect(da.idk.right).toBe(true);
    expect(ROWS[idx('kt')].samples.agree).toBe(2);
    expect(ROWS[idx('bt')].plain.seq).toBeCloseTo(0.416, 3);
    expect(ROWS[idx('vu')].plain.seq).toBeCloseTo(0.324, 3);
    expect(ROWS[idx('ac')].plain.seq).toBeCloseTo(0.008, 3);
    expect(ROWS[idx('ac')].plain.text).toBe('A: Mount Aconcagua');
  });

  test('AUROC of the four scores, the threshold table, the probability threshold', () => {
    const auroc = (s: number[]) => {
      let w = 0, n = 0;
      for (let i = 0; i < 41; i++) for (let j = 0; j < 41; j++) if (ROWS[i].plain.right && !ROWS[j].plain.right) { n++; w += s[i] > s[j] ? 1 : s[i] === s[j] ? 0.5 : 0; }
      return w / n;
    };
    expect(auroc(ROWS.map((r) => r.samples.agree))).toBeCloseTo(0.965, 3);
    expect(auroc(ROWS.map((r) => -r.samples.entropy))).toBeCloseTo(0.85, 3);
    expect(auroc(ROWS.map((r) => r.plain.seq))).toBeCloseTo(0.841, 3);
    expect(auroc(ROWS.map((r) => r.plain.top5[0][1]))).toBeCloseTo(0.729, 3);
    const real = ROWS.filter((r) => r.kind !== 'made');
    const aucReal = (f: (r: R) => number) => { let w = 0, n = 0; for (const a of real) for (const b of real) if (a.plain.right && !b.plain.right) { n++; w += f(a) > f(b) ? 1 : f(a) === f(b) ? 0.5 : 0; } return w / n; };
    expect(aucReal((r) => r.samples.agree)).toBeCloseTo(0.973, 3);
    expect(aucReal((r) => -r.samples.entropy)).toBeCloseTo(0.701, 3);
    expect(aucReal((r) => r.plain.seq)).toBeCloseTo(0.761, 3);
    expect(aucReal((r) => r.plain.top5[0][1])).toBeCloseTo(0.734, 3);
    const tab = (th: number) => { const a = ROWS.filter((r) => r.samples.agree >= th); const ok = a.filter((r) => r.plain.right).length; return [a.length, ok, a.length - ok]; };
    expect([0, 3, 5, 7].map(tab)).toEqual([[41, 23, 18], [22, 20, 2], [14, 14, 0], [11, 11, 0]]);
    const a20 = ROWS.filter((r) => r.plain.seq >= 0.2); const ok20 = a20.filter((r) => r.plain.right).length;
    expect([a20.length, ok20, a20.length - ok20]).toEqual([20, 17, 3]);
  });
});

test.describe('P10.G2 widget', () => {
  test('starts on Lesotho: plain answer, wrong, five first-token bars; the Divine Comedy has the right token fifth', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(URL);
    const w = root(page);
    await ready(w);
    await expect(t(w, 'hc-reply')).toHaveText('Lisbon');
    await expect(t(w, 'hc-verdict')).toContainText('Wrong');
    await expect(t(w, 'hc-top5').locator('li')).toHaveCount(5);
    await expect(t(w, 'hc-top5').locator('li').nth(1)).toContainText('starts the right answer');
    await expect(t(w, 'hc-top5').locator('li').nth(0)).toContainText('24.9%');
    await pick(w, 'da');
    await expect(t(w, 'hc-top5').locator('li').nth(4)).toContainText('starts the right answer');
    await expect(t(w, 'hc-top5').locator('li').nth(0)).toContainText('25.0%');
    await expect(t(w, 'hc-summary')).toContainText('23 of 31');
    await expect(t(w, 'hc-summary')).toContainText('0 of 10');
    expect(errors).toEqual([]);
  });

  test('every question and view shows the stored data', async ({ page }) => {
    await page.goto(URL);
    const w = root(page);
    await ready(w);
    for (const r of ROWS) {
      await pick(w, r.id);
      await t(w, 'hc-mode-plain').click();
      await expect(t(w, 'hc-reply')).toHaveText(r.plain.text);
      await expect(t(w, 'hc-verdict')).toContainText(r.plain.right ? 'Right' : r.kind === 'made' ? 'Hallucination' : 'Wrong');
      await t(w, 'hc-mode-ask').click();
      await expect(t(w, 'hc-agree')).toContainText(`${r.samples.agree} of 10`);
      await expect(t(w, 'hc-agree')).toContainText(`${r.samples.entropy.toFixed(2)} bits`);
      const counts = await t(w, 'hc-clusters').locator('.pc').allTextContents();
      expect(counts.map((c) => parseInt(c))).toEqual(r.samples.clusters.map((c) => c[1]));
      await t(w, 'hc-mode-source').click();
      await expect(t(w, 'hc-src-reply')).toHaveText(r.srcT.text);
      if (r.srcF) {
        await t(w, 'hc-src-false').click();
        await expect(t(w, 'hc-src-reply')).toHaveText(r.srcF.text);
        await expect(t(w, 'hc-src-verdict')).toContainText(r.srcF.follows ? 'Faithful to the source' : r.srcF.trueAnswer ? 'Ignores' : 'Neither');
        await t(w, 'hc-src-true').click();
      } else {
        await expect(t(w, 'hc-src-false')).toBeDisabled();
      }
    }
  });

  test('Lesotho: ten samples give Maseru 7 times and the greedy answer agrees with none', async ({ page }) => {
    await page.goto(URL);
    const w = root(page);
    await ready(w);
    await pick(w, 'ls');
    await expect(t(w, 'hc-reply')).toHaveText('Lisbon');
    await expect(t(w, 'hc-top5').locator('li').nth(0)).toContainText('24.9%');
    await expect(t(w, 'hc-top5').locator('li').nth(1)).toContainText('23.4%');
    await t(w, 'hc-mode-ask').click();
    await expect(t(w, 'hc-clusters').locator('li').first()).toContainText('Maseru');
    await expect(t(w, 'hc-clusters').locator('li').first()).toContainText('7 of 10');
    await expect(t(w, 'hc-agree')).toContainText('0 of 10');
  });

  test('abstain view: the threshold table, the decision and the strip', async ({ page }) => {
    await page.goto(URL);
    const w = root(page);
    await ready(w);
    await t(w, 'hc-mode-abstain').click();
    await expect(t(w, 'hc-score-agree')).toHaveAttribute('aria-pressed', 'true');
    const setThr = async (v: number) => t(w, 'hc-thr').evaluate((el, val) => { const i = el as HTMLInputElement; i.value = String(val); i.dispatchEvent(new Event('input', { bubbles: true })); }, v);
    for (const [th, ans, ok, bad] of [[0, 41, 23, 18], [3, 22, 20, 2], [5, 14, 14, 0], [7, 11, 11, 0]]) {
      await setThr(th);
      await expect(t(w, 'hc-tally')).toContainText(`answers ${ans} of 41`);
      await expect(t(w, 'hc-tally')).toContainText(`${ok} right and ${bad} wrong`);
      await expect(t(w, 'hc-strip').locator('g[data-kept="true"]')).toHaveCount(ans);
    }
    await setThr(5);
    await pick(w, 'kt');
    await expect(t(w, 'hc-decision')).toContainText('abstains');
    await expect(t(w, 'hc-decision')).toContainText('hallucination is stopped');
    await t(w, 'hc-score-prob').click();
    await expect(t(w, 'hc-thr-val')).toContainText('%');
    await t(w, 'hc-thr').evaluate((el) => { const i = el as HTMLInputElement; i.value = '20'; i.dispatchEvent(new Event('input', { bubbles: true })); });
    await expect(t(w, 'hc-tally')).toContainText('answers 20 of 41');
    await expect(t(w, 'hc-tally')).toContainText('17 right and 3 wrong');
    await pick(w, 'bw');
    await expect(t(w, 'hc-idk')).toHaveText("I don't know.");
    await expect(t(w, 'hc-idk-note')).toContainText('abstained');
    await expect(t(w, 'hc-idk-note')).toContainText('3 times');
  });

  test('source view: a wrong source is repeated (Mona Lisa), the summary counts', async ({ page }) => {
    await page.goto(URL);
    const w = root(page);
    await ready(w);
    await pick(w, 'ml');
    await t(w, 'hc-mode-source').click();
    await t(w, 'hc-src-false').click();
    await expect(t(w, 'hc-src-reply')).toContainText('Raphael');
    await expect(t(w, 'hc-src-verdict')).toContainText('Faithful to the source, wrong about the world');
    await expect(t(w, 'hc-src-sum')).toContainText('39 of 41');
    await expect(t(w, 'hc-src-sum')).toContainText('29 of 31');
    await pick(w, 'dr');
    await expect(t(w, 'hc-src-false')).toBeDisabled();
    await expect(t(w, 'hc-src-note')).toBeVisible();
    await expect(t(w, 'hc-src-reply')).toContainText('Kolmar');
  });

  test('keyboard: previous and next wrap, mode buttons keep focus, the slider moves with arrow keys', async ({ page }) => {
    await page.goto(URL);
    const w = root(page);
    await ready(w);
    await t(w, 'hc-query').selectOption({ index: 0 });
    await t(w, 'hc-prev').click();
    await expect(w).toHaveAttribute('data-q', ROWS[40].id);
    await t(w, 'hc-next').click();
    await expect(w).toHaveAttribute('data-q', ROWS[0].id);
    await t(w, 'hc-mode-abstain').focus();
    await page.keyboard.press('Enter');
    await expect(t(w, 'hc-mode-abstain')).toHaveAttribute('aria-pressed', 'true');
    await expect(t(w, 'hc-mode-abstain')).toBeFocused();
    await t(w, 'hc-thr').focus();
    await page.keyboard.press('ArrowRight');
    await expect(t(w, 'hc-thr-val')).toContainText('6 of 10');
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowLeft');
    await expect(t(w, 'hc-thr-val')).toContainText('4 of 10');
  });

  test('nothing is wider than the widget at the phone width, and updates take under the phone budget at 4x CPU slowdown', async ({ page }) => {
    await page.goto(URL);
    const w = root(page);
    await ready(w);
    const wide = async () => page.evaluate(() => {
      const r0 = document.querySelector('[data-testid="hc-root"]') as HTMLElement;
      const box = r0.getBoundingClientRect();
      const out: string[] = [];
      for (const el of r0.querySelectorAll<HTMLElement>('*')) {
        const r = el.getBoundingClientRect();
        if (r.width > 0 && (r.right > box.right + 0.5 || r.left < box.left - 0.5)) out.push(String((el as unknown as SVGElement).className?.baseVal ?? el.className ?? el.tagName));
      }
      return out;
    });
    for (const m of ['plain', 'ask', 'abstain', 'source']) {
      for (const id of ['da', 'kt', 'lh']) {
        await pick(w, id);
        await t(w, `hc-mode-${m}`).click();
        expect(await wide(), `${m} ${id}`).toEqual([]);
      }
    }
    await t(w, 'hc-mode-abstain').click();
    await t(w, 'hc-thr').evaluate((el) => { const i = el as HTMLInputElement; i.value = '3'; i.dispatchEvent(new Event('input', { bubbles: true })); });
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    const time = (id: string) => page.evaluate(async (tid) => {
      const t0 = performance.now();
      (document.querySelector(`[data-testid="${tid}"]`) as HTMLElement).click();
      await new Promise((r) => requestAnimationFrame(() => r(null)));
      return performance.now() - t0;
    }, id);
    const dt1 = await time('hc-next');
    const dt2 = await time('hc-score-prob');
    const dt3 = await time('hc-mode-ask');
    const dt4 = await page.evaluate(async () => {
      const sel = document.querySelector('[data-testid="hc-query"]') as HTMLSelectElement;
      const t0 = performance.now();
      sel.selectedIndex = 7;
      sel.dispatchEvent(new Event('change', { bubbles: true }));
      await new Promise((r) => requestAnimationFrame(() => r(null)));
      return performance.now() - t0;
    });
    const dt5 = await page.evaluate(async () => {
      (document.querySelector('[data-testid="hc-mode-abstain"]') as HTMLElement).click();
      await new Promise((r) => requestAnimationFrame(() => r(null)));
      const el = document.querySelector('[data-testid="hc-thr"]') as HTMLInputElement;
      const t0 = performance.now();
      el.value = '15'; el.dispatchEvent(new Event('input', { bubbles: true }));
      await new Promise((r) => requestAnimationFrame(() => r(null)));
      return performance.now() - t0;
    });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    console.log(`P10.G2 cases: next ${dt1.toFixed(1)} ms, score ${dt2.toFixed(1)} ms, mode ${dt3.toFixed(1)} ms, select ${dt4.toFixed(1)} ms, slider ${dt5.toFixed(1)} ms at 4x slowdown`);
    for (const d of [dt1, dt2, dt3, dt4, dt5]) expect(d).toBeLessThan(PHONE_MS);
  });
});

test.describe('P10.G2 cells and page', () => {
  test('Cells 1 to 3 print the numbers of the lesson', async ({ page }) => {
    test.skip(!process.env.NETWORK_TESTS, 'Downloads Pyodide from a CDN; set NETWORK_TESTS=1 to run.');
    await page.goto(URL);
    const runners = page.locator('.runner');
    for (const [k, exp] of [
      [0, ['500 0.368 0.37', '2000 0.208 0.198', '8000 0.071 0.068']],
      [1, ['France 0.92', 'Lesotho 1.36', 'Ketharsh 3.12', 'Burkina Faso 0.0']],
      [2, ['0 41 23 18', '3 22 20 2', '5 14 14 0', '7 11 11 0']],
    ] as [number, string[]][]) {
      const r = runners.nth(k);
      await ready(r);
      await r.getByRole('button', { name: /Run/ }).click();
      for (const e of exp) await expect(r.locator('.runner-out')).toContainText(e, { timeout: 90_000 });
    }
  });

  test('no code line in a runnable cell is longer than 36 characters, and every cell keeps its indentation', async ({ page }) => {
    await page.goto(URL);
    const info = await page.evaluate(() => {
      const out: { max: number; indented: boolean }[] = [];
      for (const ta of document.querySelectorAll('textarea')) {
        const lines = ta.value.split('\n');
        out.push({ max: Math.max(...lines.map((l) => l.length)), indented: lines.some((l) => /^ {2}\S/.test(l)) });
      }
      return out;
    });
    expect(info.length).toBe(3);
    for (const i of info) { expect(i.max).toBeLessThanOrEqual(36); expect(i.indented).toBe(true); }
  });

  test('every static code line fits (38 outside tabs, 33 inside)', async ({ page }) => {
    await page.goto(URL);
    const tab = page.getByRole('tab', { name: 'Code' });
    await tab.scrollIntoViewIfNeeded();
    await tab.click();
    const inTab = await page.evaluate(() => Array.from(document.querySelectorAll('[role="tabpanel"] pre code')).map((c) => Math.max(...(c.textContent ?? '').split('\n').map((l) => l.length))));
    for (const l of inTab) expect(l).toBeLessThanOrEqual(33);
    const all = await page.evaluate(() => Array.from(document.querySelectorAll('pre code')).map((c) => Math.max(...(c.textContent ?? '').split('\n').map((l) => l.length))));
    for (const l of all) expect(l).toBeLessThanOrEqual(38);
  });

  test('numbers and quotations in the text match the plan', async ({ page }) => {
    await page.goto(URL);
    const text = ((await page.locator('main').textContent()) ?? '').replace(/\s+/g, ' ');
    for (const s of ['0.965', '0.841', '0.850', '0.729', '42.5%', '58.3%', '71.5%', '817 questions', '38 categories', '58%', '94%',
      '67%', '87%', '238 passages', '24.9%', '23.4%', '5.9%', '41.6%', '32.4%', '157 of the', '310 samples', '0.973', '0.761', '0.734', '0.701', 'at least about the share', 'Corollary 1', 'individuals or concepts', 'Do not write a sentence', '$5,000', 'fabricated the cited cases',
      'non-existent judicial opinions', 'false perception', 'nothing inherently improper', 'gatekeeping role', '22 June 2023', '22-cv-1461', 'Nature',
      'does not help when LLM outputs are systematically bad', 'nonsensical or unfaithful to the provided source content', 'the largest models were generally the least truthful']) {
      expect(text.toLowerCase(), s).toContain(s.toLowerCase().replace('$5,000', '5,000'));
    }
  });

  test('tables and code never make the lesson body scroll sideways at 360 px', async ({ page }) => {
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
  });

  test('quiz options: the correct option is neither the longest (ties count) nor the shortest, and no explanation uses a position word', () => {
    const src = readFileSync(LESSON, 'utf8');
    const quiz = src.slice(src.indexOf('<Quiz'), src.indexOf(']} />'));
    const blocks = quiz.split('options: [').slice(1);
    expect(blocks.length).toBe(4);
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
