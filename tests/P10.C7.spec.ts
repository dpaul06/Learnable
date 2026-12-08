import { test, expect, type Page, type Locator } from '@playwright/test';

const URL = '/llm/modern-architecture/state-space-models-and-alternatives/';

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

async function open(page: Page, id: string) {
  await page.goto(URL);
  const w = page.locator(`[data-testid="${id}"]`);
  await ready(w);
  return w;
}
async function setRange(w: Locator, label: string, value: number) {
  const input = w.locator('.slider', { hasText: label }).locator('input[type="range"]');
  await input.evaluate((el, v) => {
    (el as HTMLInputElement).value = String(v);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }, value);
}

// Expected numbers come from lesson-plans/P10.C7.md (python3: verify.py and widget_check.py in the scratchpad).
test.describe('P10.C7 scan against attention widget', () => {
  test('starts at t = 24, N = 16: cache 3072 numbers, state 2048, steps 6144 and 10240 FLOPs', async ({ page }) => {
    const errors = watchErrors(page);
    const w = await open(page, 'ssm-root');
    await expect(w).toHaveAttribute('data-t', '24');
    await expect(w).toHaveAttribute('data-n', '16');
    await expect(t(w, 'ssm-cache')).toHaveText('3,072 numbers');
    await expect(t(w, 'ssm-state')).toHaveText('2,048 numbers');
    await expect(t(w, 'ssm-attn-step')).toHaveText('6,144 FLOPs');
    await expect(t(w, 'ssm-ssm-step')).toHaveText('10,240 FLOPs');
    await setRange(w, 'Tokens read so far', 1);
    await expect(t(w, 'ssm-cache')).toHaveText('128 numbers');
    await expect(t(w, 'ssm-attn-step')).toHaveText('256 FLOPs');
    expect(errors).toEqual([]);
  });

  test('t = 16 equal memory, t = 17 cache larger, t = 40 equal step work, t = 64 numbers', async ({ page }) => {
    const w = await open(page, 'ssm-root');
    await setRange(w, 'Tokens read so far', 16);
    await expect(t(w, 'ssm-cache')).toHaveText('2,048 numbers');
    await expect(t(w, 'ssm-note')).toContainText('no larger than the state');
    await setRange(w, 'Tokens read so far', 17);
    await expect(t(w, 'ssm-cache')).toHaveText('2,176 numbers');
    await expect(t(w, 'ssm-note')).toContainText('passed it at t = 17');
    await setRange(w, 'Tokens read so far', 40);
    await expect(t(w, 'ssm-attn-step')).toHaveText('10,240 FLOPs');
    await expect(t(w, 'ssm-ssm-step')).toHaveText('10,240 FLOPs');
    await expect(t(w, 'ssm-note')).toContainText('costs no more');
    await setRange(w, 'Tokens read so far', 41);
    await expect(t(w, 'ssm-note')).toContainText('from t = 41');
    await setRange(w, 'Tokens read so far', 64);
    await expect(t(w, 'ssm-cache')).toHaveText('8,192 numbers');
    await expect(t(w, 'ssm-attn-step')).toHaveText('16,384 FLOPs');
    await expect(t(w, 'ssm-attn-total')).toHaveText('532,480 FLOPs');
    await expect(t(w, 'ssm-ssm-total')).toHaveText('655,360 FLOPs');
    await expect(t(w, 'ssm-state')).toHaveText('2,048 numbers');
  });

  test('N = 4: state 512, cache passes it at t = 5 and the step cost at t = 11', async ({ page }) => {
    const w = await open(page, 'ssm-root');
    await t(w, 'ssm-n-4').click();
    await expect(t(w, 'ssm-state')).toHaveText('512 numbers');
    await expect(t(w, 'ssm-ssm-step')).toHaveText('2,560 FLOPs');
    await setRange(w, 'Tokens read so far', 6);
    await expect(t(w, 'ssm-note')).toContainText('passed it at t = 5');
    await setRange(w, 'Tokens read so far', 11);
    await expect(t(w, 'ssm-note')).toContainText('from t = 11');
  });

  test('bars: cache bar grows with t, state bar stays the same width', async ({ page }) => {
    const w = await open(page, 'ssm-root');
    const width = async (id: string) => Number(await t(w, id).getAttribute('width'));
    const s1 = await width('ssm-bar-state');
    await setRange(w, 'Tokens read so far', 32);
    expect(await width('ssm-bar-state')).toBeCloseTo(s1, 5);
    expect(await width('ssm-bar-cache')).toBeCloseTo(32 * 4.7, 3);
    // 16 units for the state at N = 16
    expect(s1).toBeCloseTo(16 * 4.7, 3);
  });

  test('step buttons and keyboard', async ({ page }) => {
    const w = await open(page, 'ssm-root');
    await t(w, 'ssm-next').click();
    await expect(w).toHaveAttribute('data-t', '25');
    await expect(t(w, 'ssm-next')).toBeFocused();
    await t(w, 'ssm-back').click();
    await t(w, 'ssm-back').click();
    await expect(w).toHaveAttribute('data-t', '23');
    await t(w, 'ssm-n-8').focus();
    await page.keyboard.press('Enter');
    await expect(w).toHaveAttribute('data-n', '8');
    await t(w, 'ssm-n-16').focus();
    await page.keyboard.press('Space');
    await expect(w).toHaveAttribute('data-n', '16');
  });

  test('Play steps by itself and stops; Lite Mode hides Play and the Play button never animates', async ({ page }) => {
    const w = await open(page, 'ssm-root');
    await t(w, 'ssm-play').click();
    await expect(w).toHaveAttribute('data-playing', 'true');
    await page.waitForTimeout(1000);
    const tt = Number(await w.getAttribute('data-t'));
    expect(tt).toBeGreaterThan(26);
    await t(w, 'ssm-play').click();
    await expect(w).toHaveAttribute('data-playing', 'false');
    await page.evaluate(() => {
      document.documentElement.dataset.lite = 'true';
      window.dispatchEvent(new Event('lml-lite-change'));
    });
    await expect(t(w, 'ssm-play')).toHaveCount(0);
  });

  test('fits at 360 px and updates in well under 300 ms', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    const w = await open(page, 'ssm-root');
    const box = await w.boundingBox();
    expect(box!.width).toBeLessThanOrEqual(360);
    const scrollW = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(scrollW).toBeLessThanOrEqual(360);
    const ms = await page.evaluate(async () => {
      const root = document.querySelector('[data-testid="ssm-root"]')!;
      const b = root.querySelector('[data-testid="ssm-next"]') as HTMLButtonElement;
      const c = root.querySelector('[data-testid="ssm-n-4"]') as HTMLButtonElement;
      const t0 = performance.now();
      for (let i = 0; i < 10; i++) {
        (i % 2 ? c : b).click();
        await new Promise((r) => requestAnimationFrame(() => r(null)));
      }
      return (performance.now() - t0) / 10;
    });
    expect(ms).toBeLessThan(300);
  });

  test('every SVG text stays inside the viewBox', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    const w = await open(page, 'ssm-root');
    await setRange(w, 'Tokens read so far', 64);
    const bad = await w.locator('svg.plot').evaluate((svg) => {
      const s = svg as unknown as SVGSVGElement;
      const vb = s.viewBox.baseVal;
      const out: string[] = [];
      s.querySelectorAll('text').forEach((tx) => {
        const b = (tx as SVGTextElement).getBBox();
        if (b.x < -0.5 || b.x + b.width > vb.width + 0.5) out.push(`${tx.textContent} ${b.x.toFixed(1)} ${(b.x + b.width).toFixed(1)}`);
      });
      return out;
    });
    expect(bad).toEqual([]);
  });
});

test.describe('P10.C7 weight table widget', () => {
  test('fixed Δ = 0.5, step 6: output 0.7153, constant diagonals, one kernel is exact', async ({ page }) => {
    const errors = watchErrors(page);
    const w = await open(page, 'wt-root');
    await expect(w).toHaveAttribute('data-mode', 'fixed');
    await expect(t(w, 'wt-yrec')).toHaveText('0.7153');
    await expect(t(w, 'wt-yrow')).toHaveText('0.7153');
    await expect(t(w, 'wt-difftable')).toHaveText('0.0000');
    await expect(t(w, 'wt-diffconv')).toHaveText('0.0000');
    await expect(t(w, 'wt-toeplitz')).toHaveText('yes');
    for (const [s, v] of [[0, '0.03'], [1, '0.05'], [2, '0.09'], [3, '0.14'], [4, '0.24'], [5, '0.39']] as const) {
      await expect(t(w, `wt-m-5-${s}`)).toHaveText(v);
    }
    expect(errors).toEqual([]);
  });

  test('selective at Δ = 0.5: first column 0.86 0.82 0.78 0.11 0.10 0.01, one kernel is off by 1.3421', async ({ page }) => {
    const w = await open(page, 'wt-root');
    await t(w, 'wt-selective').click();
    await expect(w).toHaveAttribute('data-mode', 'selective');
    const col = ['0.86', '0.82', '0.78', '0.11', '0.10', '0.01'];
    for (let r = 0; r < 6; r++) await expect(t(w, `wt-m-${r}-0`)).toHaveText(col[r]);
    await expect(t(w, 'wt-d-0')).toHaveText('2.00');
    await expect(t(w, 'wt-d-1')).toHaveText('0.05');
    await expect(t(w, 'wt-difftable')).toHaveText('0.0000');
    await expect(t(w, 'wt-diffconv')).toHaveText('1.3421');
    await expect(t(w, 'wt-toeplitz')).toHaveText('no');
    await expect(t(w, 'wt-yrec')).toHaveText('1.1009');
  });

  test('Δ slider and output-step slider', async ({ page }) => {
    const w = await open(page, 'wt-root');
    await setRange(w, 'Base step', 1);
    await expect(t(w, 'wt-m-3-0')).toHaveText('0.03');
    await setRange(w, 'Output step', 4);
    await expect(t(w, 'wt-yrec')).toHaveText('1.2957');
    await expect(w).toHaveAttribute('data-row', '4');
  });

  test('keyboard: mode buttons are focusable and Space or Enter selects', async ({ page }) => {
    const w = await open(page, 'wt-root');
    await t(w, 'wt-selective').focus();
    await page.keyboard.press('Enter');
    await expect(w).toHaveAttribute('data-mode', 'selective');
    await t(w, 'wt-fixed').focus();
    await page.keyboard.press('Space');
    await expect(w).toHaveAttribute('data-mode', 'fixed');
    await expect(t(w, 'wt-fixed')).toBeFocused();
  });

  test('fits at 360 px, text inside the viewBox, updates in under 300 ms', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    const w = await open(page, 'wt-root');
    const box = await w.boundingBox();
    expect(box!.width).toBeLessThanOrEqual(360);
    const scrollW = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(scrollW).toBeLessThanOrEqual(360);
    const bad = await w.locator('svg.plot').evaluate((svg) => {
      const s = svg as unknown as SVGSVGElement;
      const vb = s.viewBox.baseVal;
      const out: string[] = [];
      s.querySelectorAll('text').forEach((tx) => {
        const b = (tx as SVGTextElement).getBBox();
        if (b.x < -0.5 || b.x + b.width > vb.width + 0.5) out.push(`${tx.textContent} ${b.x.toFixed(1)} ${(b.x + b.width).toFixed(1)}`);
      });
      return out;
    });
    expect(bad).toEqual([]);
    const ms = await page.evaluate(async () => {
      const root = document.querySelector('[data-testid="wt-root"]')!;
      const a = root.querySelector('[data-testid="wt-selective"]') as HTMLButtonElement;
      const b = root.querySelector('[data-testid="wt-fixed"]') as HTMLButtonElement;
      const t0 = performance.now();
      for (let i = 0; i < 10; i++) {
        (i % 2 ? b : a).click();
        await new Promise((r) => requestAnimationFrame(() => r(null)));
      }
      return (performance.now() - t0) / 10;
    });
    expect(ms).toBeLessThan(300);
  });
});

test.describe('P10.C7 lesson page', () => {
  test('the text quotes the numbers of the lesson', async ({ page }) => {
    await page.goto(URL);
    const body = (await page.locator('main').innerText()).replace(/\s+/g, ' ');
    for (const s of ['0.6065', '0.3935', '0.8747', '4,294,967,296', '3,670,016', '7,340,032', '536,870,912', '532,480', '655,360', '18.3', '97.0', '99.8', '469', '1,048,576', '63.3', '20.95']) {
      expect(body).toContain(s);
    }
  });

  test('Python cells print the numbers of the lesson', async ({ page }) => {
    test.skip(!process.env.NETWORK_TESTS, 'Downloads Pyodide from a CDN; set NETWORK_TESTS=1 to run.');
    await page.goto(URL);
    const runners = page.locator('.runner');
    const first = runners.nth(0);
    await ready(first);
    await first.getByRole('button', { name: /Run/ }).click();
    const out1 = first.locator('.runner-out');
    for (const e of ['abar, bbar: 0.6065 0.3935', '[0.393 0.239 0.145 0.088 0.053 0.032]', '[0.393 0.239 0.145 0.875 0.531 0.715]', 'same: True']) {
      await expect(out1).toContainText(e, { timeout: 90_000 });
    }
    const second = runners.nth(1);
    await ready(second);
    await second.getByRole('button', { name: /Run/ }).click();
    const out2 = second.locator('.runner-out');
    for (const e of ['3 0.6146 7.0000', '30 0.0000 7.0000']) {
      await expect(out2).toContainText(e, { timeout: 90_000 });
    }
  });

  test('code lines are short enough for a 360 px phone', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto(URL);
    const lens = await page.evaluate(() => {
      const out: { where: string; n: number; text: string }[] = [];
      document.querySelectorAll('main pre code').forEach((c) => {
        const inTab = !!c.closest('.depth, [role="tabpanel"], details');
        const lim = inTab ? 33 : 38;
        (c.textContent ?? '').split('\n').forEach((l) => { if (l.length > lim) out.push({ where: inTab ? 'tab' : 'main', n: l.length, text: l }); });
      });
      return out;
    });
    expect(lens).toEqual([]);
  });
});
