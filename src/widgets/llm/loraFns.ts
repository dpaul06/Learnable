// P10.E3: pure functions of the LoRA rank lab (parameter counts and memory). No DOM here; the widget and the tests use them.

// ---- one layer: W is d x k (d outputs, k inputs); the update is B (d x r) times A (r x k) ----
export interface LayerShape { id: string; label: string; d: number; k: number }

// Shapes: the first two from the LoRA paper's setting (d_model = 12,288 for GPT-3 175B, Section 5.5/7), a 4,096 square one,
// and two of SmolLM2-135M (config.json of HuggingFaceTB/SmolLM2-135M, Apache-2.0): v_proj is 192 x 576, gate_proj is 1,536 x 576.
export const LAYERS: LayerShape[] = [
  { id: 'sq4096', label: '4,096 × 4,096 (7B-class attention)', d: 4096, k: 4096 },
  { id: 'gpt3', label: '12,288 × 12,288 (GPT-3 175B)', d: 12288, k: 12288 },
  { id: 'smolv', label: '192 × 576 (SmolLM2 value matrix)', d: 192, k: 576 },
  { id: 'smolgate', label: '1,536 × 576 (SmolLM2 gate matrix)', d: 1536, k: 576 },
];

export const fullParams = (d: number, k: number) => d * k;
export const loraParams = (d: number, k: number, r: number) => r * (d + k);
/** The rank at which B and A together hold as many numbers as W: r(d+k) = dk. Above it LoRA stores more than W. */
export const breakEvenRank = (d: number, k: number) => (d * k) / (d + k);
export const maxRank = (d: number, k: number) => Math.min(d, k);

// ---- a whole model: the shapes of the linear layers come from config.json ----
export type Mod = 'q' | 'k' | 'v' | 'o' | 'gate' | 'up' | 'down';
export const MODS: Mod[] = ['q', 'k', 'v', 'o', 'gate', 'up', 'down'];
export const MOD_NAME: Record<Mod, string> = { q: 'q_proj', k: 'k_proj', v: 'v_proj', o: 'o_proj', gate: 'gate_proj', up: 'up_proj', down: 'down_proj' };

export interface ModelCfg {
  id: string; label: string; hidden: number; layers: number; heads: number; kvHeads: number; inter: number; vocab: number; tied: boolean;
}
// Sources: config.json of each repository (HuggingFaceTB/SmolLM2-135M, HuggingFaceTB/SmolLM2-360M-Instruct: Apache-2.0;
// mistralai/Mistral-7B-v0.3: Apache-2.0).
export const MODELS: ModelCfg[] = [
  { id: 'smol135', label: 'SmolLM2-135M', hidden: 576, layers: 30, heads: 9, kvHeads: 3, inter: 1536, vocab: 49152, tied: true },
  { id: 'smol360', label: 'SmolLM2-360M', hidden: 960, layers: 32, heads: 15, kvHeads: 5, inter: 2560, vocab: 49152, tied: true },
  { id: 'mistral7b', label: 'Mistral-7B-v0.3', hidden: 4096, layers: 32, heads: 32, kvHeads: 8, inter: 14336, vocab: 32768, tied: false },
];

/** [outputs d, inputs k] of one module's weight matrix, as torch stores it (out, in). */
export function modShape(c: ModelCfg, m: Mod): [number, number] {
  const hd = c.hidden / c.heads;
  switch (m) {
    case 'q': return [c.heads * hd, c.hidden];
    case 'k': return [c.kvHeads * hd, c.hidden];
    case 'v': return [c.kvHeads * hd, c.hidden];
    case 'o': return [c.hidden, c.heads * hd];
    case 'gate': return [c.inter, c.hidden];
    case 'up': return [c.inter, c.hidden];
    case 'down': return [c.hidden, c.inter];
  }
}

export function linearParams(c: ModelCfg): number {
  return c.layers * MODS.reduce((s, m) => { const [d, k] = modShape(c, m); return s + d * k; }, 0);
}
/** All parameters: embeddings (and a separate output matrix if not tied), the linear layers, two norms per layer, the final norm. */
export function totalParams(c: ModelCfg): number {
  return c.vocab * c.hidden * (c.tied ? 1 : 2) + linearParams(c) + c.layers * 2 * c.hidden + c.hidden;
}
export function loraTotal(c: ModelCfg, r: number, mods: Mod[]): number {
  return c.layers * mods.reduce((s, m) => { const [d, k] = modShape(c, m); return s + loraParams(d, k, r); }, 0);
}

// ---- memory for training, with the conventions of P10.B4 (bytes per parameter), activations not counted ----
export const NF4_BITS = 4 + 0.127; // QLoRA Section 3: 4-bit values plus 0.127 bits per value for the quantization constants (block size 64, double quantization)
export interface Mem { weights: number; grads: number; optim: number; total: number }

/** Full fine-tuning, mixed precision with Adam (P10.B4): 2 + 2 + 12 = 16 bytes per parameter. */
export function memFull(c: ModelCfg): Mem {
  const N = totalParams(c);
  return sum(2 * N, 2 * N, 12 * N);
}
/** LoRA: frozen base in 16 bits (2 bytes), adapter weights in fp32 with fp32 gradients and Adam states: 4 + 4 + 8 = 16 bytes per trainable number. */
export function memLora(c: ModelCfg, r: number, mods: Mod[]): Mem {
  const N = totalParams(c), T = loraTotal(c, r, mods);
  return sum(2 * N + 4 * T, 4 * T, 8 * T);
}
/** QLoRA: the frozen linear layers at about 4.127 bits; embeddings and norms stay in 16 bits (an assumption of this calculator). */
export function memQlora(c: ModelCfg, r: number, mods: Mod[]): Mem {
  const N = totalParams(c), L = linearParams(c), T = loraTotal(c, r, mods);
  return sum(L * (NF4_BITS / 8) + (N - L) * 2 + 4 * T, 4 * T, 8 * T);
}
function sum(weights: number, grads: number, optim: number): Mem {
  return { weights, grads, optim, total: weights + grads + optim };
}

export function fmtInt(n: number): string { return Math.round(n).toLocaleString('en-US'); }
export function fmtPct(p: number): string {
  if (p >= 10) return `${p.toFixed(1)}%`;
  if (p >= 1) return `${p.toFixed(2)}%`;
  return `${p.toFixed(3)}%`;
}
export function fmtBytes(b: number): string {
  if (b >= 1e9) return `${(b / 1e9).toFixed(b >= 1e11 ? 0 : 1)} GB`;
  if (b >= 1e6) return `${(b / 1e6).toFixed(b >= 1e8 ? 0 : 1)} MB`;
  return `${(b / 1e3).toFixed(0)} KB`;
}
