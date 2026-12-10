import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { PHONE_MS } from './phone-budget';

const URL = '/llm/adapting-and-using-llms/embedding-models-and-semantic-search/';
const LESSON = 'src/content/lessons/llm/adapting-and-using-llms/embedding-models-and-semantic-search/index.mdx';
const DATA = JSON.parse(readFileSync('src/widgets/llm/embedSearchData.json', 'utf8'));
const REPORT = JSON.parse(readFileSync('scripts/p10-e4/report.json', 'utf8'));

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
const root = (page: Page) => page.locator('[data-testid="es-root"]');

// ---- an independent implementation of the rankings and metrics (the page's own code is embedSearchFns.ts)
const order = (s: number[]) => s.map((_, i) => i).sort((a, b) => s[b] - s[a] || a - b);
function rrf(mini: number[], bm: number[]) {
  const out = new Array(mini.length).fill(0);
  order(mini).forEach((p, i) => (out[p] += 1 / (60 + i + 1)));
  order(bm).forEach((p, i) => { if (bm[p] > 0) out[p] += 1 / (60 + i + 1); });
  return out;
}
function rank(method: string, qi: number): number[] {
  const s = method === 'hybrid' ? rrf(DATA.mini[qi], DATA.bm25[qi]) : DATA[method][qi];
  const o = order(s);
  return method === 'bm25' ? o.filter((p) => s[p] > 0) : o;
}
function metrics(method: string) {
  const Q = DATA.queries.length;
  let r1 = 0, r5 = 0, r10 = 0, mrr = 0;
  for (let qi = 0; qi < Q; qi++) {
    const rel: number[] = DATA.queries[qi].rel;
    const r = rank(method, qi);
    const at = (k: number) => rel.filter((p) => r.slice(0, k).includes(p)).length / rel.length;
    r1 += at(1); r5 += at(5); r10 += at(10);
    const pos = rel.map((p) => r.indexOf(p)).filter((i) => i >= 0);
    mrr += pos.length ? 1 / (Math.min(...pos) + 1) : 0;
  }
  return { r1: r1 / Q, r5: r5 / Q, r10: r10 / Q, mrr: mrr / Q };
}
const qIndex = (q: string) => DATA.queries.findIndex((x: { q: string }) => x.q === q);

test.describe('P10.E4 data', () => {
  test('the corpus has 84 passages and 22 queries, and the stored metrics match the report of scripts/p10-e4/build.py', () => {
    expect(DATA.passages.length).toBe(84);
    expect(DATA.queries.length).toBe(22);
    for (const m of ['mini', 'gpt2', 'bm25']) {
      expect(DATA[m].length).toBe(22);
      for (const row of DATA[m]) expect(row.length).toBe(84);
    }
    const rep: Record<string, string> = { mini: 'mini', bm25: 'bm25', hybrid: 'hybrid', gpt2: 'gpt2' };
    for (const m of Object.keys(rep)) {
      const got = metrics(m);
      const want = REPORT[m].metrics;
      expect(got.r1).toBeCloseTo(want['recall@1'], 9);
      expect(got.r5).toBeCloseTo(want['recall@5'], 9);
      expect(got.r10).toBeCloseTo(want['recall@10'], 9);
      expect(got.mrr).toBeCloseTo(want.mrr, 6);
    }
    // the numbers of the lesson's table
    expect(metrics('mini').mrr.toFixed(3)).toBe('0.932');
    expect(metrics('bm25').mrr.toFixed(3)).toBe('0.553');
    expect(metrics('hybrid').mrr.toFixed(3)).toBe('0.788');
    expect(metrics('gpt2').mrr.toFixed(3)).toBe('0.275');
  });
});

test.describe('P10.E4 search widget', () => {
  test('starts on the laptop query: the right passage first for MiniLM (0.511 against 0.336), not found by BM25, which puts the bread-dough passage first', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(URL);
    const w = root(page);
    await ready(w);
    await expect(w).toHaveAttribute('data-query', '0');
    await expect(t(w, 'es-left-row-0')).toHaveAttribute('data-p', '8');
    await expect(t(w, 'es-left-row-0')).toContainText('0.511');
    await expect(t(w, 'es-left-row-1')).toContainText('0.336');
    await expect(t(w, 'es-left-row-0')).toContainText('✓ answer');
    await expect(t(w, 'es-left-rank')).toContainText('#1');
    await expect(t(w, 'es-bm-row-0')).toHaveAttribute('data-p', '4');
    await expect(t(w, 'es-bm-row-0')).toContainText('6.267');
    await expect(t(w, 'es-bm-rank')).toContainText('not returned');
    await expect(t(w, 'es-answer')).toContainText('passage 8');
    await expect(t(w, 'es-left-row-0')).toContainText('#8');
    expect(errors).toEqual([]);
  });

  test('every query, every method: the top 5 on the page equals the independent ranking', async ({ page }) => {
    await page.goto(URL);
    const w = root(page);
    await ready(w);
    for (const [method, id] of [['mini', 'es-left-mini'], ['gpt2', 'es-left-gpt2'], ['hybrid', 'es-left-hybrid']] as const) {
      await t(w, id).click();
      for (let qi = 0; qi < 22; qi++) {
        await t(w, 'es-query').selectOption(String(qi));
        const want = rank(method, qi).slice(0, 5);
        const got = await w.locator('[data-testid^="es-left-row-"]').evaluateAll((els) => els.map((e) => Number(e.getAttribute('data-p'))));
        expect(got, `${method} query ${qi}`).toEqual(want);
        const wantBm = rank('bm25', qi).slice(0, 5);
        const gotBm = await w.locator('[data-testid^="es-bm-row-"]').evaluateAll((els) => els.map((e) => Number(e.getAttribute('data-p'))));
        expect(gotBm, `bm25 query ${qi}`).toEqual(wantBm);
      }
    }
  });

  test('"biggest creature ever": BM25 returns nothing and MiniLM puts passage 44 first (0.497)', async ({ page }) => {
    await page.goto(URL);
    const w = root(page);
    await ready(w);
    await t(w, 'es-query').selectOption(String(qIndex('biggest creature ever')));
    await expect(t(w, 'es-bm-none')).toBeVisible();
    await expect(t(w, 'es-left-row-0')).toHaveAttribute('data-p', '44');
    await expect(t(w, 'es-left-row-0')).toContainText('0.497');
  });

  test('"E-4091": BM25 has the right passage first (3.627); MiniLM puts passage 81 first (0.398) and passage 10 second (0.361)', async ({ page }) => {
    await page.goto(URL);
    const w = root(page);
    await ready(w);
    await t(w, 'es-query').selectOption(String(qIndex('E-4091')));
    await expect(t(w, 'es-bm-row-0')).toHaveAttribute('data-p', '10');
    await expect(t(w, 'es-bm-row-0')).toContainText('3.627');
    await expect(t(w, 'es-bm-rank')).toContainText('#1');
    await expect(t(w, 'es-left-row-0')).toHaveAttribute('data-p', '81');
    await expect(t(w, 'es-left-row-0')).toContainText('0.398');
    await expect(t(w, 'es-left-row-1')).toHaveAttribute('data-p', '10');
    await expect(t(w, 'es-left-row-1')).toContainText('0.361');
    await expect(t(w, 'es-left-rank')).toContainText('#2');
    await t(w, 'es-left-hybrid').click();
    await expect(t(w, 'es-left-row-0')).toHaveAttribute('data-p', '10');
    await expect(t(w, 'es-left-rank')).toContainText('#1');
  });

  test('negation query: MiniLM 0.482 and 0.364; BM25 order is passage 59, 20, 16', async ({ page }) => {
    await page.goto(URL);
    const w = root(page);
    await ready(w);
    await t(w, 'es-query').selectOption(String(qIndex('sleep tips that do not involve screens')));
    await expect(t(w, 'es-left-row-0')).toContainText('0.482');
    await expect(t(w, 'es-left-row-1')).toContainText('0.364');
    await expect(t(w, 'es-left-row-1')).toContainText('✓ answer');
    const bm = await w.locator('[data-testid^="es-bm-row-"]').evaluateAll((els) => els.map((e) => Number(e.getAttribute('data-p'))).slice(0, 3));
    expect(bm).toEqual([59, 20, 16]);
  });

  test('GPT-2 button: all five scores within 0.99 to 1, with four decimals; the laptop passage is at rank 8', async ({ page }) => {
    await page.goto(URL);
    const w = root(page);
    await ready(w);
    await t(w, 'es-left-gpt2').click();
    await expect(t(w, 'es-left-gpt2')).toHaveAttribute('aria-pressed', 'true');
    await expect(t(w, 'es-left-mini')).toHaveAttribute('aria-pressed', 'false');
    for (let i = 0; i < 5; i++) {
      const txt = (await t(w, `es-left-row-${i}`).locator('.sc').textContent()) ?? '';
      expect(Number(txt)).toBeGreaterThan(0.99);
      expect(txt).toMatch(/^0\.\d{4}$/);
    }
    await expect(t(w, 'es-left-rank')).toContainText('#8');
  });

  test('the summary line gives recall@5 and MRR over the 22 queries for each method', async ({ page }) => {
    await page.goto(URL);
    const w = root(page);
    await ready(w);
    await expect(t(w, 'es-sum')).toContainText('recall@5 0.977, MRR 0.932');
    await expect(t(w, 'es-sum')).toContainText('BM25 recall@5 0.636, MRR 0.553');
    await t(w, 'es-left-hybrid').click();
    await expect(t(w, 'es-sum')).toContainText('recall@5 0.955, MRR 0.788');
    await t(w, 'es-left-gpt2').click();
    await expect(t(w, 'es-sum')).toContainText('recall@5 0.409, MRR 0.275');
  });

  test('"in both lists" marks the passages that are in both top 5 lists', async ({ page }) => {
    await page.goto(URL);
    const w = root(page);
    await ready(w);
    await t(w, 'es-query').selectOption(String(qIndex('offside rule')));
    await expect(t(w, 'es-left-row-0')).toContainText('in both lists');
    await expect(t(w, 'es-left-row-1')).toContainText('only here');
    await expect(t(w, 'es-bm-row-0')).toContainText('in both lists');
  });

  test('map view: the slider moves the selected passage; the readout shows its text, topic, score and rank', async ({ page }) => {
    await page.goto(URL);
    const w = root(page);
    await ready(w);
    await t(w, 'es-view-map').click();
    await expect(t(w, 'es-view-map')).toHaveAttribute('aria-pressed', 'true');
    await expect(t(w, 'es-map')).toBeVisible();
    await expect(t(w, 'es-list-left')).toHaveCount(0);
    await t(w, 'es-map-slider').fill('10');
    await expect(t(w, 'es-map-sel')).toHaveText('10');
    await expect(t(w, 'es-map-readout')).toContainText('Brightline P200');
    await expect(t(w, 'es-map-readout')).toContainText('Computers');
    await t(w, 'es-map-slider').fill('8');
    await expect(t(w, 'es-map-readout')).toContainText('score 0.511, rank 1');
    await expect(t(w, 'es-map-caveat')).toHaveCount(0);
    await t(w, 'es-left-gpt2').click();
    await expect(t(w, 'es-map-caveat')).toContainText("MiniLM's");
    await expect(w).toContainText('9.3%');
    await t(w, 'es-view-lists').click();
    await expect(t(w, 'es-list-left')).toBeVisible();
  });

  test('map view: a tap on a point selects it', async ({ page }) => {
    await page.goto(URL);
    const w = root(page);
    await ready(w);
    await t(w, 'es-view-map').click();
    const pt = t(w, 'es-pt-30');
    await pt.scrollIntoViewIfNeeded();
    const b = await pt.boundingBox();
    expect(b).not.toBeNull();
    await page.mouse.click(b!.x + b!.width / 2, b!.y + b!.height / 2);
    // another point may be drawn on top of passage 30; the nearest one is selected
    const sel = Number(await t(w, 'es-map-sel').textContent());
    const p = DATA.pca.passages;
    const d = (i: number) => Math.hypot(p[i][0] - p[30][0], p[i][1] - p[30][1]);
    expect(d(sel)).toBeLessThan(0.1);
  });

  test('keyboard: the select takes arrow keys, the previous and next buttons step through queries and wrap, pills keep focus', async ({ page }) => {
    await page.goto(URL);
    const w = root(page);
    await ready(w);
    await t(w, 'es-prev').focus();
    await page.keyboard.press('Enter');
    await expect(w).toHaveAttribute('data-query', '21');
    await expect(t(w, 'es-prev')).toBeFocused();
    await t(w, 'es-next').focus();
    await page.keyboard.press('Enter');
    await expect(w).toHaveAttribute('data-query', '0');
    await t(w, 'es-left-gpt2').focus();
    await page.keyboard.press('Enter');
    await expect(t(w, 'es-left-gpt2')).toBeFocused();
    await expect(t(w, 'es-left-gpt2')).toHaveAttribute('aria-pressed', 'true');
    await t(w, 'es-view-map').focus();
    await page.keyboard.press('Space');
    await expect(t(w, 'es-view-map')).toBeFocused();
    await t(w, 'es-map-slider').focus();
    await page.keyboard.press('ArrowRight');
    await expect(t(w, 'es-map-sel')).toHaveText('9');
  });

  test('nothing is wider than the widget at the phone width, and updates take under the phone budget at 4x CPU slowdown', async ({ page }) => {
    await page.goto(URL);
    const w = root(page);
    await ready(w);
    const wide = async () => page.evaluate(() => {
      const r0 = document.querySelector('[data-testid="es-root"]') as HTMLElement;
      const box = r0.getBoundingClientRect();
      const out: string[] = [];
      for (const el of r0.querySelectorAll<HTMLElement>('*')) {
        const r = el.getBoundingClientRect();
        if (r.width > 0 && (r.right > box.right + 0.5 || r.left < box.left - 0.5)) out.push(String(el.className?.baseVal ?? el.className ?? el.tagName));
      }
      return out;
    });
    expect(await wide()).toEqual([]);
    await t(w, 'es-query').selectOption('21');
    expect(await wide()).toEqual([]);
    await t(w, 'es-view-map').click();
    expect(await wide()).toEqual([]);
    await t(w, 'es-view-lists').click();
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    const time = (id: string) => page.evaluate(async (tid) => {
      const t0 = performance.now();
      (document.querySelector(`[data-testid="${tid}"]`) as HTMLElement).click();
      await new Promise((r) => requestAnimationFrame(() => r(null)));
      return performance.now() - t0;
    }, id);
    const dt1 = await time('es-next');
    const dt2 = await time('es-left-hybrid');
    const dt3 = await time('es-view-map');
    const dt4 = await page.evaluate(async () => {
      const input = document.querySelector('[data-testid="es-map-slider"]') as HTMLInputElement;
      const t0 = performance.now();
      input.value = '40';
      input.dispatchEvent(new Event('input', { bubbles: true }));
      await new Promise((r) => requestAnimationFrame(() => r(null)));
      return performance.now() - t0;
    });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    console.log(`P10.E4 search: next query ${dt1.toFixed(1)} ms, hybrid button ${dt2.toFixed(1)} ms, map view ${dt3.toFixed(1)} ms, map slider ${dt4.toFixed(1)} ms at 4x slowdown`);
    for (const d of [dt1, dt2, dt3, dt4]) expect(d).toBeLessThan(PHONE_MS);
  });
});

test.describe('P10.E4 cells and page', () => {
  test('Cells 1 to 3 print the numbers of the lesson', async ({ page }) => {
    test.skip(!process.env.NETWORK_TESTS, 'Downloads Pyodide from a CDN; set NETWORK_TESTS=1 to run.');
    await page.goto(URL);
    const runners = page.locator('.runner');
    for (const [k, exp] of [
      [0, ['5 [0.106 0.604 0.493] 0.401', '20 [0.    0.129 0.127] 0.085', 'hard [0.637 0.719 0.523] 0.626']],
      [1, ['raw dot   [0 1 3 2]', 'cosine    [0 2 3 1]', 'euclid    [2 3 0 1]', 'unit dot  [0 2 3 1]', 'unit euc  [0 2 3 1]', 'True']],
      [2, ['recall@ 1 0.0', 'recall@ 3 0.5', 'recall@ 5 0.667', '[0.5, 0.333, 0.0]', 'MRR 0.278']],
    ] as [number, string[]][]) {
      const r = runners.nth(k);
      await ready(r);
      await r.getByRole('button', { name: /Run/ }).click();
      for (const e of exp) await expect(r.locator('.runner-out')).toContainText(e, { timeout: 90_000 });
    }
  });

  test('no code line in a runnable cell is longer than 36 characters', async ({ page }) => {
    await page.goto(URL);
    const lens = await page.evaluate(() => {
      const out: number[] = [];
      for (const ta of document.querySelectorAll('textarea')) out.push(Math.max(...ta.value.split('\n').map((l) => l.length)));
      return out;
    });
    expect(lens.length).toBe(3);
    for (const l of lens) expect(l).toBeLessThanOrEqual(36);
  });

  test('every static code line fits (38 outside tabs, 33 inside)', async ({ page }) => {
    await page.goto(URL);
    const tab = page.getByRole('tab', { name: 'Code' });
    await tab.scrollIntoViewIfNeeded();
    await tab.click();
    const lens = await page.evaluate(() => Array.from(document.querySelectorAll('pre code')).map((c) => Math.max(...(c.textContent ?? '').split('\n').map((l) => l.length))));
    for (const l of lens) expect(l).toBeLessThanOrEqual(38);
    const inTab = await page.evaluate(() => Array.from(document.querySelectorAll('[role="tabpanel"] pre code')).map((c) => Math.max(...(c.textContent ?? '').split('\n').map((l) => l.length))));
    for (const l of inTab) expect(l).toBeLessThanOrEqual(33);
  });

  test('numbers and quotations in the text match the plan', async ({ page }) => {
    await page.goto(URL);
    const text = ((await page.locator('main').textContent()) ?? '').replace(/−/g, '-');
    for (const s of ['0.511', '0.336', '0.997', '0.053', '0.9936', '0.9991', '54.81', '29.19', '61.32', '49,995,000', '65 hours', 
      '0.899', '0.106', '0.604', '0.493', '0.401', '0.085', '0.429', '0.637', '0.626', '1.17', '62%', '269', '102 million', '6.93',
      '384 million', '1.536 GB', '3.23 ms', '0.107 ms', '93.4%', '0.256 ms', '99.96%', '0.817 ms', '222 s', '0.278', '0.667',
      '0.818', '0.977', '0.932', '0.432', '0.636', '0.553', '0.955', '0.788', '0.136', '0.409', '0.275', '0.962', '0.750', '0.900', '0.333', '0.417',
      '0.793', '0.780', '0.862', '0.734', '399 word pieces', '0.382', '-0.036', '9.3%', 'CC0', '22.7 million', '58 datasets', '112 languages',
      'Table 5', 'Appendix B', 'Section 4.1', 'Section 3.2', 'Section 5.2']) {
      expect(text, s).toContain(s);
    }
    expect(text).toContain('query: ');
    expect(text).toContain('passage: ');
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
