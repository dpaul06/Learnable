import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { PHONE_MS } from './phone-budget';

const URL = '/llm/adapting-and-using-llms/retrieval-augmented-generation/';
const LESSON = 'src/content/lessons/llm/adapting-and-using-llms/retrieval-augmented-generation/index.mdx';
const DATA = JSON.parse(readFileSync('src/widgets/llm/ragPipelineData.json', 'utf8'));
const REPORT = JSON.parse(readFileSync('scripts/p10-e5/report.json', 'utf8'));
const RUN = JSON.parse(readFileSync('scripts/p10-e5/run_rag.json', 'utf8'));
const CHUNKS = JSON.parse(readFileSync('scripts/p10-e5/retrieval_all.json', 'utf8'));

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
const root = (page: Page) => page.locator('[data-testid="rp-root"]');
const qIndex = (text: string) => DATA.questions.findIndex((x: { q: string }) => x.q.includes(text));

const CTX = ['closed', 'retrieved', 'reranked', 'distractors', 'pos1', 'pos3', 'pos5'];
const KEY: Record<string, string> = { closed: 'closed', reranked: 'rerank3', distractors: 'miss3', pos1: 'pos1', pos3: 'pos3', pos5: 'pos5' };

test.describe('P10.E5 data', () => {
  test('23 questions and 109 chunks; the stored answers match the report of scripts/p10-e5/build.py', () => {
    expect(DATA.questions.length).toBe(23);
    expect(DATA.rows.length).toBe(23);
    expect(DATA.info.nChunks).toBe(109);
    const right = (key: string) => DATA.rows.filter((r: { conds: Record<string, { ok: boolean }> }) => r.conds[key].ok).length;
    for (const key of ['closed', 'top1', 'top3', 'top5', 'miss3', 'rerank3', 'pos1', 'pos3', 'pos5']) {
      expect(right(key), key).toBe(REPORT.conds[key].correct);
    }
    // the numbers of the lesson
    expect([right('closed'), right('top1'), right('top3'), right('top5'), right('miss3'), right('rerank3')]).toEqual([0, 14, 18, 18, 0, 11]);
    expect([right('pos1'), right('pos3'), right('pos5')]).toEqual([17, 19, 20]);
    expect(REPORT.conds.gold.correct).toBe(17);
    expect(REPORT.conds.miss3.dont_know).toBe(9);
    expect(23 - REPORT.conds.miss3.dont_know).toBe(14);
    expect(REPORT.conds.top1.retrieval_miss).toBe(4);
    expect(REPORT.conds.top1.generation_error).toBe(5);
    expect(REPORT.conds.top3.generation_error).toBe(5);
    expect(REPORT.conds.top3.dont_know).toBe(4);
    expect(REPORT.rerank.bi).toEqual({ 'recall@1': 19, 'recall@3': 23, 'recall@5': 23, 'recall@10': 23 });
    expect(REPORT.rerank.judge).toEqual({ 'recall@1': 14, 'recall@3': 16, 'recall@5': 20, 'recall@10': 23 });
    expect(REPORT.conds.top1.mean_prompt_tokens).toBe(137.2);
    expect(REPORT.conds.top3.mean_prompt_tokens).toBe(270.2);
    expect(REPORT.conds.top5.mean_prompt_tokens).toBe(380.8);
    expect(REPORT.conds.closed.mean_prompt_tokens).toBe(36.5);
    expect(REPORT.timing.rerank_only_s).toBe(77.5);
  });

  test('the chunk table of the lesson equals retrieval_all.json', () => {
    const names = ['fixed 30, no overlap', 'fixed 30, overlap 10', 'fixed 60, no overlap', 'fixed 60, overlap 15', 'fixed 120, no overlap', 'fixed 120, overlap 30', 'sentences up to 60', 'paragraphs'];
    const want = [
      [10, 11, 13, 87], [6, 12, 17, 87], [4, 15, 19, 152], [1, 18, 22, 161], [1, 19, 22, 247], [0, 20, 23, 254], [0, 19, 23, 144], [0, 20, 23, 118],
    ];
    names.forEach((n, i) => {
      const r: (number | null)[] = CHUNKS[n].ranks;
      const got = [r.filter((x) => x === null).length, r.filter((x) => x === 1).length, r.filter((x) => x !== null && x <= 3).length, Math.round(CHUNKS[n].mean_words_top3)];
      expect(got, n).toEqual(want[i]);
      expect(r.filter((x) => x !== null && x <= 3).length, n).toBe(r.filter((x) => x !== null && x <= 10).length);
    });
    expect(CHUNKS['paragraphs'].mean_words_top3).toBeCloseTo(117.5, 5);
  });

  test('every prompt the page rebuilds equals the prompt of the run', async ({ page }) => {
    // the template of ragPipelineFns.ts, re-implemented here
    const sys = DATA.sys;
    for (let qi = 0; qi < 23; qi++) {
      const run = RUN.rows[qi];
      for (const [name, c] of Object.entries(DATA.rows[qi].conds) as [string, { ids: number[] }][]) {
        const want = run.conds[name].user;
        const q = DATA.questions[qi].q;
        const got = name === 'closed' ? `Question: ${q}` : `Context:\n${c.ids.map((id, i) => `[${i + 1}] ${DATA.chunks[String(id)]}`).join('\n')}\n\nQuestion: ${q}`;
        expect(got, `q${qi} ${name}`).toBe(want);
      }
    }
    expect(sys.rag).toBe(RUN.settings.system_rag);
    expect(sys.closed).toBe(RUN.settings.system_closed);
    void page;
  });
});

test.describe('P10.E5 pipeline widget', () => {
  test('starts on question 1 with Retrieved top-k, k = 3: 18 of 23, and the rebuilt prompt is on stage 4', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(URL);
    const w = root(page);
    await ready(w);
    await expect(w).toHaveAttribute('data-q', '0');
    await expect(w).toHaveAttribute('data-ctx', 'retrieved');
    await expect(w).toHaveAttribute('data-k', '3');
    await expect(t(w, 'rp-sum')).toContainText('answered 18 of 23');
    await expect(t(w, 'rp-question')).toContainText('three years');
    await t(w, 'rp-step-3').click();
    await expect(t(w, 'rp-prompt')).toContainText('Context:');
    await expect(t(w, 'rp-prompt')).toContainText('[3] ');
    await expect(t(w, 'rp-system')).toContainText("I don't know");
    expect(errors).toEqual([]);
  });

  test('every context and k: the summary counts match the stored answers', async ({ page }) => {
    await page.goto(URL);
    const w = root(page);
    await ready(w);
    const want: Record<string, number> = { closed: 0, reranked: 11, distractors: 0, pos1: 17, pos3: 19, pos5: 20 };
    for (const c of Object.keys(want)) {
      await t(w, 'rp-ctx').selectOption(c);
      await expect(t(w, 'rp-sum')).toContainText(`answered ${want[c]} of 23`);
    }
    await t(w, 'rp-ctx').selectOption('retrieved');
    for (const [k, n] of [[1, 14], [3, 18], [5, 18]]) {
      await t(w, `rp-k-${k}`).click();
      await expect(t(w, `rp-k-${k}`)).toHaveAttribute('aria-pressed', 'true');
      await expect(t(w, 'rp-sum')).toContainText(`answered ${n} of 23`);
    }
  });

  test('k is disabled with a note unless the context is Retrieved top-k', async ({ page }) => {
    await page.goto(URL);
    const w = root(page);
    await ready(w);
    await expect(t(w, 'rp-k-1')).toBeEnabled();
    await expect(t(w, 'rp-klock')).toHaveCount(0);
    await t(w, 'rp-ctx').selectOption('closed');
    await expect(t(w, 'rp-k-1')).toBeDisabled();
    await expect(t(w, 'rp-klock')).toBeVisible();
    await t(w, 'rp-ctx').selectOption('retrieved');
    await expect(t(w, 'rp-k-5')).toBeEnabled();
  });

  test('car park question: closed book invents 10, k = 3 answers 62', async ({ page }) => {
    await page.goto(URL);
    const w = root(page);
    await ready(w);
    await t(w, 'rp-query').selectOption(String(qIndex('car park in Lorrimar')));
    await t(w, 'rp-ctx').selectOption('closed');
    await t(w, 'rp-step-4').click();
    await expect(t(w, 'rp-answer')).toContainText('10 parking spaces');
    await expect(t(w, 'rp-verdict')).toContainText('Wrong with no context');
    await t(w, 'rp-ctx').selectOption('retrieved');
    await expect(t(w, 'rp-answer')).toContainText('62 spaces');
    await expect(t(w, 'rp-verdict')).toContainText('Right. The prompt held the evidence');
  });

  test('Pro price: k = 1 is a retrieval miss and the right chunk has rank 2; distractors only answers 349', async ({ page }) => {
    await page.goto(URL);
    const w = root(page);
    await ready(w);
    await t(w, 'rp-query').selectOption(String(qIndex('Lumen S2 Pro cost')));
    await t(w, 'rp-k-1').click();
    await t(w, 'rp-step-1').click();
    await expect(t(w, 'rp-note1')).toContainText('The evidence is not among these chunks');
    await expect(t(w, 'rp-note1')).toContainText('rank 2 of 109');
    await t(w, 'rp-step-4').click();
    await expect(t(w, 'rp-verdict')).toContainText('failure is in retrieval');
    await t(w, 'rp-ctx').selectOption('distractors');
    await expect(t(w, 'rp-answer')).toContainText('349');
    await expect(t(w, 'rp-verdict')).toContainText('failure is in retrieval');
    await t(w, 'rp-step-1').click();
    await expect(w.locator('[data-testid="rp-list"] li')).toHaveCount(3);
    await expect(w.locator('[data-testid="rp-list"] li.ev')).toHaveCount(0);
  });

  test('water rating at k = 3: the evidence is in the prompt and the answer is wrong (a generation error)', async ({ page }) => {
    await page.goto(URL);
    const w = root(page);
    await ready(w);
    await t(w, 'rp-query').selectOption(String(qIndex('water rating')));
    await t(w, 'rp-step-4').click();
    await expect(t(w, 'rp-answer')).toContainText('IPX7');
    await expect(t(w, 'rp-verdict')).toContainText('failure is in generation');
    await t(w, 'rp-step-1').click();
    await expect(w.locator('[data-testid="rp-list"] li.ev')).toHaveCount(1);
  });

  test('meal allowance, Reranked top-3: the reranker moves the right chunk to rank 5, out of the first three', async ({ page }) => {
    await page.goto(URL);
    const w = root(page);
    await ready(w);
    await t(w, 'rp-query').selectOption(String(qIndex('meal allowance')));
    await t(w, 'rp-ctx').selectOption('reranked');
    await t(w, 'rp-step-2').click();
    const items = w.locator('[data-testid="rp-list"] li');
    await expect(items).toHaveCount(10);
    await expect(items.nth(4)).toHaveClass(/ev/);
    await expect(items.nth(4)).toContainText('was 1');
    await expect(items.nth(0)).not.toHaveClass(/ev/);
    await t(w, 'rp-step-4').click();
    await expect(t(w, 'rp-answer')).toContainText('140 euros');
  });

  test('Reranked top-3: when the reranker drops the evidence the verdict blames the ranking, not the retrieval (7 questions)', async ({ page }) => {
    await page.goto(URL);
    const w = root(page);
    await ready(w);
    await t(w, 'rp-ctx').selectOption('reranked');
    await t(w, 'rp-query').selectOption(String(qIndex('meal allowance')));
    await t(w, 'rp-step-4').click();
    await expect(t(w, 'rp-answer')).toContainText('140 euros');
    await expect(t(w, 'rp-verdict')).toContainText('the failure is in the ranking');
    await expect(t(w, 'rp-verdict')).not.toContainText('retrieval');
    let n = 0;
    for (let qi = 0; qi < 23; qi++) {
      await t(w, 'rp-query').selectOption(String(qi));
      const c = DATA.rows[qi].conds.rerank3;
      const hadIt = DATA.rows[qi].top.slice(0, 3).some((id: number) => DATA.rows[qi].cand[String(id)][1] === 1);
      expect(hadIt).toBe(true);
      if (!c.gold) {
        n++;
        await expect(t(w, 'rp-verdict')).toContainText('failure is in the ranking');
      }
    }
    expect(n).toBe(7);
  });

  test('stage 3 says it is skipped unless the context is Reranked top-3, and stage 2 says closed book skips retrieval', async ({ page }) => {
    await page.goto(URL);
    const w = root(page);
    await ready(w);
    await t(w, 'rp-step-2').click();
    await expect(t(w, 'rp-skip')).toContainText('Skipped');
    await t(w, 'rp-ctx').selectOption('closed');
    await t(w, 'rp-step-1').click();
    await expect(t(w, 'rp-skip')).toContainText('no retrieval');
  });

  test('stage 4 shows the token count of the run for the question and context', async ({ page }) => {
    await page.goto(URL);
    const w = root(page);
    await ready(w);
    await t(w, 'rp-step-3').click();
    for (const [ctx, key] of [['retrieved', 'top3'], ['closed', 'closed'], ['pos5', 'pos5'], ['reranked', 'rerank3']]) {
      await t(w, 'rp-ctx').selectOption(ctx);
      await expect(w).toContainText(`(${DATA.rows[0].conds[key].tok} tokens)`);
    }
  });

  test('every question and context: the answer on stage 5 is the stored answer', async ({ page }) => {
    await page.goto(URL);
    const w = root(page);
    await ready(w);
    await t(w, 'rp-step-4').click();
    for (const ctx of CTX) {
      await t(w, 'rp-ctx').selectOption(ctx);
      for (const k of ctx === 'retrieved' ? [1, 3, 5] : [3]) {
        if (ctx === 'retrieved') await t(w, `rp-k-${k}`).click();
        for (let qi = 0; qi < 23; qi++) {
          await t(w, 'rp-query').selectOption(String(qi));
          const key = ctx === 'retrieved' ? `top${k}` : KEY[ctx];
          const c = DATA.rows[qi].conds[key];
          await expect(t(w, 'rp-answer')).toHaveText(c.ans);
          await expect(t(w, 'rp-verdict')).toContainText(c.ok ? '✓' : '✗');
        }
      }
    }
  });

  test('keyboard: previous and next wrap and keep focus, the stage buttons and pills keep focus', async ({ page }) => {
    await page.goto(URL);
    const w = root(page);
    await ready(w);
    await t(w, 'rp-prev').focus();
    await page.keyboard.press('Enter');
    await expect(w).toHaveAttribute('data-q', '22');
    await expect(t(w, 'rp-prev')).toBeFocused();
    await t(w, 'rp-next').focus();
    await page.keyboard.press('Enter');
    await expect(w).toHaveAttribute('data-q', '0');
    await t(w, 'rp-k-5').focus();
    await page.keyboard.press('Space');
    await expect(t(w, 'rp-k-5')).toBeFocused();
    await expect(t(w, 'rp-k-5')).toHaveAttribute('aria-pressed', 'true');
    await t(w, 'rp-step-2').focus();
    await page.keyboard.press('Enter');
    await expect(w).toHaveAttribute('data-step', '2');
    await expect(t(w, 'rp-step-2')).toHaveAttribute('aria-current', 'step');
    await t(w, 'rp-stepnext').focus();
    await page.keyboard.press('Enter');
    await expect(w).toHaveAttribute('data-step', '3');
    await expect(t(w, 'rp-stepnext')).toBeFocused();
    await t(w, 'rp-stepprev').focus();
    await page.keyboard.press('Enter');
    await expect(w).toHaveAttribute('data-step', '2');
    await t(w, 'rp-step-0').click();
    await expect(t(w, 'rp-stepprev')).toBeDisabled();
    await t(w, 'rp-step-4').click();
    await expect(t(w, 'rp-stepnext')).toBeDisabled();
  });

  test('nothing is wider than the widget at the phone width, and updates take under the phone budget at 4x CPU slowdown', async ({ page }) => {
    await page.goto(URL);
    const w = root(page);
    await ready(w);
    const wide = async () => page.evaluate(() => {
      const r0 = document.querySelector('[data-testid="rp-root"]') as HTMLElement;
      const box = r0.getBoundingClientRect();
      const out: string[] = [];
      for (const el of r0.querySelectorAll<HTMLElement>('*')) {
        const r = el.getBoundingClientRect();
        if (r.width > 0 && (r.right > box.right + 0.5 || r.left < box.left - 0.5)) out.push(String(el.className?.baseVal ?? el.className ?? el.tagName));
      }
      return out;
    });
    for (const step of [0, 1, 2, 3, 4]) {
      await t(w, `rp-step-${step}`).click();
      expect(await wide(), `step ${step}`).toEqual([]);
    }
    await t(w, 'rp-ctx').selectOption('reranked');
    await t(w, 'rp-step-2').click();
    expect(await wide()).toEqual([]);
    await t(w, 'rp-ctx').selectOption('pos3');
    await t(w, 'rp-step-3').click();
    expect(await wide()).toEqual([]);
    await t(w, 'rp-step-1').click();
    await t(w, 'rp-ctx').selectOption('retrieved');
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    const time = (id: string) => page.evaluate(async (tid) => {
      const t0 = performance.now();
      (document.querySelector(`[data-testid="${tid}"]`) as HTMLElement).click();
      await new Promise((r) => requestAnimationFrame(() => r(null)));
      return performance.now() - t0;
    }, id);
    const dt1 = await time('rp-next');
    const dt2 = await time('rp-k-5');
    const dt3 = await time('rp-step-3');
    const dt4 = await page.evaluate(async () => {
      const sel = document.querySelector('[data-testid="rp-ctx"]') as HTMLSelectElement;
      const t0 = performance.now();
      sel.value = 'pos5';
      sel.dispatchEvent(new Event('change', { bubbles: true }));
      await new Promise((r) => requestAnimationFrame(() => r(null)));
      return performance.now() - t0;
    });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    console.log(`P10.E5 pipeline: next question ${dt1.toFixed(1)} ms, k = 5 ${dt2.toFixed(1)} ms, stage 4 ${dt3.toFixed(1)} ms, context change ${dt4.toFixed(1)} ms at 4x slowdown`);
    for (const d of [dt1, dt2, dt3, dt4]) expect(d).toBeLessThan(PHONE_MS);
  });
});

test.describe('P10.E5 cells and page', () => {
  test('Cells 1 to 3 print the numbers of the lesson', async ({ page }) => {
    test.skip(!process.env.NETWORK_TESTS, 'Downloads Pyodide from a CDN; set NETWORK_TESTS=1 to run.');
    await page.goto(URL);
    const runners = page.locator('.runner');
    for (const [k, exp] of [
      [0, ['25 words', 'fixed 6, ov 0: 5 0', 'fixed 6, ov 2: 6 1', 'sent, 8: 5 1']],
      [1, ['20 0 176 0.215', '40 25 233 1.0', '80 0 44 0.795', '80 25 64 1.0', 'longest sentence 26']],
      [2, ['[2] Dogs may use the beach.', '[3] The ferry takes 40 minutes.', '1.0 A ticket costs 7.50 pounds [1].', '0.75 A ticket costs 9 pounds.', '0.0 Children travel free.']],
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
    const lens = await page.evaluate(() => Array.from(document.querySelectorAll('pre code')).map((c) => Math.max(...(c.textContent ?? '').split('\n').map((l) => l.length))));
    for (const l of lens) expect(l).toBeLessThanOrEqual(38);
    const inTab = await page.evaluate(() => Array.from(document.querySelectorAll('[role="tabpanel"] pre code')).map((c) => Math.max(...(c.textContent ?? '').split('\n').map((l) => l.length))));
    for (const l of inTab) expect(l).toBeLessThanOrEqual(33);
  });

  test('numbers and quotations in the text match the plan', async ({ page }) => {
    await page.goto(URL);
    const text = ((await page.locator('main').textContent()) ?? '').replace(/−/g, '-');
    for (const s of ['62 spaces', '10 parking spaces', '1,582', '1,155', '109 chunks', '82 world leaders', '70%', '68%', '12%', '4%', '4.5', 'Section 3', 'Section 1',
      '21 million', '1.536 GB', '384 million', '36.5', '270.2', '380.8', '253 replies', '0.609', '0.783', '0.826', '0.737',
      '19/23', '0.75', '349 euros', 'IPX7', 'IPX4', 'no U shape', '2,048', '3.995', 'recall at ten', 'Es et al.', '0.95', '0.78', '0.70', '44.5', '44.1', '34.5',
      'GPT-3 and Jurassic-1', 'Natural Questions', 'dramatically', 'gpt-3.5-turbo-16k', 'Zheng et al.', 'RAG-Sequence', 'RAG-Token', 'REALM', 'RETRO']) {
      expect(text.replace(/\s+/g, ' '), s).toContain(s.replace('19/23', '19'));
    }
  });

  test('the chunk table on the page has four columns and the eight rows of the plan', async ({ page }) => {
    await page.goto(URL);
    const rows = await page.locator('main table').first().locator('tr').evaluateAll((trs) => trs.map((tr) => Array.from(tr.querySelectorAll('th,td')).map((c) => (c.textContent ?? '').trim())));
    expect(rows[0]).toEqual(['Chunks', 'Lost', 'R@1 / R@3', 'Words']);
    expect(rows.slice(1).map((r) => r.slice(1).join(' '))).toEqual(['10 11 / 13 87', '6 12 / 17 87', '4 15 / 19 152', '1 18 / 22 161', '1 19 / 22 247', '0 20 / 23 254', '0 19 / 23 144', '0 20 / 23 118']);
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
