import { test, expect, type Page, type Locator } from '@playwright/test';

const URL = '/math/information/mutual-information-and-perplexity/';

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

async function open(page: Page, cls: string) {
  const errors = watchErrors(page);
  await page.goto(URL);
  const w = page.locator(`.widget.${cls}`);
  await ready(w);
  return { w, errors };
}

/** Nothing in the widget may be wider than the widget; SVG text stays inside its SVG and does not overlap; no NaN. */
async function checkFits(w: Locator, label = '') {
  expect(await w.evaluate((el) => el.scrollWidth - el.clientWidth), `widget wider than its box ${label}`).toBeLessThanOrEqual(0);
  const bad = await w.evaluate((root) => {
    const out: string[] = [];
    const wr = root.getBoundingClientRect();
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
      if (svg.left < wr.left - 1 || svg.right > wr.right + 1) out.push('svg outside widget');
    }
    for (const el of root.querySelectorAll('.readouts div, .status, .key li, table')) {
      const r = el.getBoundingClientRect();
      if (r.right > wr.right + 1 || r.left < wr.left - 1) out.push(`block outside widget: ${(el.textContent ?? '').slice(0, 30)}`);
    }
    return out;
  });
  expect(bad, label).toEqual([]);
  const txt = await w.innerText();
  expect(txt, `NaN shown ${label}`).not.toContain('NaN');
  expect(txt, `undefined shown ${label}`).not.toContain('undefined');
  expect(txt, `Infinity shown ${label}`).not.toContain('Infinity');
  expect(txt, `negative zero shown ${label}`).not.toMatch(/[−-]0(\s|$|\.0)/);
}

test('P1.E5 lesson loads, fits the screen, and sits at the expected URL', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(URL);
  await expect(page.locator('h1')).toContainText('Mutual information and perplexity');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  await ready(page.locator('.widget.evenn'));
  await ready(page.locator('.widget.dperp'));
  // the curriculum links to this URL
  await page.goto('/math/information/kl-divergence/');
  await expect(page.locator(`a[href$="${URL}"]`).first()).toBeAttached();
  expect(errors).toEqual([]);
});

test('P1.E5 Venn widget: each preset gives the verified numbers', async ({ page }) => {
  const { w, errors } = await open(page, 'evenn');
  const read = async () => ({
    hx: await num(w.getByTestId('ev-hx')), hy: await num(w.getByTestId('ev-hy')), hxy: await num(w.getByTestId('ev-hxy')),
    hxgy: await num(w.getByTestId('ev-hxgy')), hygx: await num(w.getByTestId('ev-hygx')), i: await num(w.getByTestId('ev-i')),
  });
  // start: independent
  let r = await read();
  expect([r.hx, r.hy, r.hxy, r.i]).toEqual([1, 0.469, 1.469, 0]);
  await expect(w.getByTestId('ev-status')).toContainText('independent');
  await w.getByTestId('ev-pre-copy').click();
  r = await read();
  expect([r.hx, r.hy, r.hxy, r.hxgy, r.hygx, r.i]).toEqual([1, 1, 1, 0, 0, 1]);
  await expect(w.getByTestId('ev-status')).toContainText('Each variable determines the other');
  await w.getByTestId('ev-pre-noisy').click();
  r = await read();
  expect([r.hxy, r.hxgy, r.hygx, r.i]).toEqual([1.469, 0.469, 0.469, 0.531]);
  expect(await num(w.getByTestId('ev-inats'))).toBeCloseTo(0.368, 3);
  await expect(w.getByTestId('ev-sum')).toContainText('1 + 1 − 1.469 = 0.531');
  await w.getByTestId('ev-pre-machine').click();
  r = await read();
  expect([r.hx, r.hy, r.hxy, r.hygx, r.i]).toEqual([0.469, 0.286, 0.569, 0.1, 0.186]);
  await expect(w.getByTestId('ev-status')).toContainText('Knowing X removes 0.186 bits, which is 65% of H(Y) = 0.286');
  expect(errors).toEqual([]);
});

test('P1.E5 Venn widget: the flip slider gives I = 1 - H(f), and f = 0.5 gives 0', async ({ page }) => {
  const { w } = await open(page, 'evenn');
  const flip = w.locator('input[type=range]').nth(0);
  const expectI: [string, number][] = [['0', 1], ['0.05', 0.714], ['0.1', 0.531], ['0.2', 0.278], ['0.3', 0.119], ['0.5', 0], ['1', 1]];
  for (const [f, i] of expectI) {
    await flip.fill(f);
    expect(await num(w.getByTestId('ev-i')), `f = ${f}`).toBeCloseTo(i, 3);
  }
  await flip.fill('0.5');
  await expect(w.getByTestId('ev-status')).toContainText('independent');
  await flip.fill('0.2');
  await expect(w).toHaveAttribute('data-mode', 'noisy');
  await expect(w.getByTestId('ev-status')).toContainText('Knowing X removes 0.278 bits, which is 28% of H(Y) = 1');
});

test('P1.E5 Venn widget: editing a cell keeps the table at 1; a single cell makes both variables certain; tree table gives 0.278', async ({ page }) => {
  const { w } = await open(page, 'evenn');
  const cell = (i: number) => w.locator('input[type=range]').nth(1 + i);
  await w.getByTestId('ev-pre-copy').click();
  await cell(1).fill('0.3');
  await expect(w).toHaveAttribute('data-mode', 'custom');
  const t = w.getByTestId('ev-table');
  await expect(t).toContainText('0.35');
  expect(await num(w.getByTestId('ev-hxy'))).toBeGreaterThan(1);
  // the split of P1.E2 is the table (0.4, 0.1; 0.1, 0.4), which is the noisy copy with f = 0.2
  await w.locator('input[type=range]').nth(0).fill('0.2');
  await expect(t).toContainText('0.4');
  expect(await num(w.getByTestId('ev-i'))).toBeCloseTo(0.278, 3);
  // everything in one cell
  await cell(0).fill('1');
  expect(await num(w.getByTestId('ev-i'))).toBe(0);
  expect(await num(w.getByTestId('ev-hxy'))).toBe(0);
  await expect(w.getByTestId('ev-status')).toContainText('certain');
  await checkFits(w, 'one cell');
  // a zero row: I = 0 and no NaN
  await cell(0).fill('0.5');
  await cell(1).fill('0.5');
  await cell(2).fill('0');
  await cell(3).fill('0');
  expect(await num(w.getByTestId('ev-i'))).toBe(0);
  await checkFits(w, 'zero row');
});

test('P1.E5 Venn widget: the bars have lengths proportional to the bits', async ({ page }) => {
  const { w } = await open(page, 'evenn');
  await w.getByTestId('ev-pre-noisy').click();
  const lens = await w.evaluate((root) => {
    const segs = [...root.querySelectorAll('svg rect.seg')].map((r) => ({ cls: r.getAttribute('class')!, w: r.getBoundingClientRect().width }));
    const track = root.querySelector('svg rect.track')!.getBoundingClientRect().width;
    return { segs, track };
  });
  const bits = (x: number) => (x / lens.track) * 2;
  // order: joint a, m, b; X row a, m; Y row m, b
  expect(lens.segs.length).toBe(7);
  expect(bits(lens.segs[0].w)).toBeCloseTo(0.469, 2);
  expect(bits(lens.segs[1].w)).toBeCloseTo(0.531, 2);
  expect(bits(lens.segs[2].w)).toBeCloseTo(0.469, 2);
  expect(bits(lens.segs[1].w)).toBeCloseTo(bits(lens.segs[4].w), 3);
  expect(bits(lens.segs[1].w) + bits(lens.segs[3].w)).toBeCloseTo(1, 2);
});

test('P1.E5 die widget: fair, loaded, nearly certain and two faces', async ({ page }) => {
  const { w, errors } = await open(page, 'dperp');
  expect(await num(w.getByTestId('dp-pp'))).toBe(6);
  expect(await num(w.getByTestId('dp-bits'))).toBeCloseTo(2.585, 3);
  await expect(w.getByTestId('dp-status')).toContainText('exactly 6');
  await w.getByTestId('dp-pre-loaded').click();
  expect(await num(w.getByTestId('dp-bits'))).toBeCloseTo(2.161, 3);
  expect(await num(w.getByTestId('dp-nats'))).toBeCloseTo(1.498, 3);
  expect(await num(w.getByTestId('dp-pp'))).toBeCloseTo(4.47, 2);
  await expect(w.getByTestId('dp-status')).toContainText('4.47 faces');
  await w.getByTestId('dp-pre-certain').click();
  expect(await num(w.getByTestId('dp-pp'))).toBeCloseTo(1.32, 2);
  await w.getByTestId('dp-pre-two').click();
  expect(await num(w.getByTestId('dp-pp'))).toBe(2);
  await expect(w.getByTestId('dp-status')).toContainText('exactly 2');
  expect(errors).toEqual([]);
  await checkFits(w, 'two faces');
});

test('P1.E5 die widget: keyboard on the bars, a certain face, and dragging', async ({ page }) => {
  const { w } = await open(page, 'dperp');
  const bar0 = w.getByTestId('dp-p-0');
  await bar0.focus();
  await page.keyboard.press('End');
  expect(parseFloat((await bar0.getAttribute('aria-valuenow'))!)).toBe(1);
  expect(await num(w.getByTestId('dp-pp'))).toBe(1);
  await expect(w.getByTestId('dp-status')).toContainText('perplexity is 1');
  await page.keyboard.press('PageDown');
  expect(parseFloat((await bar0.getAttribute('aria-valuenow'))!)).toBeCloseTo(0.9, 6);
  await page.keyboard.press('ArrowDown');
  expect(parseFloat((await bar0.getAttribute('aria-valuenow'))!)).toBeCloseTo(0.89, 6);
  await page.keyboard.press('Home');
  expect(parseFloat((await bar0.getAttribute('aria-valuenow'))!)).toBe(0);
  // the other five are equally likely: perplexity exactly 5
  expect(await num(w.getByTestId('dp-pp'))).toBe(5);
  await expect(w.getByTestId('dp-status')).toContainText('exactly 5');
  // drag the first bar up with the mouse
  const grab = w.getByTestId('dp-grab-p');
  const b = (await grab.boundingBox())!;
  await page.mouse.move(b.x + b.width / 12, b.y + b.height - 4);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width / 12, b.y + b.height * 0.3, { steps: 6 });
  await page.mouse.up();
  expect(parseFloat((await bar0.getAttribute('aria-valuenow'))!)).toBeGreaterThan(0.5);
  expect(await num(w.getByTestId('dp-pp'))).toBeLessThan(5);
});

test('P1.E5 die widget: the model panel gives 6, 7.45, 4.47 and infinity', async ({ page }) => {
  const { w, errors } = await open(page, 'dperp');
  await w.getByTestId('dp-pre-loaded').click();
  await w.getByTestId('dp-panel-model').click();
  // starts as a fair model of the loaded die
  expect(await num(w.getByTestId('dp-mtruth'))).toBeCloseTo(4.47, 2);
  await w.getByTestId('dp-mpre-fair').click();
  expect(await num(w.getByTestId('dp-mmodel'))).toBeCloseTo(6, 2);
  expect(await num(w.getByTestId('dp-mce'))).toBeCloseTo(2.585, 3);
  expect(await num(w.getByTestId('dp-mkl'))).toBeCloseTo(0.424, 3);
  await w.getByTestId('dp-mpre-bold').click();
  expect(await num(w.getByTestId('dp-mmodel'))).toBeCloseTo(7.45, 2);
  expect(await num(w.getByTestId('dp-mkl'))).toBeCloseTo(0.737, 3);
  await w.getByTestId('dp-mpre-same').click();
  expect(await num(w.getByTestId('dp-mmodel'))).toBeCloseTo(4.47, 2);
  await expect(w.getByTestId('dp-mstatus')).toContainText('equals the perplexity of the die');
  await w.getByTestId('dp-mpre-rules').click();
  await expect(w.getByTestId('dp-mmodel')).toHaveText('∞');
  await expect(w.getByTestId('dp-mkl')).toHaveText('∞');
  await expect(w.getByTestId('dp-mstatus')).toContainText('infinite');
  await checkFits(w, 'infinite model');
  // a model that zeroes a face the truth never shows is fine
  await w.getByTestId('dp-panel-die').click();
  await w.getByTestId('dp-pre-two').click();
  await w.getByTestId('dp-panel-model').click();
  await w.getByTestId('dp-mpre-same').click();
  expect(await num(w.getByTestId('dp-mmodel'))).toBeCloseTo(2, 3);
  await w.getByTestId('dp-mpre-rules').click();
  expect(await num(w.getByTestId('dp-mmodel'))).toBeCloseTo(5, 3);
  expect(errors).toEqual([]);
});

test('P1.E5 both widgets: presets, extremes, dark mode and Lite Mode fit and show no NaN', async ({ page }) => {
  const { w: v } = await open(page, 'evenn');
  for (const k of ['independent', 'copy', 'noisy', 'machine']) {
    await v.getByTestId(`ev-pre-${k}`).click();
    await checkFits(v, `venn ${k}`);
  }
  const flip = v.locator('input[type=range]').nth(0);
  for (const f of ['0', '0.5', '1']) { await flip.fill(f); await checkFits(v, `flip ${f}`); }
  const d = page.locator('.widget.dperp');
  await ready(d);
  for (const k of ['fair', 'loaded', 'certain', 'two']) {
    await d.getByTestId(`dp-pre-${k}`).click();
    await checkFits(d, `die ${k}`);
  }
  await d.getByTestId('dp-panel-model').click();
  for (const k of ['same', 'fair', 'bold', 'rules']) {
    await d.getByTestId(`dp-mpre-${k}`).click();
    await checkFits(d, `model ${k}`);
  }
  await page.emulateMedia({ colorScheme: 'dark' });
  await checkFits(v, 'venn dark');
  await checkFits(d, 'die dark');
  await page.emulateMedia({ colorScheme: 'light' });
  // Lite Mode
  const errors = watchErrors(page);
  await page.addInitScript(() => { try { localStorage.setItem('lml-lite', 'on'); } catch { /* ignore */ } });
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-lite', 'true');
  const v2 = page.locator('.widget.evenn');
  await ready(v2);
  await checkFits(v2, 'venn lite');
  const d2 = page.locator('.widget.dperp');
  await ready(d2);
  await checkFits(d2, 'die lite');
  expect(errors).toEqual([]);
});
