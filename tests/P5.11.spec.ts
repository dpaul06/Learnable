import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';

const URL = '/vision/object-detection-basics/';
// Reference data from torchvision 0.24.1 (see lesson-plans/P5.11.md): the twelve boxes of the NMS scene, the kept indices of
// ops.nms (all classes) and ops.batched_nms (per class) for thresholds 0.10 to 0.90, and the pairwise IoU matrix.
type Ref = { boxes: number[][]; scores: number[]; cls: number[]; nms: Record<string, { agn: number[]; cls: number[] }>; iou: number[][] };
const REF: Ref = JSON.parse(readFileSync('tests/data/P5.11-nms-expected.json', 'utf8'));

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
async function openIou(page: Page) {
  await page.goto(URL);
  const w = page.locator('[data-testid="iou-root"]');
  await ready(w);
  return w;
}
async function openNms(page: Page) {
  await page.goto(URL);
  const w = page.locator('[data-testid="nms-root"]');
  await ready(w);
  return w;
}
const t = (w: Locator, id: string) => w.locator(`[data-testid="${id}"]`);
const attr = async (w: Locator, a: string) => JSON.parse((await w.getAttribute(a)) ?? 'null');
const preset = (w: Locator, id: string) => t(w, `iou-preset-${id}`).click();
const ref = (a: number[], b: number[]) => {
  const iw = Math.min(a[2], b[2]) - Math.max(a[0], b[0]);
  const ih = Math.min(a[3], b[3]) - Math.max(a[1], b[1]);
  const inter = iw > 0 && ih > 0 ? iw * ih : 0;
  return inter / ((a[2] - a[0]) * (a[3] - a[1]) + (b[2] - b[0]) * (b[3] - b[1]) - inter);
};

test('P5.11: IoU presets give the torchvision values', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await openIou(page);
  const want: [string, string, number, number][] = [
    ['partial-overlap', '0.333', 800, 2400],
    ['no-overlap', '0', 0, 3200],
    ['touching-edges', '0', 0, 3200 + 0],
    ['one-inside-the-other', '0.25', 400, 1600],
    ['identical', '1', 1600, 1600],
    ['shifted-by-a-third', '0.5', 1536, 3072],
  ];
  for (const [id, iou, inter, union] of want) {
    await preset(w, id);
    expect(await t(w, 'iou-value').innerText(), id).toBe(iou);
    expect(await w.getAttribute('data-inter'), id).toBe(String(inter));
    if (id !== 'touching-edges' && id !== 'no-overlap') expect(await w.getAttribute('data-union'), id).toBe(String(union));
  }
  // touching edges: the width is exactly 0 and the readout says the boxes share no area
  await preset(w, 'touching-edges');
  await expect(t(w, 'iou-readout')).toContainText('share no area');
  await expect(t(w, 'iou-inter')).toHaveCount(0);
  await preset(w, 'partial-overlap');
  await expect(t(w, 'iou-readout')).toContainText('20 × 40 = 800');
  await expect(t(w, 'iou-readout')).toContainText('1600 + 1600 − 800 = 2400');
  await expect(t(w, 'iou-readout')).toContainText('800 / 2400 = 0.333');
  await expect(t(w, 'iou-readout')).toContainText('below 0.5');
  await preset(w, 'shifted-by-a-third');
  await expect(t(w, 'iou-readout')).toContainText('0.5 or more');
  expect(await w.innerText()).not.toMatch(/NaN|Infinity/);
  expect(errors).toEqual([]);
});

test('P5.11: the keyboard and the buttons move and resize boxes, and the IoU equals the formula', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await openIou(page);
  const svg = t(w, 'iou-svg');
  await svg.focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Shift+ArrowDown');
  expect(await attr(w, 'data-a')).toEqual([11, 15, 51, 55]);
  await page.keyboard.press('b');
  await page.keyboard.press('ArrowLeft');
  expect(await attr(w, 'data-b')).toEqual([29, 10, 69, 50]);
  // resize mode: right and bottom edges
  await t(w, 'iou-mode-resize').click();
  await t(w, 'iou-right').click();
  await t(w, 'iou-down').click();
  expect(await attr(w, 'data-b')).toEqual([29, 10, 70, 51]);
  await t(w, 'iou-mode-move').click();
  // clamping: a box cannot leave the picture
  await t(w, 'iou-sel-A').click();
  for (let i = 0; i < 30; i++) await t(w, 'iou-left').click();
  expect((await attr(w, 'data-a'))[0]).toBe(0);
  const a = await attr(w, 'data-a'), b = await attr(w, 'data-b');
  expect(Number(await w.getAttribute('data-iou'))).toBeCloseTo(Math.round(ref(a, b) * 1000) / 1000, 3);
  // focus stays on the button that was pressed
  await t(w, 'iou-left').focus();
  await t(w, 'iou-left').press('Enter');
  expect(await page.evaluate(() => document.activeElement?.getAttribute('data-testid'))).toBe('iou-left');
  expect(errors).toEqual([]);
});

test('P5.11: dragging a box and a corner changes it (mouse and pointer events)', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await openIou(page);
  const svg = t(w, 'iou-svg');
  await svg.scrollIntoViewIfNeeded();
  const bb = (await svg.boundingBox())!;
  // viewBox is -10 -6 116 116: user unit u maps to (u + 10) * bb.width / 116
  const px = (x: number) => bb.x + ((x + 10) * bb.width) / 116;
  const py = (y: number) => bb.y + ((y + 6) * bb.height) / 116;
  // drag box B (centre of the part outside A) by +10, +20 units
  await page.mouse.move(px(62), py(30));
  await page.mouse.down();
  await page.mouse.move(px(72), py(50), { steps: 4 });
  await page.mouse.up();
  const b = await attr(w, 'data-b');
  expect(b[2] - b[0]).toBe(40);
  expect(b).toEqual([40, 30, 80, 70]);
  expect(await w.getAttribute('data-sel')).toBe('B');
  // drag the bottom-right corner dot of B by +10 units in x
  const hit = t(w, 'iou-handle-3');
  const hb = (await hit.boundingBox())!;
  await page.mouse.move(hb.x + hb.width / 2, hb.y + hb.height / 2);
  await page.mouse.down();
  await page.mouse.move(hb.x + hb.width / 2 + (10 * bb.width) / 116, hb.y + hb.height / 2, { steps: 4 });
  await page.mouse.up();
  const b2 = await attr(w, 'data-b');
  expect(b2).toEqual([40, 30, 90, 70]);
  expect(errors).toEqual([]);
});

test('P5.11: NMS steps equal torchvision nms and batched_nms for 17 thresholds', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await openNms(page);
  // the widget and the reference use the same twelve boxes in the same order (highest score first)
  expect(REF.scores).toEqual([...REF.scores].sort((x, y) => y - x));
  const out: { thr: string; mode: string; kept: number[]; steps: number }[] = [];
  for (const thr of Object.keys(REF.nms)) {
    for (const mode of ['cls', 'agn']) {
      await t(w, mode === 'cls' ? 'nms-perclass' : 'nms-agnostic').click();
      await t(w, 'nms-slider').fill(thr);
      expect(await t(w, 'nms-thr').innerText()).toBe(Number(thr).toFixed(2));
      await t(w, 'nms-end').click();
      expect(await w.getAttribute('data-kind')).toBe('done');
      out.push({ thr, mode, kept: await attr(w, 'data-kept'), steps: Number(await w.getAttribute('data-step')) });
    }
  }
  for (const o of out) expect(o.kept, `${o.mode} ${o.thr}`).toEqual((REF.nms[o.thr] as any)[o.mode]);
  expect(errors).toEqual([]);
});

test('P5.11: step by step, the keep and compare steps follow the algorithm and show the torchvision IoUs', async ({ page }) => {
  const w = await openNms(page);
  await t(w, 'nms-perclass').click();
  await t(w, 'nms-slider').fill('0.5');
  expect(await w.getAttribute('data-step')).toBe('0');
  expect(await w.getAttribute('data-kind')).toBe('start');
  await t(w, 'nms-next').click();
  expect(await w.getAttribute('data-kind')).toBe('keep');
  // per class starts with the circles: the best circle is box 3 (index 2)
  await expect(t(w, 'nms-msg')).toContainText('Keep box 3 (circle, score 0.88)');
  await t(w, 'nms-next').click();
  expect(await w.getAttribute('data-kind')).toBe('compare');
  const st = await attr(w, 'data-status');
  // box 6 (idx 5, IoU 0.75 with box 3) and box 5 (idx 4, 0.42) is kept; box 8 (idx 7) kept
  expect(st[5]).toBe('removed');
  expect(st[4]).toBe('pending');
  await expect(t(w, 'nms-row-5')).toContainText(`IoU with #3 = ${REF.iou[5][2].toFixed(2)}`);
  await expect(t(w, 'nms-row-4')).toContainText(`IoU with #3 = ${REF.iou[4][2].toFixed(2)}`);
  await expect(t(w, 'nms-row-5')).toContainText('removed by #3');
  // back undoes a step
  await t(w, 'nms-back').click();
  expect(await w.getAttribute('data-kind')).toBe('keep');
  // changing the threshold restarts
  await t(w, 'nms-slider').fill('0.3');
  expect(await w.getAttribute('data-step')).toBe('0');
  // the claims of the lesson text
  await t(w, 'nms-end').click();
  let kept = (await attr(w, 'data-kept')) as number[];
  expect(kept).toEqual([0, 1, 2, 9, 10, 11]); // 0.30 per class: second circle has no box (boxes 5 and 8 gone)
  await t(w, 'nms-slider').fill('0.4');
  await t(w, 'nms-end').click();
  kept = await attr(w, 'data-kept');
  expect(kept).toContain(7);
  expect(kept).not.toContain(4);
  await t(w, 'nms-agnostic').click();
  await t(w, 'nms-slider').fill('0.25');
  await t(w, 'nms-end').click();
  kept = await attr(w, 'data-kept');
  expect(kept).not.toContain(2);
  expect(kept).not.toContain(5);
  expect(kept).not.toContain(9);
  await t(w, 'nms-perclass').click();
  await t(w, 'nms-slider').fill('0.9');
  await t(w, 'nms-end').click();
  expect((await attr(w, 'data-kept')).length).toBe(12);
});

test('P5.11: NMS buttons keep focus, the labels do not overlap, no NaN', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await openNms(page);
  await t(w, 'nms-end').click();
  expect(await page.evaluate(() => document.activeElement?.getAttribute('data-testid'))).toBe('nms-end');
  await t(w, 'nms-next').focus();
  await t(w, 'nms-next').press('Enter');
  expect(await page.evaluate(() => document.activeElement?.getAttribute('data-testid'))).toBe('nms-next');
  // label pills never overlap each other
  const boxes: { x: number; y: number; w: number; h: number }[] = await w.locator('svg.scene rect.lb').evaluateAll((els) =>
    els.map((e) => { const b = (e as SVGGraphicsElement).getBBox(); return { x: b.x, y: b.y, w: b.width, h: b.height }; }));
  expect(boxes.length).toBe(12);
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
    const a = boxes[i], b = boxes[j];
    const hit = a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
    expect(hit, `labels ${i + 1} and ${j + 1}`).toBe(false);
  }
  expect(await w.innerText()).not.toMatch(/NaN|Infinity/);
  // the widget fits the viewport width
  const wb = (await w.boundingBox())!;
  const vw = page.viewportSize()!.width;
  expect(wb.x + wb.width).toBeLessThanOrEqual(vw + 1);
  expect(errors).toEqual([]);
});

test('P5.11: the IoU widget fits a phone, in dark mode too', async ({ page }) => {
  const w = await openIou(page);
  await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'));
  const wb = (await w.boundingBox())!;
  expect(wb.x + wb.width).toBeLessThanOrEqual(page.viewportSize()!.width + 1);
  const scroll = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
  expect(scroll).toBe(true);
});
