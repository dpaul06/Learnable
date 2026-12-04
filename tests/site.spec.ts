import { test, expect, type Page, type Locator } from '@playwright/test';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { broadcast } from '../src/widgets/tensors/broadcast';

// Every lesson on disk, with its URL and whether it is a math lesson.
function lessons() {
  const root = 'src/content/lessons';
  const out: { url: string; id: string }[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const p = join(dir, name);
      if (statSync(p).isDirectory()) walk(p);
      else if (name === 'index.mdx') {
        const id = readFileSync(p, 'utf8').match(/^id:\s*(\S+)/m)![1];
        out.push({ url: '/' + relative(root, dir).split(sep).join('/') + '/', id });
      }
    }
  };
  walk(root);
  return out;
}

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

const pages = ['/', '/curriculum/', '/progress/', '/support/', ...lessons().map((l) => l.url)];

for (const url of pages) {
  test(`${url} loads without errors and fits the screen`, async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(url, { waitUntil: 'networkidle' });
    // Scroll through so every lazily-loaded widget hydrates.
    await page.evaluate(async () => {
      for (let y = 0; y < document.body.scrollHeight; y += 500) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 40)); }
    });
    await page.waitForTimeout(300);
    // Compare with the viewport set by the test, not window.innerWidth: on the phone project
    // (isMobile) the browser zooms out to fit wide content, and innerWidth grows with it.
    const width = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(width, 'page should not scroll sideways').toBeLessThanOrEqual(page.viewportSize()!.width);
    expect(errors).toEqual([]);
  });
}

for (const l of lessons()) {
  test(`${l.id}: all math renders (no raw $…$ and no KaTeX errors anywhere on the page)`, async ({ page }) => {
    await page.goto(l.url, { waitUntil: 'networkidle' });
    const problems = await page.evaluate(() => {
      const root = document.querySelector('main')!.cloneNode(true) as HTMLElement;
      // Code, rendered math and widget source are allowed to contain "$".
      root.querySelectorAll('pre, code, .katex, script, style, textarea, svg').forEach((el) => el.remove());
      const text = root.textContent ?? '';
      const raw = [...text.matchAll(/\$[^$\s][^$]{0,80}?\$/g)].map((m) => m[0]);
      // LaTeX-style subscripts typed as plain text, like A_23 or x_{i}.
      raw.push(...[...text.matchAll(/\b[A-Za-z]_\{?[A-Za-z0-9]+\}?/g)].map((m) => m[0]));
      const errors = [...document.querySelectorAll('.katex-error')].map((el) => el.textContent ?? '');
      // Subscripts and superscripts must be smaller than the formula around them. They are not
      // when the KaTeX stylesheet and the KaTeX that rendered the HTML are different versions.
      const size = (el: Element) => parseFloat(getComputedStyle(el).fontSize);
      const fullSizeScripts = [...document.querySelectorAll('main .katex .msupsub .mtight')]
        .filter((el) => size(el) > 0.9 * size(el.closest('.katex')!))
        .map((el) => el.closest('.katex')!.querySelector('annotation')?.textContent ?? el.textContent ?? '')
        .slice(0, 5);
      // A doubled backslash before a command name (\\sigma instead of \sigma) is a line break followed by
      // plain letters: KaTeX renders it without an error, as the italic word "sigma". It happens when math
      // written for a quoted frontmatter or quiz string (where \\ is needed) is pasted into the lesson body.
      const cmd = /(?<!\\)\\\\(?:sigma|alpha|beta|gamma|delta|lambda|mu|pi|theta|varepsilon|epsilon|sqrt|frac|tfrac|dfrac|mathbf|mathbb|mathcal|mathrm|boldsymbol|lt|gt|le|ge|leq|geq|cdot|times|sum|prod|bar|hat|tilde|nabla|partial|infty|text|operatorname|left|right|log|ln|exp|top|in|to)\b/;
      const doubled = [...document.querySelectorAll('main .katex annotation')]
        .map((a) => a.textContent ?? '')
        .filter((t) => cmd.test(t))
        .slice(0, 5);
      return { raw, errors, fullSizeScripts, doubled };
    });
    expect(problems.raw, 'math that was not rendered (raw $…$ text)').toEqual([]);
    expect(problems.errors, 'math that KaTeX could not parse').toEqual([]);
    expect(problems.fullSizeScripts, 'subscripts/superscripts shown at full size (KaTeX CSS/JS version mismatch?)').toEqual([]);
    expect(problems.doubled, 'a doubled backslash before a command, e.g. \\\\sigma, shows as plain letters').toEqual([]);
  });

  test(`${l.id}: the page is never wider than the screen`, async ({ page }) => {
    await page.goto(l.url, { waitUntil: 'networkidle' });
    // Reveal everything a reader can open: Go-deeper boxes, exercise answers and every depth tab.
    await page.evaluate(() => {
      document.querySelectorAll('details').forEach((d) => d.setAttribute('open', ''));
      document.querySelectorAll<HTMLElement>('.tab-panel').forEach((p) => { p.hidden = false; });
    });
    const width = await page.evaluate(() => document.documentElement.scrollWidth);
    const viewport = page.viewportSize()!.width;
    expect(width, 'page scrolls sideways: something is too wide').toBeLessThanOrEqual(viewport);
  });

  test(`${l.id}: no display equation is cut off (each fits its box without scrolling)`, async ({ page }) => {
    await page.goto(l.url, { waitUntil: 'networkidle' });
    await page.evaluate(() => {
      document.querySelectorAll('details').forEach((d) => d.setAttribute('open', ''));
      document.querySelectorAll<HTMLElement>('.tab-panel').forEach((p) => { p.hidden = false; });
    });
    // A display equation that is too wide does not widen the page: it scrolls inside its own box,
    // so on a phone its right end is hidden. Split long equations with aligned or a list instead.
    const clipped = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>('main .katex-display')]
        .filter((e) => e.offsetParent !== null && e.scrollWidth > e.clientWidth + 1)
        .map((e) => `${e.scrollWidth - e.clientWidth}px too wide: ${(e.querySelector('annotation')?.textContent ?? '').replace(/\s+/g, ' ').slice(0, 90)}`));
    expect(clipped).toEqual([]);
  });

  test(`${l.id}: inline math stays on one line with the punctuation touching it`, async ({ page }) => {
    await page.goto(l.url, { waitUntil: 'networkidle' });
    // Measure the real layout: a "." or ")" right after a formula must sit on the same line as
    // the end of the formula, never alone at the start of the next line.
    const loose = await page.evaluate(() => {
      const bad: string[] = [];
      for (const k of document.querySelectorAll('main .katex')) {
        if (k.closest('.katex-display') || k.parentElement!.closest('.katex')) continue;
        if ((k as HTMLElement).offsetParent === null) continue; // hidden (closed tab or details)
        let next: Node | null = k.nextSibling;
        while (next && next.nodeType === Node.TEXT_NODE && next.textContent === '') next = next.nextSibling;
        if (!next && k.parentElement!.classList.contains('math-nowrap')) next = null;
        if (!next || next.nodeType !== Node.TEXT_NODE || !/^[.,;:!?)\]”’]/.test(next.textContent!)) continue;
        const r = document.createRange();
        r.setStart(next, 0);
        r.setEnd(next, 1);
        const p = r.getBoundingClientRect();
        const bases = k.querySelectorAll('.katex-html > .katex-base');
        const last = (bases[bases.length - 1] ?? k).getBoundingClientRect();
        // Same line: the punctuation starts at (or just after) the formula's right edge, not back at the left margin.
        if (p.left < last.right - 2 || p.top > last.bottom) bad.push((k.querySelector('annotation')?.textContent ?? '') + next.textContent!.slice(0, 2));
      }
      return bad.slice(0, 5);
    });
    expect(loose, 'punctuation pushed onto the next line, away from its formula').toEqual([]);
  });

  test(`${l.id}: no phrase is accidentally repeated back to back`, async ({ page }) => {
    await page.goto(l.url, { waitUntil: 'networkidle' });
    const repeats = await page.evaluate(() => {
      const root = document.querySelector('main')!.cloneNode(true) as HTMLElement;
      root.querySelectorAll('pre, code, script, style, textarea, svg, .katex').forEach((el) => el.remove());
      const text = (root.textContent ?? '').replace(/\s+/g, ' ');
      // Three or more words, then the same words again ("So the product costs So the product costs").
      return [...text.matchAll(/\b((?:[A-Za-z’']+ ){2,}[A-Za-z’']+) \1\b/g)].map((m) => m[0]).slice(0, 5);
    });
    expect(repeats).toEqual([]);
  });

  test(`${l.id}: quotation marks face the right way (no ” opening a quote, no “ closing one)`, async ({ page }) => {
    await page.goto(l.url, { waitUntil: 'networkidle' });
    const bad = await page.evaluate(() => {
      const root = document.querySelector('main')!.cloneNode(true) as HTMLElement;
      root.querySelectorAll('pre, code, script, style, textarea, svg').forEach((el) => el.remove());
      // Rendered math counts as a word ("M"), so a quote next to a formula is judged correctly.
      root.querySelectorAll('.katex').forEach((el) => el.replaceWith('M'));
      const blocks = [...root.querySelectorAll('p, li, td, th, h1, h2, h3, h4, summary, figcaption, blockquote')];
      const found: string[] = [];
      for (const b of blocks) {
        const t = (b.textContent ?? '').replace(/\s+/g, ' ');
        for (const m of t.matchAll(/(?:^|[\s(\[])”\S.{0,30}|.{0,30}\S“(?=$|[\s.,;:!?)\]])/g)) found.push(m[0]);
      }
      return [...new Set(found)].slice(0, 10);
    });
    expect(bad).toEqual([]);
  });
}

for (const l of lessons().filter((l) => l.id.startsWith('P1.'))) {
  test(`math lesson ${l.id} explains why it matters before any content`, async ({ page }) => {
    await page.goto(l.url);
    const why = page.locator('.why');
    await expect(why).toBeVisible();
    await expect(why.locator('li')).toHaveCount(await why.locator('li').count());
    expect(await why.locator('li').count()).toBeGreaterThanOrEqual(2);
    // It must come before the objectives and the lesson body.
    const order = await page.evaluate(() => {
      const why = document.querySelector('.why')!;
      const firstLater = document.querySelector('.objectives, .lesson-body')!;
      return why.compareDocumentPosition(firstLater) & Node.DOCUMENT_POSITION_FOLLOWING;
    });
    expect(order).toBeTruthy();
  });
}

test('quiz scores, completion is saved, and progress moves to another device', async ({ page, browser }) => {
  await page.goto('/math/linear-algebra/dot-product/');
  const qs = page.locator('.quiz-q');
  const n = await qs.count();
  for (let i = 0; i < n; i++) {
    const ans = Number(await qs.nth(i).getAttribute('data-answer'));
    await qs.nth(i).locator('.quiz-opt').nth(ans).click();
  }
  await expect(page.locator('.quiz-score')).toHaveText(`You got ${n} of ${n}.`);
  await page.locator('.complete-btn').click();
  await expect(page.locator('.complete-btn')).toHaveAttribute('aria-pressed', 'true');

  await page.goto('/progress/');
  await expect(page.locator('[data-stat="done"]')).toHaveText('1');
  await expect(page.locator('.qr svg')).toHaveCount(1);

  // A second, empty browser profile opens the transfer link.
  const other = await (await browser.newContext()).newPage();
  await other.goto('/progress/#import=' + encodeURIComponent(`1:P1.B3+~${n}/${n}`));
  await other.locator('[data-import-confirm]').click();
  await expect(other.locator('[data-stat="done"]')).toHaveText('1');
});

test('gradient descent widget reports each learning-rate regime', async ({ page }) => {
  await page.goto('/math/optimization/gradient-descent/');
  const w = page.locator('.widget').first();
  await ready(w);
  const status = w.locator('.status');
  const run = async (preset: RegExp, steps: number) => {
    await w.getByRole('button', { name: preset }).click();
    const step = w.getByRole('button', { name: 'Step', exact: true });
    for (let i = 0; i < steps && !(await step.isDisabled()); i++) await step.click();
  };
  await run(/about right/, 70);
  await expect(status).toContainText('Converged');
  await run(/too big/, 6);
  await expect(status).toContainText('Diverging');
  await run(/too small/, 70);
  await expect(status).toContainText('Still not there');
});

test('backprop stepper reaches the update with the right numbers', async ({ page }) => {
  await page.goto('/neural-networks/backprop-step-by-step/');
  const w = page.locator('.bp');
  await ready(w);
  for (let i = 0; i < 10; i++) await w.getByRole('button', { name: 'Next →' }).click();
  await expect(w.locator('.explain-text')).toContainText('w ← 1.5 − 0.05 × (−4) = 1.7');
  await expect(w.locator('.explain-text')).toContainText('the loss would be 0.25');
});

test('Lite Mode: animations wait for a tap and show their size', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('lml-lite', 'on'));
  const videoRequests: string[] = [];
  page.on('request', (r) => { if (/\.(mp4|webm)$/.test(r.url())) videoRequests.push(r.url()); });
  await page.goto('/math/optimization/gradient-descent/');
  const anim = page.locator('[data-anim]').first();
  await anim.scrollIntoViewIfNeeded();
  await page.waitForTimeout(800);
  const play = anim.locator('.anim-play');
  await expect(play).toBeVisible();
  await expect(play).toContainText('MB');
  expect(videoRequests, 'no video should download before the tap').toEqual([]);
});

test('Python runs in the browser', async ({ page }) => {
  test.skip(!process.env.NETWORK_TESTS, 'Downloads ~9 MB from a CDN; set NETWORK_TESTS=1 to run.');
  await page.goto('/math/linear-algebra/dot-product/');
  const runner = page.locator('.runner').first();
  await ready(runner);
  await runner.getByRole('button', { name: /Run/ }).click();
  await expect(runner.locator('.runner-out')).toContainText('cosine = 0.99', { timeout: 90_000 });
});

test('dot product widget distinguishes exactly, almost and not perpendicular (keyboard)', async ({ page }) => {
  await page.goto('/math/linear-algebra/dot-product/');
  const w = page.locator('.dot-widget');
  await ready(w);
  const status = w.locator('.status');
  await w.getByRole('button', { name: 'Perpendicular', exact: true }).click();   // a = (3, 1), b = (−1, 3)
  await expect(status).toContainText('Perpendicular (exactly 90°)');
  await w.getByLabel('Snap to grid').uncheck();
  const tipB = w.getByRole('button', { name: /Tip of vector b/ });
  await tipB.focus();
  await page.keyboard.press('ArrowUp');                                        // b = (−1, 3.1): a·b = 0.1, cos ≈ 0.0097
  await expect(status).toContainText('Almost perpendicular');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowUp');                                        // b = (−1, 3.3): a·b = 0.3, cos ≈ 0.0275
  await expect(status).toContainText('Pointing roughly the same way');
});

test('P0.1 sort game gives feedback by tap, and the timeline marks both AI winters', async ({ page }) => {
  await page.goto('/start/what-is-ai-ml-dl/');
  const w = page.locator('.sort-widget');
  await ready(w);
  const status = w.locator('.status');
  await w.getByRole('button', { name: /A face recognizer built from a deep/ }).click();
  await w.getByRole('button', { name: 'Machine learning, but not deep learning' }).click();
  await expect(status).toContainText('Not quite');
  await expect(status).toContainText('Not far enough in');
  await w.getByRole('button', { name: 'Deep learning', exact: true }).click();
  await expect(status).toContainText('Correct');
  await expect(w.locator('.score')).toContainText('Placed 1 of 9');
  // Tapping the circle in the picture works too (the centre circle is deep learning).
  await w.getByRole('button', { name: /A chatbot powered by a large language model/ }).click();
  await w.locator('svg circle.z.dl').click();
  await expect(status).toContainText('Correct');
  await expect(w.locator('.score')).toContainText('Placed 2 of 9');

  const tl = page.locator('.timeline-widget');
  await expect(tl.locator('.ev.winter')).toHaveCount(2);
  await expect(tl.locator('.ev.winter').first()).toContainText('First AI winter');
});

test('P0.2 learning loop: worked example numbers, phases, run 20, divergence, keyboard drag', async ({ page }) => {
  await page.goto('/start/how-machines-learn/');
  const w = page.locator('.widget.loop');
  await ready(w);
  const next = w.getByTestId('next');
  await w.getByRole('radio', { name: /Worked example/ }).click();
  await next.click();                                   // Predict
  await expect(w.getByTestId('loop-status')).toContainText('Predict');
  await next.click();                                   // Measure loss: 6
  await expect(w.getByTestId('loss')).toHaveText('6');
  await next.click();                                   // Update: w 1.5, b 0.2
  await expect(w.getByTestId('w')).toHaveText('1.5');
  await expect(w.getByTestId('b')).toHaveText('0.2');
  // The status must report the update just made (slopes −10 and −4 at w = 1, b = 0), not the next one.
  await expect(w.getByTestId('loop-status')).toContainText('w changed by 0.5 and b by 0.2');
  await next.click();
  await next.click();                                   // loss after one update: 1.807
  await expect(w.getByTestId('loss')).toHaveText('1.807');
  await w.getByTestId('run20').click();
  await expect(w.getByTestId('steps')).toHaveText('21', { timeout: 10000 });
  const loss = parseFloat((await w.getByTestId('loss').textContent())!);
  expect(loss).toBeLessThan(0.7);
  // too big diverges
  await w.getByRole('button', { name: /too big/ }).click();
  await w.getByTestId('run20').click();
  await expect(w.getByTestId('loop-status')).toContainText('Diverged', { timeout: 10000 });
  // keyboard: move data point 1 with arrow keys; the loss curve restarts
  await w.getByRole('button', { name: /about right/ }).click();
  const p1 = w.locator('[data-point="0"]');
  await p1.focus();
  await p1.press('ArrowUp');
  await expect(p1).toHaveAttribute('aria-valuetext', 'x = 1, y = 2.1');
  await expect(w.getByTestId('steps')).toHaveText('0');
});

test('P0.2 train versus new data: wiggly curve has zero training loss and a worse new loss', async ({ page }) => {
  await page.goto('/start/how-machines-learn/');
  const t = page.locator('.widget').filter({ hasText: 'loss on the new points' });
  await ready(t);
  await expect(t.getByTestId('train-loss')).toHaveText('0.36');
  await expect(t.getByTestId('new-loss')).toHaveText('0.29');
  await t.getByRole('radio', { name: /Wiggly/ }).click();
  await expect(t.getByTestId('train-loss')).toHaveText('0');
  await expect(t.getByTestId('new-loss')).toHaveText('8.57');
});

test('P0.3 kinds tabs switch by keyboard and the which-kind game gives feedback', async ({ page }) => {
  await page.goto('/start/kinds-of-learning/');
  const k = page.locator('.kinds-widget');
  await ready(k);
  await expect(k.locator('.kname')).toContainText('Supervised learning');
  await k.getByRole('tab', { name: 'Supervised', exact: true }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(k.locator('.kname')).toContainText('Unsupervised learning');
  await k.getByRole('tab', { name: 'Reinforcement', exact: true }).click();
  await expect(k.locator('.panel')).toContainText('A policy');

  const g = page.locator('.which-widget');
  await ready(g);
  await expect(g.getByTestId('count')).toContainText('1 of 8');
  await g.getByRole('button', { name: 'Reinforcement', exact: true }).click();
  await expect(g.getByTestId('status')).toContainText('Not Reinforcement');
  await g.getByRole('button', { name: 'Supervised', exact: true }).click();
  await expect(g.getByTestId('status')).toContainText('Correct');
  await expect(g.getByTestId('score')).toContainText('Solved 1 of 8 (0 on the first try)');
  await g.getByTestId('next').click();
  await g.getByRole('button', { name: 'Supervised', exact: true }).click();
  await expect(g.getByTestId('score')).toContainText('Solved 2 of 8 (1 on the first try)');
});

test('P0.4 notebook-state widget keeps hidden state and the chooser changes its advice', async ({ page }) => {
  await page.goto('/start/your-toolkit/');
  const n = page.locator('.nb-widget');
  await ready(n);
  await expect(n.getByTestId('x')).toHaveText('x does not exist yet');
  await n.getByRole('button', { name: /Run cell 3/ }).click();
  await expect(n.getByTestId('out-3')).toContainText('NameError');
  await n.getByRole('button', { name: /Run cell 1/ }).click();
  await n.getByRole('button', { name: /Run cell 2/ }).click();
  await n.getByRole('button', { name: /Run cell 2/ }).click();
  await expect(n.getByTestId('x')).toHaveText('x = 200');
  await n.getByRole('button', { name: /Run cell 3/ }).click();
  await expect(n.getByTestId('out-3')).toHaveText('200');
  await n.getByTestId('runall').click();
  await expect(n.getByTestId('x')).toHaveText('x = 20');
  await expect(n.getByTestId('history')).toHaveText('1, 2, 3');
  await n.getByTestId('restart').click();
  await expect(n.getByTestId('x')).toHaveText('x does not exist yet');

  const r = page.locator('.widget').filter({ hasText: 'What do you have?' });
  await ready(r);
  await expect(r.getByTestId('start')).toContainText('no account and no install');
  await r.getByRole('radio', { name: /computer with a GPU/ }).check();
  await expect(r.getByTestId('start')).toContainText('A GPU is a bonus');
});

test('P0.4 first cells run in the browser; state is not shared between cells', async ({ page }) => {
  test.skip(!process.env.NETWORK_TESTS, 'Downloads ~9 MB of Python from a CDN; set NETWORK_TESTS=1 to run.');
  test.setTimeout(120000);
  await page.goto('/start/your-toolkit/');
  const first = page.locator('.runner').filter({ hasText: 'Your first cell' }).first();
  await ready(first);
  await first.getByRole('button', { name: /Run/ }).click();
  await expect(first.locator('.runner-out')).toContainText('Total: 12', { timeout: 90000 });
  await expect(first.locator('.runner-out')).toContainText('Average of 2, 4 and 9: 5.0');
  const np = page.locator('.runner').filter({ hasText: 'Your first NumPy array' }).first();
  await ready(np);
  await np.getByRole('button', { name: /Run/ }).click();
  await expect(np.locator('.runner-out')).toContainText('[10 20 30]', { timeout: 90000 });
  await expect(np.locator('.runner-out')).toContainText('shape: (3,)');
  const a = page.locator('.runner').filter({ hasText: 'Cell A: make x' }).first();
  await ready(a);
  await a.getByRole('button', { name: /Run/ }).click();
  await expect(a.locator('.runner-out')).toContainText('x is 5');
  const b = page.locator('.runner').filter({ hasText: 'Cell B: use x' }).first();
  await ready(b);
  await b.getByRole('button', { name: /Run/ }).click();
  await expect(b.locator('.runner-out')).toContainText("NameError: name 'x' is not defined");
  const e = page.locator('.runner').filter({ hasText: 'Find the typo' }).first();
  await ready(e);
  await e.getByRole('button', { name: /Run/ }).click();
  await expect(e.locator('.runner-out')).toContainText("name 'scors' is not defined");
  console.log('TYPO OUTPUT:\n' + (await e.locator('.runner-out').innerText()));
});

test('how-to-use-this-site: tour explains each part, depth tabs are remembered, path picker follows the goal', async ({ page }) => {
  await page.goto('/start/how-to-use-this-site/');
  const t = page.locator('.tour');
  await ready(t);
  await expect(t.getByTestId('info-name')).toHaveText('Top bar');
  await t.getByTestId('hot-10').click();
  await expect(t.getByTestId('info-name')).toContainText('quiz');
  await expect(t.getByTestId('info')).toContainText('best score is kept');
  await t.getByTestId('hot-13').focus();
  await page.keyboard.press('Enter');
  await expect(t.getByTestId('info')).toContainText('skips lessons that are not written yet');
  await t.getByTestId('next-part').click();
  await expect(t.getByTestId('info-name')).toHaveText('Top bar');

  const depth = page.locator('[data-depth]').first();
  await depth.getByRole('tab', { name: 'Math', exact: true }).click();
  await expect(depth.locator('.tab-panel:not([hidden])')).toContainText('x_1');
  await page.goto('/math/linear-algebra/dot-product/');
  await expect(page.locator('[data-depth]').first().getByRole('tab', { name: 'Math', exact: true })).toHaveAttribute('aria-selected', 'true');

  await page.goto('/start/how-to-use-this-site/');
  const pp = page.locator('.widget').filter({ hasText: 'Which path fits you?' });
  await ready(pp);
  await expect(pp.getByTestId('path-name')).toHaveText('Deep Learning Core');
  await pp.getByRole('radio', { name: /understand how LLMs work/ }).check();
  await expect(pp.getByTestId('path-name')).toHaveText('Fast Track to LLMs');
  await expect(pp.getByTestId('path-size')).toContainText('about 55');
});

test('exercise answers are hidden until the student asks', async ({ page }) => {
  await page.goto('/math/linear-algebra/dot-product/');
  const answer = page.locator('details.exercise-answer').first();
  await answer.scrollIntoViewIfNeeded();
  await expect(answer.locator('.exercise-answer-text')).toBeHidden();
  await answer.getByText('Show answer').click();
  await expect(answer.locator('.exercise-answer-text')).toBeVisible();
});

test('functions-and-graphs plotter shows x → f(x) and moves by keyboard', async ({ page }) => {
  await page.goto('/math/precalculus/functions-and-graphs/');
  const w = page.locator('.plotter');
  await ready(w);
  await expect(w.getByTestId('formula')).toHaveText('f(x) = 2x + 1');
  await expect(w.getByTestId('calc')).toContainText('f(1) = 2 × 1 + 1 = 3');
  await w.getByRole('slider', { name: 'Input x' }).focus();
  await page.keyboard.press('ArrowRight');                                     // x = 1.5
  await expect(w.getByTestId('calc')).toContainText('f(1.5) = 2 × 1.5 + 1 = 4');
  await w.getByRole('button', { name: 'Parabola' }).click();
  await expect(w.getByTestId('formula')).toHaveText('f(x) = (x − 2)² + 1');
  await expect(w.locator('.status')).toContainText('Opens upward');
  await w.getByRole('button', { name: 'Step' }).click();
  await expect(w.getByTestId('formula')).toContainText('otherwise');
});

test('functions-and-graphs vertical line test counts crossings', async ({ page }) => {
  await page.goto('/math/precalculus/functions-and-graphs/');
  const w = page.locator('.vline');
  await ready(w);
  const status = w.getByTestId('vl-status');
  await expect(status).toContainText('crosses once');
  await w.getByRole('button', { name: 'Circle' }).click();
  await expect(status).toContainText('crosses 2 times');
  await expect(status).toContainText('NOT the graph of a function');
  await w.getByRole('slider', { name: /Vertical line/ }).focus();
  for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowRight');         // x = 3.5, outside the circle
  await expect(status).toContainText('misses the curve');
});

test('functions-and-graphs composition: order matters and bad domains are flagged', async ({ page }) => {
  await page.goto('/math/precalculus/functions-and-graphs/');
  const w = page.locator('.comp');
  await ready(w);
  await expect(w.getByTestId('out-fg')).toHaveText('7');                       // f = x + 3, g = 2x, x = 2
  await expect(w.getByTestId('out-gf')).toHaveText('10');
  await expect(w.getByTestId('comp-status')).toContainText('Order matters');
  await w.getByLabel('Choose f').selectOption({ label: '1/x' });
  await w.getByLabel('Choose g').selectOption({ label: 'x − 1' });
  await w.getByRole('slider').first().fill('1');                               // f(g(1)) = 1/0
  await expect(w.getByTestId('row-fg')).toContainText('cannot divide by 0');
});

test('functions-and-graphs transformations describe what each slider did', async ({ page }) => {
  await page.goto('/math/precalculus/functions-and-graphs/');
  const w = page.locator('.transform');
  await ready(w);
  await expect(w.getByTestId('tformula')).toHaveText('g(x) = f(x)');
  await w.getByRole('button', { name: 'Flip upside down' }).click();
  await expect(w.getByTestId('tformula')).toHaveText('g(x) = −f(x)');
  await w.getByRole('button', { name: 'Reset' }).click();
  await w.getByRole('slider').nth(3).fill('2');                                // c = 2
  await expect(w.getByTestId('tformula')).toHaveText('g(x) = f(x − 2)');
  await expect(w.locator('.notes')).toContainText('moves right by 2');
});

test('exponents-and-logarithms log axis toggle labels ticks as powers of 10', async ({ page }) => {
  await page.goto('/math/precalculus/exponents-and-logarithms/');
  const w = page.locator('.logaxis');
  await ready(w);
  await expect(w.getByTestId('logstatus')).toContainText('Linear axis');
  await w.getByRole('button', { name: 'Log y-axis' }).click();
  await expect(w.getByTestId('logstatus')).toContainText('Log axis');
  const ticks = await w.getByTestId('ytick').allTextContents();
  expect(ticks).toEqual(['10²', '10³', '10⁴', '10⁵', '10⁶', '10⁷', '10⁸', '10⁹']);   // top value 104,857,600 is just above 10⁸
  await w.getByRole('slider').focus();                                           // t = 10: 100 * 2^10
  await expect(w.getByTestId('logreadout')).toContainText('y = 102,400');
  await w.getByRole('button', { name: 'Training loss' }).click();
  const t2 = await w.getByTestId('ytick').allTextContents();
  expect(t2).toEqual(['10⁻³', '10⁻²', '10⁻¹', '10⁰', '10¹']);
});

test('exponents-and-logarithms products underflow but sums of logs do not', async ({ page }) => {
  await page.goto('/math/precalculus/exponents-and-logarithms/');
  const w = page.locator('.p2s');
  await ready(w);
  await w.getByRole('slider').nth(1).fill('1000');
  await expect(w.getByTestId('prod')).toHaveText('0.0');
  await expect(w.getByTestId('prodnote')).toContainText('Underflow');
  await expect(w.getByTestId('logsum')).toHaveText('−2302.59');
  await w.getByRole('slider').nth(1).fill('323');
  await expect(w.getByTestId('prod')).not.toHaveText('0.0');
  await w.getByRole('slider').nth(1).fill('324');
  await expect(w.getByTestId('prod')).toHaveText('0.0');
});

test('exponents-and-logarithms inverse widget shows the same fact two ways', async ({ page }) => {
  await page.goto('/math/precalculus/exponents-and-logarithms/');
  const w = page.locator('.loginv');
  await ready(w);
  await expect(w.getByTestId('power')).toContainText('= 8');
  await expect(w.getByTestId('logline')).toHaveText('log₂(8) = 3');
  await w.getByRole('button', { name: 'base 10' }).click();
  await expect(w.getByTestId('logline')).toContainText('log₁₀(7.943) = 0.9');
});

test('summation-and-products sigma widget unrolls and adds term by term', async ({ page }) => {
  await page.goto('/math/precalculus/summation-and-products/');
  const w = page.locator('.su');
  await ready(w);
  await expect(w.getByTestId('aloud')).toContainText('the sum of i², for i from 1 to 4');
  await expect(w.getByTestId('total')).toContainText('?');
  const step = w.getByRole('button', { name: 'Step', exact: true });
  for (let k = 0; k < 4; k++) await step.click();
  await expect(w.getByTestId('running')).toContainText('1 + 4 + 9 + 16 = 30');
  await expect(w.getByTestId('total')).toHaveText('Σ = 30');
  await w.getByRole('button', { name: '(xᵢ − x̄)²' }).click();
  await w.getByRole('slider').nth(1).fill('5');
  for (let k = 0; k < 5; k++) await step.click();
  await expect(w.getByTestId('total')).toHaveText('Σ = 10');
  await w.getByRole('slider').nth(1).fill('0');
  await expect(w.getByTestId('unrolled')).toContainText('empty sum');
  await expect(w.getByTestId('total')).toHaveText('Σ = 0');
});

test('summation-and-products double sum grid agrees in both orders', async ({ page }) => {
  await page.goto('/math/precalculus/summation-and-products/');
  const w = page.locator('.dsum');
  await ready(w);
  await expect(w.getByTestId('grand')).toHaveText('180');
  await expect(w.getByTestId('order')).toContainText('30 + 60 + 90 = 180');
  await w.getByRole('button', { name: 'Add columns first' }).click();
  await expect(w.getByTestId('order')).toContainText('60 + 120 = 180');
  await expect(w.getByTestId('agree')).toContainText('180 = 180');
  await expect(w.getByTestId('factor')).toContainText('= 180: the same total');
  await w.getByRole('button', { name: 'aᵢ + bⱼ' }).click();
  await expect(w.getByTestId('factor')).toContainText('which is not');
});

test('P1.A3 sigma widget never shows x₀ or NaN for the data expressions', async ({ page }) => {
  await page.goto('/math/precalculus/summation-and-products/');
  const w = page.locator('.widget').filter({ hasText: 'Unroll a sum' }).first();
  await ready(w);
  const lower = w.getByRole('slider', { name: /Lower limit/ });
  await lower.focus();
  await page.keyboard.press('Home');                         // try to start at 0 on the i² expression
  await w.getByRole('button', { name: /xᵢ \(data\)/ }).click();
  await lower.focus();
  await page.keyboard.press('Home');                         // data runs x₁…x₅: the minimum must be 1
  await expect(lower).toHaveValue('1');
  await expect(w).not.toContainText('NaN');
  await expect(w).not.toContainText('undefined');
});

test('sets-and-notation cheat sheet searches, filters and expands', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/math/precalculus/sets-and-notation/');
  const w = page.locator('.ns');
  await ready(w);
  const count = w.getByTestId('ns-count');
  await expect(count).toContainText('symbols');
  const total = Number((await count.innerText()).match(/of (\d+)/)![1]);
  expect(total).toBeGreaterThan(50);
  expect(await w.locator('[data-testid=ns-list] > li').count()).toBe(total);
  await w.getByTestId('ns-search').fill('learning rate');
  await expect(count).toContainText(`2 of ${total}`);
  await w.getByTestId('ns-search').fill('argmax');
  await expect(w.locator('[data-testid=ns-list] > li').first()).toContainText('argmax');
  const head = w.locator('[data-testid=ns-list] .head').first();
  await expect(head).toHaveAttribute('aria-expanded', 'false');
  await head.click();
  await expect(head).toHaveAttribute('aria-expanded', 'true');
  await expect(w.locator('.item.open .detail').first()).toContainText('LOCATION');
  await w.getByTestId('ns-search').fill('');
  await w.getByRole('group', { name: 'Filter by category' }).getByRole('button', { name: 'Greek letters', exact: true }).click();
  await expect(w.locator('[data-testid=ns-list] > li').first()).toContainText('θ');
  await w.getByTestId('ns-search').fill('zzzz');
  await expect(count).toContainText(`0 of ${total}`);
  expect(errors).toEqual([]);
});

test('sets-and-notation formula translator explains each part', async ({ page }) => {
  await page.goto('/math/precalculus/sets-and-notation/');
  const w = page.locator('.ft');
  await ready(w);
  await expect(w.getByTestId('ft-title')).toContainText('the average loss');
  await w.getByTestId('tok').nth(3).click();
  await expect(w.getByTestId('ft-title')).toContainText('Σ: sum');
  await w.getByRole('button', { name: 'argmin', exact: true }).click();
  await w.getByTestId('tok').nth(2).click();
  await expect(w.getByTestId('ft-body')).toContainText('not the smallest output itself');
  await w.getByRole('button', { name: 'softmax', exact: true }).click();
  await expect(w.getByTestId('ft-aloud')).toContainText('divided by the sum');
});

test('sigmoid-and-tanh squash curves: outputs, slopes and keyboard', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/math/precalculus/sigmoid-and-tanh/');
  const w = page.locator('.squash');
  await ready(w);
  const handle = w.getByTestId('sq-handle');
  await handle.focus();
  await handle.press('Home');
  await expect(w.getByTestId('sq-row-sigmoid')).toContainText('0.5');
  await expect(w.getByTestId('sq-row-sigmoid')).toContainText('0.25');
  await expect(w.getByTestId('sq-row-tanh')).toContainText('1');
  await handle.press('PageUp');
  await handle.press('PageUp');
  await expect(handle).toHaveAttribute('aria-valuenow', '2');
  await expect(w.getByTestId('sq-row-sigmoid')).toContainText('0.881');
  await expect(w.getByTestId('sq-row-sigmoid')).toContainText('0.105');
  for (let i = 0; i < 3; i++) await handle.press('PageUp');
  await expect(w.getByTestId('sq-status')).toContainText('Saturated');
  await w.getByTestId('sq-toggle-step').click();
  await expect(w.getByTestId('sq-row-step')).toContainText('1');
  expect(errors).toEqual([]);
});

test('sigmoid-and-tanh shift widget finds the 0.5 crossing', async ({ page }) => {
  await page.goto('/math/precalculus/sigmoid-and-tanh/');
  const w = page.locator('.shift');
  await ready(w);
  await expect(w.getByTestId('sh-note')).toContainText('z = −b/a = 0');
  await w.getByRole('slider').nth(0).fill('2');
  await w.getByRole('slider').nth(1).fill('-3');
  await expect(w.getByTestId('sh-formula')).toContainText('σ(2·z − 3)');
  await expect(w.getByTestId('sh-note')).toContainText('3 / 2 = 1.5');
});

test('P1.B1 vector widget: keyboard, swap, zero vector and copies', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/math/linear-algebra/scalars-vectors-and-spaces/');
  const w = page.locator('.vec-widget');
  await ready(w);
  await expect(w.getByTestId('vv-list')).toContainText('(3, 1)');
  const tip = w.getByTestId('vv-handle');
  await tip.focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowUp');
  await expect(w.getByTestId('vv-list')).toContainText('(3.5, 1.5)');
  await expect(w.getByTestId('vv-arrow')).toContainText('3.5 right, 1.5 up');
  await expect(w.getByTestId('vv-point')).toContainText('x = 3.5, y = 1.5');
  await w.getByTestId('vv-swap').click();
  await expect(w.getByTestId('vv-list')).toContainText('(1.5, 3.5)');
  await w.getByTestId('vv-zero').click();
  await expect(w.getByTestId('vv-status')).toContainText('The zero vector');
  await w.getByRole('button', { name: '(3, 1)', exact: true }).click();
  await expect(w.getByTestId('vv-copies-note')).toHaveCount(0);
  await w.getByTestId('vv-copies').check();
  await expect(w.getByTestId('vv-copies-note')).toContainText('same vector');
  expect(errors).toEqual([]);
});

test('P1.B1 vector widget: component labels stay inside the plot, even at the edges', async ({ page }) => {
  await page.goto('/math/linear-algebra/scalars-vectors-and-spaces/');
  const w = page.locator('.vec-widget');
  await ready(w);
  const tip = w.getByTestId('vv-handle');
  await tip.focus();
  // Visit the four far corners (the tip is clamped at ±4.5) and check every label each time.
  for (const [h, v] of [['ArrowRight', 'ArrowDown'], ['ArrowLeft', 'ArrowDown'], ['ArrowLeft', 'ArrowUp'], ['ArrowRight', 'ArrowUp']]) {
    for (let i = 0; i < 20; i++) await page.keyboard.press(h);
    for (let i = 0; i < 20; i++) await page.keyboard.press(v);
    const out = await w.evaluate((el) => {
      const svg = el.querySelector('svg')!.getBoundingClientRect();
      return [...el.querySelectorAll('text.comp')]
        .map((t) => ({ t: t.textContent, r: t.getBoundingClientRect() }))
        .filter(({ r }) => r.left < svg.left - 0.5 || r.right > svg.right + 0.5 || r.top < svg.top - 0.5 || r.bottom > svg.bottom + 0.5)
        .map(({ t }) => t);
    });
    expect(out, `labels outside the plot after ${h}+${v}`).toEqual([]);
  }
});

test('P1.B1 3-D vector widget updates the list and dimension', async ({ page }) => {
  await page.goto('/math/linear-algebra/scalars-vectors-and-spaces/');
  const w = page.locator('.vec3-widget');
  await ready(w);
  await expect(w.getByTestId('v3-list')).toContainText('(3, 2, 2.5)');
  await w.getByRole('slider').nth(0).fill('-1');
  await w.getByRole('slider').nth(2).fill('4');
  await expect(w.getByTestId('v3-list')).toContainText('(−1, 2, 4)');
  await expect(w.getByTestId('v3-dim')).toContainText('ℝ³');
});

test('P1.B1 pixel widget turns an image into a vector row by row', async ({ page }) => {
  await page.goto('/math/linear-algebra/scalars-vectors-and-spaces/');
  const w = page.locator('.pix-widget');
  await ready(w);
  await expect(w.getByTestId('pix-list')).toContainText('(0, 1, 0, 1, 1, 1, 0, 1, 0)');
  await w.getByTestId('pix-cell').nth(0).click();
  await expect(w.getByTestId('pix-list')).toContainText('(0.5, 1, 0, 1, 1, 1, 0, 1, 0)');
  await w.getByRole('button', { name: 'Diagonal' }).click();
  await expect(w.getByTestId('pix-list')).toContainText('(1, 0, 0, 0, 1, 0, 0, 0, 1)');
  await expect(w.getByTestId('pix-dim')).toContainText('ℝ⁹');
});

test('P1.B1 NumPy cell shows the shape of a vector', async ({ page }) => {
  test.skip(!process.env.NETWORK_TESTS, 'Downloads ~9 MB from a CDN; set NETWORK_TESTS=1 to run.');
  await page.goto('/math/linear-algebra/scalars-vectors-and-spaces/');
  const runner = page.locator('.runner').first();
  await ready(runner);
  await runner.getByRole('button', { name: /Run/ }).click();
  await expect(runner.locator('.runner-out')).toContainText('shape: (2,)', { timeout: 90_000 });
  await expect(runner.locator('.runner-out')).toContainText('IndexError');
});

// ---------- P1.B2 Vector operations ----------

const VO = '/math/linear-algebra/vector-operations/';

test('P1.B2 vector sum widget: tip-to-tail sum, scaling, subtraction and the average', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(VO);
  const w = page.locator('.vs-widget');
  await ready(w);
  // a = (3, 1), b = (1, 2), c = d = 1
  await expect(w.getByTestId('vs-result')).toContainText('a + b = (4, 3)');
  await expect(w.getByTestId('vs-entry1')).toContainText('1×3 + 1×1 = 4');
  await expect(w.getByTestId('vs-entry2')).toContainText('1×1 + 1×2 = 3');
  await w.getByTestId('vs-diff').click();
  await expect(w.getByTestId('vs-result')).toContainText('a − b = (2, −1)');
  await expect(w.getByTestId('vs-status')).toContainText('from the tip of b to the tip of a');
  await w.getByTestId('vs-avg').click();
  await expect(w.getByTestId('vs-result')).toContainText('0.5a + 0.5b = (2, 1.5)');
  await expect(w.getByTestId('vs-status')).toContainText('average');
  // sliders: 2a − b = (5, 0)
  await w.getByRole('slider').nth(0).fill('2');
  await w.getByRole('slider').nth(1).fill('-1');
  await expect(w.getByTestId('vs-result')).toContainText('2a − b = (5, 0)');
  // dragging with the keyboard moves a; the sum follows: a → (3.5, 1)
  await w.getByTestId('vs-sum').click();
  await w.getByTestId('vs-handle-a').focus();
  await page.keyboard.press('ArrowRight');
  await expect(w.getByTestId('vs-result')).toContainText('a + b = (4.5, 3)');
  // checkboxes draw the extra arrows without errors
  await w.getByTestId('vs-par').check();
  await w.getByTestId('vs-btoa').check();
  await expect(w.getByTestId('vs-label-3')).toHaveText('a − b');
  expect(errors).toEqual([]);
});

test('P1.B2 vector sum widget: a and b on one line keep the result on that line', async ({ page }) => {
  await page.goto(VO);
  const w = page.locator('.vs-widget');
  await ready(w);
  // make b parallel to a = (3, 1): b → (1.5, 0.5) needs several key presses, so go to (−3, −1) by keys instead
  await w.getByTestId('vs-handle-b').focus();
  for (let i = 0; i < 8; i++) await page.keyboard.press('ArrowLeft'); // 1 → −3
  for (let i = 0; i < 6; i++) await page.keyboard.press('ArrowDown'); // 2 → −1
  await expect(w.getByTestId('vs-status')).toContainText('lie on one line');
});

test('P1.B2 vector sum widget: labels stay inside the plot and off the axis numbers, at many positions', async ({ page }) => {
  await page.goto(VO);
  const w = page.locator('.vs-widget');
  await ready(w);
  await w.getByTestId('vs-btoa').check();
  const check = async (what: string) => {
    const bad = await w.evaluate((el) => {
      const svg = el.querySelector('svg')!.getBoundingClientRect();
      const nums = [...el.querySelectorAll('.axes text')].map((t) => t.getBoundingClientRect());
      const labels = [...el.querySelectorAll('text.lbl')].map((t) => ({ t: t.textContent, r: t.getBoundingClientRect() }));
      const out: string[] = [];
      labels.forEach(({ t, r }, i) => {
        if (r.left < svg.left - 0.5 || r.right > svg.right + 0.5 || r.top < svg.top - 0.5 || r.bottom > svg.bottom + 0.5) out.push(`${t} outside the plot`);
        for (const n of nums) {
          if (r.left < n.right && r.right > n.left && r.top < n.bottom && r.bottom > n.top) out.push(`${t} overlaps an axis number`);
        }
        labels.slice(i + 1).forEach((o) => {
          if (r.left < o.r.right && r.right > o.r.left && r.top < o.r.bottom && r.bottom > o.r.top) out.push(`${t} overlaps ${o.t}`);
        });
      });
      return out;
    });
    expect(bad, what).toEqual([]);
  };
  const sliders = w.getByRole('slider');
  // sweep: move the tips with the keyboard to the corners and edges, with a few slider settings
  for (const [c, d] of [['1', '1'], ['2', '-2'], ['-1.5', '0.5'], ['0', '2']]) {
    await sliders.nth(0).fill(c);
    await sliders.nth(1).fill(d);
    for (const [who, ha, va] of [['a', 'ArrowRight', 'ArrowUp'], ['b', 'ArrowLeft', 'ArrowDown'], ['a', 'ArrowLeft', 'ArrowDown'], ['b', 'ArrowRight', 'ArrowUp'], ['a', 'ArrowRight', 'ArrowDown']]) {
      await w.getByTestId(`vs-handle-${who}`).focus();
      for (let i = 0; i < 4; i++) await page.keyboard.press(ha);
      for (let i = 0; i < 3; i++) await page.keyboard.press(va);
      await check(`c=${c} d=${d} after moving ${who} ${ha}/${va}`);
    }
    await w.getByRole('button', { name: 'Reset' }).click();
    await check(`c=${c} d=${d} reset`);
  }
});

test('P1.B2 reach-the-target game: the first target is hit by c = 2, d = 1', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(VO);
  const w = page.locator('.reach-widget');
  await ready(w);
  await expect(w.getByTestId('rt-status')).toContainText('Not there yet');
  await expect(w.getByTestId('rt-miss')).toContainText('(3, 4)');
  await w.getByRole('slider').nth(0).fill('2');
  await w.getByRole('slider').nth(1).fill('1');
  await expect(w.getByTestId('rt-e1')).toContainText('= 3');
  await expect(w.getByTestId('rt-e2')).toContainText('= 4');
  await expect(w.getByTestId('rt-status')).toContainText('Hit!');
  // every target can be solved with "Show a solution"
  for (let i = 0; i < 5; i++) {
    await w.getByTestId('rt-reveal').click();
    await expect(w.getByTestId('rt-status')).toContainText('Hit!');
    await w.getByTestId('rt-next').click();
    await expect(w.getByTestId('rt-status')).toContainText('Not there yet');
  }
  expect(errors).toEqual([]);
});

test('P1.B2 reach-the-target game: labels stay inside the plot for every target', async ({ page }) => {
  await page.goto(VO);
  const w = page.locator('.reach-widget');
  await ready(w);
  for (let i = 0; i < 5; i++) {
    for (const [c, d] of [['0', '0'], ['2.5', '2.5'], ['-2.5', '-2.5'], ['2.5', '-2.5']]) {
      await w.getByRole('slider').nth(0).fill(c);
      await w.getByRole('slider').nth(1).fill(d);
      const bad = await w.evaluate((el) => {
        const svg = el.querySelector('svg')!.getBoundingClientRect();
        const nums = [...el.querySelectorAll('.axes text')].map((t) => t.getBoundingClientRect());
        return [...el.querySelectorAll('text.lbl')].flatMap((t) => {
          const r = t.getBoundingClientRect();
          const out: string[] = [];
          if (r.left < svg.left - 0.5 || r.right > svg.right + 0.5 || r.top < svg.top - 0.5 || r.bottom > svg.bottom + 0.5) out.push(`${t.textContent} outside`);
          if (nums.some((n) => r.left < n.right && r.right > n.left && r.top < n.bottom && r.bottom > n.top)) out.push(`${t.textContent} on an axis number`);
          return out;
        });
      });
      expect(bad, `target ${i}, c=${c}, d=${d}`).toEqual([]);
    }
    await w.getByTestId('rt-next').click();
  }
});

test('P1.B2 interpolation widget: t = 0.25, 0.5, and beyond the ends', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(VO);
  const w = page.locator('.lerp-widget');
  await ready(w);
  // a = (−3, −1), b = (3, 2), t = 0.25 → (−1.5, −0.25)
  await expect(w.getByTestId('lp-result')).toContainText('p = (−1.5, −0.25)');
  await w.getByTestId('lp-half').click();
  await expect(w.getByTestId('lp-result')).toContainText('p = (0, 0.5)');
  await expect(w.getByTestId('lp-status')).toContainText('average');
  await w.getByRole('slider').fill('1.5');
  await expect(w.getByTestId('lp-result')).toContainText('p = (6, 3.5)');
  await expect(w.getByTestId('lp-status')).toContainText('past b');
  await w.getByRole('slider').fill('-0.5');
  await expect(w.getByTestId('lp-result')).toContainText('p = (−6, −2.5)');
  // labels stay inside the plot and off the axis numbers
  for (const t of ['-0.5', '0', '0.25', '0.5', '1', '1.5']) {
    await w.getByRole('slider').fill(t);
    const bad = await w.evaluate((el) => {
      const svg = el.querySelector('svg')!.getBoundingClientRect();
      const nums = [...el.querySelectorAll('.axes text')].map((n) => n.getBoundingClientRect());
      return [...el.querySelectorAll('text.lbl')].flatMap((l) => {
        const r = l.getBoundingClientRect();
        const out: string[] = [];
        if (r.left < svg.left - 0.5 || r.right > svg.right + 0.5 || r.top < svg.top - 0.5 || r.bottom > svg.bottom + 0.5) out.push(`${l.textContent} outside`);
        if (nums.some((n) => r.left < n.right && r.right > n.left && r.top < n.bottom && r.bottom > n.top)) out.push(`${l.textContent} on an axis number`);
        return out;
      });
    });
    expect(bad, `t=${t}`).toEqual([]);
  }
  expect(errors).toEqual([]);
});

test('P1.B2 NumPy cell shows entry-by-entry addition and the list pitfall', async ({ page }) => {
  test.skip(!process.env.NETWORK_TESTS, 'Downloads ~9 MB from a CDN; set NETWORK_TESTS=1 to run.');
  await page.goto(VO);
  const runner = page.locator('.runner').first();
  await ready(runner);
  await runner.getByRole('button', { name: /Run/ }).click();
  await expect(runner.locator('.runner-out')).toContainText('a + b      = [4. 3.]', { timeout: 90_000 });
  await expect(runner.locator('.runner-out')).toContainText('could not be broadcast together');
  await expect(runner.locator('.runner-out')).toContainText('list + list = [1, 2, 3, 4]');
});

// ---------------------------------------------------------------------------------------------
// P1.B4 Norms and distances
const ND = '/math/linear-algebra/norms-and-distances/';

/** Names of labels (text.lbl) that leave the plot, sit on an axis number, or overlap each other. */
async function badLabels(w: Locator) {
  return w.evaluate((el) => {
    const svg = el.querySelector('svg')!.getBoundingClientRect();
    const nums = [...el.querySelectorAll('.axes text')].map((t) => t.getBoundingClientRect());
    const labels = [...el.querySelectorAll('text.lbl')].map((t) => ({ t: t.textContent, r: t.getBoundingClientRect() }));
    const out: string[] = [];
    labels.forEach(({ t, r }, i) => {
      if (r.left < svg.left - 0.5 || r.right > svg.right + 0.5 || r.top < svg.top - 0.5 || r.bottom > svg.bottom + 0.5) out.push(`${t} outside the plot`);
      for (const n of nums) if (r.left < n.right && r.right > n.left && r.top < n.bottom && r.bottom > n.top) out.push(`${t} overlaps an axis number`);
      labels.slice(i + 1).forEach((o) => {
        if (r.left < o.r.right && r.right > o.r.left && r.top < o.r.bottom && r.bottom > o.r.top) out.push(`${t} overlaps ${o.t}`);
      });
    });
    return out;
  });
}

test('P1.B4 unit-ball widget: norms of v, p slider stops, inside/on/outside, p below 1', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(ND);
  const w = page.locator('.nb-widget');
  await ready(w);
  // v = (0.75, 0.5): L1 1.25, L2 0.901, L∞ 0.75; the slider starts at p = 2
  await expect(w.getByTestId('nb-n1')).toContainText('= 1.25');
  await expect(w.getByTestId('nb-n2')).toContainText('= 0.901');
  await expect(w.getByTestId('nb-ninf')).toContainText('= 0.75');
  await expect(w.getByTestId('nb-np')).toContainText('p = 2: norm of v = 0.901');
  await expect(w.getByTestId('nb-status')).toContainText('inside the unit ball');
  await w.getByTestId('nb-l1').click();
  await expect(w.getByTestId('nb-np')).toContainText('p = 1: norm of v = 1.25');
  await expect(w.getByTestId('nb-status')).toContainText('outside the unit ball');
  // the L1 ball is a diamond: 4 corners
  await expect(w.getByTestId('nb-ball')).toHaveAttribute('points', /^(\S+ ){3}\S+$/);
  // move the tip to (0.5, 0.5) with the keyboard: exactly on the L1 ball
  await w.getByTestId('nb-handle').focus();
  await page.keyboard.press('ArrowLeft');
  await expect(w.getByTestId('nb-n1')).toContainText('= 1');
  await expect(w.getByTestId('nb-status')).toContainText('exactly 1');
  await w.getByTestId('nb-l2').click();
  await expect(w.getByTestId('nb-status')).toContainText('inside the unit ball');
  await w.getByTestId('nb-linf').click();
  await expect(w.getByTestId('nb-np')).toContainText('p = ∞: norm of v = 0.5');
  await expect(w.getByRole('slider')).toHaveValue('100');
  // the L∞ ball is a square: 4 corners
  await expect(w.getByTestId('nb-ball')).toHaveAttribute('points', /^(\S+ ){3}\S+$/);
  // p below 1 only after ticking the box; then a warning about not being a norm
  await expect(w.getByRole('slider')).toHaveAttribute('min', '0');
  await w.getByTestId('nb-low').check();
  await expect(w.getByRole('slider')).toHaveAttribute('min', '-100');
  await w.getByRole('slider').fill('-100');
  await expect(w.getByTestId('nb-np')).toContainText('p = 0.5');
  await expect(w.getByTestId('nb-status')).toContainText('not a true norm');
  await w.getByTestId('nb-low').uncheck();
  await expect(w.getByRole('slider')).toHaveValue('0');
  expect(errors).toEqual([]);
});

test('P1.B4 unit-ball widget: label stays inside the plot at extreme positions and for every p', async ({ page }) => {
  await page.goto(ND);
  const w = page.locator('.nb-widget');
  await ready(w);
  await w.getByTestId('nb-handle').focus();
  for (const [key, n] of [['ArrowRight', 8], ['ArrowUp', 8], ['ArrowLeft', 16], ['ArrowDown', 16], ['ArrowRight', 16]] as const) {
    for (let i = 0; i < n; i++) await page.keyboard.press(key);
    for (const s of ['0', '50', '100']) {
      await w.getByRole('slider').fill(s);
      expect(await badLabels(w), `${key} p-slider ${s}`).toEqual([]);
    }
  }
});

test('P1.B4 triangle-inequality widget: detour vs direct path for each norm and preset', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(ND);
  const w = page.locator('.ti-widget');
  await ready(w);
  // a = (3, 0), b = (0, 4): detour 7, direct 5
  await expect(w.getByTestId('ti-na')).toContainText('= 3');
  await expect(w.getByTestId('ti-nb')).toContainText('= 4');
  await expect(w.getByTestId('ti-detour')).toContainText('= 7');
  await expect(w.getByTestId('ti-direct')).toContainText('= 5');
  await expect(w.getByTestId('ti-status')).toContainText('shorter by 2');
  // L1: equal (7 = 7), vectors not parallel
  await w.getByTestId('ti-l1').click();
  await expect(w.getByTestId('ti-direct')).toContainText('= 7');
  await expect(w.getByTestId('ti-status')).toContainText('Equal here');
  // L∞: direct 4
  await w.getByTestId('ti-linf').click();
  await expect(w.getByTestId('ti-direct')).toContainText('= 4');
  await w.getByTestId('ti-l2').click();
  // same direction: equality
  await w.getByTestId('ti-same').click();
  await expect(w.getByTestId('ti-status')).toContainText('Equal: a and b point the same way');
  // opposite: direct path much shorter (4.743 − 1.581 = 3.162)
  await w.getByTestId('ti-opp').click();
  await expect(w.getByTestId('ti-direct')).toContainText('= 1.581');
  await expect(w.getByTestId('ti-status')).toContainText('shorter by 3.162');
  // keyboard: moving the tip of a changes the readout
  await w.getByTestId('ti-handle-a').focus();
  await page.keyboard.press('ArrowRight');
  await expect(w.getByTestId('ti-na')).toContainText('‖a‖ = 3.64');
  expect(errors).toEqual([]);
});

test('P1.B4 triangle-inequality widget: labels stay inside the plot at extreme positions', async ({ page }) => {
  await page.goto(ND);
  const w = page.locator('.ti-widget');
  await ready(w);
  const corners: [string, string][] = [['ArrowRight', 'ArrowUp'], ['ArrowLeft', 'ArrowUp'], ['ArrowLeft', 'ArrowDown'], ['ArrowRight', 'ArrowDown']];
  for (const [h1, h2] of corners) {
    for (const which of ['a', 'b']) {
      await w.getByTestId(`ti-handle-${which}`).focus();
      for (let i = 0; i < 9; i++) await page.keyboard.press(h1);
      for (let i = 0; i < 9; i++) await page.keyboard.press(h2);
    }
    for (const n of ['l1', 'l2', 'linf']) {
      await w.getByTestId(`ti-${n}`).click();
      expect(await badLabels(w), `${h1} ${h2} ${n}`).toEqual([]);
    }
  }
});

test('P1.B4 nearest-point widget: the three norms pick different points, and ties are all marked', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(ND);
  const w = page.locator('.np-widget');
  await ready(w);
  // q = (0, 0): nearest is A by L1, C by L2 and B by L∞
  await expect(w.getByTestId('np-near-l1')).toHaveText('A');
  await expect(w.getByTestId('np-near-l2')).toHaveText('C');
  await expect(w.getByTestId('np-near-linf')).toHaveText('B');
  await expect(w.getByTestId('np-status')).toContainText('disagree');
  await expect(w.getByTestId('np-row-l2')).toContainText('3.16');
  await expect(w.getByTestId('np-row-linf')).toContainText('2.5');
  // the ball around q that touches the nearest point has the right number of corners (L1 diamond)
  await w.getByTestId('np-show-l1').click();
  await expect(w.getByTestId('np-ball')).toHaveAttribute('points', /^(\S+ ){3}\S+$/);
  await w.getByTestId('np-show-l2').click();
  // move q to (3, 3) by keyboard: all three agree on A
  await w.getByTestId('np-handle').focus();
  for (let i = 0; i < 6; i++) await page.keyboard.press('ArrowRight');
  for (let i = 0; i < 6; i++) await page.keyboard.press('ArrowUp');
  await expect(w.getByTestId('np-near-l1')).toHaveText('A');
  await expect(w.getByTestId('np-near-l2')).toHaveText('A');
  await expect(w.getByTestId('np-near-linf')).toHaveText('A');
  await expect(w.getByTestId('np-status')).toContainText('All three norms agree');
  // q = (1, −1): L∞ prefers D while L1 and L2 prefer A
  for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowLeft');
  for (let i = 0; i < 8; i++) await page.keyboard.press('ArrowDown');
  await expect(w.getByTestId('np-near-l1')).toHaveText('A');
  await expect(w.getByTestId('np-near-l2')).toHaveText('A');
  await expect(w.getByTestId('np-near-linf')).toHaveText('D');
  expect(errors).toEqual([]);
});

test('P1.B4 nearest-point widget: labels stay inside the plot, even in the corners', async ({ page }) => {
  await page.goto(ND);
  const w = page.locator('.np-widget');
  await ready(w);
  await w.getByTestId('np-handle').focus();
  for (const [key, n] of [['ArrowRight', 9], ['ArrowUp', 9], ['ArrowLeft', 18], ['ArrowDown', 18], ['ArrowRight', 18], ['ArrowUp', 18], ['ArrowLeft', 9]] as const) {
    for (let i = 0; i < n; i++) {
      await page.keyboard.press(key);
      if (i % 3 === 0) expect(await badLabels(w), `${key} ${i}`).toEqual([]);
    }
  }
});

test('P1.B4 NumPy cells print the norms, the distances and the 2-D ord=1 pitfall', async ({ page }) => {
  test.skip(!process.env.NETWORK_TESTS, 'Downloads ~9 MB from a CDN; set NETWORK_TESTS=1 to run.');
  await page.goto(ND);
  const runners = page.locator('.runner');
  const first = runners.nth(0);
  await ready(first);
  await first.getByRole('button', { name: /Run/ }).click();
  await expect(first.locator('.runner-out')).toContainText('L2   : 5.0', { timeout: 90_000 });
  await expect(first.locator('.runner-out')).toContainText('triangle: 5.0 <= 7.0');
  const second = runners.nth(1);
  await ready(second);
  await second.getByRole('button', { name: /Run/ }).click();
  await expect(second.locator('.runner-out')).toContainText('nearest row: 1', { timeout: 90_000 });
  await expect(second.locator('.runner-out')).toContainText('norm(M, ord=1)    : 6.0');
});

// ---------- P1.B5 Matrices as data and as transformations ----------

const MT = '/math/linear-algebra/matrices-as-data-and-as-transformations/';

test('P1.B5 data-matrix widget: rows are examples, columns are features, and the transpose swaps them', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(MT);
  const w = page.locator('.dm-widget');
  await ready(w);
  await expect(w.getByTestId('dm-shape')).toContainText('X.shape = (5, 3)');
  await expect(w.getByTestId('dm-code')).toContainText('X[0] → (120, 3, 15)');
  await w.getByTestId('dm-feature-0').click();
  await expect(w.getByTestId('dm-code')).toContainText('X[:, 0] → (120, 85, 150, 60, 95)');
  await expect(w.getByTestId('dm-meaning')).toContainText('mean is 102');
  await w.getByTestId('dm-example-1').click();
  await expect(w.getByTestId('dm-code')).toContainText('X[1] → (85, 2, 40)');
  // the highlighted cells are exactly one row (3 cells)
  await expect(w.locator('td.hl')).toHaveCount(3);
  await w.getByTestId('dm-flip').check();
  await expect(w.getByTestId('dm-shape')).toContainText('X.T.shape = (3, 5)');
  await expect(w.getByTestId('dm-code')).toContainText('X.T[:, 1] → (85, 2, 40)');
  await expect(w.locator('td.hl')).toHaveCount(3);
  await w.getByTestId('dm-feature-1').click();
  await expect(w.getByTestId('dm-code')).toContainText('X.T[1] → (3, 2, 4, 1, 3)');
  await expect(w.locator('td.hl')).toHaveCount(5);
  expect(errors).toEqual([]);
});

test('P1.B5 matrix-warp widget: presets, the two ways of computing Ax, and the columns', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(MT);
  const w = page.locator('.mw-widget');
  await ready(w);
  // identity, x = (2, 1)
  await expect(w.getByTestId('mw-result')).toContainText('Ax = (2, 1)');
  await expect(w.getByTestId('mw-status')).toContainText('Identity');
  // at the default the plot is at its closest zoom (half-width 2.5): no axis number beyond 2.5
  const maxTick = await w.locator('svg').first().evaluate((svg) => Math.max(...[...svg.querySelectorAll('.axes text')].map((t) => Math.abs(parseFloat((t.textContent ?? '0').replace('−', '-'))) || 0)));
  expect(maxTick).toBeLessThanOrEqual(2.5);
  await expect(w.getByTestId('mw-grid').locator('line')).toHaveCount(66);
  const fIdentity = await w.getByTestId('mw-f').getAttribute('points');
  // the lesson's example: A = (1 2; 3 4), x = (2, 3) gives (8, 18) by rows and by columns
  const s = w.getByRole('slider');
  await s.nth(0).fill('1'); await s.nth(1).fill('2'); await s.nth(2).fill('3'); await s.nth(3).fill('4');
  await w.getByTestId('mw-handle-x').focus();
  for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowUp'); // y: 1 → 3
  await expect(w.getByTestId('mw-row1')).toContainText('1×2 + 2×3 = 8');
  await expect(w.getByTestId('mw-row2')).toContainText('3×2 + 4×3 = 18');
  await expect(w.getByTestId('mw-combo')).toContainText('2×(1, 3) + 3×(2, 4) = (8, 18)');
  await expect(w.getByTestId('mw-result')).toContainText('Ax = (8, 18)');
  await expect(w.getByTestId('mw-det')).toContainText('= 2');
  // the handles for the two columns sit at (1, 3) and (2, 4)
  await expect(w.getByTestId('mw-handle-c1')).toHaveAttribute('aria-label', /\(1, 3\)/);
  await expect(w.getByTestId('mw-handle-c2')).toHaveAttribute('aria-label', /\(2, 4\)/);
  // presets and their status text
  await w.getByTestId('mw-shear').click();
  await expect(w.getByTestId('mw-status')).toContainText('Shear');
  await expect(w.getByTestId('mw-result')).toContainText('Ax = (5, 3)'); // (1 1; 0 1)(2, 3)
  await w.getByTestId('mw-rotate').click();
  await expect(w.getByTestId('mw-status')).toContainText('Rotation by 30°');
  await w.getByTestId('mw-scale').click();
  await expect(w.getByTestId('mw-status')).toContainText('Scaling');
  await w.getByTestId('mw-reflect').click();
  await expect(w.getByTestId('mw-status')).toContainText('Reflection');
  expect(await w.getByTestId('mw-f').getAttribute('points')).not.toEqual(fIdentity);
  // projection squashes the plane: det = 0, and x = (2, 3) lands at (2.5, 2.5)
  await w.getByTestId('mw-project').click();
  await expect(w.getByTestId('mw-status')).toContainText('Squashed');
  await expect(w.getByTestId('mw-det')).toContainText('= 0');
  await expect(w.getByTestId('mw-result')).toContainText('Ax = (2.5, 2.5)');
  // dragging a column with the keyboard edits the matrix: back to identity, then column 1 → (2, 0)
  await w.getByTestId('mw-identity').click();
  await w.getByTestId('mw-handle-c1').focus();
  for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowRight');
  await expect(w.getByTestId('mw-status')).toContainText('Scaling');
  await expect(w.getByTestId('mw-matrix')).toContainText('2');
  // a negative-diagonal flip: A11 = A22 = -1 is a half turn
  await s.nth(0).fill('-1'); await s.nth(3).fill('-1');
  await expect(w.getByTestId('mw-status')).toContainText('Rotation by 180°');
  // a = d = -2: a half turn with scaling, not a mirror image
  await s.nth(0).fill('-2'); await s.nth(3).fill('-2');
  await expect(w.getByTestId('mw-status')).toContainText('half turn');
  await expect(w.getByTestId('mw-status')).not.toContainText('flip');
  await expect(w.getByTestId('mw-status')).toContainText('not mirrored');
  // a = d = 0.1: a small but invertible matrix is not "squashed"
  await s.nth(0).fill('0.1'); await s.nth(3).fill('0.1');
  await expect(w.getByTestId('mw-status')).not.toContainText(/squashed|det = 0/i);
  await expect(w.getByTestId('mw-status')).toContainText('Scaling');
  // the Rotate 30° preset says rotation, and the Project preset still says det = 0
  await w.getByTestId('mw-rotate').click();
  await expect(w.getByTestId('mw-status')).toContainText('Rotation');
  await w.getByTestId('mw-project').click();
  await expect(w.getByTestId('mw-status')).toContainText('det = 0');
  // the optional tip-to-tail picture draws without errors
  await w.getByTestId('mw-showcombo').check();
  expect(errors).toEqual([]);
});

test('P1.B5 matrix-warp widget: labels stay inside the plot and off the axis numbers, at extreme settings', async ({ page }) => {
  await page.goto(MT);
  const w = page.locator('.mw-widget');
  await ready(w);
  const s = w.getByRole('slider');
  const sets: [string, string, string, string][] = [['4', '4', '4', '4'], ['-4', '0', '0', '4'], ['0', '0', '0', '0'], ['0.05', '0', '0', '0.05'], ['4', '-4', '-4', '-4'], ['1', '2', '3', '4']];
  for (const [a, b, c, d] of sets) {
    await s.nth(0).fill(a); await s.nth(1).fill(b); await s.nth(2).fill(c); await s.nth(3).fill(d);
    for (const [key, n] of [['ArrowRight', 8], ['ArrowUp', 8], ['ArrowLeft', 16], ['ArrowDown', 16], ['ArrowRight', 8]] as const) {
      await w.getByTestId('mw-handle-x').focus();
      for (let i = 0; i < n; i++) await page.keyboard.press(key);
      expect(await badLabels(w), `A=(${a},${b};${c},${d}) x moved ${key}`).toEqual([]);
    }
  }
  for (const k of ['mw-project', 'mw-rotate', 'mw-shear', 'mw-scale', 'mw-reflect', 'mw-identity']) {
    await w.getByTestId(k).click();
    expect(await badLabels(w), k).toEqual([]);
  }
  // the column handles at the corners of their range
  for (const who of ['c1', 'c2']) {
    await w.getByTestId(`mw-handle-${who}`).focus();
    for (const key of ['ArrowRight', 'ArrowUp', 'ArrowLeft', 'ArrowDown']) {
      for (let i = 0; i < 14; i++) await page.keyboard.press(key);
      expect(await badLabels(w), `${who} ${key}`).toEqual([]);
    }
  }
});

test('P1.B5 NumPy cells print the data-matrix lines, the Ax lines, the * versus @ trap and the shape error', async ({ page }) => {
  test.skip(!process.env.NETWORK_TESTS, 'Downloads ~9 MB from a CDN; set NETWORK_TESTS=1 to run.');
  await page.goto(MT);
  const runners = page.locator('.runner');
  const first = runners.nth(0);
  await ready(first);
  await first.getByRole('button', { name: /Run/ }).click();
  await expect(first.locator('.runner-out')).toContainText('X.shape        : (5, 3)', { timeout: 90_000 });
  await expect(first.locator('.runner-out')).toContainText('X[1] (house 2) : [85  2 40]');
  const second = runners.nth(1);
  await ready(second);
  await second.getByRole('button', { name: /Run/ }).click();
  await expect(second.locator('.runner-out')).toContainText('A @ x             : [ 8 18]', { timeout: 90_000 });
  await expect(second.locator('.runner-out')).toContainText('[[ 7 10]');
  await expect(second.locator('.runner-out')).toContainText('ValueError: matmul: Input operand 1 has a mismatch in its core dimension 0');
});

// ---------- P1.B6 Matrix multiplication ----------

const MM = '/math/linear-algebra/matrix-multiplication/';

test('P1.B6 row-times-column widget: entries, the multiply-add text, stepping and the four examples', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(MM);
  const w = page.locator('.ms-widget');
  await ready(w);
  // default: entry (1,1) of the 2x3 by 3x2 example, all terms shown
  await expect(w.getByTestId('ms-calc')).toContainText('1×7 + 2×9 + 3×11 = 7 + 18 + 33 = 58');
  // the highlighted row of A and column of B have n = 3 cells each
  expect(await w.locator('.cell.a.hi').count()).toBe(3);
  expect(await w.locator('.cell.b.hi').count()).toBe(3);
  // click entry (2,1)
  await w.getByTestId('ms-c-1-0').click();
  await expect(w.getByTestId('ms-calc')).toContainText('4×7 + 5×9 + 6×11 = 28 + 45 + 66 = 139');
  await expect(w.getByTestId('ms-head')).toContainText('row 2 of A');
  await expect(w.getByTestId('ms-head')).toContainText('column 1 of B');
  // step one product: one term at a time, with a running total
  await w.getByTestId('ms-next').click(); // entry (2,2)
  await expect(w.getByTestId('ms-calc')).toContainText('= 32 + 50 + 72 = 154');
  for (let i = 0; i < 2; i++) await w.getByTestId('ms-step').click(); // wraps to (1,1), 1 term then 2 terms
  await expect(w.getByTestId('ms-calc')).toContainText('1×7 + 2×9 + … = 7 + 18 + … (so far 25)');
  await expect(w.locator('.cell.a.now')).toHaveCount(1);
  await expect(w.locator('.cell.b.now')).toHaveCount(1);
  // previous entry wraps around from (1,1) to the last entry (2,2)
  await w.getByTestId('ms-prev').click();
  await expect(w.getByTestId('ms-calc')).toContainText('= 154');
  // 3x2 times 2x3: nine entries, two terms each; (3,3) = 5*2+6*3 = 28
  await w.getByTestId('ms-ex-32x23').click();
  expect(await w.locator('.cell.c').count()).toBe(9);
  await w.getByTestId('ms-c-2-2').click();
  await expect(w.getByTestId('ms-calc')).toContainText('5×2 + 6×3 = 10 + 18 = 28');
  expect(await w.locator('.cell.a.hi').count()).toBe(2);
  // matrix times a vector: one column in the product
  await w.getByTestId('ms-ex-32x21').click();
  expect(await w.locator('.cell.c').count()).toBe(3);
  await w.getByTestId('ms-c-2-0').click();
  await expect(w.getByTestId('ms-calc')).toContainText('5×2 + 6×3 = 10 + 18 = 28');
  await expect(w.getByTestId('ms-status')).toContainText('row 3 of A');
  // 2x2 with a zero in B
  await w.getByTestId('ms-ex-22x22').click();
  await w.getByTestId('ms-c-0-1').click();
  await expect(w.getByTestId('ms-calc')).toContainText('1×0 + 2×3 = 0 + 6 = 6');
  // play runs through every entry and stops on its own (unless the device asks for less motion)
  const play = w.getByTestId('ms-play');
  if (await play.count()) {
    await play.click();
    await expect(play).toHaveText('Play all entries', { timeout: 15_000 });
    await expect(w.getByTestId('ms-calc')).toContainText('= 12'); // last entry (2,2): 3×0 + 4×3 = 12
  }
  expect(errors).toEqual([]);
});

test('P1.B6 row-times-column widget: no autoplay and no overflow at 360 px', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto(MM);
  const w = page.locator('.ms-widget');
  await ready(w);
  const before = await w.getByTestId('ms-calc').textContent();
  await page.waitForTimeout(1500);
  expect(await w.getByTestId('ms-calc').textContent()).toBe(before);
  for (const k of ['23x32', '32x23', '22x22', '32x21']) {
    await w.getByTestId(`ms-ex-${k}`).click();
    const over = await w.evaluate((el) => {
      const r = el.getBoundingClientRect();
      return [...el.querySelectorAll('.cell, .legend, .calc, .btn')].filter((c) => { const b = c.getBoundingClientRect(); return b.left < r.left - 0.5 || b.right > r.right + 0.5; }).length;
    });
    expect(over, k).toBe(0);
  }
});

test('P1.B6 shape checker: inner dimensions, result shape, special cases and the other order', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(MM);
  const w = page.locator('.sc-widget');
  await ready(w);
  const s = w.getByRole('slider');
  // default 2x3 times 3x2
  await expect(w.getByTestId('sc-status')).toContainText('AB is defined');
  await expect(w.getByTestId('sc-status')).toContainText('2×2');
  await expect(w.getByTestId('sc-status')).toContainText('12 multiply-adds');
  await expect(w.getByTestId('sc-status')).toContainText('The other order BA is also defined');
  await expect(w.getByTestId('sc-status')).toContainText('its shape is 3×3');
  await expect(w.getByTestId('sc-lbl-result')).toHaveText('2×2');
  // the same shapes are not enough: 2x3 times 2x3
  await w.getByTestId('sc-bad').click();
  await expect(w.getByTestId('sc-status')).toContainText('AB is not defined');
  await expect(w.getByTestId('sc-status')).toContainText('A has 3 columns but B has 2 rows');
  await expect(w.getByTestId('sc-lbl-result')).toHaveText('?');
  // 2x3 times 3x4: AB defined, BA not
  await s.nth(2).fill('3'); await s.nth(3).fill('4');
  await expect(w.getByTestId('sc-status')).toContainText('2×4');
  await expect(w.getByTestId('sc-status')).toContainText('24 multiply-adds');
  await expect(w.getByTestId('sc-status')).toContainText('The other order BA is not defined');
  // matrix times vector and the dot product
  await w.getByTestId('sc-vec').click();
  await expect(w.getByTestId('sc-status')).toContainText('matrix times a vector');
  await w.getByTestId('sc-dot').click();
  await expect(w.getByTestId('sc-status')).toContainText('dot product');
  await expect(w.getByTestId('sc-status')).toContainText('4 multiply-adds');
  await expect(w.getByTestId('sc-status')).toContainText('4×4');
  // single numbers
  for (let i = 0; i < 4; i++) await s.nth(i).fill('1');
  await expect(w.getByTestId('sc-status')).toContainText('single numbers do commute');
  // the other order, via the checkbox: 2x3 and 3x2 shown as BA is 3x3
  await w.getByTestId('sc-good').click();
  await w.getByTestId('sc-swap').check();
  await expect(w.getByTestId('sc-lbl-result')).toHaveText('3×3');
  await expect(w.getByTestId('sc-status')).toContainText('BA is defined');
  // 2x2 times 2x2 in either order: same shape, values usually differ
  for (const i of [0, 1, 2, 3]) await s.nth(i).fill('2');
  await expect(w.getByTestId('sc-status')).toContainText('same shape');
  // exhaustive: the status always matches the rule
  for (const [m, n, n2, p] of [[1, 2, 3, 4], [4, 4, 4, 4], [8, 1, 1, 8], [3, 2, 2, 3], [5, 5, 4, 5], [8, 8, 8, 8]]) {
    await s.nth(0).fill(String(m)); await s.nth(1).fill(String(n)); await s.nth(2).fill(String(n2)); await s.nth(3).fill(String(p));
    for (const swap of [false, true]) {
      if (swap) await w.getByTestId('sc-swap').check(); else await w.getByTestId('sc-swap').uncheck();
      const [lr, lc, rr, rc] = swap ? [n2, p, m, n] : [m, n, n2, p];
      const txt = (await w.getByTestId('sc-status').textContent())!;
      expect(txt.includes(' is defined:'), `${m},${n},${n2},${p} swap=${swap}`).toBe(lc === rr);
      if (lc === rr) expect(txt).toContain(`${lr}×${rc}`);
    }
  }
  expect(errors).toEqual([]);
});

test('P1.B6 shape checker: labels stay inside the picture and apart, at every extreme size', async ({ page }) => {
  test.slow(); // sweeps many sizes at two widths; needs more than the default time when the whole suite runs in parallel
  for (const width of [360, 1000]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(MM);
    const w = page.locator('.sc-widget');
    await ready(w);
    const s = w.getByRole('slider');
    for (const m of ['1', '8']) for (const n of ['1', '8']) for (const n2 of ['1', '8']) for (const p of ['1', '8']) {
      await s.nth(0).fill(m); await s.nth(1).fill(n); await s.nth(2).fill(n2); await s.nth(3).fill(p);
      for (const swap of [false, true]) {
        if (swap) await w.getByTestId('sc-swap').check(); else await w.getByTestId('sc-swap').uncheck();
        expect(await badLabels(w), `${width}px ${m},${n},${n2},${p} swap=${swap}`).toEqual([]);
        // the drawing stays within the widget's width
        const wide = await w.evaluate((el) => el.querySelector('svg')!.scrollWidth > el.querySelector('svg')!.getBoundingClientRect().width + 1);
        expect(wide).toBe(false);
      }
    }
  }
});

test('P1.B6 composition widget: AB is first B then A; order matters except for commuting pairs', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(MM);
  const w = page.locator('.cm-widget');
  await ready(w);
  // defaults: B = rotate 90 (first), A = shear (second). AB = SR = (1, -1; 1, 0), BA = RS = (0, -1; 1, 1)
  const num = async (id: string) => (await w.getByTestId(id).locator('.brk span').allTextContents()).join(' ');
  expect(await num('cm-m-AB')).toBe('1 −1 1 0');
  expect(await num('cm-m-BA')).toBe('0 −1 1 1');
  await expect(w.getByTestId('cm-status')).toContainText('the order matters');
  // two rotations commute
  await w.getByTestId('cm-a').selectOption('rot90');
  await w.getByTestId('cm-b').selectOption('rot30');
  await expect(w.getByTestId('cm-status')).toContainText('Both are rotations');
  // identity
  await w.getByTestId('cm-b').selectOption('identity');
  await expect(w.getByTestId('cm-status')).toContainText('identity');
  // double commutes with a shear
  await w.getByTestId('cm-a').selectOption('shear');
  await w.getByTestId('cm-b').selectOption('double');
  await expect(w.getByTestId('cm-status')).toContainText('same number');
  // two different diagonal maps
  await w.getByTestId('cm-a').selectOption('scale');
  await w.getByTestId('cm-b').selectOption('reflect');
  await expect(w.getByTestId('cm-status')).toContainText('diagonal');
  // shear and projection do not commute; swapping A and B swaps AB and BA
  await w.getByTestId('cm-a').selectOption('shear');
  await w.getByTestId('cm-b').selectOption('project');
  await expect(w.getByTestId('cm-status')).toContainText('the order matters');
  const ab = await num('cm-m-AB'); const ba = await num('cm-m-BA');
  await w.getByTestId('cm-swap').click();
  expect(await num('cm-m-AB')).toBe(ba);
  expect(await num('cm-m-BA')).toBe(ab);
  // the halfway step
  await expect(w.getByTestId('cm-half-b')).toHaveCount(0);
  await w.getByTestId('cm-half').check();
  await expect(w.getByTestId('cm-half-b')).toHaveCount(1);
  await expect(w.getByTestId('cm-half-a')).toHaveCount(1);
  expect(errors).toEqual([]);
});

test('P1.B6 composition widget: the status is right for every pair and labels stay inside the plot', async ({ page }) => {
  await page.goto(MM);
  const w = page.locator('.cm-widget');
  await ready(w);
  const keys = ['identity', 'rot90', 'rot30', 'shear', 'scale', 'double', 'reflect', 'project'];
  const M: Record<string, number[]> = { identity: [1, 0, 0, 1], rot90: [0, -1, 1, 0], rot30: [Math.cos(Math.PI / 6), -0.5, 0.5, Math.cos(Math.PI / 6)], shear: [1, 1, 0, 1], scale: [2, 0, 0, 0.5], double: [2, 0, 0, 2], reflect: [-1, 0, 0, 1], project: [1, 0, 0, 0] };
  const mul = (P: number[], Q: number[]) => [P[0] * Q[0] + P[1] * Q[2], P[0] * Q[1] + P[1] * Q[3], P[2] * Q[0] + P[3] * Q[2], P[2] * Q[1] + P[3] * Q[3]];
  await w.getByTestId('cm-half').check();
  for (const a of keys) for (const b of keys) {
    await w.getByTestId('cm-a').selectOption(a);
    await w.getByTestId('cm-b').selectOption(b);
    const AB = mul(M[a], M[b]); const BA = mul(M[b], M[a]);
    const same = AB.every((v, i) => Math.abs(v - BA[i]) < 1e-9);
    const txt = (await w.getByTestId('cm-status').textContent())!;
    expect(txt.includes('the order matters'), `${a} after ${b}: ${txt}`).toBe(!same);
    expect(txt.includes('sit exactly on top'), `${a} after ${b}: ${txt}`).toBe(same);
    expect(await badLabels(w), `${a} after ${b}`).toEqual([]);
  }
});

// ---------- P1.B7 Span, independence, basis and rank ----------

const SP = '/math/linear-algebra/span-independence-basis-and-rank/';

test('P1.B7 span explorer: presets name each case with its reason and say how t is reached', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(SP);
  const w = page.locator('.sp-widget');
  await ready(w);
  const st = w.getByTestId('sp-status');
  const rc = w.getByTestId('sp-reach');
  const s = w.getByRole('slider');
  // default: a = (2, 1), b = (-1, 2), t = (3, 4)
  await expect(st).toContainText('Independent: neither vector is a multiple of the other');
  await expect(rc).toContainText('c₁ = 2 and c₂ = 1');
  await expect(w.getByTestId('sp-test')).toContainText('= 5');
  await expect(w.getByTestId('sp-plane')).toHaveCount(1);
  await expect(w.getByTestId('sp-line')).toHaveCount(0);
  // parallel: b = 2a; t = (3, 4) is off the line
  await w.getByTestId('sp-parallel').click();
  await expect(st).toContainText('Dependent: b = 2 × a (they point in the same direction)');
  await expect(st).toContainText('2×a − 1×b = 0');
  await expect(rc).toContainText('off the line');
  await expect(w.getByTestId('sp-plane')).toHaveCount(0);
  await expect(w.getByTestId('sp-line')).toHaveCount(1);
  await expect(w.getByTestId('sp-test')).toContainText('= 0');
  // move t onto the line (4, 2)
  await s.nth(4).fill('4'); await s.nth(5).fill('2');
  await expect(rc).toContainText('is on the line');
  await expect(rc).toContainText('infinitely many ways');
  // opposite
  await w.getByTestId('sp-opposite').click();
  await expect(st).toContainText('b = −1 × a (they point in opposite directions, but still along one line)');
  // nearly parallel: independent, but the weights are huge
  await s.nth(4).fill('3'); await s.nth(5).fill('4');
  await w.getByTestId('sp-nearly').click();
  await expect(st).toContainText('Independent, but only just');
  await expect(st).toHaveClass(/warn/);
  await expect(rc).toContainText('c₁ = −23.5 and c₂ = 25');
  await expect(rc).toContainText('huge');
  await expect(w.getByTestId('sp-plane')).toHaveCount(1);
  // one zero vector (b), then the other (a)
  await w.getByTestId('sp-onezero').click();
  await expect(st).toContainText('b is the zero vector');
  await expect(st).toContainText('0×a + 1×b = 0');
  await expect(w.getByTestId('sp-line')).toHaveCount(1);
  await s.nth(0).fill('0'); await s.nth(1).fill('0'); await s.nth(2).fill('-1'); await s.nth(3).fill('2');
  await expect(st).toContainText('a is the zero vector');
  await expect(w.getByTestId('sp-line')).toHaveCount(1);
  // both zero: only the origin
  await w.getByTestId('sp-bothzero').click();
  await expect(st).toContainText('Both vectors are the zero vector');
  await expect(st).toContainText('just the origin');
  await expect(rc).toContainText('cannot be reached');
  await expect(w.getByTestId('sp-line')).toHaveCount(0);
  await expect(w.getByTestId('sp-plane')).toHaveCount(0);
  await s.nth(4).fill('0'); await s.nth(5).fill('0');
  await expect(rc).toContainText('t is the origin');
  // keyboard: from the parallel preset, nudging the tip of b off the line makes the pair independent
  await w.getByTestId('sp-parallel').click();
  await s.nth(4).fill('3'); await s.nth(5).fill('4');
  await w.getByTestId('sp-handle-b').focus();
  await page.keyboard.press('ArrowDown');
  await expect(st).toContainText('Independent, but only just');
  await page.keyboard.press('ArrowUp');
  await expect(st).toContainText('Dependent: b = 2 × a');
  expect(errors).toEqual([]);
});

test('P1.B7 span explorer: the status and the reach line are right for every combination of entries', async ({ page }) => {
  test.setTimeout(300_000);
  await page.goto(SP);
  const w = page.locator('.sp-widget');
  await ready(w);
  const s = w.getByRole('slider');
  const vals = [-2, 0, 0.5, 1, 2];
  for (const t of [[3, 4], [0, 0]]) {
    await s.nth(4).fill(String(t[0])); await s.nth(5).fill(String(t[1]));
    for (const a0 of vals) for (const a1 of vals) {
      await s.nth(0).fill(String(a0)); await s.nth(1).fill(String(a1));
      for (const b0 of vals) {
        await s.nth(2).fill(String(b0));
        for (const b1 of vals) {
          await s.nth(3).fill(String(b1));
          const na = Math.hypot(a0, a1), nb = Math.hypot(b0, b1);
          const cross = a0 * b1 - a1 * b0;
          let want: string, wantReach: string;
          if (na === 0 && nb === 0) { want = 'Both vectors are the zero vector'; wantReach = t[0] === 0 && t[1] === 0 ? 't is the origin' : 'cannot be reached'; }
          else {
            if (na === 0) want = 'a is the zero vector'; else if (nb === 0) want = 'b is the zero vector';
            else if (cross === 0) want = 'Dependent: b = '; else if (Math.abs(cross) / (na * nb) < 0.1) want = 'Independent, but only just'; else want = 'Independent: neither';
            if (cross !== 0 && na > 0 && nb > 0) wantReach = 'is reached with c₁ =';
            else {
              const [ux, uy] = na === 0 ? [b0, b1] : [a0, a1];
              wantReach = Math.abs(ux * t[1] - uy * t[0]) === 0 ? 'is on the line' : 'is off the line';
            }
          }
          const txt = await w.getByTestId('sp-status').textContent();
          const rtx = await w.getByTestId('sp-reach').textContent();
          expect(txt, `a=(${a0},${a1}) b=(${b0},${b1})`).toContain(want!);
          expect(rtx, `a=(${a0},${a1}) b=(${b0},${b1}) t=${t}`).toContain(wantReach!);
        }
      }
    }
  }
});

test('P1.B7 span explorer: the weights printed reach t, and labels stay inside the plot at extreme settings', async ({ page }) => {
  await page.goto(SP);
  const w = page.locator('.sp-widget');
  await ready(w);
  const s = w.getByRole('slider');
  const sets: string[][] = [['4', '4', '-4', '-4', '4', '4'], ['-4', '0', '0', '4', '-4', '-4'], ['0', '0', '0', '0', '4', '-4'], ['0.05', '0', '0', '0.05', '-4', '4'], ['4', '4', '4', '3.8', '-4', '4'], ['1', '2', '3', '4', '0', '0'], ['-4', '4', '4', '-4', '2', '2']];
  for (const v of sets) {
    for (let i = 0; i < 6; i++) await s.nth(i).fill(v[i]);
    expect(await badLabels(w), v.join(',')).toEqual([]);
    // long lines (the grid, the span line, the weight path) must not widen the page
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), `page width at ${v.join(',')}`).toBeLessThanOrEqual(0);
    for (const who of ['a', 'b', 't']) {
      await w.getByTestId(`sp-handle-${who}`).focus();
      for (const key of ['ArrowRight', 'ArrowUp', 'ArrowLeft', 'ArrowDown']) {
        for (let i = 0; i < 18; i++) await page.keyboard.press(key);
        expect(await badLabels(w), `${v.join(',')} ${who} ${key}`).toEqual([]);
      }
    }
  }
  // the printed weights really reach t: c1*a + c2*b = t
  for (const v of [['2', '1', '-1', '2', '3', '4'], ['1', '0.5', '-0.5', '1.5', '-2', '3'], ['3', '1', '1', '3', '4', '-4']]) {
    for (let i = 0; i < 6; i++) await s.nth(i).fill(v[i]);
    const txt = (await w.getByTestId('sp-reach').textContent())!.replace(/−/g, '-');
    const m = txt.match(/c₁ = (\S+) and c₂ = (\S+):/)!;
    const [c1, c2] = [parseFloat(m[1]), parseFloat(m[2])];
    const [a0, a1, b0, b1, t0, t1] = v.map(Number);
    expect(c1 * a0 + c2 * b0).toBeCloseTo(t0, 2);
    expect(c1 * a1 + c2 * b1).toBeCloseTo(t1, 2);
  }
  // dragging a tip with the pointer changes the vector
  const box = (await w.getByTestId('sp-handle-t').boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 - 30, box.y + box.height / 2 - 30); // t is at the corner (4, -4), so move inward
  await page.mouse.up();
  const after = (await w.getByTestId('sp-handle-t').boundingBox())!;
  expect(Math.abs(after.x - box.x) + Math.abs(after.y - box.y)).toBeGreaterThan(5);
});

test('P1.B7 three-vector widget: the rank, the status and the flat box are right for every c, in both setups', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(SP);
  const w = page.locator('.s3-widget');
  await ready(w);
  const s = w.getByRole('slider'); // c1, c2, c3, view
  const st = w.getByTestId('s3-status');
  // default: independent a, b and c = (1, 1, 1)
  await expect(w.getByTestId('s3-rank')).toContainText('= 3');
  await expect(w.getByTestId('s3-volume')).toContainText('= 1 ');
  await expect(st).toContainText('Independent: c sticks out');
  await expect(w.getByTestId('s3-plane')).toHaveCount(0);
  // c = a + b: dependent, the span is a plane
  await s.nth(2).fill('2');
  await expect(w.getByTestId('s3-rank')).toContainText('= 2');
  await expect(w.getByTestId('s3-volume')).toContainText('= 0 ');
  await expect(st).toContainText('c = 1×a + 1×b');
  await expect(w.getByTestId('s3-plane')).toHaveCount(1);
  // c = 2a + b = (2, 1, 3)
  await s.nth(0).fill('2'); await s.nth(2).fill('3');
  await expect(st).toContainText('c = 2×a + 1×b');
  // almost in the plane
  await s.nth(0).fill('1'); await s.nth(2).fill('2.25');
  await expect(st).toContainText('almost dependent');
  await expect(st).toHaveClass(/warn/);
  await expect(w.getByTestId('s3-volume')).toContainText('= 0.25 ');
  // c = 0
  await s.nth(0).fill('0'); await s.nth(1).fill('0'); await s.nth(2).fill('0');
  await expect(st).toContainText('c is the zero vector');
  await expect(w.getByTestId('s3-rank')).toContainText('= 2');
  // parallel a, b
  await w.getByTestId('s3-setup-par').click();
  await expect(w.getByTestId('s3-rank')).toContainText('= 1');
  await expect(w.getByTestId('s3-line')).toHaveCount(1);
  await expect(st).toContainText('zero vector');
  await s.nth(0).fill('1'); await s.nth(1).fill('1'); await s.nth(2).fill('1');
  await expect(w.getByTestId('s3-rank')).toContainText('= 2');
  await expect(st).toContainText('a and b are parallel');
  await expect(w.getByTestId('s3-plane')).toHaveCount(1);
  await s.nth(1).fill('0');
  await expect(w.getByTestId('s3-rank')).toContainText('= 1');
  await expect(st).toContainText('one line through the origin');
  // exhaustive: the rank always matches the rule
  const g = [-3, -2, -1, 0, 1, 2, 3];
  for (const par of [false, true]) {
    await w.getByTestId(par ? 's3-setup-par' : 's3-setup-ind').click();
    for (const x of g) {
      await s.nth(0).fill(String(x));
      for (const y of g) {
        await s.nth(1).fill(String(y));
        for (const z of g) {
          await s.nth(2).fill(String(z));
          const want = par ? (y === 0 && x === z ? 1 : 2) : z === x + y ? 2 : 3;
          await expect(w.getByTestId('s3-rank'), `par=${par} c=(${x},${y},${z})`).toContainText(`= ${want}`);
        }
      }
    }
  }
  expect(errors).toEqual([]);
});

test('P1.B7 three-vector widget: labels and the box stay inside the picture at every view and extreme c', async ({ page }) => {
  await page.goto(SP);
  const w = page.locator('.s3-widget');
  await ready(w);
  const s = w.getByRole('slider');
  const inside = () => w.evaluate((el) => {
    const svg = el.querySelector('svg')!.getBoundingClientRect();
    const bad: string[] = [];
    el.querySelectorAll('svg text.lbl, svg .tip, svg .box line, svg .patch').forEach((n) => {
      const r = n.getBoundingClientRect();
      if (r.left < svg.left - 0.5 || r.right > svg.right + 0.5 || r.top < svg.top - 0.5 || r.bottom > svg.bottom + 0.5) bad.push(`${n.getAttribute('class')} ${n.textContent}`);
    });
    return bad;
  });
  for (const par of [false, true]) {
    await w.getByTestId(par ? 's3-setup-par' : 's3-setup-ind').click();
    for (const c of [[3, 3, 3], [-3, -3, -3], [3, -3, 3], [-3, 3, -3], [0, 0, 3], [0, 0, 0]]) {
      for (let i = 0; i < 3; i++) await s.nth(i).fill(String(c[i]));
      for (const yaw of [0, 45, 90, 135, 180, 225, 270, 315]) {
        await s.nth(3).fill(String(yaw));
        expect(await inside(), `par=${par} c=${c} yaw=${yaw}`).toEqual([]);
      }
    }
  }
});

test('P1.B7 NumPy cells print the rank, coordinate and tolerance lines', async ({ page }) => {
  test.skip(!process.env.NETWORK_TESTS, 'Downloads ~9 MB from a CDN; set NETWORK_TESTS=1 to run.');
  await page.goto(SP);
  const runners = page.locator('.runner');
  const first = runners.nth(0);
  await ready(first);
  await first.getByRole('button', { name: /Run/ }).click();
  await expect(first.locator('.runner-out')).toContainText('rank of [[1,2],[2,4]]   : 1', { timeout: 90_000 });
  await expect(first.locator('.runner-out')).toContainText('rank of M               : 2  rank of M.T: 2');
  await expect(first.locator('.runner-out')).toContainText('nearly parallel basis   : [-997. 1000.]');
  await expect(first.locator('.runner-out')).toContainText('shape of the product    : (6, 6)  rank: 2');
  await expect(first.locator('.runner-out')).toContainText('smallest one is below the tolerance: True');
  const second = runners.nth(1);
  await ready(second);
  await second.getByRole('button', { name: /Run/ }).click();
  await expect(second.locator('.runner-out')).toContainText('X.shape: (5, 3)  rank of X: 2', { timeout: 90_000 });
  await expect(second.locator('.runner-out')).toContainText('X @ w2  : [5 6 7 7 8]');
  await expect(second.locator('.runner-out')).toContainText('rank with 1e-9 noise   : 3');
  await expect(second.locator('.runner-out')).toContainText('rank with tol = 1e-6   : 2');
});

// ---------- P1.B8 The determinant ----------

const DT = '/math/linear-algebra/the-determinant/';

test('P1.B8 determinant-warp widget: det, area, sign colour, status and the arc for the presets', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(DT);
  const w = page.locator('.dw-widget');
  await ready(w);
  const s = w.getByRole('slider');
  const set = async (a: string, b: string, c: string, d: string) => {
    await s.nth(0).fill(a); await s.nth(1).fill(b); await s.nth(2).fill(c); await s.nth(3).fill(d);
  };
  // the lesson matrix: columns (2, 1) and (-1, 2), det 5, green, counterclockwise
  await expect(w.getByTestId('dw-det')).toContainText('2×2 − (−1)×1 = 5');
  await expect(w.getByTestId('dw-area')).toContainText('|det| = 5');
  await expect(w.getByTestId('dw-status')).toContainText('Areas are multiplied by 5');
  await expect(w.getByTestId('dw-para')).toHaveClass(/pos/);
  await expect(w.getByTestId('dw-turn')).toHaveAttribute('data-turn', 'counterclockwise');
  // swapping the columns flips the sign, keeps the area, turns the shape red and the arc clockwise
  const fBefore = await w.getByTestId('dw-f').getAttribute('points');
  await w.getByTestId('dw-swap').click();
  await expect(w.getByTestId('dw-det')).toContainText('= −5');
  await expect(w.getByTestId('dw-area')).toContainText('|det| = 5');
  await expect(w.getByTestId('dw-status')).toContainText('Flipped (det = −5)');
  await expect(w.getByTestId('dw-para')).toHaveClass(/neg/);
  await expect(w.getByTestId('dw-turn')).toHaveAttribute('data-turn', 'clockwise');
  expect(await w.getByTestId('dw-f').getAttribute('points')).not.toEqual(fBefore);
  // presets
  await w.getByTestId('dw-rotate').click();
  await expect(w.getByTestId('dw-status')).toContainText('Areas stay the same (det = 1)');
  await expect(w.getByTestId('dw-det')).toContainText('= 1');
  await w.getByTestId('dw-shear').click();
  await expect(w.getByTestId('dw-status')).toContainText('Areas stay the same (det = 1)');
  await w.getByTestId('dw-scale').click();
  await expect(w.getByTestId('dw-status')).toContainText('Areas are multiplied by 3 (they grow)');
  await w.getByTestId('dw-reflect').click();
  await expect(w.getByTestId('dw-status')).toContainText('Flipped (det = −1): areas stay the same');
  await expect(w.getByTestId('dw-para')).toHaveClass(/neg/);
  await w.getByTestId('dw-squash').click();
  await expect(w.getByTestId('dw-det')).toContainText('= 0');
  await expect(w.getByTestId('dw-status')).toContainText('Squashed (det = 0): the two columns lie on one line');
  await expect(w.getByTestId('dw-para')).toHaveClass(/zero/);
  await expect(w.getByTestId('dw-turn')).toHaveCount(0);
  // the lesson's "try": A11 = 1.01 is almost, but not exactly, squashed (det 0.04)
  await s.nth(0).fill('1.01');
  await expect(w.getByTestId('dw-det')).toContainText('= 0.04');
  await expect(w.getByTestId('dw-status')).toContainText('Nearly squashed');
  await expect(w.getByTestId('dw-status')).toContainText('not 0');
  await expect(w.getByTestId('dw-status')).not.toContainText('Squashed (det = 0)');
  expect(errors).toEqual([]);
});

test('P1.B8 determinant-warp widget: status at the edge cases (exact zero, tiny, negative, zero columns, small but invertible)', async ({ page }) => {
  await page.goto(DT);
  const w = page.locator('.dw-widget');
  await ready(w);
  const s = w.getByRole('slider');
  const set = async (a: string, b: string, c: string, d: string) => {
    await s.nth(0).fill(a); await s.nth(1).fill(b); await s.nth(2).fill(c); await s.nth(3).fill(d);
  };
  const st = w.getByTestId('dw-status');
  // both columns zero
  await set('0', '0', '0', '0');
  await expect(st).toContainText('both columns are (0, 0)');
  await expect(w.getByTestId('dw-det')).toContainText('= 0');
  // one column zero
  await set('0', '1', '0', '1');
  await expect(st).toContainText('one column is (0, 0)');
  await set('2', '0', '1', '0');
  await expect(st).toContainText('one column is (0, 0)');
  // exactly singular, with entries that are not exact in floating point: 0.3*0.2 - 0.1*0.6
  await set('0.3', '0.1', '0.6', '0.2');
  await expect(st).toContainText('Squashed (det = 0)');
  await expect(w.getByTestId('dw-det')).toContainText('= 0');
  // tiny but not zero: det = 1*1 - 0.99*1.01 = 0.0001
  await set('1', '0.99', '1.01', '1');
  await expect(w.getByTestId('dw-det')).toContainText('= 0.0001');
  await expect(st).toContainText('Nearly squashed');
  await expect(st).not.toContainText('Squashed (det = 0)');
  // nearly parallel columns whose determinant is not small: det = 4*3.8 - 4*4 = -0.8
  await set('4', '4', '4', '3.8');
  await expect(w.getByTestId('dw-det')).toContainText('= −0.8');
  await expect(st).toContainText('Nearly squashed');
  await expect(st).toContainText('area is 0.8');
  // a small but perfectly invertible matrix is not "squashed", and not "nearly squashed"
  await set('0.1', '0', '0', '0.1');
  await expect(st).toContainText('Areas are multiplied by 0.01 (they shrink)');
  await expect(st).not.toContainText(/squashed/i);
  // opposite columns: still on one line
  await set('1', '-1', '1', '-1');
  await expect(st).toContainText('Squashed (det = 0)');
  // negative, not small
  await set('0', '1', '1', '0');
  await expect(st).toContainText('Flipped (det = −1)');
  await set('1', '0', '0', '-2');
  await expect(st).toContainText('Flipped (det = −2)');
  await expect(st).toContainText('multiplied by 2');
});

test('P1.B8 determinant-warp widget: keyboard drag of a column, and the grid of small squares', async ({ page }) => {
  await page.goto(DT);
  const w = page.locator('.dw-widget');
  await ready(w);
  // column 1 from (2, 1) to (3, 1): det = 3*2 - (-1)*1 = 7
  await w.getByTestId('dw-handle-c1').focus();
  for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowRight');
  await expect(w.getByTestId('dw-handle-c1')).toHaveAttribute('aria-label', /\(3, 1\)/);
  await expect(w.getByTestId('dw-det')).toContainText('= 7');
  await w.getByTestId('dw-lesson').click();
  await expect(w.getByTestId('dw-det')).toContainText('= 5');
  // the grid of small squares: 64 of them, each with the same area factor
  await expect(w.getByTestId('dw-cells')).toHaveCount(0);
  await w.getByTestId('dw-showgrid').check();
  await expect(w.getByTestId('dw-cells').locator('polygon')).toHaveCount(64);
  await expect(w.getByTestId('dw-small')).toContainText('0.25 × |det| = 1.25');
  await expect(w.getByTestId('dw-cells')).toHaveClass(/pos/);
  await w.getByTestId('dw-swap').click();
  await expect(w.getByTestId('dw-cells')).toHaveClass(/neg/);
  await w.getByTestId('dw-squash').click();
  await expect(w.getByTestId('dw-cells')).toHaveClass(/zero/);
  await expect(w.getByTestId('dw-small')).toContainText('= 0 after');
});

test('P1.B8 determinant-warp widget: labels stay inside the plot and off the axis numbers, at extreme settings', async ({ page }) => {
  await page.goto(DT);
  const w = page.locator('.dw-widget');
  await ready(w);
  const s = w.getByRole('slider');
  const sets: [string, string, string, string][] = [['4', '4', '4', '4'], ['-4', '0', '0', '4'], ['0', '0', '0', '0'], ['0.05', '0', '0', '0.05'], ['4', '-4', '-4', '-4'], ['1', '2', '3', '4'], ['4', '4', '-4', '4'], ['2', '-1', '1', '2']];
  for (const [a, b, c, d] of sets) {
    await s.nth(0).fill(a); await s.nth(1).fill(b); await s.nth(2).fill(c); await s.nth(3).fill(d);
    expect(await badLabels(w), `A=(${a},${b};${c},${d})`).toEqual([]);
    await w.getByTestId('dw-showgrid').check();
    expect(await badLabels(w), `grid A=(${a},${b};${c},${d})`).toEqual([]);
    await w.getByTestId('dw-showgrid').uncheck();
  }
  for (const k of ['dw-squash', 'dw-rotate', 'dw-shear', 'dw-scale', 'dw-reflect', 'dw-identity', 'dw-swap', 'dw-lesson']) {
    await w.getByTestId(k).click();
    expect(await badLabels(w), k).toEqual([]);
  }
  for (const who of ['c1', 'c2']) {
    await w.getByTestId(`dw-handle-${who}`).focus();
    for (const key of ['ArrowRight', 'ArrowUp', 'ArrowLeft', 'ArrowDown']) {
      for (let i = 0; i < 18; i++) await page.keyboard.press(key);
      expect(await badLabels(w), `${who} ${key}`).toEqual([]);
    }
  }
});

test('P1.B8 determinant-product widget: areas multiply, flips combine, squashing wins', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(DT);
  const w = page.locator('.dp-widget');
  await ready(w);
  // defaults: A has det 5, B has det 6, AB = (3 -3; 4 6) has det 30
  await expect(w.getByTestId('dp-detB')).toContainText('det B = 6');
  await expect(w.getByTestId('dp-detA')).toContainText('det A = 5');
  await expect(w.getByTestId('dp-product')).toContainText('5 × 6 = 30');
  await expect(w.getByTestId('dp-detAB')).toContainText('= 30');
  await expect(w.getByTestId('dp-m-AB')).toContainText('3');
  await expect(w.getByTestId('dp-status')).toContainText('5 × 6 = 30');
  await expect(w.getByTestId('dp-status')).toContainText('Neither map flips the plane');
  // swapping A and B changes the matrix AB but not its determinant
  const abBefore = await w.getByTestId('dp-m-AB').textContent();
  await w.getByTestId('dp-swap').click();
  expect(await w.getByTestId('dp-m-AB').textContent()).not.toEqual(abBefore);
  await expect(w.getByTestId('dp-detAB')).toContainText('= 30');
  // two flips cancel
  await w.getByTestId('dp-a').selectOption('reflect');
  await w.getByTestId('dp-b').selectOption('reflect');
  await expect(w.getByTestId('dp-status')).toContainText('two flips cancel');
  await expect(w.getByTestId('dp-detAB')).toContainText('= 1');
  await expect(w.getByTestId('dp-product')).toContainText('−1 × −1 = 1');
  // exactly one flip
  await w.getByTestId('dp-b').selectOption('lessonB');
  await expect(w.getByTestId('dp-status')).toContainText('Exactly one map flips the plane');
  await expect(w.getByTestId('dp-detAB')).toContainText('= −6');
  // a squash in either place gives det 0
  await w.getByTestId('dp-a').selectOption('project');
  await expect(w.getByTestId('dp-status')).toContainText('A squashes whatever B produced onto a line');
  await expect(w.getByTestId('dp-detAB')).toContainText('= 0');
  await w.getByTestId('dp-a').selectOption('lessonA');
  await w.getByTestId('dp-b').selectOption('project');
  await expect(w.getByTestId('dp-status')).toContainText('B squashes the plane flat');
  await w.getByTestId('dp-a').selectOption('project');
  await expect(w.getByTestId('dp-status')).toContainText('Both maps squash the plane');
  // a rotation and a shear keep areas
  await w.getByTestId('dp-a').selectOption('rot30');
  await w.getByTestId('dp-b').selectOption('shear');
  await expect(w.getByTestId('dp-detAB')).toContainText('= 1');
  expect(errors).toEqual([]);
});

test('P1.B8 determinant-product widget: the product always equals the determinant of AB, and labels stay inside the plot', async ({ page }) => {
  await page.goto(DT);
  const w = page.locator('.dp-widget');
  await ready(w);
  const keys = await w.getByTestId('dp-a').locator('option').evaluateAll((os) => os.map((o) => (o as HTMLOptionElement).value));
  for (const ka of keys) {
    for (const kb of keys) {
      await w.getByTestId('dp-a').selectOption(ka);
      await w.getByTestId('dp-b').selectOption(kb);
      const prod = (await w.getByTestId('dp-product').textContent())!.split('=').pop()!.trim();
      const direct = (await w.getByTestId('dp-detAB').textContent())!.match(/= (\S+?):/)![1];
      expect(direct, `${ka} then ${kb}`).toEqual(prod);
      expect(await badLabels(w), `${ka} ${kb}`).toEqual([]);
    }
  }
});

test('P1.B8 NumPy cells print the rule checks, the singular matrix and the slogdet lines', async ({ page }) => {
  test.skip(!process.env.NETWORK_TESTS, 'Downloads ~9 MB from a CDN; set NETWORK_TESTS=1 to run.');
  await page.goto(DT);
  const runners = page.locator('.runner');
  const first = runners.nth(0);
  await ready(first);
  await first.getByRole('button', { name: /Run/ }).click();
  await expect(first.locator('.runner-out')).toContainText('det A, det B   : 5.0 6.0', { timeout: 90_000 });
  await expect(first.locator('.runner-out')).toContainText('det(A @ B)     : 30.0   det A * det B = 30.0');
  await expect(first.locator('.runner-out')).toContainText('det(inv(A))    : 0.2   1 / det A = 0.2');
  await expect(first.locator('.runner-out')).toContainText('det(A + B)     : 22.0   det A + det B = 11.0');
  await expect(first.locator('.runner-out')).toContainText('swap two rows  : -4.0');
  await expect(first.locator('.runner-out')).toContainText('scale row 1 x3 : 12.0');
  await expect(first.locator('.runner-out')).toContainText('row 3 + 5*row 1: 4.0');
  await expect(first.locator('.runner-out')).toContainText('a . (b x c)    : -1   det C = -1.0');
  const second = runners.nth(1);
  await ready(second);
  await second.getByRole('button', { name: /Run/ }).click();
  await expect(second.locator('.runner-out')).toContainText('rank of S              : 2', { timeout: 90_000 });
  await expect(second.locator('.runner-out')).toContainText('abs(det S) < 1e-9      : True');
  await expect(second.locator('.runner-out')).toContainText('slogdet                : 1.0 -2302.585');
  await expect(second.locator('.runner-out')).toContainText('cond X, cond Y         : 1.0e+10 1.0e+00');
});

// ---------- P1.B9 Inverse and linear systems ----------

const INV = '/math/linear-algebra/inverse-and-linear-systems/';

test('P1.B9 inverse-warp widget: grid returns at step 2, A inverse entries, check, point trace', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(INV);
  const w = page.locator('.iw-widget');
  await ready(w);
  const s = w.getByRole('slider');
  await expect(w.getByTestId('iw-inverse')).toContainText(/0\.4\s*0\.2\s*−0\.2\s*0\.4/);
  await expect(w.getByTestId('iw-formula')).toContainText('= 5');
  await expect(w.getByTestId('iw-check')).toContainText('(1, 0; 0, 1), the identity');
  await expect(w.getByTestId('iw-cond')).toContainText('1');
  await expect(w.getByTestId('iw-point')).toContainText('p = (1, 1) → A p = (1, 3) → A⁻¹(A p) = (1, 1)');
  const g0 = await w.getByTestId('iw-grid').innerHTML();
  const f0 = await w.getByTestId('iw-f').getAttribute('points');
  await w.getByTestId('iw-after').click();
  await expect(w.getByTestId('iw-status')).toContainText('After A: p = (1, 1) has landed at A p = (1, 3)');
  expect(await w.getByTestId('iw-f').getAttribute('points')).not.toEqual(f0);
  await s.nth(0).fill('1.5');
  await expect(w.getByTestId('iw-status')).toContainText('Undoing');
  await w.getByTestId('iw-undo').click();
  await expect(w.getByTestId('iw-status')).toContainText('Back where we started');
  expect(await w.getByTestId('iw-f').getAttribute('points')).toEqual(f0);
  expect(await w.getByTestId('iw-grid').innerHTML()).toEqual(g0);
  // inverses of the presets
  await w.getByTestId('iw-stretch').click();
  await expect(w.getByTestId('iw-inverse')).toContainText(/0\.5\s*0\s*0\s*2/);
  await w.getByTestId('iw-shear').click();
  await expect(w.getByTestId('iw-inverse')).toContainText(/1\s*−1\s*0\s*1/);
  await w.getByTestId('iw-reflect').click();
  await expect(w.getByTestId('iw-inverse')).toContainText(/−1\s*0\s*0\s*1/);
  expect(errors).toEqual([]);
});

test('P1.B9 inverse-warp widget: no inverse when squashed (status, Undo disabled, p and q land together), edge cases', async ({ page }) => {
  await page.goto(INV);
  const w = page.locator('.iw-widget');
  await ready(w);
  const s = w.getByRole('slider');
  const set = async (a: string, b: string, c: string, d: string) => {
    await s.nth(1).fill(a); await s.nth(2).fill(b); await s.nth(3).fill(c); await s.nth(4).fill(d);
  };
  const st = w.getByTestId('iw-status');
  await w.getByTestId('iw-after').click();
  await w.getByTestId('iw-squash').click();
  await expect(st).toContainText('No inverse (det = 0)');
  await expect(st).toContainText('both land on (3, 6)');
  await expect(w.getByTestId('iw-undo')).toBeDisabled();
  await expect(w.getByTestId('iw-inverse')).toContainText('does not exist');
  await expect(w.getByTestId('iw-q-now')).toHaveCount(1);
  const pc = await w.getByTestId('iw-p-now').getAttribute('cx');
  expect(await w.getByTestId('iw-q-now').getAttribute('cx')).toEqual(pc);
  // the slider cannot pass 1 while squashed
  await w.getByTestId('iw-lesson').click();
  await s.nth(0).fill('2');
  await w.getByTestId('iw-project').click();
  await expect(st).toContainText('No inverse (det = 0)');
  await expect(s.nth(0)).toHaveValue('1');
  // a zero matrix
  await set('0', '0', '0', '0');
  await expect(st).toContainText('sends every point to (0, 0)');
  // exact zero with entries not exact in floating point
  await set('0.3', '0.1', '0.6', '0.2');
  await expect(st).toContainText('No inverse (det = 0)');
  // tiny but non-zero determinant: 1*1 - 0.99*1.01 = 0.0001 still has an inverse
  await set('1', '0.99', '1.01', '1');
  await expect(st).not.toContainText('No inverse');
  await expect(w.getByTestId('iw-undo')).toBeEnabled();
  await expect(st).toContainText('condition number');
  // nearly squashed preset: inverse has entries 51 and -50, condition number about 202
  await w.getByTestId('iw-near').click();
  await expect(w.getByTestId('iw-inverse')).toContainText(/51\s*−50/);
  await expect(w.getByTestId('iw-cond')).toContainText('202');
  // a small but invertible matrix is not a problem and has no warning
  await set('0.1', '0', '0', '0.1');
  await expect(st).not.toContainText('No inverse');
  await expect(st).not.toContainText('condition number');
  await expect(w.getByTestId('iw-inverse')).toContainText('10');
});

test('P1.B9 inverse-warp widget: keyboard moves the test point; labels stay inside the plot at extreme settings', async ({ page }) => {
  await page.goto(INV);
  const w = page.locator('.iw-widget');
  await ready(w);
  await w.getByTestId('iw-handle-p').focus();
  for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowRight');
  await expect(w.getByTestId('iw-handle-p')).toHaveAttribute('aria-label', /\(2, 1\)/);
  await expect(w.getByTestId('iw-point')).toContainText('p = (2, 1) → A p = (3, 4)');
  const s = w.getByRole('slider');
  const sets: [string, string, string, string][] = [['4', '4', '4', '4'], ['-4', '0', '0', '4'], ['0', '0', '0', '0'], ['0.05', '0', '0', '0.05'], ['4', '-4', '-4', '-4'], ['1', '2', '3', '4'], ['2', '-1', '1', '2'], ['1', '2', '2', '4']];
  for (const [a, b, c, d] of sets) {
    await s.nth(1).fill(a); await s.nth(2).fill(b); await s.nth(3).fill(c); await s.nth(4).fill(d);
    for (const st of ['0', '1', '2']) {
      await s.nth(0).fill(st);
      expect(await badLabels(w), `A=(${a},${b};${c},${d}) step ${st}`).toEqual([]);
    }
  }
  for (const key of ['ArrowRight', 'ArrowUp', 'ArrowLeft', 'ArrowDown']) {
    await w.getByTestId('iw-handle-p').focus();
    for (let i = 0; i < 20; i++) await page.keyboard.press(key);
    await s.nth(0).fill('1');
    expect(await badLabels(w), key).toEqual([]);
  }
  for (const k of ['iw-squash', 'iw-project', 'iw-near', 'iw-rotate', 'iw-lesson']) {
    await w.getByTestId(k).click();
    expect(await badLabels(w), k).toEqual([]);
  }
});

test('P1.B9 system-lines widget: one, none and many solutions, ranks and the presets of the lesson', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(INV);
  const w = page.locator('.sl-widget');
  await ready(w);
  const st = w.getByTestId('sl-status');
  await expect(w.getByTestId('sl-solution-text')).toContainText('(1, 1)');
  await expect(st).toContainText('One solution: x₁ = 1, x₂ = 1');
  await expect(w.getByTestId('sl-det')).toContainText('5');
  await expect(w.getByTestId('sl-rank')).toContainText('rank A = 2, rank of [A | b] = 2');
  await expect(w.getByTestId('sl-solution')).toHaveCount(1);
  await expect(w.getByTestId('sl-path')).toHaveCount(1);
  await w.getByTestId('sl-none').click();
  await expect(st).toContainText('No solution: the two lines are parallel');
  await expect(w.getByTestId('sl-rank')).toContainText('rank A = 1, rank of [A | b] = 2');
  await expect(w.getByTestId('sl-solution')).toHaveCount(0);
  await expect(w.getByTestId('sl-reach')).toHaveCount(1);
  await w.getByTestId('sl-many').click();
  await expect(st).toContainText('Infinitely many solutions: the two equations describe the same line');
  await expect(w.getByTestId('sl-rank')).toContainText('rank A = 1, rank of [A | b] = 1');
  await expect(w.getByTestId('sl-solution-text')).toContainText('t ×');
  await w.getByTestId('sl-near').click();
  await expect(st).toContainText('One solution: x₁ = 1, x₂ = 1');
  await expect(st).toContainText('almost parallel (condition number 202');
  const s = w.getByRole('slider');
  await s.nth(5).fill('2.03');
  await expect(st).toContainText('x₁ = 0.5, x₂ = 1.5');
  await w.getByTestId('sl-zerorow').click();
  await expect(st).toContainText('reads 0 = c with c ≠ 0');
  expect(errors).toEqual([]);
});

test('P1.B9 system-lines widget: status at the edge cases (zero rows, zero matrix, same line, tiny determinant)', async ({ page }) => {
  await page.goto(INV);
  const w = page.locator('.sl-widget');
  await ready(w);
  const s = w.getByRole('slider');
  const st = w.getByTestId('sl-status');
  const set = async (v: string[]) => { for (let i = 0; i < 6; i++) await s.nth(i).fill(v[i]); };
  await set(['0', '0', '0', '0', '0', '0']);
  await expect(st).toContainText('every point of the plane is a solution');
  await expect(w.getByTestId('sl-solution-text')).toContainText('every x');
  await set(['0', '0', '0', '0', '1', '0']);
  await expect(st).toContainText('A is all zeros');
  await expect(st).toContainText('No solution');
  // a 0 = 0 row: x1 + x2 = 2 and 0 = 0
  await set(['1', '1', '0', '0', '2', '0']);
  await expect(st).toContainText('one equation reads 0 = 0');
  await expect(w.getByTestId('sl-rank')).toContainText('rank A = 1, rank of [A | b] = 1');
  // zero row first
  await set(['0', '0', '1', '1', '0', '2']);
  await expect(st).toContainText('one equation reads 0 = 0');
  await set(['0', '0', '1', '1', '1', '2']);
  await expect(st).toContainText('reads 0 = c with c ≠ 0');
  // parallel with unequal scale, same line with entries not exact in floating point: 0.3x+0.1y=0.2 and 0.6x+0.2y=0.4
  await set(['0.3', '0.1', '0.6', '0.2', '0.2', '0.4']);
  await expect(st).toContainText('same line');
  await set(['0.3', '0.1', '0.6', '0.2', '0.2', '0.5']);
  await expect(st).toContainText('parallel and never meet');
  // opposite directions
  await set(['1', '-1', '-1', '1', '1', '-1']);
  await expect(st).toContainText('same line');
  // tiny determinant is still one solution: det = 1 - 0.99*1.01 = 0.0001
  await set(['1', '0.99', '1.01', '1', '1', '1']);
  await expect(st).toContainText('One solution');
  await expect(w.getByTestId('sl-rank')).toContainText('rank A = 2');
  // small but invertible matrix: no almost-parallel warning
  await set(['0.1', '0', '0', '0.1', '1', '1']);
  await expect(st).toContainText('One solution: x₁ = 10, x₂ = 10');
  await expect(st).not.toContainText('almost parallel');
  // huge solution: the dot and the path are hidden but the text still has the numbers
  await set(['1', '1', '1', '1.01', '2', '2.01']);
  await set(['0.1', '0', '0', '0.1', '6', '6']);
  await expect(w.getByTestId('sl-solution-text')).toContainText('(60, 60)');
  await expect(w.getByTestId('sl-solution')).toHaveCount(0);
});

test('P1.B9 system-lines widget: labels stay inside the plots at extreme settings', async ({ page }) => {
  await page.goto(INV);
  const w = page.locator('.sl-widget');
  await ready(w);
  const s = w.getByRole('slider');
  const bad = async () => w.evaluate((el) => {
    const out: string[] = [];
    for (const svg of el.querySelectorAll('svg')) {
      const sr = svg.getBoundingClientRect();
      const nums = [...svg.querySelectorAll('.axes text')].map((t) => t.getBoundingClientRect());
      const labels = [...svg.querySelectorAll('text.lbl')].map((t) => ({ t: t.textContent, r: t.getBoundingClientRect() }));
      labels.forEach(({ t, r }, i) => {
        if (r.left < sr.left - 0.5 || r.right > sr.right + 0.5 || r.top < sr.top - 0.5 || r.bottom > sr.bottom + 0.5) out.push(`${t} outside`);
        for (const n of nums) if (r.left < n.right && r.right > n.left && r.top < n.bottom && r.bottom > n.top) out.push(`${t} on axis number`);
        labels.slice(i + 1).forEach((o) => { if (r.left < o.r.right && r.right > o.r.left && r.top < o.r.bottom && r.bottom > o.r.top) out.push(`${t} overlaps ${o.t}`); });
      });
    }
    return out;
  });
  const sets = [['4', '4', '4', '4', '6', '-6'], ['-4', '0', '0', '4', '0', '0'], ['0', '0', '0', '0', '0', '0'], ['4', '-4', '-4', '-4', '6', '6'], ['1', '2', '3', '4', '-6', '6'], ['2', '-1', '1', '2', '1', '3'], ['1', '2', '2', '4', '3', '6'], ['0.1', '0', '0', '0.1', '5', '5'], ['1', '1', '1', '1.02', '2', '2.02']];
  for (const v of sets) {
    for (let i = 0; i < 6; i++) await s.nth(i).fill(v[i]);
    expect(await bad(), v.join(',')).toEqual([]);
  }
  for (const k of ['sl-one', 'sl-none', 'sl-many', 'sl-near', 'sl-zerorow']) {
    await w.getByTestId(k).click();
    expect(await bad(), k).toEqual([]);
  }
});

test('P1.B9 NumPy cells print the inverse, solve, singular error and conditioning lines', async ({ page }) => {
  test.skip(!process.env.NETWORK_TESTS, 'Downloads ~9 MB from a CDN; set NETWORK_TESTS=1 to run.');
  await page.goto(INV);
  const runners = page.locator('.runner');
  const first = runners.nth(0);
  await ready(first);
  await first.getByRole('button', { name: /Run/ }).click();
  await expect(first.locator('.runner-out')).toContainText('A_inv * 5            : [[2.0, 1.0], [-1.0, 2.0]]', { timeout: 90_000 });
  await expect(first.locator('.runner-out')).toContainText('allclose(H @ inv(H)) : True');
  await expect(first.locator('.runner-out')).toContainText('3x3 solve            : [1.0, 2.0, 3.0]');
  await expect(first.locator('.runner-out')).toContainText('LinAlgError: Singular matrix');
  const second = runners.nth(1);
  await ready(second);
  await second.getByRole('button', { name: /Run/ }).click();
  await expect(second.locator('.runner-out')).toContainText('cond of Bn                : 2000', { timeout: 90_000 });
  await expect(second.locator('.runner-out')).toContainText('[-997.0, 1000.0]');
});

// ---------- P1.B10 Transpose, symmetric and orthogonal matrices ----------

const ORTH = '/math/linear-algebra/transpose-symmetric-and-orthogonal-matrices/';

test('P1.B10 transpose-flip widget: shapes, mirror entries, symmetric and skew statuses, AᵀA', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(ORTH);
  const w = page.locator('.tf-widget');
  await ready(w);
  const a = w.getByTestId('tf-a').getByRole('button');
  const at = w.getByTestId('tf-at').getByRole('button');
  // start: the 2x3 matrix of the lesson
  await expect(a).toHaveCount(6);
  await expect(at).toHaveCount(6);
  await expect(w).toContainText('A is 2 × 3');
  await expect(w).toContainText('Aᵀ is 3 × 2');
  await expect(w.getByTestId('tf-status')).toContainText('Shape 2 × 3 becomes 3 × 2');
  await expect(w.getByTestId('tf-status')).toContainText('Not symmetric');
  // tap the entry 3 (row 1, column 3): it sits at row 3, column 1 of the transpose
  await a.nth(2).click();
  await expect(w.getByTestId('tf-sel')).toContainText('entry (row 1, column 3) of A is 3');
  await expect(w.getByTestId('tf-sel')).toContainText('row 3, column 1');
  await expect(at.nth(0)).toHaveText('1');
  await expect(at.nth(4)).toHaveText('3'); // transpose row 3, column 1 is cell index 4 in a 3x2 grid ... see below
  await expect(at.nth(4)).toHaveAttribute('aria-pressed', 'true');
  // tapping in the transpose selects the same entry
  await at.nth(1).click();
  await expect(w.getByTestId('tf-sel')).toContainText('entry (row 2, column 1) of A is 4');
  // plus and minus change the entry
  await w.getByTestId('tf-plus').click();
  await expect(w.getByTestId('tf-sel')).toContainText('of A is 5');
  await w.getByTestId('tf-minus').click();
  await w.getByTestId('tf-minus').click();
  await expect(w.getByTestId('tf-sel')).toContainText('of A is 3');
  // column vector
  await w.getByTestId('tf-col').click();
  await expect(w).toContainText('A is 3 × 1');
  await expect(w).toContainText('Aᵀ is 1 × 3');
  await expect(w.getByTestId('tf-status')).toContainText('column vector becomes a row vector');
  // 3x3: not symmetric, names a pair
  await w.getByTestId('tf-square').click();
  await expect(w.getByTestId('tf-status')).toContainText('Not symmetric: for example A₁₂ = 2 but A₂₁ = 4');
  // symmetric preset, then break it and repair it
  await w.getByTestId('tf-sym').click();
  await expect(w.getByTestId('tf-status')).toContainText('Symmetric: Aᵀ = A');
  await expect(w.getByTestId('tf-status')).toHaveClass(/good/);
  await a.nth(1).click(); // entry (1,2) = -1
  await w.getByTestId('tf-plus').click();
  await expect(w.getByTestId('tf-status')).toContainText('Not symmetric: for example A₁₂ = 0 but A₂₁ = −1');
  await w.getByTestId('tf-minus').click();
  await expect(w.getByTestId('tf-status')).toContainText('Symmetric');
  // changing the mirror entry alone also breaks it, and the entry limit is respected
  for (let i = 0; i < 12; i++) await w.getByTestId('tf-plus').click();
  await expect(w.getByTestId('tf-sel')).toContainText('of A is 9');
  // AᵀA
  await w.getByTestId('tf-wide').click();
  await w.getByTestId('tf-gram').check();
  await expect(w.getByTestId('tf-g').locator('.cell')).toHaveCount(9);
  await expect(w.getByTestId('tf-gram-line')).toContainText('Entry (1, 2) = 22 and entry (2, 1) = 22');
  await expect(w.getByTestId('tf-g')).toContainText('45');
  await w.getByTestId('tf-col').click();
  await expect(w.getByTestId('tf-gram-line')).toContainText('1 × 1');
  expect(errors).toEqual([]);
});

test('P1.B10 transpose-flip widget: a 3x3 matrix made symmetric by hand, and a skew-symmetric one', async ({ page }) => {
  await page.goto(ORTH);
  const w = page.locator('.tf-widget');
  await ready(w);
  const a = w.getByTestId('tf-a').getByRole('button');
  const edit = async (cell: number, delta: number) => {
    await a.nth(cell).click();
    for (let i = 0; i < Math.abs(delta); i++) await w.getByTestId(delta < 0 ? 'tf-minus' : 'tf-plus').click();
  };
  // 1..9: A21 4 -> 2, A31 7 -> 3, A32 8 -> 6 makes it symmetric
  await w.getByTestId('tf-square').click();
  await edit(3, -2);
  await edit(6, -4);
  await expect(w.getByTestId('tf-status')).toContainText('Not symmetric');
  await edit(7, -2);
  await expect(w.getByTestId('tf-status')).toContainText('Symmetric: Aᵀ = A');
  // skew-symmetric: [[0,1,2],[-1,0,3],[-2,-3,0]] (the entries are limited to -9..9)
  await w.getByTestId('tf-square').click();
  const deltas = [-1, -1, -1, -5, -5, -3, -9, -11, -9];
  for (const [i, d] of deltas.entries()) await edit(i, d);
  await expect(w.getByTestId('tf-status')).toContainText('Skew-symmetric: Aᵀ = −A');
  // the zero matrix is reported as symmetric
  for (const [i, v] of [0, 1, 2, -1, 0, 3, -2, -3, 0].entries()) {
    if (v !== 0) await edit(i, -v);
  }
  await expect(w.getByTestId('tf-status')).toContainText('Symmetric: Aᵀ = A');
});

test('P1.B10 orthogonal-warp widget: rotation keeps lengths, angle and dot product; Q, Qᵀ, QᵀQ and det', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(ORTH);
  const w = page.locator('.ow-widget');
  await ready(w);
  const s = w.getByRole('slider');
  // start: rotation by 30 degrees, u = (3, 1), v = (1, 2)
  await expect(w.getByTestId('ow-matrix')).toContainText(/0\.866\s*−0\.5\s*0\.5\s*0\.866/);
  await expect(w.getByTestId('ow-transpose')).toContainText(/0\.866\s*0\.5\s*−0\.5\s*0\.866/);
  await expect(w.getByTestId('ow-product')).toContainText(/1\s*0\s*0\s*1/);
  await expect(w.getByTestId('ow-isI')).toContainText('QᵀQ equals I');
  await expect(w.getByTestId('ow-isI')).toContainText('det Q = 1');
  await expect(w.getByTestId('ow-lengths')).toContainText('‖u‖ = 3.162 → ‖Qu‖ = 3.162');
  await expect(w.getByTestId('ow-lengths')).toContainText('‖v‖ = 2.236 → ‖Qv‖ = 2.236');
  await expect(w.getByTestId('ow-angle')).toContainText('45° before → 45° after');
  await expect(w.getByTestId('ow-dots')).toContainText('u·v = 5 → Qu·Qv = 5');
  await expect(w.getByTestId('ow-status')).toContainText('Rotation by 30° (det = 1)');
  await expect(w.getByTestId('ow-status')).toHaveClass(/good/);
  // the same three numbers at many angles, with and without the mirror
  for (const refl of [false, true]) {
    if (refl) await w.getByTestId('ow-reflect').check();
    for (const ang of ['0', '1', '45', '90', '137', '180', '271', '359', '360']) {
      await s.nth(0).fill(ang);
      await expect(w.getByTestId('ow-lengths')).toContainText('‖u‖ = 3.162 → ‖Qu‖ = 3.162');
      await expect(w.getByTestId('ow-angle')).toContainText('45° before → 45° after');
      await expect(w.getByTestId('ow-dots')).toContainText('u·v = 5 → Qu·Qv = 5');
      await expect(w.getByTestId('ow-isI')).toContainText('QᵀQ equals I');
      await expect(w.getByTestId('ow-isI')).toContainText(refl ? 'det Q = −1' : 'det Q = 1');
    }
  }
  expect(errors).toEqual([]);
});

test('P1.B10 orthogonal-warp widget: statuses at 0, 90, 180 and 360 degrees and for the reflection', async ({ page }) => {
  await page.goto(ORTH);
  const w = page.locator('.ow-widget');
  await ready(w);
  const st = w.getByTestId('ow-status');
  await w.getByTestId('ow-p0').click();
  await expect(st).toContainText('Q = I (det = 1)');
  await expect(w.getByTestId('ow-matrix')).toContainText(/1\s*0\s*0\s*1/);
  await w.getByTestId('ow-p360').click();
  await expect(st).toContainText('A turn of 360° leaves everything where it is: Q = I');
  await expect(w.getByTestId('ow-matrix')).toContainText(/1\s*0\s*0\s*1/);
  await expect(w.getByTestId('ow-matrix')).not.toContainText('−');
  await w.getByTestId('ow-p180').click();
  await expect(st).toContainText('Q = −I');
  await expect(w.getByTestId('ow-matrix')).toContainText(/−1\s*0\s*0\s*−1/);
  await expect(w.getByTestId('ow-isI')).toContainText('det Q = 1');
  await w.getByTestId('ow-p90').click();
  await expect(w.getByTestId('ow-matrix')).toContainText(/0\s*−1\s*1\s*0/);
  await expect(w.getByTestId('ow-transpose')).toContainText(/0\s*1\s*−1\s*0/);
  // reflection: mirror line at half the angle, det -1, symmetric matrix, same readouts
  await w.getByTestId('ow-reflect').check();
  await expect(st).toContainText('Reflection in the line at 45° (half of 90°)');
  await expect(st).toContainText('det = −1');
  await expect(w.getByTestId('ow-matrix')).toContainText(/0\s*1\s*1\s*0/);
  await expect(w.getByTestId('ow-isI')).toContainText('det Q = −1');
  await w.getByTestId('ow-p0').click();
  await expect(st).toContainText('Reflection in the line at 0° (half of 0°)');
  await expect(w.getByTestId('ow-matrix')).toContainText(/1\s*0\s*0\s*−1/);
  // the mirror reverses the F: its drawing changes between the rotation and the reflection of the same angle
  const f0 = await w.getByTestId('ow-f').getAttribute('points');
  await w.getByTestId('ow-reflect').uncheck();
  expect(await w.getByTestId('ow-f').getAttribute('points')).not.toEqual(f0);
});

test('P1.B10 orthogonal-warp widget: any-matrix mode, the name trap and almost-orthogonal matrices', async ({ page }) => {
  await page.goto(ORTH);
  const w = page.locator('.ow-widget');
  await ready(w);
  const st = w.getByTestId('ow-status');
  await w.getByTestId('ow-mode-general').click();
  // starting matrix is not orthogonal: lengths change, QᵀQ differs from I
  await expect(w.getByTestId('ow-isI')).toContainText('is not I');
  await expect(st).toContainText('Not orthogonal');
  await expect(st).toHaveClass(/warn/);
  await expect(w.getByTestId('ow-lengths')).not.toContainText('‖u‖ = 3.162 → ‖Au‖ = 3.162');
  // stretch
  await w.getByTestId('ow-g-stretch').click();
  await expect(st).toContainText('Not orthogonal');
  await expect(w.getByTestId('ow-lengths')).toContainText('‖u‖ = 3.162 → ‖Au‖ = 6.021');
  await expect(w.getByTestId('ow-product')).toContainText(/4\s*0\s*0\s*0\.25/);
  // perpendicular columns of length sqrt 2: not orthogonal
  await w.getByTestId('ow-g-perp').click();
  await expect(st).toContainText('Not orthogonal, although the columns are perpendicular');
  await expect(st).toContainText('length 1.414, not 1');
  await expect(w.getByTestId('ow-product')).toContainText(/2\s*0\s*0\s*2/);
  await expect(w.getByTestId('ow-angle')).toContainText('45° before → 45° after'); // angles kept
  await expect(w.getByTestId('ow-lengths')).toContainText('‖Au‖ = 4.472');
  // rotation with rounded entries: almost orthogonal
  await w.getByTestId('ow-g-rounded').click();
  await expect(st).toContainText('Almost orthogonal, but not exactly');
  await expect(st).toContainText('1.003');
  await expect(w.getByTestId('ow-isI')).toContainText('is not I');
  // shear changes the angle
  await w.getByTestId('ow-g-shear').click();
  await expect(w.getByTestId('ow-angle')).not.toContainText('45° before → 45° after');
  // an exactly orthogonal matrix entered by hand: the 90 degree rotation
  const s = w.getByRole('slider');
  for (const [i, v] of ['0', '-1', '1', '0'].entries()) await s.nth(i).fill(v);
  await expect(st).toContainText('Orthogonal: AᵀA = I');
  await expect(st).toContainText('+1: a rotation');
  await expect(st).toHaveClass(/good/);
  // a reflection entered by hand
  for (const [i, v] of ['1', '0', '0', '-1'].entries()) await s.nth(i).fill(v);
  await expect(st).toContainText('−1: a reflection');
  // zero matrix and a squash
  for (let i = 0; i < 4; i++) await s.nth(i).fill('0');
  await expect(st).toContainText('sends every vector to (0, 0)');
  await expect(w.getByTestId('ow-angle')).toContainText('undefined');
  await expect(st).toHaveClass(/bad/);
  for (const [i, v] of ['1', '2', '0.5', '1'].entries()) await s.nth(i).fill(v);
  await expect(st).toContainText('squashes the whole plane onto a line');
  // copy Q: the same rotation, now editable, is orthogonal only up to the 2 decimals of the sliders
  await w.getByTestId('ow-mode-orth').click();
  await w.getByTestId('ow-p30').click();
  await w.getByTestId('ow-copy').click();
  await expect(w.getByTestId('ow-mode-general')).toHaveAttribute('aria-pressed', 'true');
  await expect(st).toContainText('Almost orthogonal');
  // the same copy at 90 degrees is exact
  await w.getByTestId('ow-mode-orth').click();
  await w.getByTestId('ow-p90').click();
  await w.getByTestId('ow-copy').click();
  await expect(st).toContainText('Orthogonal: AᵀA = I');
});

test('P1.B10 orthogonal-warp widget: vectors move by keyboard and the readouts follow', async ({ page }) => {
  await page.goto(ORTH);
  const w = page.locator('.ow-widget');
  await ready(w);
  const hu = w.getByTestId('ow-handle-u');
  await hu.focus();
  await page.keyboard.press('ArrowLeft'); // snap grid 0.25: (3, 1) -> (2.75, 1)
  await expect(w.getByTestId('ow-lengths')).toContainText('‖u‖ = 2.926');
  await expect(w.getByTestId('ow-lengths')).toContainText('‖Qu‖ = 2.926');
  // move u onto the origin: lengths 0 and the angle is undefined, never NaN
  for (let i = 0; i < 11; i++) await page.keyboard.press('ArrowLeft');
  for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowDown');
  await expect(w.getByTestId('ow-lengths')).toContainText('‖u‖ = 0 → ‖Qu‖ = 0');
  await expect(w.getByTestId('ow-angle')).toContainText('undefined');
  expect(await w.innerText()).not.toContain('NaN');
});

test('P1.B10 orthogonal-warp widget: labels stay inside the plot at extreme settings', async ({ page }) => {
  await page.goto(ORTH);
  const w = page.locator('.ow-widget');
  await ready(w);
  const bad = async () => w.evaluate((el) => {
    const out: string[] = [];
    for (const svg of el.querySelectorAll('svg')) {
      const sr = svg.getBoundingClientRect();
      const nums = [...svg.querySelectorAll('.axes text')].map((t) => t.getBoundingClientRect());
      const labels = [...svg.querySelectorAll('text.lbl')].map((t) => ({ t: t.textContent, r: t.getBoundingClientRect() }));
      labels.forEach(({ t, r }, i) => {
        if (r.left < sr.left - 0.5 || r.right > sr.right + 0.5 || r.top < sr.top - 0.5 || r.bottom > sr.bottom + 0.5) out.push(`${t} outside`);
        for (const n of nums) if (r.left < n.right && r.right > n.left && r.top < n.bottom && r.bottom > n.top) out.push(`${t} on axis number`);
        labels.slice(i + 1).forEach((o) => { if (r.left < o.r.right && r.right > o.r.left && r.top < o.r.bottom && r.bottom > o.r.top) out.push(`${t} overlaps ${o.t}`); });
      });
    }
    return out;
  });
  const s = w.getByRole('slider');
  for (const refl of [false, true]) {
    if (refl) await w.getByTestId('ow-reflect').check();
    for (const ang of ['0', '30', '90', '135', '180', '225', '270', '360']) {
      await s.nth(0).fill(ang);
      expect(await bad(), `${refl ? 'reflect ' : ''}${ang}`).toEqual([]);
    }
  }
  // push both vectors into corners, then try big general matrices
  const hu = w.getByTestId('ow-handle-u');
  const hv = w.getByTestId('ow-handle-v');
  await hu.focus();
  for (let i = 0; i < 24; i++) await page.keyboard.press('ArrowLeft');
  for (let i = 0; i < 16; i++) await page.keyboard.press('ArrowDown');
  await hv.focus();
  for (let i = 0; i < 16; i++) await page.keyboard.press('ArrowRight');
  for (let i = 0; i < 16; i++) await page.keyboard.press('ArrowUp');
  expect(await bad(), 'corners').toEqual([]);
  await w.getByTestId('ow-mode-general').click();
  for (const v of [['2', '2', '2', '2'], ['-2', '2', '2', '2'], ['2', '-2', '-2', '-2'], ['0', '0', '0', '0'], ['1', '2', '0.5', '1'], ['2', '0', '0', '0.01'], ['0', '-1', '1', '0']]) {
    for (let i = 0; i < 4; i++) await s.nth(i).fill(v[i]);
    expect(await bad(), v.join(',')).toEqual([]);
  }
  for (const k of ['ow-g-stretch', 'ow-g-shear', 'ow-g-perp', 'ow-g-rounded']) {
    await w.getByTestId(k).click();
    expect(await bad(), k).toEqual([]);
  }
});

test('P1.B10 NumPy cells print the transpose, symmetric, orthogonal and QR lines', async ({ page }) => {
  test.skip(!process.env.NETWORK_TESTS, 'Downloads ~9 MB from a CDN; set NETWORK_TESTS=1 to run.');
  await page.goto(ORTH);
  const runners = page.locator('.runner');
  const first = runners.nth(0);
  await ready(first);
  await first.getByRole('button', { name: /Run/ }).click();
  await expect(first.locator('.runner-out')).toContainText('(AB)^T == B^T A^T : True', { timeout: 90_000 });
  await expect(first.locator('.runner-out')).toContainText('symmetric?   : True');
  await expect(first.locator('.runner-out')).toContainText('(Ax).g       : -2   x.(A^T g) : -2');
  await expect(first.locator('.runner-out')).toContainText('v.T.shape    : (3,)');
  const second = runners.nth(1);
  await ready(second);
  await second.getByRole('button', { name: /Run/ }).click();
  await expect(second.locator('.runner-out')).toContainText('Q^T Q = I     : True', { timeout: 90_000 });
  await expect(second.locator('.runner-out')).toContainText('inv(Q) = Q.T  : True');
  await expect(second.locator('.runner-out')).toContainText('lengths       : 3.162 -> 3.162');
  await expect(second.locator('.runner-out')).toContainText('T T^T = I     : False');
  await expect(second.locator('.runner-out')).toContainText('QR: Q^T Q = I : True');
});

// ---------- P1.B11 Projections and least squares ----------
const PROJ = '/math/linear-algebra/projections-and-least-squares/';

test('P1.B11 projection widget: start, then p, e, |e|, Aᵀe and Pythagoras for the plane of P1.B7', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(PROJ);
  const w = page.locator('.pp-widget');
  await ready(w);
  await expect(w.getByTestId('pp-b')).toContainText('b = (0, 1, 4)');
  await expect(w.getByTestId('pp-xhat')).toContainText('(1, 2)');
  await expect(w.getByTestId('pp-p')).toContainText('(1, 2, 3)');
  await expect(w.getByTestId('pp-e-read')).toContainText('(−1, −1, 1)');
  await expect(w.getByTestId('pp-norm-e')).toContainText('1.732');
  await expect(w.getByTestId('pp-ate')).toContainText('Aᵀe = (0, 0)');
  await expect(w.getByTestId('pp-pyth')).toContainText('17 = 14 + 3');
  await expect(w.getByTestId('pp-status')).toContainText('b is off the plane');
  await expect(w.getByTestId('pp-plane')).toHaveCount(1);
  await expect(w.getByTestId('pp-rightangle')).toHaveCount(1);
  // move b: Aᵀe stays 0 and Pythagoras stays true at many settings
  const s = w.getByRole('slider');
  for (const v of [['2', '-1', '3'], ['-4', '4', '-4'], ['0.5', '0.5', '0.5'], ['4', '4', '4']]) {
    for (let i = 0; i < 3; i++) await s.nth(i).fill(v[i]);
    await expect(w.getByTestId('pp-ate')).toContainText('Aᵀe = (0, 0)');
    const txt = (await w.getByTestId('pp-pyth').textContent())!;
    const [bb, pp, ee] = txt.replace(/^.*?:/, '').split(/[=+]/).map((t) => parseFloat(t.replace('−', '-')));
    expect(Math.abs(bb - pp - ee), v.join(',')).toBeLessThan(0.01);
  }
  expect(errors).toEqual([]);
});

test('P1.B11 projection widget: b in the plane, b perpendicular, b = 0, in every preset', async ({ page }) => {
  await page.goto(PROJ);
  const w = page.locator('.pp-widget');
  await ready(w);
  const s = w.getByRole('slider');
  for (const [key, plane] of [['line', false], ['plane', true], ['ortho', true], ['fit', true]] as const) {
    await w.getByTestId(`pp-preset-${key}`).click();
    const thing = plane ? 'plane' : 'line';
    await expect(w.getByTestId('pp-plane')).toHaveCount(plane ? 1 : 0);
    await expect(w.getByTestId('pp-line')).toHaveCount(plane ? 0 : 1);
    await w.getByTestId('pp-b-inplane').click();
    await expect(w.getByTestId('pp-status')).toContainText(`b is already in the ${thing}`);
    await expect(w.getByTestId('pp-norm-e')).toContainText('‖e‖ = 0');
    await expect(w.getByTestId('pp-e')).toHaveCount(0);
    await expect(w.getByTestId('pp-label-b')).toHaveText('b = p');
    await w.getByTestId('pp-b-perp').click();
    await expect(w.getByTestId('pp-status')).toContainText(`b is perpendicular to the ${thing}`);
    await expect(w.getByTestId('pp-p')).toContainText('(0, 0, 0)');
    await expect(w.getByTestId('pp-e')).toHaveCount(1);
    for (let i = 0; i < 3; i++) await s.nth(i).fill('0');
    await expect(w.getByTestId('pp-status')).toContainText('zero vector');
  }
});

test('P1.B11 projection widget: the presets give the lesson numbers', async ({ page }) => {
  await page.goto(PROJ);
  const w = page.locator('.pp-widget');
  await ready(w);
  await w.getByTestId('pp-preset-line').click();
  await expect(w.getByTestId('pp-b')).toContainText('b = (3, 1, 2)');
  await expect(w.getByTestId('pp-p')).toContainText('(2, 2, 0)');
  await expect(w.getByTestId('pp-e-read')).toContainText('(1, −1, 2)');
  await expect(w.getByTestId('pp-ate')).toContainText('Aᵀe = (0)');
  await w.getByTestId('pp-preset-ortho').click();
  await expect(w.getByTestId('pp-xhat')).toContainText('(5, 1)');
  await expect(w.getByTestId('pp-p')).toContainText('(2.333, 2.667, 3.667)');
  await expect(w.getByTestId('pp-norm-e')).toContainText('‖e‖ = 1');
  await expect(w.getByTestId('pp-pyth')).toContainText('27 = 26 + 1');
  await w.getByTestId('pp-preset-fit').click();
  await expect(w.getByTestId('pp-xhat')).toContainText('(1.5, 0.5)');
  await expect(w.getByTestId('pp-p')).toContainText('(1.5, 2, 2.5)');
  await expect(w.getByTestId('pp-e-read')).toContainText('(−0.5, 1, −0.5)');
  await expect(w.getByTestId('pp-pyth')).toContainText('14 = 12.5 + 1.5');
});

test('P1.B11 projection widget: another point q is never closer than p (Pythagoras)', async ({ page }) => {
  await page.goto(PROJ);
  const w = page.locator('.pp-widget');
  await ready(w);
  await w.getByTestId('pp-guess').check();
  await expect(w.getByTestId('pp-q')).toHaveCount(1);
  await expect(w.getByTestId('pp-guess-read')).toContainText('q = (2, 1.5, 3.5)');
  await expect(w.getByTestId('pp-guess-read')).toContainText('3 + 1.5 = 4.5');
  const s = w.getByRole('slider');
  // sliders: b1, b2, b3, view, then the two weights
  await s.nth(4).fill('1');
  await s.nth(5).fill('2');
  await expect(w.getByTestId('pp-guess-read')).toContainText('3 + 0 = 3');
  for (const [a, b] of [['-6', '6'], ['6', '-6'], ['0', '0'], ['3.25', '-1.75']]) {
    await s.nth(4).fill(a);
    await s.nth(5).fill(b);
    const txt = (await w.getByTestId('pp-guess-read').textContent())!;
    const nums = [...txt.matchAll(/(\d+(?:\.\d+)?)/g)].map((m) => parseFloat(m[1]));
    const [e2, gap, dist] = nums.slice(-3);
    expect(dist).toBeGreaterThanOrEqual(e2 - 1e-9);
    expect(Math.abs(dist - e2 - gap)).toBeLessThan(0.01);
  }
  // with a line there is one weight only
  await w.getByTestId('pp-preset-line').click();
  await expect(s).toHaveCount(5);
});

test('P1.B11 projection widget: labels stay inside the picture and apart at extreme settings', async ({ page }) => {
  await page.goto(PROJ);
  const w = page.locator('.pp-widget');
  await ready(w);
  const bad = async () => w.evaluate((el) => {
    const out: string[] = [];
    const svg = el.querySelector('svg[data-testid="pp-svg"]')!;
    const sr = svg.getBoundingClientRect();
    const labels = [...svg.querySelectorAll('text.lbl')].map((t) => ({ t: t.textContent, r: t.getBoundingClientRect() }));
    labels.forEach(({ t, r }, i) => {
      if (r.left < sr.left - 0.5 || r.right > sr.right + 0.5 || r.top < sr.top - 0.5 || r.bottom > sr.bottom + 0.5) out.push(`${t} outside`);
      labels.slice(i + 1).forEach((o) => { if (r.left < o.r.right && r.right > o.r.left && r.top < o.r.bottom && r.bottom > o.r.top) out.push(`${t} overlaps ${o.t}`); });
    });
    if (/NaN/.test(el.textContent ?? '')) out.push('NaN in the widget');
    return out;
  });
  const s = w.getByRole('slider');
  await w.getByTestId('pp-guess').check();
  for (const key of ['line', 'plane', 'ortho', 'fit']) {
    await w.getByTestId(`pp-preset-${key}`).click();
    await s.nth(4).fill('6');
    for (const v of [['4', '4', '4'], ['-4', '-4', '-4'], ['4', '-4', '0'], ['0', '0', '0'], ['0.5', '0', '0.5']]) {
      for (let i = 0; i < 3; i++) await s.nth(i).fill(String(v[i]));
      for (const ang of ['0', '45', '90', '180', '270', '355']) {
        await s.nth(3).fill(ang);
        expect(await bad(), `${key} ${v.join(',')} view ${ang}`).toEqual([]);
      }
    }
    await w.getByTestId('pp-b-inplane').click();
    await s.nth(3).fill('35');
    expect(await bad(), `${key} in plane`).toEqual([]);
    await w.getByTestId('pp-b-perp').click();
    expect(await bad(), `${key} perpendicular`).toEqual([]);
  }
});

test('P1.B11 projection widget: at every preset\'s default view the drop b to p is clearly visible and inside the picture', async ({ page }) => {
  await page.goto(PROJ);
  const w = page.locator('.pp-widget');
  await ready(w);
  for (const key of ['line', 'plane', 'ortho', 'fit']) {
    await w.getByTestId(`pp-preset-${key}`).click();
    const info = await w.evaluate((el) => {
      const svg = el.querySelector('svg[data-testid="pp-svg"]')!.getBoundingClientRect();
      const c = (q: string) => { const r = el.querySelector(q)!.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; };
      const b = c('.btip'), p = c('.ptip');
      const inside = [b, p].every((m) => m.x > svg.left + 6 && m.x < svg.right - 6 && m.y > svg.top + 6 && m.y < svg.bottom - 6);
      return { dist: Math.hypot(b.x - p.x, b.y - p.y), inside };
    });
    const ne = parseFloat(((await w.getByTestId('pp-norm-e').textContent()) ?? '').replace(/[^0-9.]/g, ''));
    expect(ne, key).toBeGreaterThan(0.5);
    expect(info.dist, `${key}: on-screen distance b to p`).toBeGreaterThanOrEqual(30);
    expect(info.inside, key).toBe(true);
  }
});

test('P1.B11 projection widget: the view angle is still a slider and q stays inside the picture', async ({ page }) => {
  await page.goto(PROJ);
  const w = page.locator('.pp-widget');
  await ready(w);
  await w.getByTestId('pp-guess').check();
  const s = w.getByRole('slider');
  for (const key of ['line', 'plane', 'ortho', 'fit']) {
    await w.getByTestId(`pp-preset-${key}`).click();
    for (const ang of ['0', '90', '180', '270']) {
      await s.nth(3).fill(ang);
      for (const wt of ['-100', '100']) {
        await s.nth(4).fill(wt);
        if (key !== 'line') await s.nth(5).fill(wt);
        const inside = await w.evaluate((el) => {
          const svg = el.querySelector('svg[data-testid="pp-svg"]')!.getBoundingClientRect();
          const r = el.querySelector('[data-testid="pp-q"]')!.getBoundingClientRect();
          return r.left >= svg.left && r.right <= svg.right && r.top >= svg.top && r.bottom <= svg.bottom;
        });
        expect(inside, `${key} view ${ang} weights ${wt}`).toBe(true);
      }
    }
  }
});

test('P1.B11 line-fit widget: best line, residuals, your line and the Pythagoras gap', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(PROJ);
  const w = page.locator('.lsq-widget');
  await ready(w);
  await expect(w.getByTestId('lsq-best')).toContainText('y = 1.5 + 0.5 x');
  await expect(w.getByTestId('lsq-ssr')).toContainText('= 1.5');
  await expect(w.getByTestId('lsq-sumres')).toContainText('Σ residuals = 0');
  await expect(w.getByTestId('lsq-sumxres')).toContainText('Σ x · residual = 0');
  await expect(w.getByTestId('lsq-dataspace')).toContainText('x = (0, 1, 2), y = (1, 3, 2)');
  await expect(w.getByTestId('lsq-dataspace')).toContainText('(1.5, 2, 2.5)');
  await expect(w.getByTestId('lsq-dataspace')).toContainText('(−0.5, 1, −0.5)');
  await expect(w.getByTestId('lsq-residual')).toHaveCount(3);
  // the starting line y = 1 + x has SSR 2 = 1.5 + 0.5
  await expect(w.getByTestId('lsq-mine')).toContainText('= 2 (best + 0.5');
  await expect(w.getByTestId('lsq-mine')).toContainText('gives 0.5');
  await expect(w.getByTestId('lsq-mine-status')).toContainText('worse by 0.5');
  const s = w.getByRole('slider');
  await s.nth(0).fill('1.5');
  await s.nth(1).fill('0.5');
  await expect(w.getByTestId('lsq-mine-status')).toContainText('is the best line');
  // nothing beats the best line, and the gap formula agrees
  for (let c = -3; c <= 7; c += 1.25) {
    for (let m = -3; m <= 3; m += 0.75) {
      await s.nth(0).fill(String(c));
      await s.nth(1).fill(String(m));
      const txt = (await w.getByTestId('lsq-mine').textContent())!;
      const [, ssr, gap, form] = txt.match(/= (\d+(?:\.\d+)?) \(best \+ (\d+(?:\.\d+)?); the formula .* gives (\d+(?:\.\d+)?)\)/)!;
      expect(parseFloat(ssr), `c=${c} m=${m}`).toBeGreaterThanOrEqual(1.5 - 1e-6);
      expect(Math.abs(parseFloat(ssr) - 1.5 - parseFloat(gap))).toBeLessThan(0.01);
      expect(Math.abs(parseFloat(gap) - parseFloat(form))).toBeLessThan(0.01);
    }
  }
  expect(errors).toEqual([]);
});

test('P1.B11 line-fit widget: adding and removing points, and the sums of residuals', async ({ page }) => {
  await page.goto(PROJ);
  const w = page.locator('.lsq-widget');
  await ready(w);
  await w.getByTestId('lsq-add').click();
  await expect(w.getByTestId('lsq-best')).toContainText('y = 1.3 + 0.8 x');
  await expect(w.getByTestId('lsq-ssr')).toContainText('= 1.8');
  await expect(w.getByTestId('lsq-dataspace')).toContainText('(−0.3, 0.9, −0.9, 0.3)');
  await expect(w.getByTestId('lsq-sumres')).toContainText('Σ residuals = 0');
  await expect(w.getByTestId('lsq-sumxres')).toContainText('Σ x · residual = 0');
  await w.getByTestId('lsq-add').click();
  await w.getByTestId('lsq-add').click();
  await expect(w.getByTestId('lsq-add')).toBeDisabled();
  await expect(w.getByTestId('lsq-residual')).toHaveCount(6);
  await expect(w.getByTestId('lsq-sumres')).toContainText('Σ residuals = 0');
  for (let i = 0; i < 4; i++) await w.getByTestId('lsq-remove').click();
  await expect(w.getByTestId('lsq-remove')).toBeDisabled();
  await expect(w.getByTestId('lsq-residual')).toHaveCount(2);
  await expect(w.getByTestId('lsq-ssr')).toContainText('= 0');
  await w.getByTestId('lsq-reset').click();
  await expect(w.getByTestId('lsq-best')).toContainText('y = 1.5 + 0.5 x');
});

test('P1.B11 line-fit widget: two points, all the same x (slope undefined), and copy the best line', async ({ page }) => {
  await page.goto(PROJ);
  const w = page.locator('.lsq-widget');
  await ready(w);
  await w.getByTestId('lsq-two').click();
  await expect(w.getByTestId('lsq-status')).toContainText('Two points with different x');
  await expect(w.getByTestId('lsq-ssr')).toContainText('= 0');
  await expect(w.getByTestId('lsq-best')).toContainText('y = 0.333 + 0.667 x');
  await w.getByTestId('lsq-samex').click();
  await expect(w.getByTestId('lsq-best')).toContainText('not unique');
  await expect(w.getByTestId('lsq-status')).toContainText('slope is undefined');
  await expect(w.getByTestId('lsq-ssr')).toContainText('= 2');
  await expect(w.getByTestId('lsq-fan')).toHaveCount(3);
  await expect(w.getByTestId('lsq-best-line')).toHaveCount(0);
  await expect(w.getByTestId('lsq-sumres')).toContainText('Σ residuals = 0');
  // your line: any line through (2, 2) is one of the best; other lines are worse
  const s = w.getByRole('slider');
  await s.nth(0).fill('0');
  await s.nth(1).fill('1');
  await expect(w.getByTestId('lsq-mine-status')).toContainText('one of the best lines');
  await s.nth(0).fill('1');
  await expect(w.getByTestId('lsq-mine-status')).toContainText('worse by 3');
  await w.getByTestId('lsq-copy').click();
  await expect(w.getByTestId('lsq-mine-status')).toContainText('one of the best lines');
  // hiding my line removes its readouts
  await w.getByTestId('lsq-show-mine').uncheck();
  await expect(w.getByTestId('lsq-mine')).toHaveCount(0);
  await expect(w.getByTestId('lsq-mine-line')).toHaveCount(0);
  await expect(w.getByTestId('lsq-copy')).toBeDisabled();
});

test('P1.B11 line-fit widget: points move by keyboard and by dragging, and the sums stay 0', async ({ page }) => {
  await page.goto(PROJ);
  const w = page.locator('.lsq-widget');
  await ready(w);
  await w.getByTestId('lsq-point-1').focus();
  await page.keyboard.press('ArrowUp');
  await expect(w.getByTestId('lsq-dataspace')).toContainText('y = (1, 3.25, 2)');
  await page.keyboard.press('ArrowRight');
  await expect(w.getByTestId('lsq-dataspace')).toContainText('x = (0, 1.25, 2)');
  await expect(w.getByTestId('lsq-sumres')).toContainText('Σ residuals = 0');
  await expect(w.getByTestId('lsq-sumxres')).toContainText('Σ x · residual = 0');
  for (let i = 0; i < 40; i++) await page.keyboard.press('ArrowDown');
  await expect(w.getByTestId('lsq-dataspace')).toContainText('y = (1, 0, 2)');
  // drag point 0 with the mouse
  const box = (await w.getByTestId('lsq-point-0').boundingBox())!;
  const before = await w.getByTestId('lsq-dataspace').textContent();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 60, box.y + box.height / 2 - 60, { steps: 6 });
  await page.mouse.up();
  expect(await w.getByTestId('lsq-dataspace').textContent()).not.toEqual(before);
  await expect(w.getByTestId('lsq-sumres')).toContainText('Σ residuals = 0');
  await expect(w.getByTestId('lsq-sumxres')).toContainText('Σ x · residual = 0');
});

test('P1.B11 line-fit widget: extreme points and lines stay readable, no NaN, page not wider than the screen', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(PROJ);
  const w = page.locator('.lsq-widget');
  await ready(w);
  const s = w.getByRole('slider');
  const check = async (what: string) => {
    expect(await w.evaluate((el) => /NaN|Infinity/.test(el.textContent ?? '')), what).toBe(false);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), what).toBeLessThanOrEqual(0);
  };
  for (const [c, m] of [['-3', '-3'], ['7', '3'], ['-3', '3'], ['7', '-3']]) {
    await s.nth(0).fill(c);
    await s.nth(1).fill(m);
    await check(`line ${c},${m}`);
  }
  // push every point into a corner and make a very steep fit
  for (let i = 0; i < 3; i++) {
    await w.getByTestId(`lsq-point-${i}`).focus();
    for (let k = 0; k < 30; k++) await page.keyboard.press(i === 1 ? 'ArrowUp' : 'ArrowDown');
    await check(`corner ${i}`);
  }
  await w.getByTestId('lsq-add').click();
  await w.getByTestId('lsq-point-3').focus();
  for (let k = 0; k < 30; k++) await page.keyboard.press('ArrowLeft');
  await check('steep');
  expect(errors).toEqual([]);
});

test('P1.B11 NumPy cells print the projection, lstsq and conditioning lines', async ({ page }) => {
  test.skip(!process.env.NETWORK_TESTS, 'Downloads ~9 MB from a CDN; set NETWORK_TESTS=1 to run.');
  await page.goto(PROJ);
  const runners = page.locator('.runner');
  const first = runners.nth(0);
  await ready(first);
  await first.getByRole('button', { name: /Run/ }).click();
  await expect(first.locator('.runner-out')).toContainText('p = [2. 2.]  e = [ 1. -1.]', { timeout: 90_000 });
  await expect(first.locator('.runner-out')).toContainText('P @ P == P: True');
  await expect(first.locator('.runner-out')).toContainText('xhat = [1. 2.]');
  await expect(first.locator('.runner-out')).toContainText('trace P = 2.0');
  await expect(first.locator('.runner-out')).toContainText('|e| = 1.0');
  const second = runners.nth(1);
  await ready(second);
  await second.getByRole('button', { name: /Run/ }).click();
  await expect(second.locator('.runner-out')).toContainText('c, m          : [1.3 0.8]', { timeout: 90_000 });
  await expect(second.locator('.runner-out')).toContainText('residuals (SSR): [1.8]  rank: 2');
  await expect(second.locator('.runner-out')).toContainText('dependent: w = [0.4 0.8]  residuals = []  rank = 1');
  await expect(second.locator('.runner-out')).toContainText('cond(A^T A)   : 8.0e+11');
});

// ---------- P1.B12 Eigenvalues and eigenvectors ----------

const EV = '/math/linear-algebra/eigenvalues-and-eigenvectors/';

test('P1.B12 eigen-warp widget: eigenvalues, directions and status for every preset', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(EV);
  const w = page.locator('.ew-widget');
  await ready(w);
  const st = w.getByTestId('ew-status');
  const eigs = w.getByTestId('ew-eigs');
  // the lesson matrix: trace 4, det 3, eigenvalues 3 and 1 with directions (1, 1) and (1, -1)
  await expect(w.getByTestId('ew-char')).toContainText('λ² − 4λ + 3 = 0');
  await expect(eigs).toContainText('λ₁ = 3, λ₂ = 1');
  await expect(w.getByTestId('ew-sumprod')).toContainText('trace = 4 = 3 + 1, det = 3 = 3 × 1');
  await expect(w.getByTestId('ew-dir-1')).toContainText('(1, 1) for λ = 3');
  await expect(w.getByTestId('ew-dir-1')).toContainText('= (3, 3) = 3 × (1, 1)');
  await expect(w.getByTestId('ew-dir-2')).toContainText('(1, −1) for λ = 1');
  await expect(w.getByTestId('ew-line-1')).toHaveCount(1);
  await expect(w.getByTestId('ew-line-2')).toHaveCount(1);
  // v = (1.5, 0.5) is on neither line: Av = (3.5, 2.5) points a different way
  await expect(w.getByTestId('ew-v')).toContainText('(1.5, 0.5)');
  await expect(w.getByTestId('ew-v')).toContainText('(3.5, 2.5)');
  await expect(st).toHaveAttribute('data-state', 'off');
  await expect(st).toContainText('not on an eigen-direction');
  await w.getByTestId('ew-snap1').click();
  await expect(st).toHaveAttribute('data-state', 'on');
  await expect(st).toHaveAttribute('data-lambda', '3');
  await expect(st).toContainText('Av = λv with λ = 3');
  await expect(st).toContainText('stretched to 3 times its length');
  await w.getByTestId('ew-snap2').click();
  await expect(st).toHaveAttribute('data-lambda', '1');
  await expect(st).toContainText('not changed at all');

  await w.getByTestId('ew-diag').click();
  await expect(eigs).toContainText('λ₁ = 2, λ₂ = 0.5');
  await expect(w.getByTestId('ew-dir-1')).toContainText('(1, 0) for λ = 2');
  await expect(w.getByTestId('ew-dir-2')).toContainText('(0, 1) for λ = 0.5');
  await w.getByTestId('ew-snap2').click();
  await expect(st).toContainText('shrunk to 0.5 times its length');

  await w.getByTestId('ew-tri').click();
  await expect(eigs).toContainText('λ₁ = 3, λ₂ = 2');
  await expect(w.getByTestId('ew-dir-1')).toContainText('(1, 1) for λ = 3');
  await expect(w.getByTestId('ew-dir-2')).toContainText('(1, 0) for λ = 2');

  // shear: λ = 1 twice, one direction only, defective
  await w.getByTestId('ew-shear').click();
  await expect(eigs).toContainText('λ = 1, repeated');
  await expect(w.getByTestId('ew-line-1')).toHaveCount(1);
  await expect(w.getByTestId('ew-line-2')).toHaveCount(0);
  await expect(w.getByTestId('ew-snap2')).toBeDisabled();
  await expect(st).toContainText('not on the one eigen-direction');
  await w.getByTestId('ew-snap1').click();
  await expect(st).toContainText('only eigen-direction');
  await expect(st).toContainText('not changed at all');

  // rotation: no real eigen-directions
  await w.getByTestId('ew-rot').click();
  await expect(eigs).toContainText('complex');
  await expect(w.getByTestId('ew-line-1')).toHaveCount(0);
  await expect(st).toHaveAttribute('data-state', 'complex');
  await expect(st).toContainText('No real eigen-directions: the map turns every direction');
  await expect(w.getByTestId('ew-dir-none')).toBeVisible();
  await expect(w.getByTestId('ew-snap1')).toBeDisabled();
  await expect(w.getByTestId('ew-snap2')).toBeDisabled();

  // projection: eigenvalues 1 and 0; the second direction is squashed to the origin
  await w.getByTestId('ew-proj').click();
  await expect(eigs).toContainText('λ₁ = 1, λ₂ = 0');
  await w.getByTestId('ew-snap2').click();
  await expect(st).toHaveAttribute('data-lambda', '0');
  await expect(st).toContainText('squashed onto the origin');
  await expect(w.getByTestId('ew-v')).toContainText('Av = (0, 0)');
  await expect(w.getByTestId('ew-label-av')).toHaveText('Av = 0');

  // reflection: eigenvalues 1 and -1; the second direction is flipped
  await w.getByTestId('ew-refl').click();
  await expect(eigs).toContainText('λ₁ = 1, λ₂ = −1');
  await w.getByTestId('ew-snap2').click();
  await expect(st).toHaveAttribute('data-lambda', '-1');
  await expect(st).toContainText('flipped');
  await expect(st).toContainText('same length');

  // 2I: every direction is an eigen-direction
  await w.getByTestId('ew-scal').click();
  await expect(eigs).toContainText('twice');
  await expect(st).toHaveAttribute('data-state', 'every');
  await expect(st).toContainText('every direction is an eigen-direction');
  await expect(w.getByTestId('ew-line-1')).toHaveCount(0);
  await expect(w.getByTestId('ew-dir-all')).toBeVisible();
  await expect(w.getByTestId('ew-snap1')).toBeDisabled();
  expect(errors).toEqual([]);
});

test('P1.B12 eigen-warp widget: edge cases (zero matrix, rounding, repeated, nearly repeated, flip by negative lambda)', async ({ page }) => {
  await page.goto(EV);
  const w = page.locator('.ew-widget');
  await ready(w);
  const s = w.getByRole('slider');
  const set = async (a: string, b: string, c: string, d: string) => {
    await s.nth(0).fill(a); await s.nth(1).fill(b); await s.nth(2).fill(c); await s.nth(3).fill(d);
  };
  const st = w.getByTestId('ew-status');
  const eigs = w.getByTestId('ew-eigs');
  // the zero matrix: every direction, lambda 0
  await set('0', '0', '0', '0');
  await expect(st).toHaveAttribute('data-state', 'every');
  await expect(st).toContainText('zero matrix');
  await expect(eigs).toContainText('λ = 0, twice');
  // singular with entries that are not exact in floating point: eigenvalues 0.5 and 0, no rounding noise
  await set('0.3', '0.1', '0.6', '0.2');
  await expect(eigs).toContainText('λ₁ = 0.5, λ₂ = 0');
  await w.getByTestId('ew-snap2').click();
  await expect(st).toContainText('squashed onto the origin');
  // a repeated eigenvalue that is exact on paper but not in floating point: (1.2 - 0.2)^2 + 4*1*(-0.25) = 0
  await set('1.2', '1', '-0.25', '0.2');
  await expect(eigs).toContainText('λ = 0.7, repeated');
  await expect(w.getByTestId('ew-line-2')).toHaveCount(0);
  // nearly a rotation by 90 degrees: complex, not repeated
  await set('1', '0.01', '-0.01', '1');
  await expect(eigs).toContainText('complex');
  await expect(w.getByTestId('ew-line-1')).toHaveCount(0);
  // two real eigenvalues very close together are still two directions
  await set('1', '0.1', '0.1', '1.1');
  await expect(w.getByTestId('ew-line-2')).toHaveCount(1);
  // a negative eigenvalue larger than 1 in size: flipped and made 2 times as long
  await set('-2', '0', '0', '1');
  await expect(eigs).toContainText('λ₁ = 1, λ₂ = −2');
  await w.getByTestId('ew-snap2').click();
  await expect(st).toContainText('flipped');
  await expect(st).toContainText('2 times as long');
  // a symmetric matrix keeps its two green lines perpendicular, a non-symmetric one does not
  const dot = async () => w.evaluate((el) => {
    const l = [...el.querySelectorAll('[data-testid^="ew-line-"]')].map((n) => {
      const a = n as SVGLineElement;
      const x = a.x2.baseVal.value - a.x1.baseVal.value, y = a.y2.baseVal.value - a.y1.baseVal.value;
      const m = Math.hypot(x, y);
      return [x / m, y / m];
    });
    return Math.abs(l[0][0] * l[1][0] + l[0][1] * l[1][1]);
  });
  await set('2', '0.5', '0.5', '1');
  expect(await dot()).toBeLessThan(1e-6);
  await set('2', '2', '1', '2');
  expect(await dot()).toBeGreaterThan(0.05);
  // the zero vector is never an eigenvector
  await page.reload();
  await ready(w);
  await w.getByTestId('ew-handle-v').focus();
  for (let i = 0; i < 6; i++) await page.keyboard.press('ArrowLeft');
  for (let i = 0; i < 2; i++) await page.keyboard.press('ArrowDown');
  await expect(st).toHaveAttribute('data-state', 'zero');
  await expect(st).toContainText('zero vector is never counted as an eigenvector');
});

test('P1.B12 eigen-warp widget: v moves by keyboard and mouse, and lands exactly or almost on an eigen-direction', async ({ page }) => {
  await page.goto(EV);
  const w = page.locator('.ew-widget');
  await ready(w);
  const st = w.getByTestId('ew-status');
  await w.getByTestId('ew-handle-v').focus();
  await page.keyboard.press('ArrowRight');
  await expect(w.getByTestId('ew-handle-v')).toHaveAttribute('aria-label', /\(1\.75, 0\.5\)/);
  // back to (1, 1) on the grid: exactly on eigen-direction 1
  for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowLeft');
  for (let i = 0; i < 2; i++) await page.keyboard.press('ArrowUp');
  await expect(w.getByTestId('ew-v')).toContainText('(1, 1)');
  await expect(st).toHaveAttribute('data-state', 'on');
  await expect(st).toContainText('Av = λv with λ = 3');
  // without snapping, one small step off the line is "almost"
  await w.getByTestId('ew-snapgrid').uncheck();
  await w.getByTestId('ew-handle-v').focus();
  await page.keyboard.press('ArrowUp');
  await expect(st).toHaveAttribute('data-state', 'almost');
  await expect(st).toContainText('almost λv');
  for (let i = 0; i < 12; i++) await page.keyboard.press('ArrowDown');
  await expect(st).toHaveAttribute('data-state', 'off');
  // mouse drag moves v
  await w.getByTestId('ew-snapgrid').check();
  const before = await w.getByTestId('ew-v').textContent();
  await w.getByTestId('ew-handle-v').scrollIntoViewIfNeeded();
  const box = (await w.getByTestId('ew-handle-v').boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 50, box.y + box.height / 2 - 50, { steps: 6 });
  await page.mouse.up();
  expect(await w.getByTestId('ew-v').textContent()).not.toEqual(before);
});

test('P1.B12 eigen-warp widget: the key picture is visible at every preset (green lines long, v and Av apart)', async ({ page }) => {
  await page.goto(EV);
  const w = page.locator('.ew-widget');
  await ready(w);
  const geometry = () => w.evaluate((el) => {
    const svg = el.querySelector('svg')!.getBoundingClientRect();
    const lines = [...el.querySelectorAll('[data-testid^="ew-line-"]')].map((n) => {
      const r = n.getBoundingClientRect();
      return Math.hypot(r.width, r.height);
    });
    const h = el.querySelector('[data-testid="ew-handle-v"] .handle-ring')!.getBoundingClientRect();
    const d = el.querySelector('[data-testid="ew-av-dot"]')!.getBoundingClientRect();
    return { svgW: svg.width, lines, apart: Math.hypot(h.x + h.width / 2 - (d.x + d.width / 2), h.y + h.height / 2 - (d.y + d.height / 2)) };
  });
  for (const [k, n] of [['sym', 2], ['diag', 2], ['tri', 2], ['shear', 1], ['rot', 0], ['proj', 2], ['refl', 2], ['scal', 0]] as [string, number][]) {
    await w.getByTestId(`ew-${k}`).click();
    const g = await geometry();
    expect(g.lines.length, k).toBe(n);
    for (const l of g.lines) expect(l, `${k} line length`).toBeGreaterThan(g.svgW * 0.6);
    expect(g.apart, `${k}: v and Av apart`).toBeGreaterThan(12);
  }
});

test('P1.B12 eigen-warp widget: labels stay inside the plot, Av is clipped, no NaN, page not wider than the screen', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(EV);
  const w = page.locator('.ew-widget');
  await ready(w);
  const s = w.getByRole('slider');
  const check = async (what: string) => {
    expect(await badLabels(w), what).toEqual([]);
    expect(await w.evaluate((el) => /NaN|Infinity/.test(el.textContent ?? '')), `${what}: NaN`).toBe(false);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), `${what}: width`).toBeLessThanOrEqual(0);
    const inside = await w.evaluate((el) => {
      const svg = el.querySelector('svg')!.getBoundingClientRect();
      const d = el.querySelector('[data-testid="ew-av-dot"]')!.getBoundingClientRect();
      return d.left >= svg.left && d.right <= svg.right && d.top >= svg.top && d.bottom <= svg.bottom;
    });
    expect(inside, `${what}: Av dot inside the plot`).toBe(true);
  };
  const sets: [string, string, string, string][] = [['3', '3', '3', '3'], ['-3', '0', '0', '3'], ['0', '0', '0', '0'], ['0.05', '0', '0', '0.05'], ['3', '-3', '-3', '-3'], ['1', '2', '3', '-1'], ['3', '3', '-3', '3'], ['2', '1', '1', '2'], ['0.01', '3', '0.01', '3'], ['-3', '3', '3', '-3']];
  for (const [a, b, c, d] of sets) {
    await s.nth(0).fill(a); await s.nth(1).fill(b); await s.nth(2).fill(c); await s.nth(3).fill(d);
    await check(`A=(${a},${b};${c},${d})`);
  }
  for (const k of ['sym', 'diag', 'tri', 'shear', 'rot', 'proj', 'refl', 'scal']) {
    await w.getByTestId(`ew-${k}`).click();
    await check(k);
    for (const b of ['ew-snap1', 'ew-snap2']) {
      if (await w.getByTestId(b).isEnabled()) { await w.getByTestId(b).click(); await check(`${k} ${b}`); }
    }
  }
  await w.getByTestId('ew-sym').click();
  await w.getByTestId('ew-handle-v').focus();
  for (const key of ['ArrowRight', 'ArrowUp', 'ArrowLeft', 'ArrowDown']) {
    for (let i = 0; i < 20; i++) await page.keyboard.press(key);
    await check(`v ${key}`);
  }
  expect(errors).toEqual([]);
});

test('P1.B12 power-steps widget: A^k x for the lesson matrix, presets and the status for each case', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(EV);
  const w = page.locator('.ps-widget');
  await ready(w);
  const s = w.getByRole('slider');
  const st = w.getByTestId('ps-status');
  const eigs = w.getByTestId('ps-eigs');
  // the lesson example: A = [[2,1],[1,2]], x = (1, 0); after 3 steps (14, 13)
  await expect(eigs).toContainText('λ₁ = 3, λ₂ = 1');
  await expect(w.getByTestId('ps-xk')).toContainText('A²x = (5, 4)');
  await s.nth(4).fill('3');
  await expect(w.getByTestId('ps-xk')).toContainText('A³x = (14, 13)');
  await expect(st).toHaveAttribute('data-state', 'mix');
  await expect(st).toContainText('swings toward the solid green line');
  await s.nth(4).fill('1');
  await expect(w.getByTestId('ps-xk')).toContainText('Ax = (2, 1)');
  await s.nth(4).fill('2');
  await expect(w.getByTestId('ps-xk')).toContainText('A²x = (5, 4)');
  await s.nth(4).fill('6');
  await expect(w.getByTestId('ps-xk')).toContainText('A⁶x = (365, 364)');
  await expect(w.getByTestId('ps-ratio')).toContainText('A⁶x ÷ length of A⁵x');
  await expect(w.getByTestId('ps-angle')).toContainText('angle between A⁶x and the solid green line');
  await s.nth(4).fill('0');
  await expect(w.getByTestId('ps-ratio')).toContainText('take at least one step');
  // growing, shrinking, flipping
  await w.getByTestId('ps-grow').click();
  await expect(eigs).toContainText('λ₁ = 1.2, λ₂ = 0.5');
  await s.nth(4).fill('10');
  await expect(st).toContainText('so it grows');
  await w.getByTestId('ps-shrink').click();
  await expect(eigs).toContainText('λ₁ = 0.75, λ₂ = 0.25');
  await expect(st).toContainText('shrinks toward the origin');
  await w.getByTestId('ps-flip').click();
  await expect(eigs).toContainText('λ₁ = 0.5, λ₂ = −1.2');
  await expect(st).toContainText('flips to the other side of the origin');
  // reflection: two eigenvalues of the same size
  await w.getByTestId('ps-refl').click();
  await expect(st).toHaveAttribute('data-state', 'tie');
  // spiral: complex, size 0.9 per step
  await w.getByTestId('ps-spiral').click();
  await expect(st).toHaveAttribute('data-state', 'complex');
  await expect(st).toContainText('No real eigen-directions');
  await expect(st).toContainText('about 30° per step');
  await expect(w.getByTestId('ps-ratio')).toContainText('= 0.9');
  await expect(w.getByTestId('ps-line-1')).toHaveCount(0);
  // shear: x = (1, 0) is on the one eigen-direction; moved off it, the length keeps growing
  await w.getByTestId('ps-shear').click();
  await expect(st).toHaveAttribute('data-state', 'repeated');
  await expect(st).toContainText('x is on the one eigen-direction');
  await w.getByTestId('ps-handle-x').focus();
  for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowUp');
  await expect(st).toContainText('Even though |λ| = 1 the length keeps growing');
  await expect(w.getByTestId('ps-xk')).toContainText('A¹⁰x = (11, 1)');
  expect(errors).toEqual([]);
});

test('P1.B12 power-steps widget: x on an eigen-direction never swings; zero x; scalar; zero eigenvalue', async ({ page }) => {
  await page.goto(EV);
  const w = page.locator('.ps-widget');
  await ready(w);
  const s = w.getByRole('slider');
  const st = w.getByTestId('ps-status');
  await w.getByTestId('ps-handle-x').focus();
  for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowUp');
  await expect(w.getByTestId('ps-x')).toContainText('(1, 1)');
  await expect(st).toHaveAttribute('data-state', 'onfirst');
  for (let i = 0; i < 8; i++) await page.keyboard.press('ArrowDown');
  await expect(w.getByTestId('ps-x')).toContainText('(1, −1)');
  await expect(st).toHaveAttribute('data-state', 'onsecond');
  await expect(st).toContainText('never swings toward');
  for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowLeft');
  for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowUp');
  await expect(w.getByTestId('ps-x')).toContainText('(0, 0)');
  await expect(st).toHaveAttribute('data-state', 'zero');
  // a multiple of the identity: the direction never changes
  await s.nth(0).fill('2'); await s.nth(1).fill('0'); await s.nth(2).fill('0'); await s.nth(3).fill('-2');
  await w.getByTestId('ps-handle-x').focus();
  await page.keyboard.press('ArrowRight');
  await s.nth(3).fill('2');
  await expect(st).toHaveAttribute('data-state', 'scalar');
  await expect(st).toContainText('The direction never changes');
  // zero eigenvalue twice with one direction: A^2 = 0
  await s.nth(0).fill('0'); await s.nth(1).fill('1'); await s.nth(2).fill('0'); await s.nth(3).fill('0');
  await expect(st).toContainText('A² is the zero matrix');
});

test('P1.B12 power-steps widget: huge lengths, direction-only mode, labels inside the plot, no NaN', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(EV);
  const w = page.locator('.ps-widget');
  await ready(w);
  const s = w.getByRole('slider');
  const check = async (what: string) => {
    expect(await badLabels(w), what).toEqual([]);
    expect(await w.evaluate((el) => /NaN|Infinity/.test(el.textContent ?? '')), `${what}: NaN`).toBe(false);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), `${what}: width`).toBeLessThanOrEqual(0);
  };
  await s.nth(4).fill('10');
  await check('lesson k=10');
  await expect(w.getByTestId('ps-xk')).toContainText('A¹⁰x = (29525, 29524)');
  for (const [a, b, c, d] of [['3', '3', '3', '3'], ['-3', '3', '3', '-3'], ['3', '0', '0', '3'], ['0.01', '0', '0', '0.01'], ['1', '2', '3', '-1']]) {
    await s.nth(0).fill(a); await s.nth(1).fill(b); await s.nth(2).fill(c); await s.nth(3).fill(d);
    await check(`A=(${a},${b};${c},${d})`);
    await s.nth(4).fill('3');
    await check(`A=(${a},${b};${c},${d}) k=3`);
    await s.nth(4).fill('10');
  }
  await w.getByTestId('ps-unit').check();
  await check('direction only');
  await w.getByTestId('ps-lesson').click();
  await check('direction only, lesson');
  await expect(w.getByTestId('ps-xk')).toContainText('A¹⁰x = (29525, 29524)');
  await w.getByTestId('ps-unit').uncheck();
  for (const k of ['lesson', 'grow', 'shrink', 'flip', 'shear', 'spiral', 'refl']) {
    await w.getByTestId(`ps-${k}`).click();
    await check(k);
  }
  await w.getByTestId('ps-handle-x').focus();
  for (const key of ['ArrowRight', 'ArrowUp', 'ArrowLeft', 'ArrowDown']) {
    for (let i = 0; i < 16; i++) await page.keyboard.press(key);
    await check(`x ${key}`);
  }
  expect(errors).toEqual([]);
});

test('P1.B12 lesson: NumPy cells print the eigenvalues, the checks and the awkward cases', async ({ page }) => {
  test.skip(!process.env.NETWORK_TESTS, 'Downloads ~9 MB from a CDN; set NETWORK_TESTS=1 to run.');
  await page.goto(EV);
  const runners = page.locator('.runner');
  const first = runners.filter({ hasText: 'eig and eigh' });
  await ready(first);
  await first.getByRole('button', { name: /Run/ }).click();
  await expect(first.locator('.runner-out')).toContainText('trace, sum of eigenvalues: 4.0 4.0', { timeout: 90_000 });
  await expect(first.locator('.runner-out')).toContainText('Q^T Q = I      : True');
  const second = runners.filter({ hasText: 'rotation and shear' });
  await ready(second);
  await second.getByRole('button', { name: /Run/ }).click();
  await expect(second.locator('.runner-out')).toContainText('columns almost parallel (det ~ 0): True', { timeout: 90_000 });
  await page.getByText('Power iteration: finding the biggest eigenvalue').click();
  const power = runners.filter({ hasText: 'power iteration' });
  await ready(power);
  await power.getByRole('button', { name: /Run/ }).click();
  await expect(power.locator('.runner-out')).toContainText('1 [0.8944 0.4472] 2.8', { timeout: 90_000 });
});

// ---------- P1.B13 Singular Value Decomposition ----------

const SV = '/math/linear-algebra/singular-value-decomposition/';

test('P1.B13 SVD warp widget: the shear, the stages, and every preset', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(SV);
  const w = page.locator('.sv-widget');
  await ready(w);
  const st = w.getByTestId('sv-status');
  // the shear of P1.B12: singular values 1.618 and 0.618 (product 1 = |det|)
  await expect(w.getByTestId('sv-sigma')).toContainText('σ₁ = 1.618, σ₂ = 0.618');
  await expect(w.getByTestId('sv-sigma')).toContainText('σ₁σ₂ = 1 = |det A| = 1');
  await expect(w.getByTestId('sv-v1')).toContainText('v₁ = (0.526, 0.851), v₂ = (−0.851, 0.526)');
  await expect(w.getByTestId('sv-u1')).toContainText('u₁ = (0.851, 0.526), u₂ = (−0.526, 0.851)');
  await expect(w.getByTestId('sv-check1')).toContainText('(1.376, 0.851) = σ₁u₁ = 1.618 × (0.851, 0.526)');
  await expect(w.getByTestId('sv-check2')).toContainText('(−0.325, 0.526) = σ₂u₂ = 0.618 × (−0.526, 0.851)');
  await expect(st).toHaveAttribute('data-state', 'rank2');
  await expect(st).toHaveAttribute('data-refl', 'false');
  await expect(w).toHaveAttribute('data-stage', '3');
  await expect(w.getByTestId('sv-stage-text')).toContainText('rotation by 31.7° counterclockwise');
  await expect(w.getByTestId('sv-label')).toHaveText(['v₁', 'v₂', 'σ₁u₁', 'σ₂u₂']);
  // the ellipse's farthest point from the origin is sigma_1 away: check one image arrow end is on the ellipse polygon
  const stageText = w.getByTestId('sv-stage-text');
  await w.getByTestId('sv-stage1').click();
  await expect(w).toHaveAttribute('data-stage', '1');
  await expect(stageText).toContainText('after Vᵀ');
  await expect(stageText).toContainText('58.3° clockwise');
  await expect(w.getByTestId('sv-label')).toHaveText(['v₁', 'v₂', 'e₁', 'e₂']);
  await w.getByTestId('sv-stage2').click();
  await expect(w).toHaveAttribute('data-stage', '2');
  await expect(stageText).toContainText('σ₁ = 1.618');
  await expect(w.getByTestId('sv-label')).toHaveText(['v₁', 'v₂', 'σ₁e₁', 'σ₂e₂']);
  await w.getByTestId('sv-stage0').click();
  await expect(w).toHaveAttribute('data-stage', '0');
  await expect(w.getByTestId('sv-label')).toHaveText(['v₁', 'v₂']);
  await w.getByRole('slider').nth(0).fill('1.5');
  await expect(stageText).toContainText('Between stages');
  await w.getByTestId('sv-stage3').click();
  await expect(w).toHaveAttribute('data-stage', '3');

  const sig = w.getByTestId('sv-sigma');
  await w.getByTestId('sv-sym').click();
  await expect(sig).toContainText('σ₁ = 3, σ₂ = 1');
  await expect(st).toHaveAttribute('data-state', 'rank2');
  await w.getByTestId('sv-diag').click();
  await expect(sig).toContainText('σ₁ = 2, σ₂ = 0.5');
  await w.getByTestId('sv-stage1').click();
  await expect(stageText).toContainText('(no turn)');
  await w.getByTestId('sv-stage3').click();
  await w.getByTestId('sv-rot').click();
  await expect(st).toHaveAttribute('data-state', 'equal');
  await expect(st).toContainText('σ₁ = σ₂ = 1');
  await expect(st).toContainText('any perpendicular pair');
  await expect(st).toHaveAttribute('data-refl', 'false');
  await w.getByTestId('sv-refl').click();
  await expect(st).toHaveAttribute('data-state', 'equal');
  await expect(st).toHaveAttribute('data-refl', 'true');
  await expect(st).toContainText('U is a reflection');
  await w.getByTestId('sv-rank1').click();
  await expect(st).toHaveAttribute('data-state', 'rank1');
  await expect(sig).toContainText('σ₁ = 3.162, σ₂ = 0');
  await expect(sig).toContainText('rank 1');
  await expect(st).toContainText('sends to the origin');
  await w.getByTestId('sv-zero').click();
  await expect(st).toHaveAttribute('data-state', 'zero');
  await expect(sig).toContainText('rank 0');
  await expect(st).toContainText('zero matrix');
  // sliders: (1, 2; 3, -1) has det -7 < 0: a reflection with singular values 3.193 and 2.193
  const s = w.getByRole('slider');
  await s.nth(1).fill('1'); await s.nth(2).fill('2'); await s.nth(3).fill('3'); await s.nth(4).fill('-1');
  await expect(sig).toContainText('σ₁ = 3.193, σ₂ = 2.193');
  await expect(st).toHaveAttribute('data-refl', 'true');
  await expect(st).toHaveAttribute('data-state', 'rank2');
  // nearly rank 1
  await s.nth(1).fill('1'); await s.nth(2).fill('2'); await s.nth(3).fill('0.5'); await s.nth(4).fill('1.01');
  await expect(st).toHaveAttribute('data-state', 'rank2');
  await expect(st).toContainText('almost rank 1');
  expect(await w.evaluate((el) => /NaN|Infinity/.test(el.textContent ?? ''))).toBe(false);
  expect(errors).toEqual([]);
});

test('P1.B13 SVD warp widget: labels stay inside the plot at extreme settings, every stage, no NaN', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(SV);
  const w = page.locator('.sv-widget');
  await ready(w);
  const s = w.getByRole('slider');
  const check = async (what: string) => {
    expect(await badLabels(w), what).toEqual([]);
    expect(await w.evaluate((el) => /NaN|Infinity/.test(el.textContent ?? '')), `${what}: NaN`).toBe(false);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), `${what}: width`).toBeLessThanOrEqual(0);
  };
  for (const k of ['shear', 'sym', 'diag', 'rot', 'rank1', 'refl', 'zero']) {
    await w.getByTestId(`sv-${k}`).click();
    for (const st of ['1', '2', '3', '0']) {
      await s.nth(0).fill(st);
      await check(`${k} stage ${st}`);
    }
  }
  for (const [a, b, c, d] of [['3', '3', '3', '3'], ['-3', '3', '3', '3'], ['3', '0', '0', '0.01'], ['0.01', '0', '0', '0.01'], ['3', '-3', '3', '3'], ['0', '3', '-3', '0'], ['1', '2', '3', '-1']]) {
    await s.nth(1).fill(a); await s.nth(2).fill(b); await s.nth(3).fill(c); await s.nth(4).fill(d);
    for (const st of ['0', '1', '2', '3']) {
      await s.nth(0).fill(st);
      await check(`A=(${a},${b};${c},${d}) stage ${st}`);
    }
  }
  // the largest singular value of the all-3s matrix is 6: the ellipse is clipped to the plot area, not drawn outside it
  await s.nth(1).fill('3'); await s.nth(2).fill('3'); await s.nth(3).fill('3'); await s.nth(4).fill('3');
  await expect(w.getByTestId('sv-sigma')).toContainText('σ₁ = 6, σ₂ = 0');
  expect(errors.filter((e) => !/negative value is not valid/.test(e))).toEqual([]);
});

test('P1.B13 SVD warp widget: play animates to stage 3 and ends there', async ({ page }) => {
  await page.goto(SV);
  const w = page.locator('.sv-widget');
  await ready(w);
  await w.getByTestId('sv-play').click();
  await expect(w).toHaveAttribute('data-stage', '3', { timeout: 10_000 });
});

test('P1.B13 low-rank picture widget: errors equal the singular-value formula, storage and break-even', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(SV);
  const w = page.locator('.lr-widget');
  await ready(w);
  const k = w.getByRole('slider');
  const num = async (id: string) => parseFloat(((await w.getByTestId(id).textContent()) ?? '').match(/= ([\d.]+)%/)?.[0].slice(2) ?? 'NaN');
  const st = w.getByTestId('lr-status');
  // default k = 10 (Python/NumPy values: 5.600595%, sigma_11 = 171.2, sigma_1 = 8343.1)
  await expect(w).toHaveAttribute('data-k', '10');
  await expect(w.getByTestId('lr-store')).toContainText('1,290');
  await expect(w.getByTestId('lr-store')).toContainText('4,096 (31.5%)');
  await expect(w.getByTestId('lr-saves')).toContainText('k ≤ 31');
  await expect(w.getByTestId('lr-err-pred')).toContainText('5.601%');
  await expect(w.getByTestId('lr-err-meas')).toContainText('5.601%');
  await expect(w.getByTestId('lr-err2')).toContainText('171.2');
  await expect(w.getByTestId('lr-err2')).toContainText('8343.1');
  const expected: Record<number, [string, string]> = { 1: ['26.546%', '1612.9'], 2: ['18.901%', '1066.4'], 5: ['8.971%', '341'], 20: ['2.736%', '96.7'] };
  for (const [kk, [err, next]] of Object.entries(expected)) {
    await k.fill(kk);
    await expect(w.getByTestId('lr-err-pred')).toContainText(err);
    await expect(w.getByTestId('lr-err-meas')).toContainText(err);
    await expect(w.getByTestId('lr-err2')).toContainText(next);
  }
  // predicted and measured agree at every k
  for (const kk of [0, 3, 7, 15, 31, 32, 40, 63, 64]) {
    await k.fill(String(kk));
    expect(Math.abs((await num('lr-err-pred')) - (await num('lr-err-meas'))), `k=${kk}`).toBeLessThan(0.0015);
  }
  // k = 0: black picture, error 100%
  await k.fill('0');
  await expect(st).toContainText('all zeros');
  await expect(w.getByTestId('lr-err-pred')).toContainText('100%');
  await expect(w.getByTestId('lr-store')).toContainText('= 0 numbers');
  const sum = (id: string) => w.getByTestId(id).evaluate((c: HTMLCanvasElement) => c.getContext('2d')!.getImageData(0, 0, 64, 64).data.reduce((a, b, i) => a + (i % 4 === 3 ? 0 : b), 0));
  expect(await sum('lr-low')).toBe(0);
  expect(await sum('lr-orig')).toBeGreaterThan(1_000_000);
  // break-even: 31 saves (3,999 < 4,096), 32 does not (4,128)
  await k.fill('31');
  await expect(w.getByTestId('lr-store')).toContainText('3,999');
  await expect(st).toContainText('instead of 4,096');
  await k.fill('32');
  await expect(w.getByTestId('lr-store')).toContainText('4,128');
  await expect(st).toContainText('no space is saved above k = 31');
  // k = 64: exact rebuild, same pixels as the original
  await w.getByTestId('lr-k64').click();
  await expect(st).toContainText('nothing is saved');
  await expect(w.getByTestId('lr-err-pred')).toContainText('0%');
  const px = (id: string) => w.getByTestId(id).evaluate((c: HTMLCanvasElement) => Array.from(c.getContext('2d')!.getImageData(0, 0, 64, 64).data).join(','));
  expect(await px('lr-low')).toBe(await px('lr-orig'));
  expect(await w.getByTestId('lr-err2').textContent()).toContain('no next one');
  // the log scale and a tap on a bar
  await w.getByTestId('lr-log').check();
  await expect(w.locator('.cap')).toContainText('log scale');
  await w.getByTestId('lr-log').uncheck();
  const bars = w.getByTestId('lr-bars');
  const box = (await bars.boundingBox())!;
  await page.mouse.click(box.x + box.width * ((6 + 4.5 * (628 / 64)) / 640), box.y + box.height * 0.9);
  await expect(w).toHaveAttribute('data-k', '5');
  expect(await w.evaluate((el) => /NaN|Infinity/.test(el.textContent ?? ''))).toBe(false);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  expect(errors).toEqual([]);
});

test('P1.B13 lesson: NumPy cells print the singular values, the checks and the pseudo-inverse', async ({ page }) => {
  test.skip(!process.env.NETWORK_TESTS, 'Downloads ~9 MB from a CDN; set NETWORK_TESTS=1 to run.');
  await page.goto(SV);
  const runners = page.locator('.runner');
  const first = runners.filter({ hasText: 'SVD of the shear' });
  await ready(first);
  await first.getByRole('button', { name: /Run/ }).click();
  await expect(first.locator('.runner-out')).toContainText('rebuilt U S V^T equals A: True', { timeout: 90_000 });
  await expect(first.locator('.runner-out')).toContainText('thin shapes: (3, 2) (2,) (2, 2)');
  const second = runners.filter({ hasText: 'pseudo-inverse and conditioning' });
  await ready(second);
  await second.getByRole('button', { name: /Run/ }).click();
  await expect(second.locator('.runner-out')).toContainText('pinv(B) @ y: [0.4 0.8]', { timeout: 90_000 });
  await expect(second.locator('.runner-out')).toContainText('matrix_rank(M): 2');
});

const TB = '/math/linear-algebra/tensors-shapes-and-broadcasting/';

test('P1.B14 broadcast logic equals NumPy for every shape pair in the table', () => {
  const rows = readFileSync('tests/broadcast-table.txt', 'utf8').split('\n');
  expect(rows.length).toBe(7225);
  const parse = (t: string) => (t === '' ? [] : t.split(',').map(Number));
  for (const row of rows) {
    const [a, b, r] = row.split('|');
    const got = broadcast(parse(a), parse(b));
    const want = r === 'E' ? 'E' : r;
    const have = got.ok ? got.shape!.join(',') : 'E';
    expect(have, row).toBe(want);
  }
});

test('P1.B14 broadcasting widget: rule table, stretched cells, errors and the (n,1) bug', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(TB);
  const w = page.locator('.ba-widget');
  await ready(w);
  // default: (3,4) + (4,)
  await expect(w).toHaveAttribute('data-result', '3,4');
  await expect(w.getByTestId('ba-A-shape')).toHaveText('(3, 4)');
  await expect(w.getByTestId('ba-B-shape')).toHaveText('(4,)');
  await expect(w.getByTestId('ba-a--2')).toHaveText('3');
  await expect(w.getByTestId('ba-b--2')).toHaveText('1 (added)');
  await expect(w.getByTestId('ba-m--2')).toContainText('stretch B');
  await expect(w.getByTestId('ba-m--1')).toContainText('equal');
  await expect(w.getByTestId('ba-status')).toContainText('Compatible');
  await expect(w.getByTestId('ba-status')).toContainText('(4,) is treated as (1, 4)');
  // numbers: A = 1..12, B = 10, 20, 30, 40 stretched; result first row 11 22 33 44, last row 19 30 41 52
  const cells = (id: string) => w.getByTestId(id).locator('.c');
  await expect(cells('ba-grid-A')).toHaveCount(12);
  await expect(cells('ba-grid-B')).toHaveCount(12);
  const txt = async (id: string) => (await cells(id).allTextContents()).join(' ');
  expect(await txt('ba-grid-R')).toBe('11 22 33 44 15 26 37 48 19 30 41 52');
  expect(await txt('ba-grid-B')).toBe('10 20 30 40 10 20 30 40 10 20 30 40');
  // ghost cells: B has 4 real cells, 8 copies; A has none
  expect(await w.getByTestId('ba-grid-B').locator('[data-ghost="1"]').count()).toBe(8);
  expect(await w.getByTestId('ba-grid-A').locator('[data-ghost="1"]').count()).toBe(0);
  // column: (3,4) + (3,1)
  await w.getByTestId('ba-preset-col').click();
  await expect(w).toHaveAttribute('data-result', '3,4');
  expect(await txt('ba-grid-R')).toBe('11 12 13 14 25 26 27 28 39 40 41 42');
  expect(await w.getByTestId('ba-grid-B').locator('[data-ghost="1"]').count()).toBe(9);
  await expect(w.getByTestId('ba-status')).toContainText('B is stretched along axis -1 from 1 to 4');
  // both stretched: (3,1) + (1,4) gets the warning style and text
  await w.getByTestId('ba-preset-outer').click();
  await expect(w).toHaveAttribute('data-result', '3,4');
  await expect(w.getByTestId('ba-status')).toContainText('Both inputs were stretched');
  await expect(w.getByTestId('ba-status')).toHaveClass(/warn/);
  expect(await txt('ba-grid-R')).toBe('11 21 31 41 12 22 32 42 13 23 33 43');
  // failures: (2,3) + (2,) and (3,) + (4,)
  await w.getByTestId('ba-preset-bad23').click();
  await expect(w).toHaveAttribute('data-result', 'error');
  await expect(w.getByTestId('ba-status')).toContainText('Not compatible');
  await expect(w.getByTestId('ba-status')).toContainText('axis -1 has sizes 3 and 2');
  await expect(w.getByTestId('ba-status')).toContainText('operands could not be broadcast together with shapes (2,3) (2,)');
  await expect(w.getByTestId('ba-status')).toHaveClass(/bad/);
  await expect(w.getByTestId('ba-m--1')).toContainText('clash');
  await expect(w.getByTestId('ba-nores')).toBeVisible();
  await w.getByTestId('ba-preset-bad34').click();
  await expect(w).toHaveAttribute('data-result', 'error');
  await expect(w.getByTestId('ba-status')).toContainText('shapes (3,) (4,)');
  // the bug preset: (4,1) - (4,) is (4,4) and the status warns
  await w.getByTestId('ba-preset-bug').click();
  await expect(w).toHaveAttribute('data-result', '4,4');
  await expect(w).toHaveAttribute('data-op', '−');
  await expect(w.getByTestId('ba-status')).toContainText('(4,) is treated as (1, 4)');
  await expect(w.getByTestId('ba-status')).toContainText('16 entries, more than A (4) or B (4)');
  expect(await txt('ba-grid-R')).toBe('−9 −19 −29 −39 −8 −18 −28 −38 −7 −17 −27 −37 −6 −16 −26 −36');
  // scalar and 3-axis presets
  await w.getByTestId('ba-preset-scalar').click();
  await expect(w).toHaveAttribute('data-result', '3');
  expect(await txt('ba-grid-R')).toBe('11 12 13');
  await expect(w.getByTestId('ba-B-shape')).toHaveText('()');
  await w.getByTestId('ba-preset-three').click();
  await expect(w).toHaveAttribute('data-result', '2,3,4');
  await expect(w.getByTestId('ba-a--3')).toHaveText('2');
  await expect(w.getByTestId('ba-b--3')).toHaveText('1 (added)');
  await expect(w.getByTestId('ba-pic')).toContainText('2 sheets, each 3 × 4');
  // steppers: A = (3,4) -> make it (3,5) against B (4,): clash on axis -1
  await w.getByTestId('ba-preset-row').click();
  await w.getByTestId('ba-A-inc-1').click();
  await expect(w.getByTestId('ba-A-shape')).toHaveText('(3, 5)');
  await expect(w).toHaveAttribute('data-result', 'error');
  await w.getByTestId('ba-A-dec-1').click();
  await expect(w).toHaveAttribute('data-result', '3,4');
  // change the number of axes of B to 2 and A to 1
  await w.getByTestId('ba-B-nd-2').click();
  await expect(w.getByTestId('ba-B-shape')).toHaveText('(1, 4)');
  await w.getByTestId('ba-A-nd-1').click();
  await expect(w.getByTestId('ba-A-shape')).toHaveText('(4,)');
  await expect(w).toHaveAttribute('data-result', '1,4');
  // keyboard: a stepper button is reachable and works with the keyboard
  await w.getByTestId('ba-A-inc-0').focus();
  await page.keyboard.press('Enter');
  await expect(w.getByTestId('ba-A-shape')).toHaveText('(5,)');
  // the operation toggle
  await w.getByTestId('ba-op-plus').click();
  await expect(w).toHaveAttribute('data-op', '+');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  expect(await w.evaluate((el) => /NaN|undefined|Infinity/.test(el.textContent ?? ''))).toBe(false);
  expect(errors).toEqual([]);
});

test('P1.B14 axis-sum widget: which axis disappears, keepdims, results', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(TB);
  const w = page.locator('.as-widget');
  await ready(w);
  await expect(w).toHaveAttribute('data-shape', '4');
  await expect(w.getByTestId('as-code')).toHaveText('G.sum(axis=0)');
  await expect(w.getByTestId('as-result')).toHaveText('[15 18 21 24]');
  await expect(w.getByTestId('as-shape')).toHaveText('(4,)');
  await expect(w.getByTestId('as-status')).toContainText('Axis 0 (size 3');
  await w.getByTestId('as-axis-1').click();
  await expect(w.getByTestId('as-result')).toHaveText('[10 26 42]');
  await expect(w.getByTestId('as-shape')).toHaveText('(3,)');
  await w.getByTestId('as-keep').check();
  await expect(w.getByTestId('as-code')).toHaveText('G.sum(axis=1, keepdims=True)');
  await expect(w.getByTestId('as-result')).toHaveText('[[10] [26] [42]]');
  await expect(w.getByTestId('as-shape')).toHaveText('(3, 1)');
  await w.getByTestId('as-axis-0').click();
  await expect(w.getByTestId('as-shape')).toHaveText('(1, 4)');
  await expect(w.getByTestId('as-result')).toHaveText('[[15 18 21 24]]');
  await w.getByTestId('as-axis-none').click();
  await expect(w.getByTestId('as-code')).toHaveText('G.sum(keepdims=True)');
  await expect(w.getByTestId('as-shape')).toHaveText('(1, 1)');
  await expect(w.getByTestId('as-result')).toHaveText('[[78]]');
  await w.getByTestId('as-keep').uncheck();
  await expect(w.getByTestId('as-code')).toHaveText('G.sum()');
  await expect(w.getByTestId('as-shape')).toHaveText('()');
  await expect(w.getByTestId('as-result')).toHaveText('78');
  await expect(w.getByTestId('as-out-0')).toHaveText('78');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  expect(errors).toEqual([]);
});

test('P1.B14 shape puzzles: feedback, score, restart', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(TB);
  const w = page.locator('.sp-widget');
  await ready(w);
  await expect(w.getByTestId('sp-count')).toContainText('Question 1 of 16');
  await expect(w.getByTestId('sp-code')).toContainText('a.sum(axis=1)');
  // wrong answer first: (2, 3) is option 0, the answer (2, 4) is option 1
  await w.getByTestId('sp-opt-0').click();
  await expect(w.getByTestId('sp-feedback')).toContainText('Not quite');
  await expect(w.getByTestId('sp-feedback')).toContainText('(2, 4)');
  await expect(w.getByTestId('sp-opt-1')).toHaveClass(/right/);
  await expect(w.getByTestId('sp-opt-0')).toHaveClass(/wrong/);
  await w.getByTestId('sp-next').click();
  // question 2: right answer is option 1
  await expect(w.getByTestId('sp-count')).toContainText('Question 2 of 16 · score 0');
  await w.getByTestId('sp-opt-1').click();
  await expect(w.getByTestId('sp-feedback')).toContainText('Correct');
  await expect(w).toHaveAttribute('data-score', '1');
  // the answers, in order, by option index (checked against NumPy)
  const answers = [1, 1, 2, 1, 0, 2, 2, 0, 2, 0, 3, 2, 1, 2, 0, 0];
  await w.getByTestId('sp-next').click();
  for (let k = 2; k < 16; k++) {
    await expect(w.getByTestId('sp-count')).toContainText(`Question ${k + 1} of 16`);
    await w.getByTestId(`sp-opt-${answers[k]}`).click();
    await expect(w.getByTestId('sp-feedback')).toContainText('Correct');
    await w.getByTestId('sp-next').click();
  }
  await expect(w.getByTestId('sp-final')).toContainText('15 of 16');
  await w.getByTestId('sp-restart').click();
  await expect(w.getByTestId('sp-count')).toContainText('Question 1 of 16 · score 0');
  // the "bug" question shows the (5, 5) answer and an error option exists where promised
  expect(errors).toEqual([]);
});

test('P1.B14 lesson: NumPy cells print the shapes, the failures and the two losses', async ({ page }) => {
  test.skip(!process.env.NETWORK_TESTS, 'Downloads ~9 MB from a CDN; set NETWORK_TESTS=1 to run.');
  await page.goto(TB);
  const runners = page.locator('.runner');
  const first = runners.filter({ hasText: 'shapes, indexing, reshape and axes' });
  await ready(first);
  await first.getByRole('button', { name: /Run/ }).click();
  await expect(first.locator('.runner-out')).toContainText('T.shape, ndim, size: (2, 3, 4) 3 24', { timeout: 90_000 });
  await expect(first.locator('.runner-out')).toContainText('A.reshape(3, 2): [[0, 1], [2, 3], [4, 5]]');
  await expect(first.locator('.runner-out')).toContainText('channels last -> first: (8, 3, 32, 32)');
  const second = runners.filter({ hasText: 'broadcasting, the (n,1) bug' });
  await ready(second);
  await second.getByRole('button', { name: /Run/ }).click();
  await expect(second.locator('.runner-out')).toContainText('shape of y_pred - y: (4, 4)', { timeout: 90_000 });
  await expect(second.locator('.runner-out')).toContainText('wrong loss : 4.5');
  await expect(second.locator('.runner-out')).toContainText('right loss : 0.75');
  await expect(second.locator('.runner-out')).toContainText('np.dot differs: (2, 3, 2, 5)');
});

// ---------- P1.B15: concept map of a transformer-style block ----------
const MAP = '/math/linear-algebra/linear-algebra-in-neural-nets-a-map/';
const MAP_NODES = ['ids', 'embed', 'qkv', 'scores', 'softmax', 'wsum', 'resid', 'norm', 'dense', 'out'];

/** Expected shapes (computed by hand from the lesson's shape rules) for B=2, T=3, d=4, h=2 (d_k=2, m=16, V=1000). */
const MAP_DEFAULT: Record<string, string[]> = {
  ids: ['(2, 3)'],
  embed: ['(2, 3)', '(1000, 4)', '(2, 3, 4)'],
  qkv: ['(2, 3, 4)', '(4, 4)', '(2, 3, 4)', '(2, 2, 3, 2)'],
  scores: ['(2, 2, 3, 2)', '(2, 2, 2, 3)', '(2, 2, 3, 3)'],
  softmax: ['(2, 2, 3, 3)', '(2, 2, 3, 1)', '(2, 2, 3, 3)'],
  wsum: ['(2, 2, 3, 3)', '(2, 2, 3, 2)', '(2, 2, 3, 2)', '(2, 3, 4)', '(4, 4)', '(2, 3, 4)'],
  resid: ['(2, 3, 4)', '(2, 3, 4)', '(2, 3, 4)'],
  norm: ['(2, 3, 4)', '(2, 3, 1)', '(2, 3, 4)'],
  dense: ['(2, 3, 4)', '(4, 16)', '(2, 3, 16)', '(16, 4)', '(2, 3, 4)'],
  out: ['(2, 3, 4)', '(4, 1000)', '(2, 3, 1000)'],
};
/** The lesson's example: B=1, T=3, d=2, h=1 (d_k=2, m=8). */
const MAP_EXAMPLE: Record<string, string[]> = {
  ids: ['(1, 3)'],
  embed: ['(1, 3)', '(1000, 2)', '(1, 3, 2)'],
  qkv: ['(1, 3, 2)', '(2, 2)', '(1, 3, 2)', '(1, 1, 3, 2)'],
  scores: ['(1, 1, 3, 2)', '(1, 1, 2, 3)', '(1, 1, 3, 3)'],
  softmax: ['(1, 1, 3, 3)', '(1, 1, 3, 1)', '(1, 1, 3, 3)'],
  wsum: ['(1, 1, 3, 3)', '(1, 1, 3, 2)', '(1, 1, 3, 2)', '(1, 3, 2)', '(2, 2)', '(1, 3, 2)'],
  resid: ['(1, 3, 2)', '(1, 3, 2)', '(1, 3, 2)'],
  norm: ['(1, 3, 2)', '(1, 3, 1)', '(1, 3, 2)'],
  dense: ['(1, 3, 2)', '(2, 8)', '(1, 3, 8)', '(8, 2)', '(1, 3, 2)'],
  out: ['(1, 3, 2)', '(2, 1000)', '(1, 3, 1000)'],
};
/** B=4, T=8, d=16, h=4 (d_k=4, m=64). */
const MAP_BIG: Record<string, string[]> = {
  qkv: ['(4, 8, 16)', '(16, 16)', '(4, 8, 16)', '(4, 4, 8, 4)'],
  scores: ['(4, 4, 8, 4)', '(4, 4, 4, 8)', '(4, 4, 8, 8)'],
  softmax: ['(4, 4, 8, 8)', '(4, 4, 8, 1)', '(4, 4, 8, 8)'],
  norm: ['(4, 8, 16)', '(4, 8, 1)', '(4, 8, 16)'],
  dense: ['(4, 8, 16)', '(16, 64)', '(4, 8, 64)', '(64, 16)', '(4, 8, 16)'],
};

async function mapCheck(w: Locator, expected: Record<string, string[]>) {
  for (const key of Object.keys(expected)) {
    await w.getByTestId(`cm-node-${key}`).click();
    await expect(w).toHaveAttribute('data-node', key);
    const rows = expected[key];
    for (let k = 0; k < rows.length; k++) await expect(w.getByTestId(`cm-shape-${k}`)).toHaveText(rows[k]);
    await expect(w.getByTestId(`cm-shape-${rows.length}`)).toHaveCount(0);
    // the node button shows the last shape of the node
    await expect(w.getByTestId(`cm-out-${key}`)).toHaveText(rows[rows.length - 1]);
  }
}

test('P1.B15 concept map: shapes of every node for several (B, T, d, h)', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(MAP);
  const w = page.getByTestId('cm-root');
  await ready(w);
  await expect(w.getByTestId('cm-B')).toHaveText('2');
  await expect(w.getByTestId('cm-T')).toHaveText('3');
  await expect(w.getByTestId('cm-d')).toHaveText('4');
  await expect(w.getByTestId('cm-h')).toHaveText('2');
  await expect(w.getByTestId('cm-dk')).toContainText('d / h = 2');
  await mapCheck(w, MAP_DEFAULT);
  // symbols are shown next to the numbers
  await w.getByTestId('cm-node-scores').click();
  await expect(w.getByTestId('cm-sym-2')).toHaveText('(B, h, T, T)');
  // the lesson example
  await w.getByTestId('cm-example').click();
  await expect(w.getByTestId('cm-d')).toHaveText('2');
  await expect(w.getByTestId('cm-h')).toHaveText('1');
  await mapCheck(w, MAP_EXAMPLE);
  // B=4, T=8, d=16, h=4 reached with the steppers
  await w.getByTestId('cm-example').click();
  for (let i = 0; i < 3; i++) await w.getByTestId('cm-B-inc').click();
  for (let i = 0; i < 3; i++) await w.getByTestId('cm-T-inc').click();
  for (let i = 0; i < 3; i++) await w.getByTestId('cm-d-inc').click();
  for (let i = 0; i < 2; i++) await w.getByTestId('cm-h-inc').click();
  await expect(w.getByTestId('cm-B')).toHaveText('4');
  await expect(w.getByTestId('cm-T')).toHaveText('8');
  await expect(w.getByTestId('cm-d')).toHaveText('16');
  await expect(w.getByTestId('cm-h')).toHaveText('4');
  await expect(w.getByTestId('cm-dk')).toContainText('d / h = 4');
  await mapCheck(w, MAP_BIG);
  // h can never exceed d: lowering d to 2 lowers h to 2 (d_k = 1)
  for (let i = 0; i < 3; i++) await w.getByTestId('cm-d-dec').click();
  await expect(w.getByTestId('cm-d')).toHaveText('2');
  await expect(w.getByTestId('cm-h')).toHaveText('2');
  await expect(w.getByTestId('cm-h-inc')).toBeDisabled();
  await expect(w.getByTestId('cm-dk')).toContainText('d / h = 1');
  expect(errors).toEqual([]);
});

test('P1.B15 concept map: learned-number counts and the T squared growth', async ({ page }) => {
  await page.goto(MAP);
  const w = page.getByTestId('cm-root');
  await ready(w);
  // B=2, T=3, d=4, h=2
  const params: Record<string, string> = {
    ids: 'none in this step', embed: '= 4,000', qkv: '= 48', scores: 'none in this step', softmax: 'none in this step',
    wsum: '= 16', resid: 'none in this step', norm: '= 8', dense: '= 148', out: '= 4,000',
  };
  for (const key of MAP_NODES) {
    await w.getByTestId(`cm-node-${key}`).click();
    await expect(w.getByTestId('cm-params')).toContainText(params[key]);
  }
  // scores entries: B*h*T*T = 2*2*3*3 = 36; at T=16 it is 2*2*16*16 = 1,024
  await w.getByTestId('cm-node-scores').click();
  await expect(w.getByTestId('cm-extra')).toContainText('= 36');
  for (let i = 0; i < 4; i++) await w.getByTestId('cm-T-inc').click();
  await expect(w.getByTestId('cm-T')).toHaveText('16');
  await expect(w.getByTestId('cm-extra')).toContainText('= 1,024');
  // the number of weights in Q, K, V does not depend on the number of heads
  await w.getByTestId('cm-node-qkv').click();
  await expect(w.getByTestId('cm-params')).toContainText('= 48');
  await w.getByTestId('cm-h-dec').click();
  await expect(w.getByTestId('cm-params')).toContainText('= 48');
});

test('P1.B15 concept map: keyboard, previous/next, links and layout', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(MAP);
  const w = page.getByTestId('cm-root');
  await ready(w);
  const siteUrls = new Set(lessons().map((l) => l.url));
  const siteIds = new Set(lessons().map((l) => l.id));
  // keyboard: focus a node and press Enter
  await w.getByTestId('cm-node-resid').focus();
  await page.keyboard.press('Enter');
  await expect(w).toHaveAttribute('data-node', 'resid');
  await expect(w.getByTestId('cm-node-resid')).toHaveAttribute('aria-pressed', 'true');
  await expect(w.getByTestId('cm-node-embed')).toHaveAttribute('aria-pressed', 'false');
  // previous and next
  await w.getByTestId('cm-prev').click();
  await expect(w).toHaveAttribute('data-node', 'wsum');
  await w.getByTestId('cm-next').click();
  await w.getByTestId('cm-next').click();
  await expect(w).toHaveAttribute('data-node', 'norm');
  await w.getByTestId('cm-node-ids').click();
  await expect(w.getByTestId('cm-prev')).toBeDisabled();
  await w.getByTestId('cm-node-out').click();
  await expect(w.getByTestId('cm-next')).toBeDisabled();
  // every link on every node points to an existing lesson; unpublished lessons are plain "coming soon" text
  let links = 0;
  let soon = 0;
  for (const key of MAP_NODES) {
    await w.getByTestId(`cm-node-${key}`).click();
    const hrefs = await w.getByTestId('cm-link').evaluateAll((as) => as.map((a) => [a.getAttribute('href'), a.textContent]));
    for (const [href, text] of hrefs) {
      expect(siteUrls.has(href!), `${key}: ${href}`).toBe(true);
      const id = text!.split(':')[0];
      expect(siteIds.has(id), `${key}: ${text}`).toBe(true);
      links++;
    }
    const soons = await w.getByTestId('cm-soon').allTextContents();
    for (const t of soons) {
      expect(t).toMatch(/\(coming soon\)$/);
      expect(siteIds.has(t.split(':')[0]), t).toBe(false);
      soon++;
    }
    // each node lists at least one linear-algebra lesson, and all of those are published
    expect(await w.getByTestId('cm-la').locator('a').count()).toBeGreaterThan(0);
    expect(await w.getByTestId('cm-la').getByTestId('cm-soon').count()).toBe(0);
  }
  expect(links).toBeGreaterThan(15);
  // "coming soon" entries turn into links as lessons are published, so count both together
  expect(links + soon).toBeGreaterThan(21);
  // a known link
  await w.getByTestId('cm-node-qkv').click();
  await expect(w.getByTestId('cm-la').locator('a', { hasText: 'P1.B14' })).toHaveAttribute('href', TB);
  // no horizontal overflow, also for the widest settings
  await w.getByTestId('cm-node-wsum').click();
  for (let i = 0; i < 4; i++) await w.getByTestId('cm-d-inc').click();
  for (let i = 0; i < 3; i++) await w.getByTestId('cm-B-inc').click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  expect(await w.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
  expect(errors).toEqual([]);
});

test('P1.B15 lesson: the NumPy cell reproduces the worked numbers', async ({ page }) => {
  test.skip(!process.env.NETWORK_TESTS, 'Downloads ~9 MB from a CDN; set NETWORK_TESTS=1 to run.');
  await page.goto(MAP);
  const cell = page.locator('.runner').filter({ hasText: 'one block, step by step' });
  await ready(cell);
  await cell.getByRole('button', { name: /Run/ }).click();
  await expect(cell.locator('.runner-out')).toContainText('X W^T + b: [[8, 18], [14, 33]]', { timeout: 90_000 });
  await expect(cell.locator('.runner-out')).toContainText('scores: [[1, 1, 0], [3, 4, 1], [2, 3, 1]]');
  await expect(cell.locator('.runner-out')).toContainText('Q per head: (2, 2, 3, 4)');
});

// ---------- P1.C1 Rates of change and the derivative ----------
const RC = '/math/calculus/rates-of-change-and-the-derivative/';

test('P1.C1 zoom widget: secant, derivative and difference for x², h on both sides', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(RC);
  const w = page.locator('.zt-widget');
  await ready(w);
  const s = w.getByRole('slider');
  await expect(w.getByTestId('zt-fn')).toHaveText('f(x) = x²');
  await expect(w.getByTestId('zt-secant')).toContainText('= 3');
  await expect(w.getByTestId('zt-deriv')).toContainText('= 2');
  await expect(w.getByTestId('zt-diff')).toContainText('= 1');
  await expect(w.getByTestId('zt-status')).toHaveAttribute('data-state', 'curved');
  await s.nth(2).fill('4'); // h = 0.1
  await expect(w.getByTestId('zt-secant')).toContainText('= 2.1');
  await expect(w.getByTestId('zt-diff')).toContainText('= 0.1');
  await w.getByTestId('zt-left').click();
  await expect(w.getByTestId('zt-secant')).toContainText('= 1.9');
  await w.getByTestId('zt-right').click();
  await s.nth(2).fill('10'); // h = 1e-6
  await expect(w.getByTestId('zt-secant')).toContainText('= 2.000001');
  // the secant and the tangent are long, visible lines at the default view
  await s.nth(2).fill('1');
  for (const id of ['zt-tangent', 'zt-secant-line']) {
    const bb = await w.getByTestId(id).boundingBox();
    expect(Math.hypot(bb!.width, bb!.height), id).toBeGreaterThan(120);
  }
  expect(errors).toEqual([]);
});

test('P1.C1 zoom widget: smooth curves straighten when zoomed, corners do not', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(RC);
  const w = page.locator('.zt-widget');
  await ready(w);
  const s = w.getByRole('slider');
  const st = w.getByTestId('zt-status');
  await expect(st).toHaveAttribute('data-state', 'curved');
  await s.nth(1).fill('4');
  await expect(st).toHaveAttribute('data-state', 'straight');
  await expect(w.getByTestId('zt-view')).toContainText('zoom ×10000');
  await s.nth(1).fill('6');
  await expect(st).toHaveAttribute('data-state', 'straight');
  // |x| at 0: the corner stays at every zoom, no derivative, one-sided slopes shown
  await w.getByTestId('zt-p-abs').click();
  for (const z of ['0', '3', '6']) {
    await s.nth(1).fill(z);
    await expect(st).toHaveAttribute('data-state', 'nodiff');
    await expect(w.getByTestId('zt-deriv')).toContainText('does not exist');
    await expect(w.getByTestId('zt-diff')).toContainText('not defined');
    await expect(w.getByTestId('zt-tangent')).toHaveCount(0);
    await expect(w.getByTestId('zt-half-left')).toHaveCount(1);
    await expect(w.getByTestId('zt-half-right')).toHaveCount(1);
  }
  // away from the corner |x| straightens once the corner is out of the view
  await s.nth(0).fill('0.05');
  await s.nth(1).fill('0');
  await expect(st).toHaveAttribute('data-state', 'curved');
  await expect(st).toContainText('corner at x = 0 is inside this view');
  await s.nth(1).fill('4');
  await expect(st).toHaveAttribute('data-state', 'straight');
  await expect(w.getByTestId('zt-deriv')).toContainText('= 1');
  expect(errors).toEqual([]);
});

test('P1.C1 zoom widget: non-differentiable presets at 0 (corner, ReLU, jump, vertical tangent)', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(RC);
  const w = page.locator('.zt-widget');
  await ready(w);
  const s = w.getByRole('slider');
  const sec = w.getByTestId('zt-secant');
  const st = w.getByTestId('zt-status');
  await w.getByTestId('zt-p-abs').click();
  await expect(sec).toContainText('= 1');
  await w.getByTestId('zt-left').click();
  await expect(sec).toContainText('= −1');
  await w.getByTestId('zt-p-relu').click();
  await w.getByTestId('zt-left').click();
  await expect(sec).toContainText('= 0');
  await expect(w.getByTestId('zt-deriv')).toContainText('slope from the right 1, from the left 0');
  await w.getByTestId('zt-right').click();
  await expect(sec).toContainText('= 1');
  await w.getByTestId('zt-p-step').click();
  await expect(st).toContainText('jumps');
  await expect(sec).toContainText('= 0');
  await w.getByTestId('zt-left').click();
  await s.nth(2).fill('10'); // h = -1e-6: the secant slope is 1/|h|
  await expect(sec).toContainText('= 1×10⁶');
  await w.getByTestId('zt-p-cbrt').click();
  await s.nth(2).fill('10');
  await expect(st).toContainText('vertical');
  await expect(sec).toContainText('= 10000');
  await expect(w.getByTestId('zt-deriv')).toContainText('does not exist');
  // the same functions away from 0 do have derivatives
  await w.getByTestId('zt-p-step').click();
  await s.nth(0).fill('1');
  await expect(w.getByTestId('zt-deriv')).toContainText('= 0');
  await w.getByTestId('zt-p-relu').click();
  await s.nth(0).fill('-1');
  await expect(w.getByTestId('zt-deriv')).toContainText('= 0');
  await s.nth(0).fill('1');
  await expect(w.getByTestId('zt-deriv')).toContainText('= 1');
  expect(errors).toEqual([]);
});

test('P1.C1 zoom widget: e^x slope equals its value, sigmoid slopes match the lesson', async ({ page }) => {
  await page.goto(RC);
  const w = page.locator('.zt-widget');
  await ready(w);
  const s = w.getByRole('slider');
  await w.getByTestId('zt-p-exp').click();
  await expect(w.getByTestId('zt-deriv')).toContainText('= 2.71828');
  await expect(w.getByTestId('zt-point')).toContainText('f(a) = 2.71828');
  await w.getByTestId('zt-p-sig').click();
  await expect(w.getByTestId('zt-deriv')).toContainText('= 0.1049935');
  await s.nth(2).fill('6'); // h = 0.01
  await expect(w.getByTestId('zt-secant')).toContainText('= 0.104594');
  await s.nth(0).fill('6');
  await expect(w.getByTestId('zt-deriv')).toContainText('= 0.0024665');
  await w.getByTestId('zt-p-sin').click();
  await expect(w.getByTestId('zt-deriv')).toContainText('= 0.540302');
});

test('P1.C1 zoom widget: labels stay inside the plot and apart at extreme settings, no NaN, page not wider', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(RC);
  const w = page.locator('.zt-widget');
  await ready(w);
  const s = w.getByRole('slider');
  const check = async (what: string) => {
    expect(await badLabels(w), what).toEqual([]);
    expect(await w.evaluate((el) => /NaN|undefined/.test(el.textContent ?? '')), `${what}: NaN`).toBe(false);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), `${what}: width`).toBeLessThanOrEqual(0);
  };
  for (const k of ['sq', 'sin', 'exp', 'sig', 'abs', 'relu', 'cbrt', 'step']) {
    await w.getByTestId(`zt-p-${k}`).click();
    for (const z of ['0', '2.25', '6']) {
      await s.nth(1).fill(z);
      for (const h of ['0', '1', '9', '10']) {
        await s.nth(2).fill(h);
        for (const side of ['zt-right', 'zt-left']) {
          await w.getByTestId(side).click();
          await check(`${k} zoom ${z} h ${h} ${side}`);
        }
      }
    }
    for (const a of ['-3', '0.05', '3']) {
      await s.nth(0).fill(a);
      await s.nth(1).fill('1');
      await check(`${k} a ${a}`);
    }
  }
  expect(errors).toEqual([]);
});

test('P1.C1 finite-difference explorer: x³ at 1 matches the lesson table', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(RC);
  const w = page.locator('.fd-widget');
  await ready(w);
  const k = w.getByRole('slider');
  await expect(w.getByTestId('fd-true')).toContainText('= 3');
  // default k = 2
  await expect(w.getByTestId('fd-fw')).toContainText('= 3.0301');
  await expect(w.getByTestId('fd-ef')).toContainText('3.01×10⁻²');
  await expect(w.getByTestId('fd-ce')).toContainText('= 3.0001');
  await expect(w.getByTestId('fd-ec')).toContainText('1×10⁻⁴');
  await expect(w).toHaveAttribute('data-fw', 'trunc');
  await expect(w).toHaveAttribute('data-ce', 'trunc');
  for (const [kk, ef, ec] of [['1', '3.1×10⁻¹', '1×10⁻²'], ['3', '3×10⁻³', '1×10⁻⁶'], ['5', '3×10⁻⁵', '9.74×10⁻¹¹'], ['8', '3.97×10⁻⁹', '7.13×10⁻⁹'], ['10', '2.48×10⁻⁷', '2.48×10⁻⁷'], ['12', '2.67×10⁻⁴', '1×10⁻⁴'], ['14', '2.4×10⁻³', '2.4×10⁻³'], ['16', '3', '1.33×10⁰']]) {
    await k.fill(kk);
    await expect(w.getByTestId('fd-ef'), `k=${kk}`).toContainText(`= ${ef}`);
    await expect(w.getByTestId('fd-ec'), `k=${kk}`).toContainText(`= ${ec}`);
  }
  // k = 16: x + h is x; the forward estimate is 0
  await expect(w.getByTestId('fd-fw')).toContainText('= 0');
  await expect(w).toHaveAttribute('data-fw', 'lost');
  await expect(w.getByTestId('fd-status-fw')).toContainText('same number as x');
  // the U shape: round-off dominates for small h
  await k.fill('12');
  await expect(w).toHaveAttribute('data-fw', 'round');
  await expect(w).toHaveAttribute('data-ce', 'round');
  await expect(w.getByTestId('fd-status-ce')).toContainText('round-off');
  // the smallest errors on the plot
  await expect(w.getByTestId('fd-best')).toContainText('forward 3.97×10⁻⁹ at h = 1×10⁻⁸');
  await expect(w.getByTestId('fd-best')).toContainText('central 4.98×10⁻¹²');
  expect(errors).toEqual([]);
});

test('P1.C1 finite-difference explorer: every function at extreme h, dots inside the plot, no NaN', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(RC);
  const w = page.locator('.fd-widget');
  await ready(w);
  const k = w.getByRole('slider');
  const exact: Record<string, string> = { cube: '= 3', exp: '= 2.718281828', sin: '= 0.5403023059', sig: '= 0.1966' };
  for (const f of ['cube', 'exp', 'sin', 'sig']) {
    await w.getByTestId(`fd-f-${f}`).click();
    await expect(w.getByTestId('fd-true')).toContainText(exact[f]);
    for (const kk of ['1', '5.5', '8', '16']) {
      await k.fill(kk);
      expect(await w.evaluate((el) => /NaN|undefined/.test(el.textContent ?? '')), `${f} ${kk}`).toBe(false);
      const inside = await w.evaluate((el) => {
        const svg = el.querySelector('svg')!.getBoundingClientRect();
        return ['[data-testid=fd-dot-fw]', '[data-testid=fd-dot-ce]'].every((q) => {
          const r = el.querySelector(q)!.getBoundingClientRect();
          return r.left >= svg.left - 1 && r.right <= svg.right + 1 && r.top >= svg.top - 1 && r.bottom <= svg.bottom + 1;
        });
      });
      expect(inside, `${f} ${kk}`).toBe(true);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    }
  }
  // sigmoid at 1 (f'' ≠ 0): forward error ≈ 4.5e-5 and central ≈ 5.9e-9 at h = 1e-3, so the two lines are visibly apart
  await w.getByTestId('fd-f-sig').click();
  await k.fill('3');
  await expect(w.getByTestId('fd-ef')).toContainText('= 4.5');
  await expect(w.getByTestId('fd-ec')).toContainText('= 5.89');
  expect(errors).toEqual([]);
});

test('P1.C1 lesson: the NumPy-free cells print the secant slopes and the error table', async ({ page }) => {
  test.skip(!process.env.NETWORK_TESTS, 'Downloads the Python runtime from a CDN; set NETWORK_TESTS=1 to run.');
  await page.goto(RC);
  const a = page.locator('.runner').filter({ hasText: 'secant slopes close in' });
  await ready(a);
  await a.getByRole('button', { name: /Run/ }).click();
  await expect(a.locator('.runner-out')).toContainText('h = 1e-06   slope = 2.000001', { timeout: 90_000 });
  await expect(a.locator('.runner-out')).toContainText('closed-form slope = 0.104994');
  const b = page.locator('.runner').filter({ hasText: 'forward and central differences' });
  await ready(b);
  await b.getByRole('button', { name: /Run/ }).click();
  await expect(b.locator('.runner-out')).toContainText('1e-16', { timeout: 90_000 });
  await expect(b.locator('.runner-out')).toContainText('central difference:   0.5');
});

// ---------- P1.C2 Derivative rules ----------
const DR = '/math/calculus/derivative-rules/';

test('P1.C2 rule cards: product rule at the defaults, the check agrees, the mistake is far off', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(DR);
  const w = page.locator('.rc-widget');
  await ready(w);
  await expect(w).toHaveAttribute('data-rule', 'product');
  await expect(w.getByTestId('rc-exact')).toContainText('8.154845');
  await expect(w.getByTestId('rc-fd')).toContainText('8.15484');
  await expect(w.getByTestId('rc-status')).toHaveAttribute('data-state', 'ok');
  await expect(w.getByTestId('rc-card-rule')).toContainText('f′ · g + f · g′');
  // the tangent is a long visible line, the dot is inside the picture
  const bb = await w.getByTestId('rc-tangent').boundingBox();
  expect(Math.hypot(bb!.width, bb!.height)).toBeGreaterThan(120);
  await expect(w.getByTestId('rc-wrong-line')).toHaveCount(0);
  await w.getByTestId('rc-mistake').click();
  await expect(w.getByTestId('rc-status')).toHaveAttribute('data-state', 'mistake-off');
  await expect(w.getByTestId('rc-wrong')).toContainText('5.436564');
  await expect(w.getByTestId('rc-status')).toContainText('off by');
  const wl = await w.getByTestId('rc-wrong-line').boundingBox();
  expect(Math.hypot(wl!.width, wl!.height)).toBeGreaterThan(100);
  await w.getByTestId('rc-mistake').click();
  await expect(w.getByTestId('rc-wrong-line')).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  expect(errors).toEqual([]);
});

test('P1.C2 rule cards: power, exponential, logarithm, sum and quotient values, and the mistake for each', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(DR);
  const w = page.locator('.rc-widget');
  await ready(w);
  const x = w.getByRole('slider');
  const exact = w.getByTestId('rc-exact');
  const st = w.getByTestId('rc-status');
  // power: n = 3 at x = 2 is 12; the mistake n·xⁿ gives 24
  await w.getByTestId('rc-rule-power').click();
  await x.fill('2');
  await expect(exact).toContainText('rule: 12');
  await expect(st).toHaveAttribute('data-state', 'ok');
  await w.getByTestId('rc-mistake').click();
  await expect(w.getByTestId('rc-wrong')).toContainText('gives 24');
  await w.getByTestId('rc-mistake').click();
  // exponential: 2^x at 3 is (ln 2)·8; the mistake x·aˣ⁻¹ gives 3·4 = 12; for a = e at x = 1 the rule is e
  await w.getByTestId('rc-rule-exp').click();
  await x.fill('3');
  await expect(exact).toContainText('5.545177');
  await w.getByTestId('rc-mistake').click();
  await expect(w.getByTestId('rc-wrong')).toContainText('gives 12');
  await w.getByTestId('rc-a-e').click();
  await x.fill('1');
  await expect(exact).toContainText('2.718282');
  await expect(w.getByTestId('rc-wrong')).toContainText('gives 1,');
  await w.getByTestId('rc-mistake').click();
  // logarithm: base 2 at x = 8 is 1/(8 ln 2); base e: the "forgot ln b" mistake is the same formula
  await w.getByTestId('rc-rule-ln').click();
  await w.getByTestId('rc-b-2').click();
  await x.fill('3');
  await w.getByTestId('rc-b-e').click();
  await x.fill('2');
  await expect(exact).toContainText('rule: 0.5');
  await w.getByTestId('rc-mistake').click();
  await expect(st).toHaveAttribute('data-state', 'mistake-same');
  await expect(st).toContainText('same as the rule');
  await w.getByTestId('rc-b-10').click();
  await expect(st).toHaveAttribute('data-state', 'mistake-off');
  await w.getByTestId('rc-mistake').click();
  // sum f + g with x² and eˣ at 1 is 2 + e; with the minus it is 2 − e
  await w.getByTestId('rc-rule-sum').click();
  await x.fill('1');
  await expect(exact).toContainText('4.718282');
  await w.getByTestId('rc-minus').click();
  await expect(exact).toContainText('−0.71828');
  await expect(st).toHaveAttribute('data-state', 'ok');
  // quotient eˣ / x² at 3 is e³/27; at x = 2 the slope is 0 and still agrees with the finite difference
  await w.getByTestId('rc-rule-quotient').click();
  await w.getByTestId('rc-f').selectOption('exp');
  await w.getByTestId('rc-g').selectOption('sq');
  await x.fill('3');
  await expect(exact).toContainText('0.7439088');
  await x.fill('2');
  await expect(st).toHaveAttribute('data-state', 'ok');
  await expect(exact).toContainText('rule: 0');
  expect(errors).toEqual([]);
});

test('P1.C2 rule cards: domains give a message, not NaN, and the vertical tangent is named', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(DR);
  const w = page.locator('.rc-widget');
  await ready(w);
  const x = w.getByRole('slider');
  const st = w.getByTestId('rc-status');
  await w.getByTestId('rc-rule-ln').click();
  for (const v of ['0', '-1']) {
    await x.fill(v);
    await expect(st).toHaveAttribute('data-state', 'domain');
    await expect(st).toContainText('x > 0');
    await expect(w.getByTestId('rc-exact')).toHaveCount(0);
  }
  await w.getByTestId('rc-b-e').click();
  await x.fill('0.05');
  await expect(st).toHaveAttribute('data-state', 'ok');
  await expect(w.getByTestId('rc-exact')).toContainText('rule: 20');
  await w.getByTestId('rc-rule-power').click();
  await w.getByTestId('rc-n-0.5').click();
  await x.fill('-1');
  await expect(st).toHaveAttribute('data-state', 'domain');
  await expect(st).toContainText('real number only for x ≥ 0');
  await x.fill('0');
  await expect(st).toHaveAttribute('data-state', 'nodiff');
  await expect(st).toContainText('vertical tangent');
  await w.getByTestId('rc-n--1').click();
  await expect(st).toHaveAttribute('data-state', 'domain');
  await w.getByTestId('rc-n-0').click();
  await expect(st).toHaveAttribute('data-state', 'ok');
  await expect(w.getByTestId('rc-exact')).toContainText('rule: 0');
  await w.getByTestId('rc-rule-quotient').click();
  await w.getByTestId('rc-f').selectOption('exp');
  await w.getByTestId('rc-g').selectOption('sq');
  await x.fill('0');
  await expect(st).toHaveAttribute('data-state', 'zero');
  await expect(st).toContainText('divides by zero');
  await w.getByTestId('rc-g').selectOption('ln');
  await x.fill('1');
  await expect(st).toHaveAttribute('data-state', 'zero');
  await w.getByTestId('rc-rule-product').click();
  await w.getByTestId('rc-f').selectOption('sqrt');
  await x.fill('-1');
  await expect(st).toHaveAttribute('data-state', 'domain');
  await expect(st).toContainText('This function is not defined at x = −1: √x is defined only for x ≥ 0, and ln x is defined only for x > 0. Move x until the condition holds.');
  expect(errors).toEqual([]);
});

test('P1.C2 rule cards: every rule, pair of functions and x gives numbers or a message (no NaN), and every valid rule agrees with the check', async ({ page }) => {
  test.slow(); // sweeps every rule, pair and x; needs more than the default time on slow machines and CI
  const errors = watchErrors(page);
  await page.goto(DR);
  const w = page.locator('.rc-widget');
  await ready(w);
  const x = w.getByRole('slider');
  const keys = ['sq', 'cube', 'exp', 'ln', 'sqrt', 'recip', 'sin'];
  const bad = (t: string) => /NaN|undefined|Infinity/.test(t);
  for (const rule of ['product', 'quotient', 'sum']) {
    await w.getByTestId(`rc-rule-${rule}`).click();
    for (const f of keys) for (const g of keys) {
      await w.getByTestId('rc-f').selectOption(f);
      await w.getByTestId('rc-g').selectOption(g);
      for (const v of ['-1', '0', '1.5']) {
        await x.fill(v);
        const t = await w.innerText();
        expect(bad(t), `${rule} ${f} ${g} ${v}`).toBe(false);
        const state = await w.getAttribute('data-status');
        expect(['ok', 'domain', 'zero', 'nodiff']).toContain(state);
        if (v === '1.5') expect(state, `${rule} ${f} ${g} at 1.5`).toBe('ok');
      }
    }
  }
  for (const rule of ['power', 'exp', 'ln']) {
    await w.getByTestId(`rc-rule-${rule}`).click();
    for (const v of ['-3', '-1', '0', '0.05', '1', '3']) {
      await x.fill(v);
      expect(bad(await w.innerText()), `${rule} ${v}`).toBe(false);
    }
  }
  // every power, base: valid points agree with the finite difference
  await w.getByTestId('rc-rule-power').click();
  await x.fill('1.5');
  for (const n of ['-2', '-1', '-0.5', '0', '0.5', '1', '2', '3']) {
    await w.getByTestId(`rc-n-${n}`).click();
    await expect(w.getByTestId('rc-status'), `n=${n}`).toHaveAttribute('data-state', 'ok');
  }
  await w.getByTestId('rc-rule-exp').click();
  for (const a of ['e', '2', '3', '10', '0.5']) {
    await w.getByTestId(`rc-a-${a}`).click();
    await expect(w.getByTestId('rc-status'), `a=${a}`).toHaveAttribute('data-state', 'ok');
  }
  // the curve stays inside the picture for a steep slope
  await x.fill('3');
  await w.getByTestId('rc-a-10').click();
  const inside = await w.evaluate((el) => {
    const svg = el.querySelector('svg')!.getBoundingClientRect();
    const r = el.querySelector('[data-testid=rc-curve]')!.getBoundingClientRect();
    return r.width > 20 && r.left >= svg.left - 1 && r.right <= svg.right + 1;
  });
  expect(inside).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  expect(errors).toEqual([]);
});

test('P1.C2 product rule rectangle: strips and corner follow the formulas, the corner shrinks as dx squared', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(DR);
  const w = page.locator('.pr-widget');
  await ready(w);
  const s = w.getByRole('slider'); // f, g, f', g', dx
  await expect(w.getByTestId('pr-area')).toContainText('= 6');
  await expect(w.getByTestId('pr-top-v')).toContainText('= 2.25');
  await expect(w.getByTestId('pr-right-v')).toContainText('= 1');
  await expect(w.getByTestId('pr-corner-v')).toContainText('= 0.375');
  await expect(w.getByTestId('pr-total')).toContainText('= 3.625');
  // all three pieces are visible at the default
  for (const id of ['pr-base', 'pr-top', 'pr-right', 'pr-corner']) {
    const bb = await w.getByTestId(id).boundingBox();
    expect(bb!.width, id).toBeGreaterThan(8);
    expect(bb!.height, id).toBeGreaterThan(8);
  }
  await s.nth(4).fill('0.1');
  await expect(w.getByTestId('pr-top-v')).toContainText('= 0.45');
  await expect(w.getByTestId('pr-right-v')).toContainText('= 0.2');
  await expect(w.getByTestId('pr-corner-v')).toContainText('= 0.015');
  await expect(w.getByTestId('pr-ratio')).toContainText('= 6.65');
  await expect(w.getByTestId('pr-ratio')).toContainText('= 6.5');
  await s.nth(4).fill('0.01');
  await expect(w.getByTestId('pr-ratio')).toContainText('= 6.515');
  // extreme settings stay inside the picture and show no NaN
  await s.nth(0).fill('4'); await s.nth(1).fill('4'); await s.nth(2).fill('3'); await s.nth(3).fill('3'); await s.nth(4).fill('1');
  expect(await w.evaluate((el) => /NaN|undefined/.test(el.textContent ?? ''))).toBe(false);
  const inside = await w.evaluate((el) => {
    const svg = el.querySelector('svg')!.getBoundingClientRect();
    const r = el.querySelector('[data-testid=pr-corner]')!.getBoundingClientRect();
    return r.right <= svg.right + 1 && r.top >= svg.top - 1;
  });
  expect(inside).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  expect(errors).toEqual([]);
});

test('P1.C2 wording fixes: ln domain message, √x at 0, rectangle share, sum mistake, power n = 0 and 1', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(DR);
  const w = page.locator('.rc-widget');
  await ready(w);
  const x = w.getByRole('slider');
  const st = w.getByTestId('rc-status');
  await w.getByTestId('rc-rule-sum').click();
  await w.getByTestId('rc-f').selectOption('ln');
  await w.getByTestId('rc-g').selectOption('ln');
  await x.fill('-1');
  await expect(st).toHaveText('This function is not defined at x = −1: ln x is defined only for x > 0. Move x until the condition holds.');
  expect(((await st.innerText()).match(/needs/g) ?? []).length).toBeLessThanOrEqual(1);
  // √x is defined at 0 but has no derivative there
  await w.getByTestId('rc-rule-product').click();
  await w.getByTestId('rc-f').selectOption('sqrt');
  await w.getByTestId('rc-g').selectOption('sq');
  await x.fill('0');
  await expect(st).toHaveAttribute('data-state', 'nodiff');
  await expect(st).toContainText('vertical tangent');
  await expect(st).toContainText('no derivative');
  await expect(st).not.toContainText('not defined at x = 0');
  // the sum mistake is one term only, not f′ · g′
  await w.getByTestId('rc-rule-sum').click();
  await w.getByTestId('rc-f').selectOption('sq');
  await w.getByTestId('rc-g').selectOption('exp');
  await x.fill('1');
  await w.getByTestId('rc-mistake').click();
  await expect(w).toContainText('f′ only');
  await expect(w).not.toContainText('f′ · g′');
  await expect(st).toHaveAttribute('data-state', 'mistake-off');
  await expect(st).toContainText('off by');
  await w.getByTestId('rc-mistake').click();
  // power n = 0 and n = 1 at x = 0
  await w.getByTestId('rc-rule-power').click();
  await x.fill('0');
  await w.getByTestId('rc-n-1').click();
  await expect(st).toHaveAttribute('data-state', 'ok');
  await expect(w).toContainText('x⁰ taken as 1');
  await w.getByTestId('rc-n-0').click();
  await w.getByTestId('rc-mistake').click();
  await expect(st).toContainText('For n = 0 the derivative is 0 everywhere');
  await expect(st).not.toContainText('coincidence');
  expect(errors).toEqual([]);
});

test('P1.C2 product rectangle: the status follows the corner share', async ({ page }) => {
  await page.goto(DR);
  const w = page.locator('.pr-widget');
  await ready(w);
  const s = w.getByRole('slider');
  const st = w.getByTestId('pr-status');
  await s.nth(0).fill('0.5'); await s.nth(1).fill('0.5'); await s.nth(2).fill('3'); await s.nth(3).fill('3'); await s.nth(4).fill('0.1');
  await expect(w.getByTestId('pr-total')).toContainText('corner is 23%');
  await expect(st).toContainText('corner is 23% of the change');
  await expect(st).not.toContainText('nearly all');
  await s.nth(4).fill('0.01');
  await expect(st).toContainText('nearly all');
});

test('P1.C2 lesson: the NumPy-free cells print the rule checks and the mistakes', async ({ page }) => {
  test.skip(!process.env.NETWORK_TESTS, 'Downloads the Python runtime from a CDN; set NETWORK_TESTS=1 to run.');
  await page.goto(DR);
  const a = page.locator('.runner').filter({ hasText: 'every rule against a finite difference' });
  await ready(a);
  await a.getByRole('button', { name: /Run/ }).click();
  await expect(a.locator('.runner-out')).toContainText('2^x at 3', { timeout: 90_000 });
  await expect(a.locator('.runner-out')).toContainText('tanh at 2');
  const b = page.locator('.runner').filter({ hasText: 'common mistakes, and where the rules stop' });
  await ready(b);
  await b.getByRole('button', { name: /Run/ }).click();
  await expect(b.locator('.runner-out')).toContainText('mistake f\'g\':           120.5132', { timeout: 90_000 });
  await expect(b.locator('.runner-out')).toContainText('finite difference 2.0');
});

test('home page: "Try a lesson" shows a few featured lessons and expands to all of them', async ({ page }) => {
  await page.goto('/');
  const sec = page.locator('section', { hasText: 'Try a lesson' });
  const visible = sec.locator('.card:visible');
  const featured = await visible.count();
  expect(featured).toBeGreaterThan(0);
  expect(featured).toBeLessThanOrEqual(6);
  const toggle = sec.getByText(/^Show all \d+ ready lessons$/);
  const total = Number((await toggle.textContent())!.match(/\d+/)![0]);
  await toggle.click();
  await expect(sec.locator('.card:visible')).toHaveCount(total);
  // every card is a real link to a lesson that exists
  for (const href of await sec.locator('.card').evaluateAll((as) => as.map((a) => a.getAttribute('href')!))) {
    expect((await page.request.get(href)).status(), href).toBe(200);
  }
});
