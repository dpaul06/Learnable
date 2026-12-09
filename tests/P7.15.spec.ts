import { test, expect, type Page, type Locator } from '@playwright/test';
import { windowCount, convLength, IMAGE_T, VIDEO_T, AUDIO_FRAMES, AUDIO_T, SERIES_T, DOMAINS } from '../src/widgets/transformers/beyondTextFns';
import { PHONE_MS } from './phone-budget';

const URL = '/transformers/transformers-beyond-text/';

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

async function open(page: Page) {
  await page.goto(URL);
  const w = page.locator('[data-testid="bt-root"]');
  await ready(w);
  return w;
}

test('P7.15: the token counts of the lesson', () => {
  expect(IMAGE_T).toBe(196);
  expect(VIDEO_T).toBe(3136);
  expect(AUDIO_FRAMES).toBe(3000);
  expect(AUDIO_T).toBe(1500);
  expect(SERIES_T).toBe(64);
  expect(windowCount(512, 16, 8)).toBe(63);
  expect(windowCount(1000, 20, 10)).toBe(99);
  expect(windowCount(720, 24, 12)).toBe(59);
  expect(Math.floor((720 - 24) / 12) + 2).toBe(60);
  expect(convLength(1200, 3, 1, 1)).toBe(1200);
  expect(convLength(1200, 3, 2, 1)).toBe(600);
  expect(2 * 16 * 16 * 3).toBe(1536);
  expect(3136 ** 2).toBe(9834496);
  expect(9834496 / 196 ** 2).toBe(256);
  expect(512 ** 2 / 64 ** 2).toBe(64);
  expect(12 * 3136 ** 2 * 2 / 1e6).toBeCloseTo(236.03, 2);
  expect(12 * 6272 ** 2 * 2 / 1e6).toBeCloseTo(944.11, 2);
  expect(12 * 1500 ** 2 * 2 / 1e6).toBe(54);
  expect(12 * 3000 ** 2 * 2 / 1e6).toBe(216);
  expect(6 * 768).toBe(4608);
  expect(12 / 3 * 100).toBe(400);
  expect(3 * 16 * 16 * 3).toBe(2304);
  expect(Math.round(720 ** 2 / 59 ** 2)).toBe(149);
  // the figure's drawn T agrees with the computed one
  const drawn = Object.fromEntries(DOMAINS.map((d) => [d.id, d.tText]));
  expect(drawn.image).toBe('T = 196');
  expect(drawn.video).toBe('T = 3,136');
  expect(drawn.audio).toBe('T = 1,500');
  expect(drawn.series).toBe('T = 64');
});

test('P7.15: figure selector, token cards and keyboard', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page);
  await expect(t(w, 'bt-btn-image')).toHaveAttribute('aria-pressed', 'true');
  await expect(t(w, 'bt-lane-image')).toHaveAttribute('data-selected', 'true');
  await expect(t(w, 'bt-card')).toContainText('768 numbers');
  for (const d of DOMAINS) {
    await ready(w);
    await t(w, `bt-btn-${d.id}`).click();
    await expect(t(w, `bt-btn-${d.id}`)).toHaveAttribute('aria-pressed', 'true');
    await expect(t(w, `bt-lane-${d.id}`)).toHaveAttribute('data-selected', 'true');
    await expect(t(w, 'bt-card')).toContainText(`Token card: ${d.name}`);
    for (const item of d.card) await expect(t(w, 'bt-card')).toContainText(item.text.slice(0, 20));
    const others = DOMAINS.filter((o) => o.id !== d.id);
    for (const o of others) await expect(t(w, `bt-lane-${o.id}`)).toHaveAttribute('data-selected', 'false');
  }
  await expect(t(w, 'bt-card')).toContainText('mask token');
  // keyboard: focus a button and press Enter / Space
  await t(w, 'bt-btn-audio').focus();
  await page.keyboard.press('Enter');
  await expect(t(w, 'bt-card')).toContainText('1,500 positions');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Space');
  await expect(t(w, 'bt-btn-series')).toHaveAttribute('aria-pressed', 'true');
  await expect(t(w, 'bt-card')).toContainText('64 for 512 steps');
  expect(errors).toEqual([]);
});

test('P7.15: the text quotes the numbers of the lesson', async ({ page }) => {
  await page.goto(URL);
  const body = (await page.locator('main').innerText()).replace(/\s+/g, ' ');
  for (const s of ['3,136', '9,834,496', '38,416', '1,536', '6,272', '236', '944.1', '3,000', '1,500', '680,000', '117,000', '125,000', '1,550', '262,144', '4,096', '4,608', '298', '149', '99']) expect(body).toContain(s);
});

test('P7.15: widget fits at 360 px, the page has no overflow, code blocks fit', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  const w = await open(page);
  const box = await w.locator('svg').boundingBox();
  expect(box!.width).toBeLessThanOrEqual(326);
  const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(over).toBeLessThanOrEqual(0);
  // SVG text stays readable: the drawing is scaled by at most about 1.02
  const scale = await w.locator('svg').evaluate((el) => (el as SVGSVGElement).getBoundingClientRect().width / 320);
  expect(scale).toBeGreaterThan(0.9);
  await page.getByRole('tab', { name: 'Code' }).first().click();
  for (const needle of ['prot = nn.Embedding(25, d)', 'audio   (2, 1500, 768)']) {
    const pre = page.locator('pre').filter({ hasText: needle }).first();
    await pre.scrollIntoViewIfNeeded();
    const fits = await pre.evaluate((el) => el.scrollWidth <= el.clientWidth + 1);
    expect(fits, needle).toBe(true);
  }
});

test('P7.15: SVG labels do not overlap', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  const w = await open(page);
  const boxes = await w.locator('svg text').evaluateAll((els) =>
    els.map((e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, s: e.textContent }; }));
  for (let i = 0; i < boxes.length; i++)
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i], b = boxes[j];
      const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
      const oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
      expect(ox > 0.5 && oy > 0.5, `${a.s} / ${b.s}`).toBe(false);
    }
});

test('P7.15: Python cells print the numbers of the lesson', async ({ page }) => {
  test.skip(!process.env.NETWORK_TESTS, 'Downloads Pyodide from a CDN; set NETWORK_TESTS=1 to run.');
  await page.goto(URL);
  const runners = page.locator('.runner');
  const run = async (i: number) => {
    await ready(runners.nth(i));
    await runners.nth(i).getByRole('button', { name: /Run/ }).click();
    return runners.nth(i).locator('.runner-out');
  };
  const o0 = await run(0);
  await expect(o0).toContainText('(196, 768)', { timeout: 90_000 });
  await expect(o0).toContainText('(63, 16)');
  await expect(o0).toContainText('(64, 16)');
  const o1 = await run(1);
  await expect(o1).toContainText('(298, 21)', { timeout: 90_000 });
  await expect(o1).toContainText('after a stride-2 conv: 149');
  const o2 = await run(2);
  await expect(o2).toContainText('video, 2-frame tubes: 3136, 236.0 MB', { timeout: 90_000 });
  await expect(o2).toContainText('T = 6d at d = 768: 4608');
});

test('P7.15: update time of the widget under 4x CPU throttling', async ({ page }) => {
  const w = await open(page);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await ready(w);
  const ms = await page.evaluate(async () => {
    const out: number[] = [];
    const root = document.querySelector('[data-testid="bt-root"]')!;
    const ids = ['video', 'audio', 'series', 'protein', 'image', 'audio'];
    for (const id of ids) {
      const btn = root.querySelector(`[data-testid="bt-btn-${id}"]`) as HTMLButtonElement;
      const t0 = performance.now();
      btn.click();
      await new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(res)));
      out.push(performance.now() - t0);
    }
    return out;
  });
  console.log('P7.15 update times (ms, 4x throttle):', ms.map((x) => Math.round(x)).join(' '));
  expect(Math.max(...ms)).toBeLessThan(PHONE_MS);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
});
