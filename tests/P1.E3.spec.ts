import { test, expect, type Page, type Locator } from '@playwright/test';

const URL = '/math/information/cross-entropy/';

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
  const w = page.locator('.widget.ce');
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
  expect(await w.innerText(), `NaN shown ${label}`).not.toContain('NaN');
}

test('P1.E3 lesson loads, fits the screen, and sits at the expected URL', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(URL);
  await expect(page.locator('h1')).toContainText('Cross-entropy');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  await ready(page.locator('.widget.ce'));
  expect(errors).toEqual([]);
});

test('P1.E3 widget: the lesson example and its numbers', async ({ page }) => {
  const { w, errors } = await open(page);
  await w.getByTestId('ce-lesson').click();
  expect(await num(w.getByTestId('ce-hp'))).toBeCloseTo(1.157, 3);
  expect(await num(w.getByTestId('ce-hpq'))).toBeCloseTo(1.3, 3);
  expect(await num(w.getByTestId('ce-hpq-nats'))).toBeCloseTo(0.901, 3);
  expect(await num(w.getByTestId('ce-kl'))).toBeCloseTo(0.143, 3);
  expect(await num(w.getByTestId('ce-hqp'))).toBeCloseTo(1.668, 3);
  await expect(w.getByTestId('ce-terms')).toHaveText('0.70.40.2');
  await expect(w.getByTestId('ce-grad')).toHaveText('−0.20.050.15');
  await expect(w.getByTestId('ce-status')).toContainText('extra');
  expect(errors).toEqual([]);
});

test('P1.E3 widget: match, uniform guess, confident and wrong, zero', async ({ page }) => {
  const { w } = await open(page);
  const st = w.getByTestId('ce-status');
  // Matches p: cross-entropy equals entropy, extra 0.
  await w.getByTestId('ce-p-soft').click();
  await w.getByTestId('ce-q-match').click();
  expect(await num(w.getByTestId('ce-hpq'))).toBeCloseTo(1.157, 3);
  expect(await num(w.getByTestId('ce-kl'))).toBeCloseTo(0, 6);
  await expect(st).toContainText('q equals p');
  // One-hot and uniform: log2 3.
  await w.getByTestId('ce-p-onehot').click();
  await w.getByTestId('ce-q-uniform').click();
  expect(await num(w.getByTestId('ce-hpq'))).toBeCloseTo(Math.log2(3), 3);
  expect(await num(w.getByTestId('ce-hp'))).toBeCloseTo(0, 6);
  await expect(st).toContainText('only q for class A matters');
  // One-hot, match: loss 0.
  await w.getByTestId('ce-q-match').click();
  expect(await num(w.getByTestId('ce-hpq'))).toBeCloseTo(0, 6);
  // Confident and wrong: 0.001 on the true class.
  await w.getByTestId('ce-q-wrong').click();
  expect(await num(w.getByTestId('ce-hpq'))).toBeCloseTo(-Math.log2(0.001), 2);
  expect(await num(w.getByTestId('ce-hpq-nats'))).toBeCloseTo(-Math.log(0.001), 2);
  await expect(st).toContainText('confident and wrong');
  // A zero on the true class: infinite, no NaN.
  await w.getByTestId('ce-q-zero').click();
  await expect(w.getByTestId('ce-hpq')).toHaveText('∞');
  await expect(w.getByTestId('ce-hpq-nats')).toHaveText('∞');
  await expect(w.getByTestId('ce-kl')).toHaveText('∞');
  await expect(w.getByTestId('ce-terms')).toContainText('∞');
  await expect(st).toContainText('H(p, q) = ∞');
  await checkFits(w, 'zero');
  // After a swap p = (0, 0.5, 0.5) and q = (1, 0, 0): each has a zero where the other is positive, so both orders are infinite.
  await w.getByTestId('ce-swap').click();
  await expect(w.getByTestId('ce-hpq')).toHaveText('∞');
  await expect(w.getByTestId('ce-hqp')).toHaveText('∞');
  // A zero only in q: infinite one way and finite the other (p = 0.7, 0.2, 0.1 and q with the last class set to 0).
  await w.getByTestId('ce-lesson').click();
  await w.getByTestId('ce-bar-2').focus();
  await page.keyboard.press('Home');
  await expect(w.getByTestId('ce-hpq')).toHaveText('∞');
  expect(await num(w.getByTestId('ce-hqp'))).toBeGreaterThan(1);
  await checkFits(w, 'zero only in q');
});

test('P1.E3 widget: soft targets have a floor equal to their entropy', async ({ page }) => {
  const { w } = await open(page);
  await w.getByTestId('ce-p-smooth').click();
  await w.getByTestId('ce-q-match').click();
  const h = await num(w.getByTestId('ce-hp'));
  const p3 = [0.9 + 0.1 / 3, 0.1 / 3, 0.1 / 3];
  expect(h).toBeCloseTo(-p3.reduce((s, x) => s + x * Math.log2(x), 0), 3);
  expect(await num(w.getByTestId('ce-hpq'))).toBeCloseTo(h, 6);
  expect(h).toBeGreaterThan(0.3);
  // Any move of one bar away from p raises the loss.
  await w.getByTestId('ce-bar-0').focus();
  await page.keyboard.press('ArrowUp');
  expect(await num(w.getByTestId('ce-hpq'))).toBeGreaterThan(h);
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  expect(await num(w.getByTestId('ce-hpq'))).toBeGreaterThan(h);
});

test('P1.E3 widget: swap exchanges p and q and the asymmetry shows', async ({ page }) => {
  const { w } = await open(page);
  await w.getByTestId('ce-lesson').click();
  await w.getByTestId('ce-swap').click();
  expect(await num(w.getByTestId('ce-hpq'))).toBeCloseTo(1.668, 3);
  expect(await num(w.getByTestId('ce-hqp'))).toBeCloseTo(1.3, 3);
  expect(await num(w.getByTestId('ce-hp'))).toBeCloseTo(1.5, 3); // the entropy of (0.5, 0.25, 0.25)
  await w.getByTestId('ce-swap').click();
  expect(await num(w.getByTestId('ce-hpq'))).toBeCloseTo(1.3, 3);
});

test('P1.E3 widget: keyboard on a bar, probabilities add up to 1, and dragging', async ({ page }) => {
  const { w } = await open(page);
  await w.getByTestId('ce-lesson').click();
  const bar = w.getByTestId('ce-bar-0');
  await bar.focus();
  await page.keyboard.press('PageDown');
  expect(parseFloat((await bar.getAttribute('aria-valuenow'))!)).toBeCloseTo(0.4, 6);
  await expect(bar).toHaveAttribute('aria-valuetext', /A: q = 0.4/);
  await page.keyboard.press('End');
  expect(parseFloat((await bar.getAttribute('aria-valuenow'))!)).toBeCloseTo(1, 6);
  await page.keyboard.press('Home');
  let sum = 0;
  for (let i = 0; i < 3; i++) sum += parseFloat((await w.getByTestId(`ce-bar-${i}`).getAttribute('aria-valuenow'))!);
  expect(sum).toBeCloseTo(1, 6);
  // Drag the second bar to 0.6 (K = 3).
  await w.getByTestId('ce-lesson').click();
  await w.getByTestId('ce-grab').scrollIntoViewIfNeeded();
  const box = (await w.getByTestId('ce-grab').boundingBox())!;
  const bottom = box.y + box.height;
  const top1 = box.y + 12;
  const yAt = (h: number) => bottom - h * (bottom - top1);
  const colX = (i: number, k: number) => box.x + ((i + 0.5) * box.width) / k;
  await page.mouse.move(colX(1, 3), yAt(0.25));
  await page.mouse.down();
  await page.mouse.move(colX(1, 3), yAt(0.6), { steps: 5 });
  await page.mouse.up();
  expect(parseFloat((await w.getByTestId('ce-bar-1').getAttribute('aria-valuenow'))!)).toBeCloseTo(0.6, 2);
});

test('P1.E3 widget: logits mode gives a softmax', async ({ page }) => {
  const { w } = await open(page);
  await w.getByTestId('ce-p-onehot').click();
  await w.getByTestId('ce-mode-logits').click();
  const sliders = w.getByTestId('ce-logits').locator('input[type=range]');
  expect(await sliders.count()).toBe(3);
  // Equal logits give the uniform distribution: loss log2 3.
  for (let i = 0; i < 3; i++) await sliders.nth(i).fill('2');
  expect(await num(w.getByTestId('ce-hpq'))).toBeCloseTo(Math.log2(3), 3);
  // Logits (1, 2, 3) with the first class true give 2.408 nats and the gradient (-0.91, 0.245, 0.665).
  await sliders.nth(0).fill('1');
  await sliders.nth(1).fill('2');
  await sliders.nth(2).fill('3');
  expect(await num(w.getByTestId('ce-hpq-nats'))).toBeCloseTo(2.4076, 3);
  await expect(w.getByTestId('ce-grad')).toHaveText('−0.910.2450.665');
  const gsum = (await w.getByTestId('ce-grad').locator('span').allTextContents()).reduce((s, t) => s + parseFloat(t.replace('−', '-')), 0);
  expect(gsum).toBeCloseTo(0, 1);
  // Third class true needs the one-hot on class C: use swap-free route: gradient for the first class true is above.
  await w.getByTestId('ce-mode-bars').click();
  await expect(w.getByTestId('ce-bar-0')).toBeVisible();
});

test('P1.E3 widget: K from 2 to 6, every target and model, never NaN, always fits', async ({ page }) => {
  const { w } = await open(page);
  const slider = w.locator('input[type=range]').first();
  await checkFits(w, 'start');
  for (const k of ['2', '4', '6']) {
    await slider.fill(k);
    for (const t of ['onehot', 'smooth', 'soft']) {
      await w.getByTestId(`ce-p-${t}`).click();
      for (const m of ['match', 'uniform', 'wrong', 'zero']) {
        await w.getByTestId(`ce-q-${m}`).click();
        await checkFits(w, `K=${k} ${t} ${m}`);
      }
    }
  }
  await w.getByTestId('ce-mode-logits').click();
  await checkFits(w, 'K=6 logits');
  await w.getByTestId('ce-swap').click();
  await checkFits(w, 'K=6 swapped');
});

test('P1.E3 lesson text quotes the verified numbers', async ({ page }) => {
  await page.goto(URL);
  const text = (await page.locator('main').innerText()).replace(/\s+/g, ' ');
  for (const s of ['1.300', '1.157', '0.143', '1.668', '0.2231', '1.6094', '0.3635', '0.4076', '0.3348', '0.848', '1.034', '0.936']) expect(text, s).toContain(s);
});
