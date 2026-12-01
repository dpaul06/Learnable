import { test, expect, type Page, type Locator } from '@playwright/test';

const URL = '/math/information/entropy/';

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
  const w = page.locator('.widget.em');
  await ready(w);
  return { w, errors };
}

/** Nothing in the widget may be wider than the widget; SVG text stays inside its SVG and does not overlap; the cell rows do not overlap. */
async function checkFits(w: Locator, label = '') {
  expect(await w.evaluate((el) => el.scrollWidth - el.clientWidth), `widget wider than its box ${label}`).toBeLessThanOrEqual(0);
  const bad = await w.evaluate((root) => {
    const out: string[] = [];
    for (const svgEl of root.querySelectorAll('svg')) {
      const svg = svgEl.getBoundingClientRect();
      const texts = [...svgEl.querySelectorAll('text')].filter((t) => (t.textContent ?? '').trim());
      const boxes = texts.map((t) => ({ s: (t.textContent ?? '').trim(), r: t.getBoundingClientRect() }));
      for (const b of boxes) if (b.r.left < svg.left - 1 || b.r.right > svg.right + 1 || b.r.top < svg.top - 1 || b.r.bottom > svg.bottom + 1) out.push(`outside: ${b.s}`);
      for (let i = 0; i < boxes.length; i++)
        for (let j = i + 1; j < boxes.length; j++) {
          const a = boxes[i].r, c = boxes[j].r;
          if (a.left < c.right - 0.5 && c.left < a.right - 0.5 && a.top < c.bottom - 0.5 && c.top < a.bottom - 0.5) out.push(`overlap: ${boxes[i].s} / ${boxes[j].s}`);
        }
    }
    const wr = root.getBoundingClientRect();
    for (const row of root.querySelectorAll('.cells')) {
      const spans = [...row.querySelectorAll('span')];
      spans.forEach((s, i) => {
        const r = s.getBoundingClientRect();
        // the text itself (not the grid cell) must stay inside its own column
        const range = document.createRange();
        range.selectNodeContents(s);
        const t = range.getBoundingClientRect();
        if (t.left < r.left - 0.5 || t.right > r.right + 0.5) out.push(`cell text too wide: ${s.textContent}`);
        if (t.left < wr.left || t.right > wr.right) out.push(`cell outside widget: ${s.textContent}`);
        if (i > 0) {
          const pr = spans[i - 1].getBoundingClientRect();
          if (r.left < pr.right - 0.5) out.push('cells overlap');
        }
      });
    }
    return out;
  });
  expect(bad, label).toEqual([]);
}

test('P1.E2 lesson loads, fits the screen, and sits at the expected URL', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(URL);
  await expect(page.locator('h1')).toContainText('Entropy');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  await ready(page.locator('.widget.em'));
  expect(errors).toEqual([]);
});

test('P1.E2 bars: the numbers quoted in the lesson', async ({ page }) => {
  const { w, errors } = await open(page);
  const cases: Array<[string, number, number, number]> = [
    // preset, H bits, maximum bits, effective outcomes
    ['uniform', 2, 2, 4],
    ['certain', 0, 2, 1],
    ['coin', 0.469, 1, 1.38],
    ['dyadic', 1.75, 2, 3.36],
    ['peaked', 1.07, 2.322, 2.1],
    ['die', 2.585, 2.585, 6],
  ];
  for (const [key, h, mx, eff] of cases) {
    await w.getByTestId(`em-pre-${key}`).click();
    expect(await num(w.getByTestId('em-bits')), key).toBeCloseTo(h, 2);
    expect(await num(w.getByTestId('em-max')), key).toBeCloseTo(mx, 2);
    expect(await num(w.getByTestId('em-eff')), key).toBeCloseTo(eff, 2);
    expect(await num(w.getByTestId('em-nats')), key).toBeCloseTo(h * Math.LN2, 2);
  }
  // The halves: surprises 1, 2, 3, 3 and contributions 0.5, 0.5, 0.375, 0.375.
  await w.getByTestId('em-pre-dyadic').click();
  await expect(w.getByTestId('em-surprise')).toHaveText('1233');
  await expect(w.getByTestId('em-terms')).toHaveText('0.50.50.3750.375');
  await expect(w.getByTestId('em-status')).toContainText('power of ½');
  // 0.99 coin is covered in the second panel; here the 0.9 coin has surprises 0.15 and 3.32.
  await w.getByTestId('em-pre-coin').click();
  await expect(w.getByTestId('em-surprise')).toHaveText('0.153.32');
  expect(errors).toEqual([]);
});

test('P1.E2 bars: statuses for certain, uniform, zeros and the general case', async ({ page }) => {
  const { w } = await open(page);
  const st = w.getByTestId('em-status');
  await w.getByTestId('em-pre-certain').click();
  await expect(st).toContainText('H = 0 bits');
  await expect(st).toContainText('certain');
  await expect(w.getByTestId('em-surprise')).toContainText('∞');
  await w.getByTestId('em-pre-uniform').click();
  await expect(st).toContainText('H = log₂ 4 = 2 bits');
  await expect(st).toContainText('largest');
  await w.getByTestId('em-pre-die').click();
  await expect(st).toContainText('log₂ 6 = 2.585');
  // A uniform distribution over two of four bars: the zeros add nothing.
  await w.getByTestId('em-pre-uniform').click();
  await w.getByTestId('em-bar-0').focus();
  await page.keyboard.press('End'); // bar A = 1, others 0
  await expect(st).toContainText('H = 0 bits');
  await w.getByTestId('em-pre-coin').click(); // K = 2
  await w.locator('input[type=range]').fill('4');
  await expect(w.getByTestId('em-bits')).toHaveText('0.469'); // two zero bars were added
  await expect(st).toContainText('2 bars have p = 0');
  await expect(st).toContainText('add 0 to H');
  await w.getByTestId('em-pre-peaked').click();
  await expect(st).toContainText('of the maximum log₂ 5 = 2.322');
});

test('P1.E2 bars: K up adds zero bars, K down rescales', async ({ page }) => {
  const { w } = await open(page);
  await w.getByTestId('em-pre-dyadic').click();
  const slider = w.locator('input[type=range]');
  await slider.fill('8');
  await expect(w).toHaveAttribute('data-k', '8');
  expect(await num(w.getByTestId('em-bits'))).toBeCloseTo(1.75, 3); // unchanged
  expect(await num(w.getByTestId('em-max'))).toBeCloseTo(3, 6);
  await slider.fill('2');
  await expect(w).toHaveAttribute('data-k', '2');
  expect(await num(w.getByTestId('em-bits'))).toBeCloseTo(0.918, 3); // (2/3, 1/3)
  // Everything cut off: back to uniform.
  await w.getByTestId('em-pre-certain').click(); // K = 4, [1,0,0,0]
  await w.getByTestId('em-bar-0').focus();
  await page.keyboard.press('Home'); // bar A = 0, the others share 1 equally
  expect(await num(w.getByTestId('em-bits'))).toBeCloseTo(Math.log2(3), 3);
});

test('P1.E2 bars: keyboard on a bar, and the other bars rescale', async ({ page }) => {
  const { w } = await open(page);
  await w.getByTestId('em-pre-coin').click();
  const bar = w.getByTestId('em-bar-0');
  await bar.focus();
  for (let i = 0; i < 4; i++) await page.keyboard.press('PageDown');
  expect(parseFloat((await bar.getAttribute('aria-valuenow'))!)).toBeCloseTo(0.5, 6);
  expect(parseFloat((await w.getByTestId('em-bar-1').getAttribute('aria-valuenow'))!)).toBeCloseTo(0.5, 6);
  expect(await num(w.getByTestId('em-bits'))).toBeCloseTo(1, 6);
  await page.keyboard.press('ArrowUp');
  expect(parseFloat((await bar.getAttribute('aria-valuenow'))!)).toBeCloseTo(0.51, 6);
  await expect(bar).toHaveAttribute('aria-valuetext', /A: p = 0.51, surprise/);
  await page.keyboard.press('End');
  expect(await num(w.getByTestId('em-bits'))).toBeCloseTo(0, 6);
  await page.keyboard.press('Home');
  await expect(w.getByTestId('em-surprise')).toContainText('∞');
  // The probabilities always add up to 1.
  await w.getByTestId('em-pre-peaked').click();
  await w.getByTestId('em-bar-2').focus();
  await page.keyboard.press('PageUp');
  await page.keyboard.press('ArrowDown');
  let sum = 0;
  for (let i = 0; i < 5; i++) sum += parseFloat((await w.getByTestId(`em-bar-${i}`).getAttribute('aria-valuenow'))!);
  expect(sum).toBeCloseTo(1, 6);
});

test('P1.E2 bars: dragging a bar sets it and rescales the others', async ({ page }) => {
  const { w } = await open(page);
  await w.getByTestId('em-pre-coin').click();
  const box = (await w.getByTestId('em-grab').boundingBox())!;
  const bottom = box.y + box.height;
  const top1 = box.y + 12; // the y of probability 1
  const yAt = (h: number) => bottom - h * (bottom - top1);
  const colX = (i: number, k: number) => box.x + ((i + 0.5) * box.width) / k;
  await page.mouse.move(colX(0, 2), yAt(0.9));
  await page.mouse.down();
  await page.mouse.move(colX(0, 2), yAt(0.5), { steps: 5 });
  await page.mouse.up();
  expect(parseFloat((await w.getByTestId('em-bar-0').getAttribute('aria-valuenow'))!)).toBeCloseTo(0.5, 2);
  expect(await num(w.getByTestId('em-bits'))).toBeCloseTo(1, 2);
  // Drag above the top: probability 1 for that bar.
  await page.mouse.move(colX(1, 2), yAt(0.5));
  await page.mouse.down();
  await page.mouse.move(colX(1, 2), box.y - 5, { steps: 5 });
  await page.mouse.up();
  expect(await num(w.getByTestId('em-bits'))).toBeCloseTo(0, 6);
  // Drag to the floor: probability 0 for that bar, which also leaves the other with all the mass.
  await page.mouse.move(colX(1, 2), yAt(1));
  await page.mouse.down();
  await page.mouse.move(colX(1, 2), bottom + 8, { steps: 5 });
  await page.mouse.up();
  expect(await num(w.getByTestId('em-bits'))).toBeCloseTo(0, 6);
  await expect(w.getByTestId('em-status')).toContainText('H = 0 bits');
});

test('P1.E2 bars: the meter segments add up to H', async ({ page }) => {
  const { w } = await open(page);
  for (const key of ['dyadic', 'peaked', 'die', 'coin']) {
    await w.getByTestId(`em-pre-${key}`).click();
    const h = await num(w.getByTestId('em-bits'));
    const frac = await w.evaluate((root) => {
      const track = root.querySelector('.meter .track') as HTMLElement;
      const segs = [...track.querySelectorAll('.seg')] as HTMLElement[];
      return segs.reduce((s, e) => s + e.getBoundingClientRect().width, 0) / track.getBoundingClientRect().width;
    });
    expect(frac * 3, key).toBeCloseTo(h, 1);
  }
});

test('P1.E2 coin: the binary entropy curve and its statuses', async ({ page }) => {
  const { w } = await open(page);
  await w.getByTestId('em-panel-coin').click();
  const cases: Array<[string, number, number]> = [['0.5', 1, 0.693], ['0.9', 0.469, 0.325], ['0.99', 0.0808, 0.056], ['0.1', 0.469, 0.325]];
  for (const [c, bits, nats] of cases) {
    await w.getByTestId(`em-q-${c}`).click();
    expect(await num(w.getByTestId('em-qbits')), c).toBeCloseTo(bits, 3);
    expect(await num(w.getByTestId('em-qnats')), c).toBeCloseTo(nats, 3);
  }
  await w.getByTestId('em-q-0.9').click();
  expect(await num(w.getByTestId('em-qh'))).toBeCloseTo(0.152, 3);
  expect(await num(w.getByTestId('em-qt'))).toBeCloseTo(3.322, 3);
  await w.getByTestId('em-q-0.5').click();
  await expect(w.getByTestId('em-qstatus')).toContainText('a fair coin');
  const handle = w.getByTestId('em-qhandle');
  await handle.focus();
  await page.keyboard.press('End');
  await expect(w.getByTestId('em-qstatus')).toContainText('0 × log 0');
  await expect(w.getByTestId('em-qt')).toHaveText('∞');
  expect(await num(w.getByTestId('em-qbits'))).toBeCloseTo(0, 6);
  await page.keyboard.press('Home');
  expect(await num(w.getByTestId('em-qbits'))).toBeCloseTo(0, 6);
  await page.keyboard.press('PageUp');
  await page.keyboard.press('PageUp');
  await page.keyboard.press('PageUp');
  await page.keyboard.press('PageUp');
  await page.keyboard.press('PageUp');
  expect(await num(w.getByTestId('em-qbits'))).toBeCloseTo(1, 6); // p = 0.5
  await page.keyboard.press('ArrowRight');
  await expect(w.getByTestId('em-qstatus')).toContainText('symmetric');
  // Symmetry: p = 0.3 and p = 0.7 have the same entropy.
  await w.locator('input[type=range]').fill('0.3');
  const a = await num(w.getByTestId('em-qbits'));
  await w.locator('input[type=range]').fill('0.7');
  expect(await num(w.getByTestId('em-qbits'))).toBeCloseTo(a, 9);
  // Dragging on the plot sets p.
  const box = (await w.getByTestId('em-qgrab').boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.5);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.9, box.y + box.height * 0.5, { steps: 4 });
  await page.mouse.up();
  const q = parseFloat((await handle.getAttribute('aria-valuenow'))!);
  expect(q).toBeGreaterThan(0.85);
  expect(q).toBeLessThan(0.95);
});

test('P1.E2 widget fits at several settings in both panels', async ({ page }) => {
  const { w } = await open(page);
  await checkFits(w, 'start');
  for (const key of ['uniform', 'certain', 'coin', 'dyadic', 'peaked', 'die']) {
    await w.getByTestId(`em-pre-${key}`).click();
    await checkFits(w, key);
  }
  const slider = w.locator('input[type=range]');
  for (const k of ['2', '3', '5', '8']) {
    await w.getByTestId('em-pre-uniform').click();
    await slider.fill(k);
    await checkFits(w, `uniform K=${k}`);
    await w.getByTestId('em-bar-1').focus();
    await page.keyboard.press('PageUp');
    await checkFits(w, `K=${k} moved`);
  }
  // K = 8 with awkward values: tiny and repeating probabilities.
  await slider.fill('8');
  await w.getByTestId('em-bar-0').focus();
  for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowDown');
  await w.getByTestId('em-bar-7').focus();
  for (let i = 0; i < 2; i++) await page.keyboard.press('ArrowUp');
  await checkFits(w, 'K=8 awkward');
  await w.getByTestId('em-panel-coin').click();
  for (const c of ['0.5', '0.9', '0.99', '0.1']) {
    await w.getByTestId(`em-q-${c}`).click();
    await checkFits(w, `coin ${c}`);
  }
  await w.getByTestId('em-qhandle').focus();
  await page.keyboard.press('End');
  await checkFits(w, 'coin p=1');
  await page.keyboard.press('Home');
  await checkFits(w, 'coin p=0');
});

test('P1.E2 lesson text quotes the verified numbers', async ({ page }) => {
  await page.goto(URL);
  const text = await page.locator('main').innerText();
  for (const s of ['0.469', '0.0808', '1.75', '1.157', '2.585', '0.645', '0.278', '1.201']) expect(text, s).toContain(s);
});
