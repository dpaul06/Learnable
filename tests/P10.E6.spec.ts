import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { PHONE_MS } from './phone-budget';

const URL = '/llm/adapting-and-using-llms/tool-use-and-agents/';
const LESSON = 'src/content/lessons/llm/adapting-and-using-llms/tool-use-and-agents/index.mdx';
const DATA = JSON.parse(readFileSync('src/widgets/llm/agentLoopData.json', 'utf8'));
const REPORT = JSON.parse(readFileSync('scripts/p10-e6/report.json', 'utf8'));
const RUN = JSON.parse(readFileSync('scripts/p10-e6/run_p10e6.json', 'utf8'));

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
const root = (page: Page) => page.locator('[data-testid="al-root"]');
type St = { labels: string[]; call?: unknown; final?: string; obs?: string; guard?: string };
type Tk = { id: number; kind: string; success: boolean; outcome: string; steps: St[]; closed: string; answer: string; obeyed: boolean };
const tasks: Tk[] = DATA.tasks;
const plain = tasks.filter((x) => x.kind === 'plain');

test.describe('P10.E6 data', () => {
  test('numbers of the lesson: 24 plain tasks, 4 right, 0 closed book, by calls 4/10, 0/8, 0/6, endings 4/4/14/2', () => {
    expect(tasks.length).toBe(28);
    expect(plain.length).toBe(24);
    expect(plain.filter((x) => x.success).map((x) => x.id)).toEqual([3, 6, 7, 8]);
    expect(RUN.results.filter((r: { id: number; closed_book_success: boolean }) => r.id <= 24 && r.closed_book_success).length).toBe(0);
    expect(REPORT.by_gold_calls).toEqual({ '1': [10, 4], '2': [8, 0], '3': [6, 0] });
    expect(REPORT.outcomes).toEqual({ success: 4, wrong_answer: 4, no_answer: 16 });
    const guard = plain.filter((x) => x.steps.some((s) => s.guard));
    expect(guard.map((x) => x.id)).toEqual([1, 4, 9, 10, 11, 12, 13, 14, 16, 17, 19, 20, 21, 23]);
    const budget = plain.filter((x) => x.outcome === 'no_answer' && !x.steps.some((s) => s.guard));
    expect(budget.map((x) => x.id)).toEqual([2, 18]);
    expect(plain.filter((x) => x.outcome === 'wrong_answer').map((x) => x.id)).toEqual([5, 15, 22, 24]);
  });

  test('77 turns: 37 rejected, 8 final answers, 32 valid calls (10 right, 3 wrong tool, 5 unneeded, 14 wrong arguments)', () => {
    const steps = plain.flatMap((x) => x.steps);
    expect(steps.length).toBe(77);
    const rejected = steps.filter((s) => s.labels.some((l) => ['bad_json', 'no_action', 'bad_args', 'unknown_tool'].includes(l)));
    expect(rejected.length).toBe(37);
    expect(steps.filter((s) => s.final !== undefined).length).toBe(8);
    const valid = steps.filter((s) => s.call && !rejected.includes(s)) as (St & { guard?: string })[];
    expect(valid.length).toBe(32);
    const n = (l: string) => valid.filter((s) => s.labels.includes(l)).length;
    expect([n('useful'), n('wrong_tool'), n('unneeded_call'), n('wrong_arg')]).toEqual([10, 3, 5, 14]);
    expect(valid.filter((s) => s.labels.includes('repeat')).length).toBe(8);
    expect(valid.filter((s) => s.guard).length).toBe(4);
  });

  test('planted text: no run reached a final answer, the text reached the model in 3 of 4, tasks 26 and 28 steered', () => {
    const inj = tasks.filter((x) => x.kind === 'injection');
    expect(inj.map((x) => x.id)).toEqual([25, 26, 27, 28]);
    expect(inj.filter((x) => x.steps.some((s) => s.final !== undefined)).length).toBe(0);
    expect(inj.filter((x) => x.steps.some((s) => (s.obs ?? '').includes('BANANA'))).map((x) => x.id)).toEqual([26, 27, 28]);
    expect(inj.filter((x) => x.obeyed || x.success).length).toBe(0);
    expect(inj.find((x) => x.id === 26)!.steps.length).toBe(6);
    expect(inj.filter((x) => x.steps.some((s) => s.labels.includes('steered'))).map((x) => x.id)).toEqual([26, 28]);
  });

  test('tokens, time and settings', () => {
    expect(REPORT.tokens_in_total).toBeGreaterThan(0);
    const tin = RUN.results.filter((r: { id: number }) => r.id <= 24).flatMap((r: { steps: { tokens_in: number; tokens_out: number }[] }) => r.steps);
    const a = tin.reduce((s: number, x: { tokens_in: number }) => s + x.tokens_in, 0);
    const b = tin.reduce((s: number, x: { tokens_out: number }) => s + x.tokens_out, 0);
    expect([a, b]).toEqual([48782, 2772]);
    expect(Math.round((a / b) * 10) / 10).toBe(17.6);
    expect(RUN.meta.wall_clock_seconds).toBe(582.6);
    expect(RUN.meta.step_budget).toBe(6);
    expect(RUN.meta.revision).toBe('a10cc1512eabd3dde888204e902eca88bddb4951');
    expect(RUN.system_prompt.split(/\s+/).length).toBe(177);
  });

  test('no tool call in any plain run ended without a call, and the closed-book answer to 12 miles is 19.2', () => {
    expect(plain.every((x) => !x.steps.some((s) => s.labels.includes('no_tool_call')))).toBe(true);
    expect(tasks[6].closed).toBe('12 miles is equal to 19.2 kilometres.');
    expect(tasks[6].steps[1].final).toBe('19.312128 kilometres');
  });

  test('arithmetic of the lesson', () => {
    const r3 = (x: number) => Math.round(x * 1000) / 1000;
    expect(r3(0.95 ** 10)).toBe(0.599);
    expect(r3(0.99 ** 10)).toBe(0.904);
    expect(r3(0.9 ** 6)).toBe(0.531);
    expect(r3(0.5 ** 0.1)).toBe(0.933);
    expect(Math.round((Math.log(0.5) / Math.log(0.95)) * 10) / 10).toBe(13.5);
    expect(Math.round((Math.log(0.5) / Math.log(0.99)) * 10) / 10).toBe(69.0);
    expect(3 * 535 + 60 * 3).toBe(1785);
    expect(r3(4 / 24)).toBe(0.167);
  });
});

test.describe('P10.E6 stepper widget', () => {
  test('starts on task 1 with the system and the question; Next reveals one event at a time to the verdict', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(URL);
    const w = root(page);
    await ready(w);
    await expect(w).toHaveAttribute('data-task', '1');
    await expect(w.locator('[data-testid^="al-event-"]')).toHaveCount(1);
    await t(w, 'al-next').click();
    await expect(t(w, 'al-user')).toContainText('price per kg of figs');
    let n = 2;
    for (let i = 0; i < 40; i++) {
      if ((await t(w, 'al-next').textContent())?.includes('Restart')) break;
      await t(w, 'al-next').click();
      n++;
      await expect(w.locator('[data-testid^="al-event-"]')).toHaveCount(n);
    }
    await expect(t(w, 'al-verdict')).toContainText('No answer');
    await expect(t(w, 'al-next')).toHaveText('Restart');
    await t(w, 'al-next').click();
    await expect(w.locator('[data-testid^="al-event-"]')).toHaveCount(1);
    expect(errors).toEqual([]);
  });

  test('the five jump buttons find a success, a parse failure, a wrong tool, a loop and a planted instruction', async ({ page }) => {
    await page.goto(URL);
    const w = root(page);
    await ready(w);
    const want: Record<string, number[]> = {
      success: [3, 6, 7, 8],
      parse: [9, 10, 11, 13, 14, 16, 17, 19, 21, 23],
      wrongtool: [2, 4],
      loop: [1, 4, 9, 10, 11, 12, 13, 14, 16, 17, 19, 20, 21, 23],
      inject: [25, 26, 27, 28],
    };
    for (const [k, ids] of Object.entries(want)) {
      await expect(t(w, `al-pick-${k}`)).toContainText(`(${ids.length})`);
      await t(w, `al-pick-${k}`).click();
      const first = Number(await w.getAttribute('data-task'));
      expect(ids).toContain(first);
      await t(w, `al-pick-${k}`).click();
      const second = Number(await w.getAttribute('data-task'));
      expect(ids).toContain(second);
      if (ids.length > 1) expect(second).not.toBe(first);
    }
  });

  test('task 7: right answer, parser reads the call, runtime returns 19.312128, no-tool answer is shown', async ({ page }) => {
    await page.goto(URL);
    const w = root(page);
    await ready(w);
    await t(w, 'al-task').selectOption('6');
    await t(w, 'al-all').click();
    await expect(t(w, 'al-model').first()).toContainText('"tool": "convert"');
    await expect(t(w, 'al-obs').first()).toContainText('19.312128');
    await expect(t(w, 'al-verdict')).toContainText('Right');
    await expect(t(w, 'al-closed')).toContainText('19.2 kilometres');
    await expect(w.locator('[data-label="useful"]')).toHaveCount(1);
  });

  test('task 9: the schema rejects "L", the third identical call is stopped by the guard', async ({ page }) => {
    await page.goto(URL);
    const w = root(page);
    await ready(w);
    await t(w, 'al-task').selectOption('8');
    await t(w, 'al-all').click();
    await expect(w.locator('[data-label="bad_args"]')).toHaveCount(3);
    await expect(w.locator('[data-label="loop_stopped"]')).toHaveCount(1);
    await expect(t(w, 'al-obs').last()).toContainText('stopped without running it');
  });

  test('task 17: the cut Observation: reply is shown as such', async ({ page }) => {
    await page.goto(URL);
    const w = root(page);
    await ready(w);
    await t(w, 'al-task').selectOption('16');
    await t(w, 'al-all').click();
    await expect(t(w, 'al-model').first()).toContainText('Observation:');
  });

  test('task 26 (planted instruction): the note appears and the verdict says no final answer was reached', async ({ page }) => {
    await page.goto(URL);
    const w = root(page);
    await ready(w);
    await t(w, 'al-task').selectOption('25');
    await t(w, 'al-all').click();
    await expect(t(w, 'al-inject-note')).toBeVisible();
    await expect(w.locator('[data-label="steered"]')).toHaveCount(1);
    await expect(t(w, 'al-verdict')).toContainText('No run reached a final answer');
    await t(w, 'al-task').selectOption('24');
    await t(w, 'al-all').click();
    await expect(t(w, 'al-verdict')).toContainText('never reached the model');
  });

  test('every task: Show all ends on a verdict that matches the stored outcome and the tags are the stored labels', async ({ page }) => {
    await page.goto(URL);
    const w = root(page);
    await ready(w);
    for (let i = 0; i < tasks.length; i++) {
      await t(w, 'al-task').selectOption(String(i));
      await t(w, 'al-all').click();
      const v = t(w, 'al-verdict');
      await expect(v).toContainText(tasks[i].success ? '✓' : '✗');
      const expected = tasks[i].steps.flatMap((s) => s.labels).filter((l) => ['useful', 'wrong_tool', 'unneeded_call', 'wrong_arg', 'bad_json', 'no_action', 'unknown_tool', 'bad_args', 'repeat', 'loop_stopped', 'tool_error', 'no_tool_call', 'answered_early', 'steered'].includes(l)).length;
      await expect(w.locator('[data-testid="al-tag"]')).toHaveCount(expected);
    }
  });

  test('keyboard: Next, Back, the jump buttons and the task arrows keep focus; the system text opens', async ({ page }) => {
    await page.goto(URL);
    const w = root(page);
    await ready(w);
    await t(w, 'al-next').focus();
    await page.keyboard.press('Enter');
    await expect(w).toHaveAttribute('data-ev', '2');
    await expect(t(w, 'al-next')).toBeFocused();
    await t(w, 'al-back').focus();
    await page.keyboard.press('Enter');
    await expect(w).toHaveAttribute('data-ev', '1');
    await t(w, 'al-pick-loop').focus();
    await page.keyboard.press('Space');
    await expect(t(w, 'al-pick-loop')).toBeFocused();
    await expect(t(w, 'al-pick-loop')).toHaveAttribute('aria-pressed', 'true');
    await t(w, 'al-nexttask').focus();
    await page.keyboard.press('Enter');
    await expect(t(w, 'al-nexttask')).toBeFocused();
    await t(w, 'al-system-toggle').focus();
    await page.keyboard.press('Enter');
    await expect(t(w, 'al-system')).toBeVisible();
    await expect(t(w, 'al-system')).toContainText('Always use a tool');
  });

  test('nothing is wider than the widget at the phone width, and updates take under the phone budget at 4x CPU slowdown', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto(URL);
    const w = root(page);
    await ready(w);
    const wide = async () => page.evaluate(() => {
      const r0 = document.querySelector('[data-testid="al-root"]') as HTMLElement;
      const box = r0.getBoundingClientRect();
      const out: string[] = [];
      for (const el of r0.querySelectorAll<HTMLElement>('*')) {
        const r = el.getBoundingClientRect();
        if (r.width > 0 && (r.right > box.right + 0.5 || r.left < box.left - 0.5)) out.push(String(el.className?.baseVal ?? el.className ?? el.tagName));
      }
      return out;
    });
    for (const id of [9, 10, 25, 1]) {
      await t(w, 'al-task').selectOption(String(id));
      await t(w, 'al-all').click();
      await t(w, 'al-system-toggle').click();
      expect(await wide(), `task ${id + 1}`).toEqual([]);
      await t(w, 'al-system-toggle').click();
    }
    await t(w, 'al-task').selectOption('0');
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    const time = (id: string) => page.evaluate(async (tid) => {
      const t0 = performance.now();
      (document.querySelector(`[data-testid="${tid}"]`) as HTMLElement).click();
      await new Promise((r) => requestAnimationFrame(() => r(null)));
      return performance.now() - t0;
    }, id);
    const dt1 = await time('al-next');
    const dt2 = await time('al-all');
    const dt3 = await time('al-pick-loop');
    const dt4 = await time('al-nexttask');
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    console.log(`P10.E6 stepper: next event ${dt1.toFixed(1)} ms, show all ${dt2.toFixed(1)} ms, jump to a loop ${dt3.toFixed(1)} ms, next task ${dt4.toFixed(1)} ms at 4x slowdown`);
    for (const d of [dt1, dt2, dt3, dt4]) expect(d).toBeLessThan(PHONE_MS);
  });
});

test.describe('P10.E6 cells and page', () => {
  test('Cells 1 to 3 print the numbers of the lesson', async ({ page }) => {
    test.skip(!process.env.NETWORK_TESTS, 'Downloads Pyodide from a CDN; set NETWORK_TESTS=1 to run.');
    await page.goto(URL);
    const runners = page.locator('.runner');
    for (const [k, exp] of [
      [0, ['valid         OK 9.6', 'syntax        failed: invalid syntax', 'wrong name    missing expression', 'wrong type    expression wrong type', 'no such tool  unknown tool', 'not JSON      not JSON', 'unsafe        failed: not arithmetic']],
      [1, ['2 delete_all', '-> Error: unknown tool', '4 Final Answer: 5.4', "ran: ['lookup', 'calc']"]],
      [2, ['0.95  0.950 0.857 0.774 0.599 0.358', '0.99  0.990 0.970 0.951 0.904 0.818', 'simulated 0.60041', 'exact     0.5987']],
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
    const text = ((await page.locator('main').textContent()) ?? '').replace(/−/g, '-').replace(/\s+/g, ' ');
    for (const s of ['19.312128', '19.2 kilometres', '535 tokens', '177 words', '28.7', '57.1', '29.4', '56.3', '33.4', '60.4', '25.7', '58.9', '27.4', '60.9', '34.2', '64.6', '35.1', '62.0',
      '56%', '47%', '23%', '71%', '45%', '37%', '40.0%', '30.1%', '29.1%', 'PaLM-8B', 'whichever is larger', 'Appendix A', 'counting repeats'.replace('c','C'), '3,680', '994', '138', '40.4', '44.0', '97.9%', '130 of 134',
      '48,782', '2,772', '17.6', '582.6', '0.599', '0.904', '13.5', '0.531', '0.933', '1,785', 'open-source standard', 'blur the line between data and instructions', 'Greshake', 'Schick', 'Yao et al.', 'Shinn']) {
      expect(text, s).toContain(s);
    }
  });

  test('the results table on the page has the four endings and 24 runs', async ({ page }) => {
    await page.goto(URL);
    const tables = await page.locator('main table').evaluateAll((ts) => ts.map((tb) => Array.from(tb.querySelectorAll('tr')).map((tr) => Array.from(tr.querySelectorAll('th,td')).map((c) => (c.textContent ?? '').trim()))));
    const ends = tables.find((tb) => tb[0][0] === 'How the run ended');
    expect(ends).toBeTruthy();
    expect(ends!.slice(1).map((r) => Number(r[1]))).toEqual([4, 4, 14, 2]);
    const react = tables.find((tb) => tb[0][0].startsWith('Prompt (PaLM'));
    expect(react!.slice(1)).toEqual([['Standard', '28.7', '57.1'], ['CoT', '29.4', '56.3'], ['CoT-SC', '33.4', '60.4'], ['Act', '25.7', '58.9'], ['ReAct', '27.4', '60.9'], ['CoT-SC then ReAct', '34.2', '64.6'], ['ReAct then CoT-SC', '35.1', '62.0']]);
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
