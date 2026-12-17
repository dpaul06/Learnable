import { test, expect, chromium, type Page, type Locator } from '@playwright/test';
import { readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PHONE_MS } from './phone-budget';
import { makeSound, framePower, summarise, hzToMel, melToHz, melFilterbank, frameCount, nfftFor, RATE, WINDOWS_MS, SOUNDS, COLS, ROWS } from '../src/widgets/electives/spectrogramFns';

const URL = '/electives/speech-and-audio/';
const LESSON = 'src/content/lessons/electives/speech-and-audio/index.mdx';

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
const root = (page: Page) => page.locator('[data-testid="ls-root"]');
const t = (w: Locator, id: string) => w.locator(`[data-testid="${id}"]`);
const attr = (w: Locator, name: string) => w.getAttribute(name);

function collapse(path: string) {
  let out = '', prev = '';
  for (const s of path) { if (s !== prev && s !== '-') out += s; prev = s; }
  return out;
}
function product(alphabet: string, n: number): string[] {
  let acc = [''];
  for (let i = 0; i < n; i++) acc = acc.flatMap((a) => [...alphabet].map((c) => a + c));
  return acc;
}
function wer(ref: string, hyp: string) {
  const r = ref.split(' '), h = hyp.split(' ');
  const d = Array.from({ length: r.length + 1 }, (_, i) => Array.from({ length: h.length + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)));
  for (let i = 1; i <= r.length; i++) for (let j = 1; j <= h.length; j++) d[i][j] = Math.min(d[i - 1][j - 1] + (r[i - 1] !== h[j - 1] ? 1 : 0), d[i - 1][j] + 1, d[i][j - 1] + 1);
  return d[r.length][h.length] / r.length;
}

test.describe('P11.2 arithmetic and functions', () => {
  test('the numbers of the lesson', () => {
    expect(30 * 16000).toBe(480000);
    expect(2 ** 16).toBe(65536);
    expect(Math.round(20 * Math.log10(2 ** 16) * 10) / 10).toBe(96.3);
    expect(Math.round(20 * Math.log10(2) * 100) / 100).toBe(6.02);
    expect(16000 - 9000).toBe(7000);
    // frames
    expect([1 + Math.floor((16000 - 400) / 160), 1 + Math.floor((32000 - 400) / 160), 32000 / 160]).toEqual([98, 198, 200]);
    expect(frameCount(32000, 400, 160)).toBe(198);
    expect(400 / 2 + 1).toBe(201);
    expect(16000 / 400).toBe(40);
    // windows
    expect(WINDOWS_MS.map((m) => (m * RATE) / 1000)).toEqual([160, 400, 800, 1600, 3200]);
    expect(WINDOWS_MS.map((m) => RATE / ((m * RATE) / 1000))).toEqual([100, 40, 20, 10, 5]);
    expect(16000 / 3200).toBe(5);
    // mel
    expect([1000, 4000, 8000].map((f) => Math.round(hzToMel(f) * 10) / 10)).toEqual([1000, 2146.1, 2840]);
    expect(Math.round(hzToMel(2000) * 10) / 10).toBe(1521.4);
    expect(Math.round(melToHz(hzToMel(3000)))).toBe(3000);
    // wav2vec 2.0 encoder
    const ks = [10, 3, 3, 3, 3, 2, 2], st = [5, 2, 2, 2, 2, 2, 2];
    const out = (n: number) => ks.reduce((m, k, i) => Math.floor((m - k) / st[i]) + 1, n);
    expect(st.reduce((a, b) => a * b, 1)).toBe(320);
    expect([out(16000), out(48000), out(480000)]).toEqual([49, 149, 1499]);
    let rf = 1, jump = 1;
    ks.forEach((k, i) => { rf += (k - 1) * jump; jump *= st[i]; });
    expect(rf).toBe(400);
    expect(Math.round((1 - 0.935 ** 10) * 1000) / 1000).toBe(0.489);
    expect(320 * 320).toBe(102400);
    expect(960 * 60 / 10).toBe(5760);
    // CTC
    expect(collapse('hh-eell-llo-')).toBe('hello');
    expect(collapse('hhelllooooo')).toBe('helo');
    expect(collapse('-aa-a-')).toBe('aa');
    const p = { a: 0.4, '-': 0.6 } as Record<string, number>;
    const tot: Record<string, number> = {};
    for (const path of product('a-', 2)) tot[collapse(path)] = (tot[collapse(path)] ?? 0) + p[path[0]] * p[path[1]];
    expect(Math.round(tot['a'] * 100) / 100).toBe(0.64);
    expect(Math.round(tot[''] * 100) / 100).toBe(0.36);
    const four = product('ab-', 4);
    expect([four.length, four.filter((x) => collapse(x) === 'ab').length, four.filter((x) => collapse(x) === 'aa').length]).toEqual([81, 15, 5]);
    expect(product('a-', 3).filter((x) => collapse(x) === 'a').length).toBe(6);
    // WER
    expect(Math.round(wer('the cat sat on the mat', 'the cat sit on mat') * 1000) / 1000).toBe(0.333);
    expect(wer('yes', 'oh yes yes yes')).toBe(3);
    expect(wer('Hello, world!', 'hello world')).toBe(1);
    expect(wer('book a table for two', 'book table for two please')).toBe(0.4);
    expect(wer('turn the lights off now', 'turn lights of now please')).toBe(0.6);
  });

  test('the spectrogram functions: a tone, two close tones, a chord, noise, the filterbank', () => {
    const tone = makeSound('tone');
    for (const ms of WINDOWS_MS) {
      const win = (ms * RATE) / 1000;
      const s = summarise(framePower((i) => tone[20000 + i], win, nfftFor(win)), RATE, nfftFor(win));
      expect(s.hz, `${ms} ms`).toBe(1000);
      expect(s.db).toBeGreaterThan(-6.5);
      expect(s.db).toBeLessThan(-5.5); // amplitude 0.5 is -6.02 dB below a full-scale sine
      expect(s.peaks).toBe(1);
    }
    const two = makeSound('two');
    // the readout averages the last five frames (a 10 ms hop), so that the beat between two close tones does not flicker
    const peaksAt = (ms: number, start: number) => {
      const win = Math.round((ms * RATE) / 1000), nf = nfftFor(win);
      const mean = new Float32Array(nf / 2 + 1);
      for (let j = 0; j < 5; j++) { const p = framePower((i) => two[start + j * 160 + i], win, nf); for (let k = 0; k < mean.length; k++) mean[k] += p[k] / 5; }
      return summarise(mean, RATE, nf).peaks;
    };
    for (const start of [20000, 20050, 20100, 30000]) {
      expect(peaksAt(10, start), `10 ms at ${start}`).toBe(1);
      expect(peaksAt(25, start), `25 ms at ${start}`).toBe(1);
      expect(peaksAt(50, start), `50 ms at ${start}`).toBe(2);
      expect(peaksAt(100, start), `100 ms at ${start}`).toBe(2);
      expect(peaksAt(200, start), `200 ms at ${start}`).toBe(2);
    }
    const chord = makeSound('chord');
    expect(summarise(framePower((i) => chord[20000 + i], 400, 1024), RATE, 1024).peaks).toBe(3);
    const noise = makeSound('noise');
    expect(summarise(framePower((i) => noise[20000 + i], 512, 1024), RATE, 1024).peaks).toBeGreaterThan(12);
    const vowel = makeSound('vowel');
    const vp = (ms: number) => { const win = Math.round((ms * RATE) / 1000); return summarise(framePower((i) => vowel[20000 + i], win, nfftFor(win)), RATE, nfftFor(win)); };
    expect(vp(100).peaks).toBeGreaterThan(8); // the harmonics of 120 Hz are separate lines for a long window
    expect(Math.min(vp(100).hz % 120, 120 - (vp(100).hz % 120))).toBeLessThan(10); // the loudest one is a multiple of 120 Hz
    const silent = summarise(framePower(() => 0, 512, 1024), RATE, 1024);
    expect(silent.peaks).toBe(0);
    expect(silent.db).toBeLessThan(-100);
    const fb = melFilterbank(RATE, 1024);
    expect(fb.bands).toBe(80);
    expect(fb.weights[0].length).toBe(513);
    expect(Math.round(fb.edges[1] * 10) / 10).toBe(22.1);
    expect(Math.round(fb.edges[80] * 10) / 10).toBe(7733.5);
    for (const w of fb.weights) expect(Math.abs(w.reduce((a, b) => a + b, 0) - 1)).toBeLessThan(1e-4);
    for (const s of SOUNDS) expect(makeSound(s.id).length).toBe(64000);
  });
});

test.describe('P11.2 widget', () => {
  test('the microphone is never requested until its button is pressed, and the privacy text is on the page', async ({ page }) => {
    await page.addInitScript(() => {
      (window as unknown as { __gum: number }).__gum = 0;
      Object.defineProperty(navigator, 'mediaDevices', {
        configurable: true,
        value: { getUserMedia: async () => { (window as unknown as { __gum: number }).__gum++; throw new DOMException('denied', 'NotAllowedError'); } },
      });
    });
    const errors = watchErrors(page);
    await page.goto(URL);
    const w = root(page);
    await ready(w);
    await expect(t(w, 'ls-privacy')).toContainText('not recorded, saved or sent anywhere');
    await expect(w).toHaveAttribute('data-source', 'demo');
    await expect(w).toHaveAttribute('data-mic', 'off');
    for (const id of ['ls-sound-vowel', 'ls-win-200', 'ls-scale-mel', 'ls-run', 'ls-run']) await t(w, id).click();
    await page.waitForTimeout(400);
    expect(await page.evaluate(() => (window as unknown as { __gum: number }).__gum)).toBe(0);
    await t(w, 'ls-mic').click();
    await expect(t(w, 'ls-micmsg')).toContainText('was not allowed');
    expect(await page.evaluate(() => (window as unknown as { __gum: number }).__gum)).toBe(1);
    await expect(w).toHaveAttribute('data-mic', 'error');
    await t(w, 'ls-sound-tone').click();
    await expect(w).toHaveAttribute('data-source', 'demo');
    expect(errors.filter((e) => !/denied|NotAllowed/i.test(e))).toEqual([]);
  });

  test('demo sounds: the tone is at 1,000 Hz, the sweep moves, pause stops the picture, the readouts follow the window', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(URL);
    const w = root(page);
    await ready(w);
    await expect(w).toHaveAttribute('data-sound', 'sweep');
    await expect(w).toHaveAttribute('data-running', 'true');
    // the sweep moves
    await expect.poll(async () => Number(await attr(w, 'data-frames')), { timeout: 5000 }).toBeGreaterThan(310);
    const a = Number(await attr(w, 'data-peak-hz'));
    await page.waitForTimeout(900);
    const b = Number(await attr(w, 'data-peak-hz'));
    expect(Math.abs(a - b)).toBeGreaterThan(100);
    expect(Math.min(a, b)).toBeGreaterThan(150);
    expect(Math.max(a, b)).toBeLessThan(4100);
    // pause freezes
    await t(w, 'ls-run').click();
    await expect(w).toHaveAttribute('data-running', 'false');
    const f0 = await attr(w, 'data-frames');
    await page.waitForTimeout(400);
    expect(await attr(w, 'data-frames')).toBe(f0);
    // tone
    await t(w, 'ls-sound-tone').click();
    await expect(w).toHaveAttribute('data-peak-hz', '1000');
    await expect(t(w, 'ls-loud')).toContainText('1,000 Hz at -6 dB');
    // readouts for each window
    const steps = ['100', '40', '20', '10', '5'];
    const samples = ['160', '400', '800', '1,600', '3,200'];
    for (const [i, ms] of WINDOWS_MS.entries()) {
      await t(w, `ls-win-${ms}`).click();
      await expect(w).toHaveAttribute('data-win', String(ms));
      await expect(t(w, 'ls-winread')).toHaveText(`${ms} ms = ${samples[i]} samples`);
      await expect(t(w, 'ls-step')).toHaveText(`${steps[i]} Hz`);
      await expect(w).toHaveAttribute('data-peak-hz', '1000');
    }
    expect(errors).toEqual([]);
  });

  test('two close tones: one peak for 10 and 25 ms, two for 50 ms and more; clicks and noise and the vowel give their pictures', async ({ page }) => {
    await page.goto(URL);
    const w = root(page);
    await ready(w);
    await t(w, 'ls-sound-two').click();
    await t(w, 'ls-run').click(); // pause
    await t(w, 'ls-win-10').click();
    await expect(w).toHaveAttribute('data-peaks', '1');
    await t(w, 'ls-win-25').click();
    await expect(w).toHaveAttribute('data-peaks', '1');
    await t(w, 'ls-win-50').click();
    await expect(w).toHaveAttribute('data-peaks', '2');
    await t(w, 'ls-win-200').click();
    await expect(w).toHaveAttribute('data-peaks', '2');
    await expect(t(w, 'ls-desc')).toContainText('Two tones at 1,000 Hz and 1,075 Hz');
    await t(w, 'ls-sound-noise').click();
    await expect(t(w, 'ls-peaks')).toHaveText('many');
    await t(w, 'ls-sound-vowel').click();
    await expect(t(w, 'ls-desc')).toContainText('vowel-like sound');
    await t(w, 'ls-sound-clicks').click();
    await expect(t(w, 'ls-desc')).toContainText('A short click every quarter of a second');
  });

  test('the picture: the tone is a bright row at the right height, in linear and in mel scale', async ({ page }) => {
    await page.goto(URL);
    const w = root(page);
    await ready(w);
    await t(w, 'ls-sound-tone').click();
    await t(w, 'ls-run').click();
    await t(w, 'ls-win-50').click();
    const brightestRow = () => page.evaluate(([cols, rows]) => {
      const c = document.querySelector('[data-testid="ls-canvas"]') as HTMLCanvasElement;
      const d = c.getContext('2d')!.getImageData(cols - 10, 0, 1, rows).data;
      let best = 0, row = -1;
      for (let y = 0; y < rows; y++) { const v = d[y * 4] + d[y * 4 + 1] + d[y * 4 + 2]; if (v > best) { best = v; row = y; } }
      const total = (() => { const all = c.getContext('2d')!.getImageData(0, 0, cols, rows).data; let s = 0; for (let i = 0; i < all.length; i += 4) s += all[i] + all[i + 1] + all[i + 2]; return s; })();
      return { row, total };
    }, [COLS, ROWS]);
    const lin = await brightestRow();
    expect(lin.total).toBeGreaterThan(1000);
    // 1,000 Hz of 8,000 Hz: 12.5% up from the bottom
    expect(Math.abs(lin.row - ROWS * (1 - 1000 / 8000))).toBeLessThanOrEqual(6);
    await t(w, 'ls-scale-mel').click();
    await expect(w).toHaveAttribute('data-scale', 'mel');
    const mel = await brightestRow();
    expect(Math.abs(mel.row - ROWS * (1 - hzToMel(1000) / hzToMel(8000)))).toBeLessThanOrEqual(6);
    await expect(w.locator('.ls-yaxis')).toContainText('1 kHz');
    await expect(w.locator('.ls-yaxis')).toContainText('4 kHz');
    await t(w, 'ls-scale-linear').click();
    await expect(w.locator('.ls-yaxis')).toContainText('8 kHz');
    await expect(t(w, 'ls-canvas')).toHaveAttribute('aria-label', /linear frequency scale up to 8,000 hertz, 50 millisecond window/);
    // zoom: 1,000 Hz is half way up when pitches up to 2 kHz are shown
    await t(w, 'ls-zoom-low').click();
    await expect(w).toHaveAttribute('data-zoom', 'low');
    await expect(w.locator('.ls-yaxis')).toContainText('1.5 kHz');
    const zoomed = await brightestRow();
    expect(Math.abs(zoomed.row - ROWS / 2)).toBeLessThanOrEqual(5);
    await t(w, 'ls-scale-mel').click();
    const zm = await brightestRow();
    expect(Math.abs(zm.row - ROWS * (1 - hzToMel(1000) / hzToMel(2000)))).toBeLessThanOrEqual(8);
    await expect(t(w, 'ls-canvas')).toHaveAttribute('aria-label', /mel frequency scale up to 2,000 hertz/);
  });

  test('keyboard: the pills work with Enter and Space and show their state', async ({ page }) => {
    await page.goto(URL);
    const w = root(page);
    await ready(w);
    await t(w, 'ls-win-100').focus();
    await page.keyboard.press('Space');
    await expect(t(w, 'ls-win-100')).toHaveAttribute('aria-pressed', 'true');
    await t(w, 'ls-scale-mel').focus();
    await page.keyboard.press('Enter');
    await expect(t(w, 'ls-scale-mel')).toHaveAttribute('aria-pressed', 'true');
    await t(w, 'ls-range').focus();
    await page.keyboard.press('ArrowLeft');
    await expect(t(w, 'ls-range-out')).toHaveText('65 dB');
  });

  test('Lite Mode: the picture is full and still until Play is pressed', async ({ page }) => {
    await page.goto(URL);
    const w = root(page);
    await ready(w);
    await expect(w).toHaveAttribute('data-running', 'true');
    await page.evaluate(() => { document.documentElement.dataset.lite = 'true'; window.dispatchEvent(new Event('lml-lite-change')); });
    await expect(w).toHaveAttribute('data-running', 'false');
    await expect(t(w, 'ls-lite')).toContainText('Lite Mode');
    const f0 = await attr(w, 'data-frames');
    await page.waitForTimeout(400);
    expect(await attr(w, 'data-frames')).toBe(f0);
    await t(w, 'ls-run').click();
    await expect(w).toHaveAttribute('data-running', 'true');
  });

  test('phone width: nothing sticks out of the widget, and updates take under the phone budget at 4x CPU slowdown', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto(URL);
    const w = root(page);
    await ready(w);
    const wide = () => page.evaluate(() => {
      const r0 = document.querySelector('[data-testid="ls-root"]') as HTMLElement;
      const box = r0.getBoundingClientRect();
      const out: string[] = [];
      for (const el of r0.querySelectorAll<HTMLElement>('*')) {
        const r = el.getBoundingClientRect();
        if (r.width > 0 && (r.right > box.right + 0.5 || r.left < box.left - 0.5)) out.push(String(el.className?.baseVal ?? el.className ?? el.tagName));
      }
      return out;
    });
    for (const s of ['vowel', 'two', 'noise']) {
      for (const win of [10, 200]) for (const sc of ['linear', 'mel']) {
        await t(w, `ls-sound-${s}`).click();
        await t(w, `ls-win-${win}`).click();
        await t(w, `ls-scale-${sc}`).click();
        expect(await wide(), `${s} ${win} ${sc}`).toEqual([]);
      }
    }
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    const time = (id: string) => page.evaluate(async (tid) => {
      const t0 = performance.now();
      (document.querySelector(`[data-testid="${tid}"]`) as HTMLElement).click();
      await new Promise((r) => requestAnimationFrame(() => r(null)));
      return performance.now() - t0;
    }, id);
    const dt: number[] = [];
    for (const id of ['ls-sound-chord', 'ls-sound-vowel', 'ls-win-200', 'ls-win-10', 'ls-scale-mel', 'ls-scale-linear', 'ls-win-50', 'ls-zoom-low']) dt.push(await time(id));
    const dr = await page.evaluate(async () => {
      const el = document.querySelector('[data-testid="ls-range"]') as HTMLInputElement;
      const t0 = performance.now();
      el.value = '40';
      el.dispatchEvent(new Event('input', { bubbles: true }));
      await new Promise((r) => requestAnimationFrame(() => r(null)));
      return performance.now() - t0;
    });
    dt.push(dr);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    console.log(`P11.2 widget at 4x slowdown (ms): chord ${dt[0].toFixed(0)}, vowel ${dt[1].toFixed(0)}, 200 ms ${dt[2].toFixed(0)}, 10 ms ${dt[3].toFixed(0)}, mel ${dt[4].toFixed(0)}, linear ${dt[5].toFixed(0)}, 50 ms ${dt[6].toFixed(0)}, zoom ${dt[7].toFixed(0)}, range ${dt[8].toFixed(0)}`);
    for (const d of dt) expect(d).toBeLessThan(PHONE_MS);
  });
});

function tinyWav(freq: number, seconds: number, rate = 48000) {
  const n = rate * seconds;
  const buf = Buffer.alloc(44 + n * 2);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * 2, 4); buf.write('WAVE', 8); buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22); buf.writeUInt32LE(rate, 24); buf.writeUInt32LE(rate * 2, 28);
  buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34); buf.write('data', 36); buf.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) buf.writeInt16LE(Math.round(0.5 * 32767 * Math.sin((2 * Math.PI * freq * i) / rate)), 44 + i * 2);
  return buf;
}
const wavPath = join(tmpdir(), 'p11-2-fake-mic-1000hz.wav');
writeFileSync(wavPath, tinyWav(1000, 3));
// Web Audio needs a working audio output: on a machine whose sound server has only a dummy sink, Chrome's
// AudioContext reports 'running' but its clock never moves, so no microphone samples arrive. Such a machine
// cannot test the sound path, so those tests are skipped there (with this message) instead of failing.
async function audioClockRuns(page: Page) {
  return page.evaluate(async () => {
    const ac = new AudioContext();
    await ac.resume();
    const t0 = ac.currentTime;
    await new Promise((r) => setTimeout(r, 600));
    const moved = ac.currentTime > t0;
    await ac.close();
    return moved;
  });
}
const NO_AUDIO = 'this machine has no working audio output, so Web Audio does not run and the sound path cannot be tested here';

test.describe('P11.2 microphone path with Chrome\'s fake microphone', () => {
  test('after the button, the microphone is drawn (a 1,000 Hz test file), and Stop releases it', async () => {
    const base = `http://localhost:${process.env.TEST_PORT || 4322}`;
    const browser = await chromium.launch({
      channel: 'chrome',
      args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-audio-capture=${wavPath}`, '--autoplay-policy=no-user-gesture-required'],
    });
    try {
      const context = await browser.newContext({ baseURL: base, permissions: ['microphone'] });
      const page = await context.newPage();
      const errors = watchErrors(page);
      await page.goto(URL);
      test.skip(!(await audioClockRuns(page)), NO_AUDIO);
      const w = root(page);
      await ready(w);
      await t(w, 'ls-mic').click();
      await expect(w).toHaveAttribute('data-mic', 'on', { timeout: 10_000 });
      await expect(w).toHaveAttribute('data-source', 'mic');
      await expect.poll(async () => Math.abs(Number(await attr(w, 'data-peak-hz')) - 1000) < 50, { timeout: 10_000 }).toBe(true);
      await expect(t(w, 'ls-micmsg')).toContainText('nothing is kept or sent');
      await t(w, 'ls-mic-stop').click();
      await expect(w).toHaveAttribute('data-mic', 'off');
      await expect(t(w, 'ls-micmsg')).toContainText('released');
      expect(errors).toEqual([]);
    } finally {
      await browser.close();
    }
  });
});

test.describe('P11.2 the microphone is released whenever the page says it is', () => {
  const launch = () => chromium.launch({
    channel: 'chrome',
    args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-audio-capture=${wavPath}`, '--autoplay-policy=no-user-gesture-required'],
  });
  // wraps getUserMedia: remembers every stream (to check that its tracks end) and can delay the answer (the permission prompt)
  const spy = (delayMs: number) => `(() => {
    const orig = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    window.__streams = [];
    navigator.mediaDevices.getUserMedia = async (c) => {
      await new Promise((r) => setTimeout(r, ${delayMs}));
      const st = await orig(c);
      window.__streams.push(st);
      return st;
    };
  })();`;
  const live = (page: import('@playwright/test').Page) => page.evaluate(() => (window as any).__streams.flatMap((s: MediaStream) => s.getTracks()).filter((t: MediaStreamTrack) => t.readyState === 'live').length);
  async function open(delayMs = 0) {
    const browser = await launch();
    const context = await browser.newContext({ baseURL: `http://localhost:${process.env.TEST_PORT || 4322}`, permissions: ['microphone'] });
    const page = await context.newPage();
    await page.addInitScript(spy(delayMs));
    await page.goto(URL);
    const w = root(page);
    await ready(w);
    return { browser, page, w };
  }
  async function micOn(page: import('@playwright/test').Page, w: ReturnType<typeof root>) {
    await t(w, 'ls-mic').click();
    await expect(w).toHaveAttribute('data-mic', 'on', { timeout: 10_000 });
    expect(await live(page)).toBeGreaterThan(0);
  }

  test('choosing a demo sound while the microphone is on stops it (the tracks end)', async () => {
    const { browser, page, w } = await open();
    try {
      await micOn(page, w);
      await t(w, 'ls-sound-tone').click();
      await expect(w).toHaveAttribute('data-mic', 'off');
      await expect(w).toHaveAttribute('data-source', 'demo');
      expect(await live(page)).toBe(0);
    } finally { await browser.close(); }
  });

  test('Stop while the browser is still asking for permission cancels the start', async () => {
    const { browser, page, w } = await open(1500);
    try {
      await t(w, 'ls-mic').click();
      await expect(w).toHaveAttribute('data-mic', 'asking');
      await t(w, 'ls-mic-stop').click();
      await expect(w).toHaveAttribute('data-mic', 'off');
      await page.waitForTimeout(3000);
      await expect(w).toHaveAttribute('data-mic', 'off');
      expect(await live(page)).toBe(0);
    } finally { await browser.close(); }
  });

  test('there is no Pause while the microphone is on, and Lite Mode releases it', async () => {
    const { browser, page, w } = await open();
    try {
      await micOn(page, w);
      await expect(t(w, 'ls-run')).toHaveCount(0);
      await page.evaluate(() => { document.documentElement.dataset.lite = 'true'; window.dispatchEvent(new Event('lml-lite-change')); });
      await expect(w).toHaveAttribute('data-mic', 'off');
      expect(await live(page)).toBe(0);
    } finally { await browser.close(); }
  });

  test('hiding the tab releases the microphone, and Stop clears what was heard', async () => {
    const { browser, page, w } = await open();
    try {
      test.skip(!(await audioClockRuns(page)), NO_AUDIO);
      await micOn(page, w);
      await expect.poll(async () => Number(await attr(w, 'data-frames')) > 20).toBe(true);
      await page.evaluate(() => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
      await expect(w).toHaveAttribute('data-mic', 'off');
      await expect(t(w, 'ls-micmsg')).toContainText('tab was hidden');
      expect(await live(page)).toBe(0);
      await expect(t(w, 'ls-micmsg')).toContainText('cleared');
      await expect(w).toHaveAttribute('data-peak-db', '-120');
    } finally { await browser.close(); }
  });
});

test.describe('P11.2 lesson text', () => {
  test('every runnable cell fits (36 characters) and the static code fits (38, or 33 inside tabs)', async ({ page }) => {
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
    for (const i of info) expect(i.max).toBeLessThanOrEqual(36);
    expect(info[2].indented).toBe(true);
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
    for (const s of ['480,000', '65,536', '96 dB', '7,000 Hz', '201 bins', '40 Hz', '100 Hz', '5 Hz', '75 Hz apart', '1,000 mel', '2,146 mel', '2,840 mel', '37.2 Hz', '22.1 Hz',
      'hello', 'helo', '0.64', '0.36', '81 paths', '149 frames', '102,400', '0.065', '49%', 'K=100', '5,760', '16.3/25.2', '9.1/15.6', '6.9/12.9', '4.8/8.2', '2.9/5.8', '2.6/4.9', '2.0/4.0', '1.8/3.3',
      '4.7/7.6', '4.6/6.8', '680,000', '117,000', '125,000', '99 languages', '1,500 positions', '39 million', '1,550 million', '29.9', '9.0', '55.2%', '29.3', '12.8',
      'unsupervised pre-training or self-teaching methods', 'innocuous differences in transcript style', 'entirely unrelated to the actual audio', '1,521.4', '0.333', '3.0', '0.6',
      'Baevski', 'Hsu', 'Radford', 'Graves', 'Stevens, Volkmann and Newman', 'Tacotron 2', 'P8.14', 'P10.E7', 'P7.15', 'P7.10']) {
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

  test('quiz options: the correct option is neither the longest (ties count) nor the shortest in every question, and no explanation uses a position word', () => {
    const src = readFileSync(LESSON, 'utf8');
    const quiz = src.slice(src.indexOf('<Quiz'), src.indexOf(']} />'));
    const blocks = quiz.split('options: [').slice(1);
    expect(blocks.length).toBe(3);
    let shortest = 0;
    for (const blk of blocks) {
      const opts = [...blk.split('],')[0].matchAll(/^\s+"(.*)",\s*$/gm)].map((m) => m[1].length);
      expect(opts.length).toBe(4);
      const c = opts[0];
      expect(c).toBeLessThan(Math.max(...opts));
      expect(opts.filter((x) => x === c).length).toBe(1);
      if (c === Math.min(...opts)) shortest++;
    }
    expect(shortest).toBeLessThan(blocks.length);
    expect(quiz).not.toMatch(/\b(first|second|third|fourth|last) option\b/i);
    expect(quiz).not.toMatch(/\b(both|all of the above)\b/i);
  });
});
