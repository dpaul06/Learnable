import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { PHONE_MS } from './phone-budget';

const URL = '/llm/adapting-and-using-llms/multimodal-llms/';
const LESSON = 'src/content/lessons/llm/adapting-and-using-llms/multimodal-llms/index.mdx';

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
const root = (page: Page) => page.locator('[data-testid="mt-root"]');

test.describe('P10.E7 arithmetic', () => {
  test('the numbers of the lesson', () => {
    const grid = (s: number, p: number) => Math.floor(s / p) ** 2;
    expect([grid(224, 14), grid(336, 14), grid(384, 16), grid(448, 14), grid(672, 14), grid(384, 14), grid(224, 16)]).toEqual([256, 576, 576, 1024, 2304, 729, 196]);
    expect(384 - 27 * 14).toBe(6);
    expect(576 + 18).toBe(594);
    expect(594 ** 2).toBe(352836);
    expect(594 ** 2 / 18 ** 2).toBe(1089);
    expect(Math.round((576 / 594) * 1000) / 1000).toBe(0.97);
    expect(1024 * 4096 + 4096 + 4096 * 4096 + 4096).toBe(20979712);
    expect(1024 * 5120 + 5120 + 5120 * 5120 + 5120).toBe(31467520);
    expect(1024 * 4096 + 4096).toBe(4198400);
    expect(1152 * 2048 + 2048 + 2048 * 2048 + 2048).toBe(6557696);
    expect(Math.round((20979712 / 6738415616) * 100000) / 1000).toBe(0.311);
    expect(2 * 40 * 5120 * 2).toBe(819200);
    expect(576 * 819200).toBe(471859200);
    expect(471859200 / 2 ** 20).toBe(450);
    expect(60 * 1 * 576).toBe(34560);
    expect(60 * 1 * 144).toBe(8640);
    expect(60 * 2 * 576).toBe(69120);
    expect([Math.floor(8192 / 576), Math.floor(8192 / 144), Math.floor(8192 / 64)]).toEqual([14, 56, 128]);
    expect(30 * 50).toBe(1500);
    expect(600 * 50).toBe(30000);
    expect(6 * 256 + 256).toBe(1792);
    expect(20 * 144).toBe(2880);
    expect(4096 - 2880).toBe(1216);
    expect(300 * 50).toBe(15000);
    expect(15000 / 4).toBe(3750);
    expect(Math.round((3750 / 8192) * 1000) / 10).toBe(45.8);
    expect(8192 - 3750).toBe(4442);
    expect(Math.floor(4096 / 144)).toBe(28);
    expect(158 === 58 + 23 + 77).toBe(true);
    expect(1008 / 336).toBe(3);
    expect(14 * 3).toBe(42);
  });
});

test.describe('P10.E7 stepper', () => {
  test('starts at the image; Next walks to the one-sequence step with the numbers of LLaVA-1.5', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(URL);
    const w = root(page);
    await ready(w);
    await expect(t(w, 'mt-stepname')).toContainText('Step 1 of 5: The image');
    await expect(t(w, 'mt-size-336')).toHaveAttribute('aria-pressed', 'true');
    await expect(t(w, 'mt-patch-14')).toHaveAttribute('aria-pressed', 'true');
    await t(w, 'mt-next').click();
    await expect(t(w, 'mt-grid')).toContainText('24 by 24 = 576 patches');
    await expect(t(w, 'mt-d')).toHaveText('588');
    await t(w, 'mt-next').click();
    await expect(t(w, 'mt-shape')).toHaveText('(576, 4,096)');
    await t(w, 'mt-next').click();
    await expect(t(w, 'mt-tokens')).toHaveText('576');
    await expect(t(w, 'mt-fit')).toContainText('594 of 4,096 tokens (14.5%)');
    await expect(t(w, 'mt-fit')).toContainText('Left for the answer and the rest of the chat: 3,502');
    await t(w, 'mt-next').click();
    await expect(t(w, 'mt-T')).toHaveText('594');
    await expect(t(w, 'mt-scores')).toHaveText('352,836');
    await expect(t(w, 'mt-ratio')).toHaveText('1,089');
    await expect(t(w, 'mt-next')).toBeDisabled();
    await t(w, 'mt-back').click();
    await expect(t(w, 'mt-tokens')).toHaveText('576');
    expect(errors).toEqual([]);
  });

  test('controls: token counts for the sizes, patches and merges of the lesson; overflow and unused pixels are flagged', async ({ page }) => {
    await page.goto(URL);
    const w = root(page);
    await ready(w);
    await t(w, 'mt-all').click();
    const cases: [number, number, number, number][] = [
      [224, 14, 1, 256], [336, 14, 1, 576], [336, 14, 2, 144], [448, 14, 1, 1024], [672, 14, 1, 2304], [336, 16, 1, 441], [448, 32, 1, 196], [672, 14, 4, 144],
    ];
    for (const [s, p, q, n] of cases) {
      await t(w, `mt-size-${s}`).click();
      await t(w, `mt-patch-${p}`).click();
      await t(w, `mt-pool-${q}`).click();
      await expect(t(w, 'mt-tokens')).toHaveText(n.toLocaleString('en-US'));
    }
    // 336 with patch 16: 21 by 21, and 21 x 16 = 336, so nothing is unused
    await t(w, 'mt-size-336').click();
    await t(w, 'mt-patch-16').click();
    await t(w, 'mt-pool-1').click();
    await expect(t(w, 'mt-unused')).toHaveCount(0);
    // 224 with patch 32 = 7 by 7; 448 with 32 = 14; 336 with 32 = 10 (320 used, 16 unused)
    await t(w, 'mt-size-336').click();
    await t(w, 'mt-patch-32').click();
    await expect(t(w, 'mt-grid')).toContainText('10 by 10 = 100 patches');
    await expect(t(w, 'mt-unused')).toContainText('last 16 pixel columns and rows');
    // 672 at 14 does not fit 2,048
    await t(w, 'mt-size-672').click();
    await t(w, 'mt-patch-14').click();
    await t(w, 'mt-pool-1').click();
    await t(w, 'mt-win-2048').click();
    await expect(t(w, 'mt-fit')).toContainText('Does not fit: 274 tokens too many');
    await t(w, 'mt-pool-2').click();
    await expect(t(w, 'mt-fit')).toContainText('594 of 2,048 tokens (29.0%)');
  });

  test('keyboard: the patch sliders move the outlined patch and keep their value when the grid changes', async ({ page }) => {
    await page.goto(URL);
    const w = root(page);
    await ready(w);
    await t(w, 'mt-all').click();
    const row = t(w, 'mt-row');
    await row.focus();
    await page.keyboard.press('Home');
    await expect(w).toContainText('Outlined patch (1,');
    await page.keyboard.press('ArrowRight');
    await expect(w).toContainText('Outlined patch (2,');
    await t(w, 'mt-size-224').click();
    await t(w, 'mt-patch-32').click();
    await expect(t(w, 'mt-grid')).toContainText('7 by 7 = 49 patches');
    await expect(w).toContainText('Outlined patch (2,');
    await expect(row).toHaveAttribute('max', '6');
  });

  test('nothing is wider than the widget at the phone width, and updates take under the phone budget at 4x CPU slowdown', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto(URL);
    const w = root(page);
    await ready(w);
    await t(w, 'mt-all').click();
    const wide = async () => page.evaluate(() => {
      const r0 = document.querySelector('[data-testid="mt-root"]') as HTMLElement;
      const box = r0.getBoundingClientRect();
      const out: string[] = [];
      for (const el of r0.querySelectorAll<HTMLElement>('*')) {
        const r = el.getBoundingClientRect();
        if (r.width > 0 && (r.right > box.right + 0.5 || r.left < box.left - 0.5)) out.push(String(el.className?.baseVal ?? el.className ?? el.tagName));
      }
      return out;
    });
    for (const [s, p, q, win] of [[672, 14, 1, 2048], [224, 32, 1, 8192], [336, 14, 4, 4096], [448, 16, 2, 2048]]) {
      await t(w, `mt-size-${s}`).click();
      await t(w, `mt-patch-${p}`).click();
      await t(w, `mt-pool-${q}`).click();
      await t(w, `mt-win-${win}`).click();
      expect(await wide(), `${s} ${p} ${q} ${win}`).toEqual([]);
    }
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    const time = (id: string) => page.evaluate(async (tid) => {
      const t0 = performance.now();
      (document.querySelector(`[data-testid="${tid}"]`) as HTMLElement).click();
      await new Promise((r) => requestAnimationFrame(() => r(null)));
      return performance.now() - t0;
    }, id);
    const dt1 = await time('mt-size-672');
    const dt2 = await time('mt-patch-16');
    const dt3 = await time('mt-pool-2');
    const dt4 = await time('mt-win-2048');
    const dt5 = await page.evaluate(async () => {
      const el = document.querySelector('[data-testid="mt-row"]') as HTMLInputElement;
      const t0 = performance.now();
      el.value = '20';
      el.dispatchEvent(new Event('input', { bubbles: true }));
      await new Promise((r) => requestAnimationFrame(() => r(null)));
      return performance.now() - t0;
    });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    console.log(`P10.E7 stepper: size ${dt1.toFixed(1)} ms, patch ${dt2.toFixed(1)} ms, merge ${dt3.toFixed(1)} ms, window ${dt4.toFixed(1)} ms, slider ${dt5.toFixed(1)} ms at 4x slowdown`);
    for (const d of [dt1, dt2, dt3, dt4, dt5]) expect(d).toBeLessThan(PHONE_MS);
  });
});

test.describe('P10.E7 cells and page', () => {
  test('Cells 1 to 3 print the numbers of the lesson', async ({ page }) => {
    test.skip(!process.env.NETWORK_TESTS, 'Downloads Pyodide from a CDN; set NETWORK_TESTS=1 to run.');
    await page.goto(URL);
    const runners = page.locator('.runner');
    for (const [k, exp] of [
      [0, ['patches (576, 588)', 'patch 1 ok: True', 'features (576, 64)', 'visual tokens (576, 128)', 'sequence (594, 128)', 'image share 0.97']],
      [1, [' 336   14    1   576  29%  15%   7%', ' 336   14    2   144   8%   4%   2%', ' 672   14    1  2304 113%  57%  28%', '576 + 18 fits 2048: True', '2304 + 18 fits 2048: False']],
      [2, ['34,560', '8,640', '3,840', '69,120', '14', '56', '128', '30 s 1500', '10 min 30000']],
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
    for (const i of info) { expect(i.max).toBeLessThanOrEqual(36); }
    expect(info[0].indented).toBe(true);
    expect(info[1].indented).toBe(true);
    expect(info[2].indented).toBe(true);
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

  test('numbers, names and quotations in the text match the plan', async ({ page }) => {
    await page.goto(URL);
    const text = ((await page.locator('main').textContent()) ?? '').replace(/−/g, '-').replace(/\s+/g, ' ');
    for (const s of ['594 tokens', '576', '1,089', '352,836', '20,979,712', '31,467,520', '4,198,400', '6.74 billion', '303.5 million', '0.31%',
      '90.92', '89.96', '595K', '158K', '58K', '23K', '77K', '558K', '665K', '40K', '2×10-3', '819,200', '471,859,200', '450 MiB', '1,792',
      '64', '188', '257', '54', '8.7 percentage points', '65.0', '56.3', '54.2%', 'late-fusion', '65,536', '8,192', '1,024 discrete tokens', '729', '34,560', '8,640', '3,840', '30,000', '1,500',
      'compatible visual tokenizer for the frozen LLM', 'can improve LLaVA', 'shared representational space from the start', 'Is there a chair in the image?',
      '594 576 18', 'Liu', 'Alayrac', 'Radford', 'Chameleon', 'Flamingo', 'BLIP-2', 'POPE', 'P10.E6', 'P10.G3', 'P10.C6', 'P10.D1', 'P10.E3', '4,442', '6,557,696', '2,880', '1,216', '45.8%']) {
      expect(text, s).toContain(s);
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
