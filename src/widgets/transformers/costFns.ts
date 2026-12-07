// P7.12 "The cost of attention": the formulas of the lesson, in one place, so that the widget and the page agree.
// Layout: a sequence of T tokens is (T, d_model); a batch is (N, T, d_model); the score table is (N, h, T, T).
// FLOPs count 2 per multiply-add. Memory is in bytes with 1 GB = 10^9 bytes (as in P1.G4).

export interface Cfg {
  T: number; // tokens per sequence
  d: number; // d_model
  h: number; // heads (d_k = d / h)
  L: number; // number of blocks
  N: number; // batch size
  b: number; // bytes per number: 2 (fp16 or bf16) or 4 (fp32)
  dropout: boolean; // attention-weight dropout and the two residual dropouts are on (training with p > 0)
}

export const T_STOPS = Array.from({ length: 11 }, (_, i) => 2 ** (7 + i)); // 128 ... 131,072

export interface Preset {
  id: string;
  name: string;
  d: number;
  h: number;
  L: number;
  b: number;
  note: string;
}

export const PRESETS: Preset[] = [
  { id: 'p711', name: "P7.11's GPT", d: 48, h: 4, L: 2, b: 4, note: 'the small character-level GPT of P7.11, stored as 32-bit numbers' },
  { id: 'base', name: 'Paper base shape', d: 512, h: 8, L: 6, b: 2, note: 'width 512, 8 heads, 6 blocks: the sizes of one stack of the 2017 base model (P7.9)' },
  { id: 'gpt2', name: 'GPT-2 small shape', d: 768, h: 12, L: 12, b: 2, note: 'width 768, 12 heads, 12 blocks (also the ViT-Base shape of P5.15)' },
];

export const D_OPTIONS = [48, 256, 512, 768, 1024, 2048, 4096];
export const L_OPTIONS = [1, 2, 6, 12, 24, 48];
export const N_OPTIONS = [1, 4, 16, 64];

export function headOptions(d: number): number[] {
  return [1, 2, 4, 8, 12, 16, 32, 64].filter((h) => d % h === 0 && d / h >= 8);
}

// ---- FLOPs (per forward pass of the L blocks, N sequences; embedding table and output head left out) ----
export const flopsProjections = (c: Cfg) => c.N * c.L * 8 * c.T * c.d * c.d; // W_Q, W_K, W_V, W_O
export const flopsFfn = (c: Cfg) => c.N * c.L * 16 * c.T * c.d * c.d; // d_ff = 4 d
export const flopsLinear = (c: Cfg) => flopsProjections(c) + flopsFfn(c); // 24 T d^2 per block
export const flopsQK = (c: Cfg) => c.N * c.L * 2 * c.T * c.T * c.d; // h heads, 2 T^2 d_k each
export const flopsAV = (c: Cfg) => c.N * c.L * 2 * c.T * c.T * c.d;
export const flopsPairs = (c: Cfg) => flopsQK(c) + flopsAV(c); // 4 T^2 d per block
export const pairShare = (c: Cfg) => c.T / (c.T + 6 * c.d); // 4T^2 d / (24 T d^2 + 4 T^2 d)
export const crossoverT = (d: number) => 6 * d;

// ---- memory ----
export const weightNumbers = (c: Cfg) => 12 * c.d * c.d * c.L; // the matrices of the blocks (biases and LayerNorm leave out)
export const weightBytes = (c: Cfg) => weightNumbers(c) * c.b;
export const oneTableEntries = (c: Cfg) => c.N * c.h * c.T * c.T; // (N, h, T, T)
export const oneTableBytes = (c: Cfg) => oneTableEntries(c) * c.b;
// Saved for the backward pass in a plain PyTorch block (measured in the lesson):
// without dropout the softmax output (b bytes per entry); with dropout also the 1-byte mask (CUDA GPU) and the dropped copy (2b + 1).
export const bytesPerTableEntrySaved = (c: Cfg) => (c.dropout ? 2 * c.b + 1 : c.b);
export const savedTableBytes = (c: Cfg) => c.L * oneTableEntries(c) * bytesPerTableEntrySaved(c);
// Everything else saved per block: 16 numbers per (token, d_model) entry, plus two 1-byte dropout masks with dropout. (1 byte per mask entry on a CUDA GPU; a CPU run measured 4.)
export const savedOtherBytes = (c: Cfg) => c.L * c.N * c.T * c.d * (c.dropout ? 16 * c.b + 2 : 16 * c.b);
export const savedBytes = (c: Cfg) => savedTableBytes(c) + savedOtherBytes(c);
export const totalBytes = (c: Cfg) => weightBytes(c) + savedBytes(c);

// T at which the saved tables equal the other saved activations: N h T^2 e_t = N T d e_o
export const tableOvertakesOther = (c: Cfg) => (c.d * (c.dropout ? 16 * c.b + 2 : 16 * c.b)) / (c.h * bytesPerTableEntrySaved(c));
// T at which the saved tables equal the weights: L N h T^2 e_t = 12 d^2 L b
export const tableOvertakesWeights = (c: Cfg) => c.d * Math.sqrt((12 * c.b) / (c.N * c.h * bytesPerTableEntrySaved(c)));

export const GPU_GB = [4, 16, 80];
export const fits = (c: Cfg, gb: number) => totalBytes(c) <= gb * 1e9;

// ---- text ----
const UNITS_B = ['B', 'KB', 'MB', 'GB', 'TB', 'PB', 'EB', 'ZB'];
function sig(x: number): string {
  return Number(x.toPrecision(3)).toLocaleString('en-US', { maximumFractionDigits: 3 });
}
export function fmtBytes(x: number): string {
  if (!(x >= 0) || !isFinite(x)) return '0 B';
  let i = 0;
  let v = x;
  while (v >= 999.5 && i < UNITS_B.length - 1) {
    v /= 1000;
    i++;
  }
  return `${sig(v)} ${UNITS_B[i]}`;
}
const UNITS_F = ['FLOPs', 'KFLOPs', 'MFLOPs', 'GFLOPs', 'TFLOPs', 'PFLOPs', 'EFLOPs', 'ZFLOPs'];
export function fmtFlops(x: number): string {
  if (!(x >= 0) || !isFinite(x)) return '0 FLOPs';
  let i = 0;
  let v = x;
  while (v >= 999.5 && i < UNITS_F.length - 1) {
    v /= 1000;
    i++;
  }
  return `${sig(v)} ${UNITS_F[i]}`;
}
export const fmtInt = (x: number) => Math.round(x).toLocaleString('en-US');
export const pct = (x: number) => `${Math.round(x * 100)}%`;

// ---- writing without a cache (the lesson's generation section) ----
// Writing n tokens from a one-token start, one token per pass: pass t reads the whole prefix of t tokens.
export const positionsNoCache = (n: number) => (n * (n + 1)) / 2; // sum of t
export const pairsNoCache = (n: number) => (n * (n + 1) * (2 * n + 1)) / 6; // sum of t^2
export const pairsWithCache = (n: number) => (n * (n + 1)) / 2; // the new token against t tokens: sum of t
