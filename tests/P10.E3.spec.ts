import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { PHONE_MS } from './phone-budget';

const URL = '/llm/adapting-and-using-llms/parameter-efficient-fine-tuning/';
const LESSON = 'src/content/lessons/llm/adapting-and-using-llms/parameter-efficient-fine-tuning/index.mdx';
const RUN = JSON.parse(readFileSync('src/widgets/llm/loraRun.json', 'utf8'));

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
const lab = (page: Page) => page.locator('[data-testid="lr-root"]');
const cur = (page: Page) => page.locator('[data-testid="lc-root"]');

// Expected numbers: lesson-plans/P10.E3.md (computed with python3 from the formulas and the models' config.json files).
test.describe('P10.E3 LoRA rank lab, one matrix', () => {
  test('starts on 4096 x 4096 at rank 8: 16,777,216 numbers against 65,536 (0.391%, one in 256)', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(URL);
    const w = lab(page);
    await ready(w);
    await expect(w).toHaveAttribute('data-d', '4096');
    await expect(w).toHaveAttribute('data-r', '8');
    await expect(t(w, 'lr-full')).toHaveText('16,777,216');
    await expect(t(w, 'lr-lora')).toHaveText('65,536');
    await expect(t(w, 'lr-pct')).toHaveText('0.391%');
    await expect(t(w, 'lr-ratio')).toHaveText('256');
    await expect(t(w, 'lr-rankbound')).toHaveText('8');
    await expect(t(w, 'lr-break')).toContainText('2048');
    await expect(t(w, 'lr-over')).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test('rank 2048 is the break-even (100.0%); rank 4096 holds twice as many numbers as W and shows the warning', async ({ page }) => {
    await page.goto(URL);
    const w = lab(page);
    await ready(w);
    const slider = t(w, 'lr-rank');
    await slider.fill('11'); // ranks 1,2,4,...,2048 are indices 0..11
    await expect(t(w, 'lr-r')).toHaveText('2,048');
    await expect(t(w, 'lr-lora')).toHaveText('16,777,216');
    await expect(t(w, 'lr-pct')).toHaveText('100.0%');
    await expect(t(w, 'lr-over')).toHaveCount(0);
    await slider.fill('12'); // the last step is min(d, k) = 4096
    await expect(t(w, 'lr-r')).toHaveText('4,096');
    await expect(t(w, 'lr-lora')).toHaveText('33,554,432');
    await expect(t(w, 'lr-pct')).toHaveText('200.0%');
    await expect(t(w, 'lr-over')).toBeVisible();
    await expect(t(w, 'lr-over')).toContainText('more numbers than W itself');
    await expect(t(w, 'lr-ratio')).toHaveCount(0);
  });

  test('the GPT-3 width at rank 4 trains 98,304 numbers (0.065%); the rectangular 192 x 576 matrix has break-even 144 and ranks up to 192', async ({ page }) => {
    await page.goto(URL);
    const w = lab(page);
    await ready(w);
    await t(w, 'lr-layer-gpt3').click();
    await t(w, 'lr-rank').fill('2');
    await expect(t(w, 'lr-r')).toHaveText('4');
    await expect(t(w, 'lr-full')).toHaveText('150,994,944');
    await expect(t(w, 'lr-lora')).toHaveText('98,304');
    await expect(t(w, 'lr-pct')).toHaveText('0.065%');
    await expect(t(w, 'lr-ratio')).toHaveText('1,536');
    await t(w, 'lr-layer-smolv').click();
    await expect(w).toHaveAttribute('data-d', '192');
    await expect(w).toHaveAttribute('data-k', '576');
    await expect(w).toHaveAttribute('data-r', '4');
    await expect(t(w, 'lr-break')).toContainText('144');
    await t(w, 'lr-rank').fill('8'); // 1,2,4,8,16,32,64,128,192
    await expect(t(w, 'lr-r')).toHaveText('192');
    await expect(t(w, 'lr-lora')).toHaveText('147,456');
    await expect(t(w, 'lr-over')).toBeVisible();
    await t(w, 'lr-rank').fill('3');
    await expect(t(w, 'lr-lora')).toHaveText('6,144');
    await expect(t(w, 'lr-full')).toHaveText('110,592');
    await expect(t(w, 'lr-pct')).toHaveText('5.56%');
    await expect(t(w, 'lr-ratio')).toHaveText('18');
  });

  test('a rank chosen on a big matrix is kept (clamped) when a smaller matrix is picked', async ({ page }) => {
    await page.goto(URL);
    const w = lab(page);
    await ready(w);
    await t(w, 'lr-rank').fill('12'); // 4096
    await t(w, 'lr-layer-smolv').click();
    await expect(w).toHaveAttribute('data-r', '192');
  });

  test('keyboard: the slider takes arrow keys; layer buttons are pressed buttons that keep focus', async ({ page }) => {
    await page.goto(URL);
    const w = lab(page);
    await ready(w);
    const slider = t(w, 'lr-rank');
    await slider.focus();
    await page.keyboard.press('ArrowRight');
    await expect(t(w, 'lr-r')).toHaveText('16');
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowLeft');
    await expect(t(w, 'lr-r')).toHaveText('4');
    await expect(slider).toBeFocused();
    await t(w, 'lr-layer-gpt3').focus();
    await page.keyboard.press('Enter');
    await expect(t(w, 'lr-layer-gpt3')).toHaveAttribute('aria-pressed', 'true');
    await expect(t(w, 'lr-layer-sq4096')).toHaveAttribute('aria-pressed', 'false');
    await expect(t(w, 'lr-layer-gpt3')).toBeFocused();
  });
});

test.describe('P10.E3 LoRA rank lab, whole model', () => {
  test('SmolLM2-135M at rank 16 on all seven matrices: 134,515,008 parameters, 4,884,480 adapter numbers (3.63%); memory 2.2 GB, 347 MB, 190 MB', async ({ page }) => {
    await page.goto(URL);
    const w = lab(page);
    await ready(w);
    await expect(t(w, 'lm-n')).toHaveText('134,515,008');
    await expect(t(w, 'lm-t')).toHaveText('4,884,480');
    await expect(t(w, 'lm-pct')).toHaveText('3.63%');
    await expect(w).toHaveAttribute('data-model-trainable', '4884480');
    await expect(t(w, 'lm-file')).toHaveText('9.8 MB');
    await expect(t(w, 'lm-total-full')).toHaveText('2.2 GB');
    await expect(t(w, 'lm-total-lora')).toHaveText('347 MB');
    await expect(t(w, 'lm-total-qlora')).toHaveText('190 MB');
    await expect(t(w, 'lm-row-full')).toHaveAttribute('data-total', String(16 * 134515008));
  });

  test('Mistral-7B-v0.3 at rank 16: 7,248,023,552 parameters, 41,943,040 adapter numbers (0.579%); memory 116 GB, 15.2 GB, 4.8 GB', async ({ page }) => {
    await page.goto(URL);
    const w = lab(page);
    await ready(w);
    await t(w, 'lm-model-mistral7b').click();
    await expect(t(w, 'lm-n')).toHaveText('7,248,023,552');
    await expect(t(w, 'lm-t')).toHaveText('41,943,040');
    await expect(t(w, 'lm-pct')).toHaveText('0.579%');
    await expect(t(w, 'lm-total-full')).toHaveText('116 GB');
    await expect(t(w, 'lm-total-lora')).toHaveText('15.2 GB');
    await expect(t(w, 'lm-total-qlora')).toHaveText('4.8 GB');
  });

  test('only q_proj and v_proj on Mistral-7B at rank 16: 6,815,744 numbers (0.094%); the LoRA memory barely changes; no matrix ticked shows a message', async ({ page }) => {
    await page.goto(URL);
    const w = lab(page);
    await ready(w);
    await t(w, 'lm-model-mistral7b').click();
    for (const m of ['k', 'o', 'gate', 'up', 'down']) await t(w, `lm-mod-${m}`).uncheck();
    await expect(t(w, 'lm-t')).toHaveText('6,815,744');
    await expect(t(w, 'lm-pct')).toHaveText('0.094%');
    await expect(t(w, 'lm-total-lora')).toHaveText('14.6 GB');
    await expect(t(w, 'lm-total-qlora')).toHaveText('4.2 GB');
    await t(w, 'lm-mod-q').uncheck();
    await t(w, 'lm-mod-v').uncheck();
    await expect(t(w, 'lm-none')).toBeVisible();
    await expect(t(w, 'lm-n')).toHaveCount(0);
    await t(w, 'lm-mod-q').check();
    await expect(t(w, 'lm-none')).toHaveCount(0);
  });

  test('ranks 1 and 256 on SmolLM2-360M: 542,720 and 138,936,320 numbers', async ({ page }) => {
    await page.goto(URL);
    const w = lab(page);
    await ready(w);
    await t(w, 'lm-model-smol360').click();
    await t(w, 'lm-r-1').click();
    await expect(t(w, 'lm-r-1')).toHaveAttribute('aria-pressed', 'true');
    await expect(t(w, 'lm-t')).toHaveText('542,720');
    await t(w, 'lm-r-256').click();
    await expect(t(w, 'lm-t')).toHaveText('138,936,320');
    await expect(t(w, 'lm-n')).toHaveText('361,821,120');
  });

  test('rank 256 on SmolLM2-135M (k_proj and v_proj are 192 wide) shows the rank-cap note, rank 16 does not', async ({ page }) => {
    await page.goto(URL);
    const w = lab(page);
    await ready(w);
    await expect(t(w, 'lm-cap')).toHaveCount(0);
    await t(w, 'lm-r-256').click();
    await expect(t(w, 'lm-cap')).toBeVisible();
    await expect(t(w, 'lm-cap')).toContainText('(192 here)');
    await t(w, 'lm-r-16').click();
    await expect(t(w, 'lm-cap')).toHaveCount(0);
  });

  test('nothing is wider than the widget at the phone width, and updates take under the phone budget at 4x CPU slowdown', async ({ page }) => {
    await page.goto(URL);
    const w = lab(page);
    await ready(w);
    await t(w, 'lr-rank').fill('5');
    const bad = await page.evaluate(() => {
      const r0 = document.querySelector('[data-testid="lr-root"]') as HTMLElement;
      const box = r0.getBoundingClientRect();
      const out: string[] = [];
      for (const el of r0.querySelectorAll<HTMLElement>('*')) {
        const r = el.getBoundingClientRect();
        if (r.width > 0 && (r.right > box.right + 0.5 || r.left < box.left - 0.5)) out.push(String(el.className || el.tagName));
      }
      return out;
    });
    expect(bad).toEqual([]);
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    const dt = await page.evaluate(async () => {
      const input = document.querySelector('[data-testid="lr-rank"]') as HTMLInputElement;
      const t0 = performance.now();
      input.value = '9';
      input.dispatchEvent(new Event('input', { bubbles: true }));
      await new Promise((r) => requestAnimationFrame(() => r(null)));
      return performance.now() - t0;
    });
    const dt2 = await page.evaluate(async () => {
      const t0 = performance.now();
      (document.querySelector('[data-testid="lm-model-mistral7b"]') as HTMLElement).click();
      await new Promise((r) => requestAnimationFrame(() => r(null)));
      return performance.now() - t0;
    });
    const dt3 = await page.evaluate(async () => {
      const t0 = performance.now();
      (document.querySelector('[data-testid="lm-mod-gate"]') as HTMLElement).click();
      await new Promise((r) => requestAnimationFrame(() => r(null)));
      return performance.now() - t0;
    });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    console.log(`P10.E3 rank lab: rank slider ${dt.toFixed(1)} ms, model button ${dt2.toFixed(1)} ms, matrix tick ${dt3.toFixed(1)} ms at 4x slowdown`);
    expect(dt).toBeLessThan(PHONE_MS);
    expect(dt2).toBeLessThan(PHONE_MS);
    expect(dt3).toBeLessThan(PHONE_MS);
  });
});

test.describe('P10.E3 real run curves', () => {
  test('data: four runs of 300 steps with the settings of the lesson; the floor and the base loss are stored', async () => {
    expect(RUN.runs.map((r: { id: string }) => r.id)).toEqual(['full', 'lora16', 'lora4', 'lora1']);
    expect(RUN.val_steps[0]).toBe(0);
    expect(RUN.val_steps[RUN.val_steps.length - 1]).toBe(300);
    for (const r of RUN.runs) {
      expect(r.val).toHaveLength(RUN.val_steps.length);
      expect(r.val[0][1]).toBe(RUN.base_val);
    }
    const tr = Object.fromEntries(RUN.runs.map((r: { id: string; trainable: number }) => [r.id, r.trainable]));
    expect(tr).toEqual({ full: 134515008, lora16: 4884480, lora4: 1221120, lora1: 305280 });
    expect(RUN.total).toBe(134515008);
    expect(JSON.stringify(RUN).length).toBeLessThan(20000);
  });

  test('switching runs on and off changes the readout; the step slider moves the marker and takes arrow keys', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(URL);
    const w = cur(page);
    await ready(w);
    await expect(w).toHaveAttribute('data-step', '300');
    await expect(t(w, 'lc-val-full')).toBeVisible();
    await expect(t(w, 'lc-val-lora1')).toBeVisible();
    await t(w, 'lc-run-full').click();
    await expect(t(w, 'lc-run-full')).toHaveAttribute('aria-pressed', 'false');
    await expect(t(w, 'lc-val-full')).toHaveCount(0);
    await t(w, 'lc-run-full').click();
    const slider = t(w, 'lc-slider');
    await slider.focus();
    await page.keyboard.press('Home');
    await expect(w).toHaveAttribute('data-step', '0');
    await expect(t(w, 'lc-val-full')).toContainText(RUN.base_val.toFixed(3));
    await page.keyboard.press('ArrowRight');
    await expect(w).toHaveAttribute('data-step', '10');
    await expect(slider).toBeFocused();
    const at10 = RUN.runs.find((r: { id: string }) => r.id === 'lora4').val[1][1];
    await expect(t(w, 'lc-val-lora4')).toContainText(at10.toFixed(3));
    expect(errors).toEqual([]);
  });

  test('nothing is wider than the widget at the phone width; the slider and a run button update under the phone budget at 4x CPU slowdown', async ({ page }) => {
    await page.goto(URL);
    const w = cur(page);
    await ready(w);
    const bad = await page.evaluate(() => {
      const r0 = document.querySelector('[data-testid="lc-root"]') as HTMLElement;
      const box = r0.getBoundingClientRect();
      const out: string[] = [];
      for (const el of r0.querySelectorAll<HTMLElement>('*')) {
        const r = el.getBoundingClientRect();
        if (r.width > 0 && (r.right > box.right + 0.5 || r.left < box.left - 0.5)) out.push(String(el.className || el.tagName));
      }
      return out;
    });
    expect(bad).toEqual([]);
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    const dt = await page.evaluate(async () => {
      const input = document.querySelector('[data-testid="lc-slider"]') as HTMLInputElement;
      const t0 = performance.now();
      input.value = '12';
      input.dispatchEvent(new Event('input', { bubbles: true }));
      await new Promise((r) => requestAnimationFrame(() => r(null)));
      return performance.now() - t0;
    });
    const dt2 = await page.evaluate(async () => {
      const t0 = performance.now();
      (document.querySelector('[data-testid="lc-run-lora16"]') as HTMLElement).click();
      await new Promise((r) => requestAnimationFrame(() => r(null)));
      return performance.now() - t0;
    });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    console.log(`P10.E3 curves: step slider ${dt.toFixed(1)} ms, run button ${dt2.toFixed(1)} ms at 4x slowdown`);
    expect(dt).toBeLessThan(PHONE_MS);
    expect(dt2).toBeLessThan(PHONE_MS);
  });
});

test.describe('P10.E3 cells and page', () => {
  test('Cells 1 to 3 print the numbers of the lesson', async ({ page }) => {
    test.skip(!process.env.NETWORK_TESTS, 'Downloads Pyodide from a CDN; set NETWORK_TESTS=1 to run.');
    await page.goto(URL);
    const runners = page.locator('.runner');
    for (const [k, exp] of [
      [0, ['W: 16777216 numbers', '1 8192 0.049%', '8 65536 0.391%', '2048 16777216 100.000%']],
      [1, ['start = W x: True', 'merged = separate: True', 'rank of B A: 2', 'rank of W: 8', 'numbers: 96 vs 40']],
      [2, ['   1  0.600  0.992', '   4  0.130  0.968', '  16  0.000  0.866']],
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
    for (const s of ['7,248,023,552', '41,943,040', '0.58%', '15.2 GB', '4.8 GB', '134,515,008', '65,536', '16,777,216', '0.391%', '18,874,368', '37.7 MB', '16,000', '98,304', '4,884,480', '3.63%', '6,815,744',
      '175,255.8', '73.8%', '89.5%', '73.4%', '91.7%', '74.0%', '53.8/29.8/45.9', '52.0/28.0/44.5', '73.7%', '70.4%', '87.2', '86.4', '1.23', '1.16', '80.0', '80.4', '23.9 ms', '25.8 ms', '19.8 ms', '+20.7%', '+30.3%',
      '20,480', '780 GB', '0.373', '5,048', '567 MB', '53.0', '53.1', '52.2', '48.0', '47.7', '$k+1$'.replace(/\$/g, ''), '32.5', '43.1', '35 TB', '354 GB', '1.2 TB', '350 GB']) {
      expect(text).toContain(s);
    }
    for (const q of [
      'finetune a 65B parameter model on a single 48GB GPU while preserving full 16-bit finetuning task performance',
      'we did not establish that QLoRA can match full 16-bit finetuning performance at 33B and 65B scales',
      'can reduce the number of trainable parameters by 10,000 times and the GPU memory requirement by 3 times',
      'closes the gap',
      'it is preferable to adapt more weight matrices than adapting a single type of weights with a larger rank',
      'a rank as small as one suffices',
      'offers better accuracy as well as dramatically lower computational costs',
      'replicate the performance of the fully finetuned 16-bit baseline',
      '10–100× higher than typical LoRA configurations',
    ]) {
      expect(text).toContain(q);
    }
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
