// P10.C6 helpers: RoPE scaling angles (P7.14 notation), Liu et al. (2023) table values,
// a window-with-sinks cache and the ring-attention schedule. No randomness anywhere.

export const D_K = 64; // head size, as in P7.14
export const PAIRS = D_K / 2; // 32 pairs
export const L_TRAIN = 2048; // training length used throughout the lesson
export const BASE = 10000;
export const SCALES = [2, 4, 8, 16] as const;
export const TWO_PI = 2 * Math.PI;

export type Method = 'plain' | 'pi' | 'ntk' | 'yarn';
export const METHODS: { id: Method; name: string }[] = [
  { id: 'plain', name: 'Plain' },
  { id: 'pi', name: 'Interpolation' },
  { id: 'ntk', name: 'NTK-aware' },
  { id: 'yarn', name: 'YaRN' },
];

/** theta_i = base^(-2i/d_k) */
export const theta = (i: number, base = BASE) => Math.pow(base, (-2 * i) / D_K);
/** wavelength 2 pi / theta_i, in positions */
export const wavelength = (i: number) => TWO_PI / theta(i);
/** NTK-aware base b' = b s^(d/(d-2)) (YaRN paper, Eq. 19) */
export const ntkBase = (s: number) => BASE * Math.pow(s, D_K / (D_K - 2));
/** YaRN ramp gamma(r), alpha = 1, beta = 32 (Llama family, YaRN paper Eq. 11) */
export const ramp = (r: number, alpha = 1, beta = 32) => (r < alpha ? 0 : r > beta ? 1 : (r - alpha) / (beta - alpha));
/** turns made over the training length by pair i: r = L / wavelength */
export const turnsInTraining = (i: number) => L_TRAIN / wavelength(i);

/** angle per position of pair i under a method and scale s */
export function thetaFor(method: Method, i: number, s: number): number {
  const th = theta(i);
  if (method === 'plain') return th;
  if (method === 'pi') return th / s;
  if (method === 'ntk') return theta(i, ntkBase(s));
  const g = ramp(turnsInTraining(i));
  return (1 - g) * (th / s) + g * th;
}

/** Is the angle of pair i at position m one the model showed in training? Angles are compared modulo 2 pi:
 * a pair that turned fully during training has shown every angle; a slower pair has shown only the arc
 * from 0 to L theta_i (as in P7.14). */
export function seenAngle(method: Method, i: number, s: number, m: number): boolean {
  const th = theta(i);
  const arc = L_TRAIN * th;
  if (arc >= TWO_PI) return true;
  const a = (m * thetaFor(method, i, s)) % TWO_PI;
  return a <= arc + 1e-12;
}

export function unseenPairs(method: Method, s: number, m: number): number[] {
  const out: number[] = [];
  for (let i = 0; i < PAIRS; i++) if (!seenAngle(method, i, s, m)) out.push(i);
  return out;
}

/** YaRN attention factor on the logits, 1/t = (0.1 ln s + 1)^2 (YaRN paper, Eq. 14 and 15) */
export const yarnLogitFactor = (s: number) => Math.pow(0.1 * Math.log(s) + 1, 2);

/** angle in radians reduced to [0, 2 pi) */
export const mod2pi = (a: number) => ((a % TWO_PI) + TWO_PI) % TWO_PI;

// ---------------------------------------------------------------------------------------------
// Liu et al. (2023), "Lost in the Middle", arXiv 2307.03172, Appendix G, Tables 5, 6 and 7
// (multi-document question answering, accuracy in percent) and Table 1 (closed-book and oracle).
// Index n means the document with the answer is at position n + 1.
export type LostModel = { id: string; name: string; closed: number; oracle: number };
export const LOST_MODELS: LostModel[] = [
  { id: 'claude', name: 'Claude-1.3', closed: 48.3, oracle: 76.1 },
  { id: 'claude100', name: 'Claude-1.3 (100K)', closed: 48.2, oracle: 76.4 },
  { id: 'gpt35', name: 'GPT-3.5-Turbo', closed: 56.1, oracle: 88.3 },
  { id: 'gpt3516', name: 'GPT-3.5-Turbo (16K)', closed: 56.0, oracle: 88.6 },
  { id: 'mpt', name: 'MPT-30B-Instruct', closed: 31.5, oracle: 81.9 },
  { id: 'longchat', name: 'LongChat-13B (16K)', closed: 35.0, oracle: 83.4 },
];
export const LOST_INDEX: Record<number, number[]> = {
  10: [0, 4, 9],
  20: [0, 4, 9, 14, 19],
  30: [0, 4, 9, 14, 19, 24, 29],
};
export const LOST: Record<number, Record<string, number[]>> = {
  10: {
    claude: [62.9, 58.3, 59.7],
    claude100: [63.1, 58.3, 59.7],
    gpt35: [76.8, 61.2, 62.4],
    gpt3516: [76.9, 61.0, 62.5],
    mpt: [60.2, 56.2, 59.7],
    longchat: [72.1, 58.9, 58.5],
  },
  20: {
    claude: [59.9, 55.9, 56.8, 57.2, 60.1],
    claude100: [59.8, 55.9, 57.0, 57.4, 60.0],
    gpt35: [75.8, 57.2, 53.8, 55.4, 63.2],
    gpt3516: [75.7, 57.3, 54.1, 55.4, 63.1],
    mpt: [53.7, 51.8, 52.2, 52.7, 56.3],
    longchat: [68.6, 57.4, 55.3, 52.5, 55.0],
  },
  // Table 7 has no row for the 4K-token GPT-3.5-Turbo (30 documents do not fit).
  30: {
    claude: [59.1, 55.1, 54.8, 55.7, 56.4, 56.2, 59.9],
    claude100: [59.1, 55.1, 54.9, 55.7, 56.6, 56.1, 60.0],
    gpt3516: [73.4, 55.1, 50.5, 50.9, 51.8, 54.9, 63.7],
    mpt: [51.6, 51.3, 51.2, 49.0, 49.6, 51.3, 54.1],
    longchat: [66.9, 54.8, 52.5, 52.9, 52.2, 51.3, 55.1],
  },
};
export const lostModels = (k: number) => LOST_MODELS.filter((m) => LOST[k][m.id]);

// ---------------------------------------------------------------------------------------------
// A toy cache for the sink demo: which of the first t tokens are kept, and the position used for each.
export type Policy = 'dense' | 'window' | 'sinks';
export const SINKS = 4;

export function cacheKept(t: number, policy: Policy, window: number): number[] {
  const all = Array.from({ length: t }, (_, j) => j);
  if (policy === 'dense' || t <= window) return all;
  if (policy === 'window') return all.slice(t - window);
  const keepSinks = Math.min(SINKS, t);
  return [...all.slice(0, keepSinks), ...all.slice(t - (window - keepSinks))];
}

// ---------------------------------------------------------------------------------------------
// Ring attention: host i holds query block i; at step t it holds key/value block (i - t) mod N.
export function ringBlock(host: number, step: number, n: number) {
  return (((host - step) % n) + n) % n;
}
/** cell state of host i and kv block j after `step` steps: 'done' before the step, 'now' during it */
export function ringCell(host: number, j: number, step: number, n: number, causal: boolean): 'masked' | 'done' | 'now' | 'later' {
  if (causal && j > host) return 'masked';
  for (let t = 0; t < n; t++) if (ringBlock(host, t, n) === j) return t < step ? 'done' : t === step ? 'now' : 'later';
  return 'later';
}
export const ringWork = (host: number, n: number, causal: boolean) => (causal ? host + 1 : n);

export const CHIPS = [
  { id: 'nvlink', name: 'A100 NVLink', tflops: 312, gbs: 300 },
  { id: 'ib', name: 'A100 InfiniBand', tflops: 312, gbs: 12.5 },
];
/** minimal block size c >= F / B of the Ring Attention paper (Section 3) */
export const minBlock = (tflops: number, gbs: number) => (tflops * 1e12) / (gbs * 1e9);
