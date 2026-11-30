import { test, expect, type Page, type Locator } from '@playwright/test';

const URL = '/math/information/information-and-surprise/';

/** Scroll a widget into view and wait until its JavaScript has loaded (Astro removes `ssr` from the island). */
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

const num = async (l: Locator) => parseFloat((await l.textContent())!.replace('−', '-'));

async function open(page: Page) {
  const errors = watchErrors(page);
  await page.goto(URL);
  const w = page.locator('.widget.sc');
  await ready(w);
  return { w, errors };
}

/** Nothing in the widget may be wider than the widget, and SVG text must stay inside its SVG and not overlap. */
async function checkFits(w: Locator, label = '') {
  expect(await w.evaluate((el) => el.scrollWidth - el.clientWidth), `widget wider than its box ${label}`).toBeLessThanOrEqual(0);
  const bad = await w.evaluate((root) => {
    const out: string[] = [];
    for (const svgEl of root.querySelectorAll('svg')) {
      const svg = svgEl.getBoundingClientRect();
      const texts = [...svgEl.querySelectorAll('text')].filter((t) => (t.textContent ?? '').trim());
      const boxes = texts.map((t) => ({ s: (t.textContent ?? '').trim(), r: t.getBoundingClientRect() }));
      for (const b of boxes) if (b.r.left < svg.left - 1 || b.r.right > svg.right + 1) out.push(`outside: ${b.s}`);
      for (let i = 0; i < boxes.length; i++)
        for (let j = i + 1; j < boxes.length; j++) {
          const a = boxes[i].r, c = boxes[j].r;
          if (a.left < c.right - 0.5 && c.left < a.right - 0.5 && a.top < c.bottom - 0.5 && c.top < a.bottom - 0.5) out.push(`overlap: ${boxes[i].s} / ${boxes[j].s}`);
        }
    }
    return out;
  });
  expect(bad, label).toEqual([]);
}

test('P1.E1 lesson loads, fits the screen, and sits at the expected URL', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(URL);
  await expect(page.locator('h1')).toContainText('Information and surprise');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  await ready(page.locator('.widget.sc'));
  expect(errors).toEqual([]);
});

test('P1.E1 one event: the numbers quoted in the lesson', async ({ page }) => {
  const { w, errors } = await open(page);
  const cases: Array<[string, number, number, string]> = [
    ['coin', 1, 0.693, '1 in 2'],
    ['die', 2.585, 1.792, '1 in 6'],
    ['k1024', 10, 6.931, '1 in 1,024'],
    ['right', 0.0145, 0.0101, '1 in 1.01'],
    ['wrong', 6.644, 4.605, '1 in 100'],
  ];
  for (const [key, bits, nats, onein] of cases) {
    await w.getByTestId(`sc-ev-${key}`).click();
    expect(await num(w.getByTestId('sc-bits'))).toBeCloseTo(bits, 3);
    expect(await num(w.getByTestId('sc-nats'))).toBeCloseTo(nats, 3);
    await expect(w.getByTestId('sc-onein')).toHaveText(onein);
  }
  expect(errors).toEqual([]);
});

test('P1.E1 one event: statuses for the special settings', async ({ page }) => {
  const { w } = await open(page);
  const st = w.getByTestId('sc-status');
  await w.getByTestId('sc-handle').focus();
  await page.keyboard.press('End');
  await expect(st).toContainText('p = 1: the event was certain');
  await expect(w.getByTestId('sc-bits')).toHaveText('0');
  await page.keyboard.press('Home');
  await expect(st).toContainText('p = 1/1024');
  await expect(st).toContainText('without limit');
  await expect(w.getByTestId('sc-flips')).toHaveText('10');
  await w.getByTestId('sc-ev-coin').click();
  await expect(st).toContainText('exactly 1 bit ');
  await w.getByTestId('sc-handle').focus();
  await page.keyboard.press('PageDown');
  await expect(st).toContainText('p = 1/4: exactly 2 bits');
  await w.getByTestId('sc-ev-right').click();
  await expect(st).toContainText('hardly surprised');
  await w.getByTestId('sc-ev-wrong').click();
  await expect(st).toContainText('very surprised');
});

test('P1.E1 one event: keyboard steps, slider, dragging and units', async ({ page }) => {
  const { w } = await open(page);
  const handle = w.getByTestId('sc-handle');
  await handle.focus();
  // 0.5 -> Page Up is a doubling: 1 (capped at p = 1).
  await page.keyboard.press('PageUp');
  await expect(w.getByTestId('sc-p')).toHaveText('1');
  await page.keyboard.press('PageDown');
  expect(await num(w.getByTestId('sc-bits'))).toBeCloseTo(1, 6);
  await page.keyboard.press('ArrowLeft');
  expect(await num(w.getByTestId('sc-bits'))).toBeCloseTo(1.1, 3);
  // The slider is linear in bits: 900 is p = 1/2, 700 is 1/8.
  await w.locator('input[type=range]').fill('700');
  expect(await num(w.getByTestId('sc-bits'))).toBeCloseTo(3, 6);
  await expect(w.getByTestId('sc-status')).toContainText('p = 1/8: exactly 3 bits');
  await w.locator('input[type=range]').fill('0');
  await expect(w.getByTestId('sc-p')).toHaveText('0.000977');
  // Dragging on the plot sets p.
  const box = (await w.getByTestId('sc-grab').boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.5);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.75, box.y + box.height * 0.5, { steps: 4 });
  await page.mouse.up();
  const p = await num(w.getByTestId('sc-p'));
  expect(p).toBeGreaterThan(0.45);
  expect(p).toBeLessThan(0.8);
  // Units change the axis and the plot but not the readouts.
  await w.getByTestId('sc-ev-coin').click();
  await w.getByTestId('sc-base-nats').click();
  await expect(w).toHaveAttribute('data-base', 'nats');
  await expect(w.locator('svg').first()).toHaveAttribute('aria-label', /in nats/);
  expect(await num(w.getByTestId('sc-bits'))).toBeCloseTo(1, 6);
  expect(await num(w.getByTestId('sc-nats'))).toBeCloseTo(0.693, 3);
});

test('P1.E1 two events: surprises add, and the two bars match', async ({ page }) => {
  const { w } = await open(page);
  await w.getByTestId('sc-panel-two').click();
  // Default: 1/2 and 1/4 give 1 + 2 = 3 bits.
  expect(await num(w.getByTestId('sc-i1'))).toBeCloseTo(1, 3);
  expect(await num(w.getByTestId('sc-i2'))).toBeCloseTo(2, 3);
  expect(await num(w.getByTestId('sc-sum'))).toBeCloseTo(3, 3);
  expect(await num(w.getByTestId('sc-both'))).toBeCloseTo(3, 3);
  await expect(w.getByTestId('sc-pboth')).toHaveText('0.125');
  await expect(w.getByTestId('sc-status2')).toContainText('independent');
  const cases: Array<[string, number]> = [['hh', 2], ['cd', 3.585], ['rare', 10]];
  for (const [key, total] of cases) {
    await w.getByTestId(`sc-pair-${key}`).click();
    expect(await num(w.getByTestId('sc-sum'))).toBeCloseTo(total, 3);
    expect(await num(w.getByTestId('sc-both'))).toBeCloseTo(total, 3);
    expect(await num(w.getByTestId('sc-flips2'))).toBeCloseTo(total, 2);
  }
  // The two bars have the same width.
  const widths = await w.locator('.bars .row').evaluateAll((rows) => rows.slice(2).map((r) => {
    const segs = [...r.querySelectorAll('.seg')] as HTMLElement[];
    return segs.reduce((a, s) => a + s.getBoundingClientRect().width, 0);
  }));
  expect(Math.abs(widths[0] - widths[1])).toBeLessThan(1);
  // A certain event adds nothing.
  await w.locator('input[type=range]').nth(0).fill('1000');
  expect(await num(w.getByTestId('sc-i1'))).toBe(0);
  await expect(w.getByTestId('sc-status2')).toContainText('adds 0');
  // Nats: every bar scales by ln 2.
  await w.getByTestId('sc-base-nats').click();
  expect(await num(w.getByTestId('sc-both'))).toBeCloseTo(5 * Math.LN2, 2);
});

test('P1.E1 widget fits at several settings in both panels and both units', async ({ page }) => {
  const { w } = await open(page);
  await checkFits(w, 'start');
  for (const base of ['bits', 'nats']) {
    await w.getByTestId(`sc-base-${base}`).click();
    for (const key of ['coin', 'die', 'k1024', 'right', 'wrong']) {
      await w.getByTestId(`sc-ev-${key}`).click();
      await checkFits(w, `${base} ${key}`);
    }
    await w.getByTestId('sc-handle').focus();
    await page.keyboard.press('PageDown');
    await checkFits(w, `${base} moved`);
    await w.getByTestId('sc-panel-two').click();
    for (const key of ['hh', 'cd', 'rare']) {
      await w.getByTestId(`sc-pair-${key}`).click();
      await checkFits(w, `${base} pair ${key}`);
    }
    await w.getByTestId('sc-panel-one').click();
  }
});
