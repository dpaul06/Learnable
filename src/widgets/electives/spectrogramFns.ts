// P11.2: the arithmetic of the spectrogram widget, kept apart from the Svelte file so tests can check it.
// Everything here is plain TypeScript: synthetic sounds, a Hann window, a radix-2 FFT, the mel scale and a
// triangular mel filterbank, a colour map, and a peak finder. No audio device is touched in this file.
import { mulberry32 } from '../probability/dice';

export const RATE = 16000; // samples per second of the demo sounds (the usual rate of speech models)
export const LOOP_S = 4; // seconds in one loop of a demo sound
export const HOP_MS = 10; // distance between two frames (Whisper uses 10 ms too)
export const COLS = 300; // frames shown: 3 s
export const NFFT = 4096; // the longest zero-padded length (this only smooths the picture)
/** FFT length for a window of `win` samples: the window is zero-padded to the next of 1,024, 2,048 or 4,096 points. */
export const nfftFor = (win: number) => (win > 2048 ? 4096 : win > 1024 ? 2048 : 1024);
export const WINDOWS_MS = [10, 25, 50, 100, 200] as const;
export const MEL_BANDS = 80; // as in Whisper
export const ROWS = 240; // pixel rows of the picture (80 mel bands are drawn three rows each)

export type SoundId = 'tone' | 'two' | 'chord' | 'sweep' | 'vowel' | 'clicks' | 'noise';
export type SoundInfo = { id: SoundId; label: string; what: string };

export const SOUNDS: SoundInfo[] = [
  { id: 'tone', label: 'Tone', what: 'A pure tone at 1,000 Hz. The picture is one thin horizontal line at 1,000 Hz.' },
  { id: 'two', label: 'Two close tones', what: 'Two tones at 1,000 Hz and 1,075 Hz, 75 Hz apart. A short window shows one thick line. A long window shows two lines.' },
  { id: 'chord', label: 'Chord', what: 'Three tones at 523, 784 and 1,047 Hz, the notes C, G and C an octave higher. Three horizontal lines.' },
  { id: 'sweep', label: 'Sweep', what: 'A tone that glides from 200 Hz up to 4,000 Hz in four seconds and then starts again. A diagonal line.' },
  { id: 'vowel', label: 'Vowel', what: 'A vowel-like sound: a buzz at 120 Hz with its harmonics (the evenly spaced lines) shaped by two resonances that glide from an "ah" to an "ee" and back. The bright patches move.' },
  { id: 'clicks', label: 'Clicks', what: 'A short click every quarter of a second. A short window shows thin vertical lines. A long window smears each click into a wide bar.' },
  { id: 'noise', label: 'Noise', what: 'Random noise with every frequency present. The picture is a grainy blur, with no lines.' },
];

// ---------- synthetic sounds ----------

const TWO_PI = 2 * Math.PI;

const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));

function gauss(x: number, c: number, s: number): number {
  const z = (x - c) / s;
  return Math.exp(-0.5 * z * z);
}

/** Formants (resonances) of the vowel-like sound at position u in [0, 1]: "ah" (u = 0) to "ee" (u = 1). */
export function formants(u: number): [number, number, number] {
  return [700 - 400 * u, 1100 + 1200 * u, 2600];
}

const soundCache = new Map<string, Float32Array>();
/** The same as makeSound, but made once and kept (do not change the returned array). */
export function getSound(id: SoundId): Float32Array {
  let x = soundCache.get(id);
  if (!x) { x = makeSound(id); soundCache.set(id, x); }
  return x;
}

/** One loop of a demo sound: LOOP_S seconds at `rate`, peak amplitude about 0.5. Deterministic. */
export function makeSound(id: SoundId, rate = RATE, seconds = LOOP_S): Float32Array {
  const n = Math.round(rate * seconds);
  const x = new Float32Array(n);
  const sine = (f: number, a: number) => {
    for (let i = 0; i < n; i++) x[i] += a * Math.sin((TWO_PI * f * i) / rate);
  };
  if (id === 'tone') sine(1000, 0.5);
  else if (id === 'two') { sine(1000, 0.25); sine(1075, 0.25); }
  else if (id === 'chord') { sine(523, 0.17); sine(784, 0.17); sine(1047, 0.17); }
  else if (id === 'sweep') {
    const f0 = 200, f1 = 4000;
    for (let i = 0; i < n; i++) {
      const t = i / rate;
      x[i] = 0.5 * Math.sin(TWO_PI * (f0 * t + ((f1 - f0) * t * t) / (2 * seconds)));
    }
  } else if (id === 'clicks') {
    const gap = Math.round(rate * 0.25);
    for (let s = Math.round(rate * 0.1) + 50; s < n; s += gap) for (let k = 0; k < 2 && s + k < n; k++) x[s + k] = 0.8;
  } else if (id === 'noise') {
    const r = mulberry32(2024);
    for (let i = 0; i < n; i++) x[i] = 0.3 * (2 * r() - 1);
  } else {
    // vowel: harmonics of f0 weighted by the resonances, amplitudes interpolated every 10 ms
    const f0 = 120;
    const K = Math.floor(7500 / f0);
    // sin(2 pi k f0 n / rate) only takes `period` different values (400 for 120 Hz at 16,000 Hz): look them up
    const g0 = gcd(rate, f0), period = rate / g0, step = f0 / g0;
    const table = new Float32Array(period);
    for (let i = 0; i < period; i++) table[i] = Math.sin((TWO_PI * i) / period);
    const block = Math.round(rate * 0.01);
    const amp = (k: number, t: number) => {
      const u = 0.5 - 0.5 * Math.cos((TWO_PI * t) / seconds);
      const [a, b, c] = formants(u);
      const f = k * f0;
      return gauss(f, a, 110) + 0.7 * gauss(f, b, 160) + 0.3 * gauss(f, c, 220);
    };
    let prev = Array.from({ length: K }, (_, j) => amp(j + 1, 0));
    for (let s = 0; s < n; s += block) {
      const next = Array.from({ length: K }, (_, j) => amp(j + 1, (s + block) / rate));
      const len = Math.min(block, n - s);
      for (let j = 0; j < K; j++) {
        for (let i = 0; i < len; i++) {
          const g = prev[j] + ((next[j] - prev[j]) * i) / block;
          x[s + i] += g * table[(step * (j + 1) * (s + i)) % period];
        }
      }
      prev = next;
    }
    let peak = 0;
    for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(x[i]));
    for (let i = 0; i < n; i++) x[i] = (0.5 * x[i]) / peak;
  }
  return x;
}

// ---------- window, FFT ----------

/** Hann window of n points (the periodic form used for spectrograms). */
export function hann(n: number): Float32Array {
  const w = new Float32Array(n);
  for (let i = 0; i < n; i++) w[i] = 0.5 - 0.5 * Math.cos((TWO_PI * i) / n);
  return w;
}

const fftTables = new Map<number, { rev: Uint32Array; cos: Float32Array; sin: Float32Array }>();
function tables(n: number) {
  let t = fftTables.get(n);
  if (!t) {
    const bits = Math.log2(n);
    const rev = new Uint32Array(n);
    for (let i = 0; i < n; i++) {
      let r = 0;
      for (let b = 0; b < bits; b++) if (i & (1 << b)) r |= 1 << (bits - 1 - b);
      rev[i] = r;
    }
    const cos = new Float32Array(n / 2), sin = new Float32Array(n / 2);
    for (let i = 0; i < n / 2; i++) { cos[i] = Math.cos((TWO_PI * i) / n); sin[i] = -Math.sin((TWO_PI * i) / n); }
    t = { rev, cos, sin };
    fftTables.set(n, t);
  }
  return t;
}

/** In-place radix-2 FFT of (re, im); the length must be a power of two. */
export function fft(re: Float32Array, im: Float32Array): void {
  const n = re.length;
  const { rev, cos, sin } = tables(n);
  for (let i = 0; i < n; i++) {
    const j = rev[i];
    if (j > i) { const a = re[i]; re[i] = re[j]; re[j] = a; const b = im[i]; im[i] = im[j]; im[j] = b; }
  }
  for (let size = 2; size <= n; size <<= 1) {
    const half = size >> 1, step = n / size;
    for (let s = 0; s < n; s += size) {
      for (let k = 0, w = 0; k < half; k++, w += step) {
        const i = s + k, j = i + half;
        const tr = re[j] * cos[w] - im[j] * sin[w];
        const ti = re[j] * sin[w] + im[j] * cos[w];
        re[j] = re[i] - tr; im[j] = im[i] - ti;
        re[i] += tr; im[i] += ti;
      }
    }
  }
}

const scratch = new Map<number, { re: Float32Array; im: Float32Array }>();
const windows = new Map<number, Float32Array>();

/**
 * Power spectrum of one windowed frame: `win` samples starting at `get(0)`, Hann window, zero-padded to `nfft`.
 * Scaled so that a full-scale sine (amplitude 1) on a bin has power 1 (0 dB). Returns nfft/2 + 1 values.
 */
export function framePower(get: (i: number) => number, win: number, nfft = NFFT): Float32Array {
  let s = scratch.get(nfft);
  if (!s) { s = { re: new Float32Array(nfft), im: new Float32Array(nfft) }; scratch.set(nfft, s); }
  let w = windows.get(win);
  if (!w) { w = hann(win); windows.set(win, w); }
  s.re.fill(0); s.im.fill(0);
  let sum = 0;
  for (let i = 0; i < win; i++) { s.re[i] = get(i) * w[i]; sum += w[i]; }
  fft(s.re, s.im);
  const out = new Float32Array(nfft / 2 + 1);
  const norm = 1 / ((sum / 2) * (sum / 2));
  for (let k = 0; k < out.length; k++) out[k] = (s.re[k] * s.re[k] + s.im[k] * s.im[k]) * norm;
  return out;
}

export const toDb = (p: number) => 10 * Math.log10(p + 1e-12);

// ---------- mel scale ----------

/** The common formula m = 2595 log10(1 + f/700) (one of several variants in use). */
export const hzToMel = (f: number) => 2595 * Math.log10(1 + f / 700);
export const melToHz = (m: number) => 700 * (Math.pow(10, m / 2595) - 1);

export type Filterbank = { bands: number; edges: number[]; weights: Float32Array[]; first: number[]; last: number[] };

/** Triangular mel filterbank over the bins of an `nfft`-point FFT at sampling rate `rate`; each band is divided by the sum of its weights. */
export function melFilterbank(rate: number, nfft = NFFT, bands = MEL_BANDS): Filterbank {
  const bins = nfft / 2 + 1;
  const top = hzToMel(rate / 2);
  const edges: number[] = [];
  for (let i = 0; i < bands + 2; i++) edges.push(melToHz((top * i) / (bands + 1)));
  const weights: Float32Array[] = [];
  const first: number[] = [], last: number[] = []; // the range of bins where a band has weight (the rest are zero)
  for (let b = 0; b < bands; b++) {
    const lo = edges[b], c = edges[b + 1], hi = edges[b + 2];
    const w = new Float32Array(bins);
    let sum = 0;
    for (let k = 0; k < bins; k++) {
      const f = (k * rate) / nfft;
      const v = Math.max(0, Math.min((f - lo) / (c - lo), (hi - f) / (hi - c)));
      w[k] = v; sum += v;
    }
    if (sum > 0) for (let k = 0; k < bins; k++) w[k] /= sum;
    let a = 0, z = bins - 1;
    while (a < bins - 1 && w[a] === 0) a++;
    while (z > a && w[z] === 0) z--;
    first.push(a); last.push(z);
    weights.push(w);
  }
  return { bands, edges, weights, first, last };
}

export function applyMel(power: Float32Array, fb: Filterbank): Float32Array {
  const out = new Float32Array(fb.bands);
  for (let b = 0; b < fb.bands; b++) {
    const w = fb.weights[b];
    let s = 0;
    for (let k = fb.first[b]; k <= fb.last[b]; k++) s += w[k] * power[k];
    out[b] = s;
  }
  return out;
}

/**
 * The picture's rows (bottom row first), in dB, for the pitches from 0 to `fmax` Hz: linear in frequency (the loudest bin in
 * each row's range) or on the mel scale (each row shows the mel band that holds its pitch).
 */
export function rowsFromPower(power: Float32Array, scale: 'linear' | 'mel', fb: Filterbank, rate: number, fmax: number): Float32Array {
  const rows = new Float32Array(ROWS);
  const bins = power.length;
  const binHz = rate / ((bins - 1) * 2);
  if (scale === 'mel') {
    const m = applyMel(power, fb);
    const top = hzToMel(fmax), full = hzToMel(rate / 2);
    for (let r = 0; r < ROWS; r++) {
      const f = melToHz(((r + 0.5) / ROWS) * top);
      const band = Math.max(0, Math.min(fb.bands - 1, Math.round((hzToMel(f) / full) * (fb.bands + 1)) - 1));
      rows[r] = toDb(m[band]);
    }
  } else {
    for (let r = 0; r < ROWS; r++) {
      const a = Math.min(bins - 2, Math.floor(((r / ROWS) * fmax) / binHz));
      const b = Math.min(bins - 1, Math.max(a + 1, Math.ceil((((r + 1) / ROWS) * fmax) / binHz)));
      let m = 0;
      for (let k = a; k < b; k++) if (power[k] > m) m = power[k];
      rows[r] = toDb(m);
    }
  }
  return rows;
}

/** Tick positions for the vertical axis: fraction of the height from the bottom, for a frequency, when pitches up to `fmax` are shown. */
export function yFraction(f: number, scale: 'linear' | 'mel', fmax: number): number {
  return scale === 'mel' ? hzToMel(f) / hzToMel(fmax) : f / fmax;
}

// ---------- peaks and colours ----------

/**
 * The loudest frequency of a power spectrum (Hz and dB) and the number of separate peaks within 20 dB of it.
 * Two local maxima count as separate when the dip between them is deeper than 3 dB below the lower of the two.
 */
export function summarise(power: Float32Array, rate: number, nfft = NFFT) {
  let best = 0;
  for (let k = 1; k < power.length - 1; k++) if (power[k] > power[best]) best = k;
  const top = power[best];
  const maxima: number[] = [];
  if (top > 1e-9) for (let k = 1; k < power.length - 1; k++) if (power[k] > power[k - 1] && power[k] >= power[k + 1] && power[k] > top * 0.01) maxima.push(k);
  const kept: number[] = [];
  for (const k of maxima) {
    const last = kept[kept.length - 1];
    if (last === undefined) { kept.push(k); continue; }
    let valley = Infinity;
    for (let j = last; j <= k; j++) valley = Math.min(valley, power[j]);
    if (valley < 0.5 * Math.min(power[last], power[k])) kept.push(k);
    else if (power[k] > power[last]) kept[kept.length - 1] = k;
  }
  return { hz: (best * rate) / nfft, db: toDb(top), peaks: kept.length };
}

// A "magma"-like colour map (data colours, not the site palette), 256 entries.
const STOPS: [number, number, number][] = [[0, 0, 4], [59, 15, 112], [140, 41, 129], [222, 73, 104], [254, 159, 109], [252, 253, 191]];
export const COLORS: Uint8ClampedArray = (() => {
  const lut = new Uint8ClampedArray(256 * 3);
  for (let i = 0; i < 256; i++) {
    const t = (i / 255) * (STOPS.length - 1);
    const a = Math.min(STOPS.length - 2, Math.floor(t)), f = t - a;
    for (let c = 0; c < 3; c++) lut[i * 3 + c] = STOPS[a][c] + (STOPS[a + 1][c] - STOPS[a][c]) * f;
  }
  return lut;
})();

/** Colour index 0..255 of a level in dB for a picture that shows `range` dB below 0 dB. */
export const colorIndex = (db: number, range: number) => Math.max(0, Math.min(255, Math.round(((db + range) / range) * 255)));

// ---------- the samples the picture is made of ----------

/** Number of frames that fit in `wrote` samples for a window and hop of the given sizes (no padding). */
export const frameCount = (wrote: number, win: number, hop: number) => (wrote < win ? 0 : 1 + Math.floor((wrote - win) / hop));
