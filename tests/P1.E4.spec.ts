import { test, expect, type Page, type Locator } from '@playwright/test';

const URL = '/math/information/kl-divergence/';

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
  const w = page.locator('.widget.klfit');
  await ready(w);
  return { w, errors };
}

// Slider order inside the widget: 0 distance, 1 weight, 2 width, 3 mean of q, 4 sigma of q.
const slider = (w: Locator, i: number) => w.locator('input[type=range]').nth(i);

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
    for (const el of root.querySelectorAll('.opts li, .readouts div, .status, .legend span')) {
      const r = el.getBoundingClientRect();
      if (r.right > wr.right + 1 || r.left < wr.left - 1) out.push(`text block outside widget: ${(el.textContent ?? '').slice(0, 30)}`);
    }
    return out;
  });
  expect(bad, label).toEqual([]);
  const txt = await w.innerText();
  expect(txt, `NaN shown ${label}`).not.toContain('NaN');
  expect(txt, `undefined shown ${label}`).not.toContain('undefined');
  expect(txt, `Infinity shown ${label}`).not.toContain('Infinity');
}

test('P1.E4 lesson loads, fits the screen, and sits at the expected URL', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(URL);
  await expect(page.locator('h1')).toContainText('KL divergence');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  await ready(page.locator('.widget.klfit'));
  expect(errors).toEqual([]);
});

test('P1.E4 widget: best forward KL is moment matching, with the verified numbers', async ({ page }) => {
  const { w, errors } = await open(page);
  await w.getByTestId('kf-fwd').click();
  expect(await num(w.getByTestId('kf-fwd-val'))).toBeCloseTo(0.464, 3);
  expect(await num(w.getByTestId('kf-rev-val'))).toBeCloseTo(0.943, 3);
  expect(await num(w.getByTestId('kf-fwd-bits'))).toBeCloseTo(0.669, 3);
  await expect(slider(w, 3)).toHaveValue(/^-0\.6/);
  expect(parseFloat(await slider(w, 4).inputValue())).toBeCloseTo(3.1, 1);
  await expect(w).toHaveAttribute('data-status', 'forward-best');
  await expect(w.getByTestId('kf-status')).toContainText('mean −0.6');
  await expect(w.getByTestId('kf-status')).toContainText('13%');
  expect(errors).toEqual([]);
});

test('P1.E4 widget: the reverse search lists the three local optima and the lowest is used', async ({ page }) => {
  const { w } = await open(page);
  await expect(w.getByTestId('kf-optima')).toHaveCount(0);
  await w.getByTestId('kf-rev').click();
  const rows = w.getByTestId('kf-optima').locator('li');
  await expect(rows).toHaveCount(3);
  await expect(rows.nth(0)).toContainText('Lowest found, left peak');
  await expect(rows.nth(0)).toContainText('reverse KL 0.507');
  await expect(rows.nth(0)).toContainText('forward KL 6.24');
  await expect(rows.nth(1)).toContainText('middle');
  await expect(rows.nth(1)).toContainText('reverse KL 0.846');
  await expect(rows.nth(2)).toContainText('right peak');
  await expect(rows.nth(2)).toContainText('reverse KL 0.911');
  // The lowest is applied.
  expect(await num(w.getByTestId('kf-rev-val'))).toBeCloseTo(0.507, 3);
  expect(await num(w.getByTestId('kf-fwd-val'))).toBeCloseTo(6.24, 2);
  await expect(w).toHaveAttribute('data-status', 'reverse-optimum');
  await expect(w.getByTestId('kf-status')).toContainText('40%');
  // Use the other two.
  await w.getByTestId('kf-opt-2').click();
  expect(await num(w.getByTestId('kf-rev-val'))).toBeCloseTo(0.911, 3);
  expect(await num(w.getByTestId('kf-fwd-val'))).toBeCloseTo(9.46, 2);
  await expect(w.getByTestId('kf-status')).toContainText('not the lowest found');
  await w.getByTestId('kf-opt-1').click();
  expect(await num(w.getByTestId('kf-rev-val'))).toBeCloseTo(0.846, 3);
  expect(await num(w.getByTestId('kf-fwd-val'))).toBeCloseTo(0.486, 3);
  // Changing the target clears the list, because it belonged to the old target.
  await slider(w, 1).fill('0.5');
  await expect(w.getByTestId('kf-optima')).toHaveCount(0);
});

test('P1.E4 widget: equal peaks tie in the reverse direction, overlapping peaks are nearly exact', async ({ page }) => {
  const { w } = await open(page);
  await w.getByTestId('kf-p-equal').click();
  await w.getByTestId('kf-rev').click();
  const rows = w.getByTestId('kf-optima').locator('li');
  await expect(rows).toHaveCount(3);
  await expect(rows.nth(0)).toContainText('reverse KL 0.689');
  await expect(rows.nth(1)).toContainText('reverse KL 0.689');
  await expect(w.getByTestId('kf-status')).toContainText('tied with another');
  await w.getByTestId('kf-fwd').click();
  expect(await num(w.getByTestId('kf-fwd-val'))).toBeCloseTo(0.462, 3);
  expect(await num(w.getByTestId('kf-rev-val'))).toBeCloseTo(0.938, 3);
  // Overlapping peaks: one Gaussian is almost exact.
  await w.getByTestId('kf-p-near').click();
  await w.getByTestId('kf-fwd').click();
  expect(await num(w.getByTestId('kf-fwd-val'))).toBeCloseTo(0.00974, 4);
  expect(await num(w.getByTestId('kf-rev-val'))).toBeCloseTo(0.01118, 4);
  await expect(w).toHaveAttribute('data-status', 'forward-best');
  // Peaks 5 apart: the wide Gaussian has the lowest reverse KL (0.481), not a peak (0.666).
  await slider(w, 0).fill('5');
  await w.getByTestId('kf-rev').click();
  const r5 = w.getByTestId('kf-optima').locator('li');
  await expect(r5.nth(0)).toContainText('reverse KL 0.481');
  await expect(r5.nth(1)).toContainText('reverse KL 0.666');
});

test('P1.E4 widget: a q that is tiny where p has mass gives a huge forward KL, never NaN', async ({ page }) => {
  const { w } = await open(page);
  await slider(w, 3).fill('8');
  await slider(w, 4).fill('0.3');
  expect(await num(w.getByTestId('kf-fwd-val'))).toBeCloseTo(462, 0);
  expect(await num(w.getByTestId('kf-rev-val'))).toBeCloseTo(14.2, 1);
  await expect(w).toHaveAttribute('data-status', 'forward-large');
  await expect(w.getByTestId('kf-status')).toContainText('Nearly all of p');
  await checkFits(w, 'extreme q');
  // Narrow, far, wide, on the other side.
  for (const [mu, s] of [['-8', '8'], ['8', '8'], ['0', '0.3'], ['-8', '0.3']]) {
    await slider(w, 3).fill(mu);
    await slider(w, 4).fill(s);
    await checkFits(w, `q = (${mu}, ${s})`);
  }
});

test('P1.E4 widget: keyboard on both handles, and dragging them', async ({ page }) => {
  const { w } = await open(page);
  const hMu = w.getByTestId('kf-handle-mu');
  const hSg = w.getByTestId('kf-handle-sigma');
  await w.getByTestId('kf-fwd').click();
  await hMu.focus();
  const m0 = parseFloat((await hMu.getAttribute('aria-valuenow'))!);
  await page.keyboard.press('ArrowRight');
  expect(parseFloat((await hMu.getAttribute('aria-valuenow'))!)).toBeCloseTo(m0 + 0.1, 2);
  await page.keyboard.press('PageDown');
  expect(parseFloat((await hMu.getAttribute('aria-valuenow'))!)).toBeCloseTo(m0 + 0.1 - 1, 2);
  await expect(hMu).toHaveAttribute('aria-valuetext', /mean -?[\d.−]+/);
  await hSg.focus();
  const s0 = parseFloat((await hSg.getAttribute('aria-valuenow'))!);
  await page.keyboard.press('ArrowUp');
  expect(parseFloat((await hSg.getAttribute('aria-valuenow'))!)).toBeCloseTo(s0 + 0.1, 2);
  await page.keyboard.press('PageDown');
  expect(parseFloat((await hSg.getAttribute('aria-valuenow'))!)).toBeCloseTo(s0 + 0.1 - 1, 2);
  for (let i = 0; i < 40; i++) await page.keyboard.press('PageDown');
  expect(parseFloat((await hSg.getAttribute('aria-valuenow'))!)).toBeCloseTo(0.3, 2); // stops at the lowest value
  // Drag: the mean dot to the right, then the ring to widen q.
  await w.getByTestId('kf-fwd').click();
  const mu0 = parseFloat((await hMu.getAttribute('aria-valuenow'))!);
  const dot = hMu.locator('.hit');
  await dot.scrollIntoViewIfNeeded();
  const b = (await dot.boundingBox())!;
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2 + 60, b.y + b.height / 2, { steps: 6 });
  await page.mouse.up();
  expect(parseFloat((await hMu.getAttribute('aria-valuenow'))!)).toBeGreaterThan(mu0 + 0.5);
  const sg0 = parseFloat((await hSg.getAttribute('aria-valuenow'))!);
  const ring = hSg.locator('.hit');
  const rb = (await ring.boundingBox())!;
  await page.mouse.move(rb.x + rb.width / 2, rb.y + rb.height / 2);
  await page.mouse.down();
  await page.mouse.move(rb.x + rb.width / 2 + 30, rb.y + rb.height / 2, { steps: 5 });
  await page.mouse.up();
  expect(parseFloat((await hSg.getAttribute('aria-valuenow'))!)).toBeGreaterThan(sg0 + 0.3);
});

test('P1.E4 widget: every preset, slider extremes, dark mode and Lite Mode fit and show no NaN', async ({ page }) => {
  const { w } = await open(page);
  await checkFits(w, 'start');
  for (const k of ['two', 'equal', 'far', 'near', 'dom']) {
    await w.getByTestId(`kf-p-${k}`).click();
    await w.getByTestId('kf-fwd').click();
    await checkFits(w, `${k} forward`);
    await w.getByTestId('kf-rev').click();
    await checkFits(w, `${k} reverse`);
  }
  for (const [d, wt, c] of [['0', '0.05', '0.5'], ['10', '0.95', '2'], ['10', '0.05', '0.5'], ['0', '0.5', '2']]) {
    await slider(w, 0).fill(d); await slider(w, 1).fill(wt); await slider(w, 2).fill(c);
    await w.getByTestId('kf-rev').click();
    await checkFits(w, `target ${d}/${wt}/${c}`);
    const f = await num(w.getByTestId('kf-fwd-val'));
    expect(Number.isFinite(f) && f >= 0).toBe(true);
  }
  await page.emulateMedia({ colorScheme: 'dark' });
  await checkFits(w, 'dark');
});

test('P1.E4 widget: Lite Mode', async ({ page }) => {
  await page.addInitScript(() => { try { localStorage.setItem('lml-lite', 'on'); } catch { /* ignore */ } });
  const { w, errors } = await open(page);
  await expect(page.locator('html')).toHaveAttribute('data-lite', 'true');
  await w.getByTestId('kf-rev').click();
  await expect(w.getByTestId('kf-optima').locator('li')).toHaveCount(3);
  await checkFits(w, 'lite');
  expect(errors).toEqual([]);
});

test('P1.E4 lesson text quotes the verified numbers', async ({ page }) => {
  await page.goto(URL);
  const text = (await page.locator('main').innerText()).replace(/\s+/g, ' ');
  for (const s of ['0.143', '0.0993', '0.168', '0.418', '0.4431', '1.3069', '0.8181', '3.105', '9.64', '0.464', '0.943', '0.507', '0.846', '0.911', '6.24', '0.689', '0.481', '0.666', '462', '0.0264', '0.0444']) expect(text, s).toContain(s);
  // No doubled backslashes or raw math anywhere in the rendered lesson body.
  expect(text).not.toMatch(/\\\\[a-zA-Z]/);
});
