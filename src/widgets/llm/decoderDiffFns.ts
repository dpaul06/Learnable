// P10.C1: parameter counts and step definitions for the "2017 block to modern block" diff widget.
// Every number is computed here from the width; tests compare them with an independent Python count.

export type Flags = {
  pre: boolean;        // pre-norm (norm at the start of each sub-layer) instead of post-norm
  finalNorm: boolean;  // one norm before the unembedding
  rms: boolean;        // RMSNorm instead of LayerNorm
  swiglu: boolean;     // SwiGLU MLP instead of a ReLU MLP of width 4d
  rope: boolean;       // rotary positions inside attention instead of positions added at the input
  bias: boolean;       // biases in the linear layers
  gqa: boolean;        // grouped K/V heads
};

export type Shape = { d: number; heads: number; headDim: number; kvHeads: number; note: string };

// 512: the size of the 2017 base model (P7.7). 768: the width of GPT-2 small. 2048 and 4096: the widths of TinyLlama and
// Llama 3 8B, whose real head counts are used (32 heads with 4 and 8 K/V heads). K/V head counts at 512 and 768 are demo choices.
export const SHAPES: Shape[] = [
  { d: 512, heads: 8, headDim: 64, kvHeads: 2, note: 'the base size of the 2017 paper; 2 K/V heads is a demo choice' },
  { d: 768, heads: 12, headDim: 64, kvHeads: 4, note: 'the width of GPT-2 small; 4 K/V heads is a demo choice' },
  { d: 2048, heads: 32, headDim: 64, kvHeads: 4, note: 'the width and head counts of TinyLlama (32 heads, 4 K/V heads)' },
  { d: 4096, heads: 32, headDim: 128, kvHeads: 8, note: 'the width and head counts of Llama 3 8B; its MLP size is 14,336, not the 11,008 the rule gives here' },
];

/** SwiGLU hidden size as in LLaMA's code: int(2/3 * 4d), rounded up to a multiple of 256. */
export function swigluHidden(d: number, multiple = 256): number {
  const h = Math.floor((2 * (4 * d)) / 3);
  return multiple * Math.ceil(h / multiple);
}

export type Counts = { attnW: number; mlpW: number; biases: number; norms: number; total: number; hidden: number; kvDim: number };

export function blockCounts(s: Shape, f: Flags): Counts {
  const d = s.d;
  const kvDim = (f.gqa ? s.kvHeads : s.heads) * s.headDim;
  const hidden = f.swiglu ? swigluHidden(d) : 4 * d;
  const attnW = 2 * d * d + 2 * d * kvDim; // W_Q and W_O are d x d; W_K and W_V are d x kvDim
  const mlpW = f.swiglu ? 3 * d * hidden : 2 * d * hidden;
  const attnB = f.bias ? 2 * d + 2 * kvDim : 0;
  const mlpB = f.bias ? (f.swiglu ? 2 * hidden + d : hidden + d) : 0;
  const norms = 2 * (f.rms ? d : 2 * d); // two norms per block; LayerNorm has gain and bias, RMSNorm only a gain
  return { attnW, mlpW, biases: attnB + mlpB, norms, total: attnW + mlpW + attnB + mlpB + norms, hidden, kvDim };
}

export function finalNormParams(s: Shape, f: Flags): number {
  return f.finalNorm ? (f.rms ? s.d : 2 * s.d) : 0;
}

export type Part = 'norm1' | 'attn' | 'norm2' | 'mlp' | 'normF';

export type Step = {
  short: string;
  title: string;
  changed: Part[];
  flags: Flags;
  why: string;
  source: string;
};

const F0: Flags = { pre: false, finalNorm: false, rms: false, swiglu: false, rope: false, bias: true, gqa: false };

export const STEPS: Step[] = [
  {
    short: 'start', title: 'The 2017 block', changed: [], flags: F0,
    why: 'Post-norm (a LayerNorm after each addition), a ReLU feed-forward layer of width 4d, sinusoidal positions added at the input, and a bias in every linear layer (the baseline counts them as P7.7 does). At d = 512 a block has 3,152,384 parameters.',
    source: 'Vaswani et al. 2017, Sections 3.1, 3.3 and 3.5',
  },
  {
    short: 'pre-LN', title: 'Post-norm to pre-norm', changed: ['norm1', 'norm2'], flags: { ...F0, pre: true },
    why: 'The norm moves from after each addition to the start of each sub-layer, so the stream itself is never normalized. Xiong et al. show well-behaved gradients at initialization for pre-norm and, in their experiments, comparable results without warm-up. The LLaMA paper gives training stability as its reason. No parameters change.',
    source: 'Xiong et al. 2020; Touvron et al. 2023, Section 2.2',
  },
  {
    short: 'final norm', title: 'A norm before the output', changed: ['normF'], flags: { ...F0, pre: true, finalNorm: true },
    why: 'Nothing normalizes the stream after the last block, so one more norm is placed before the unembedding. It is outside the blocks, so it is counted once for the whole model.',
    source: 'GPT-2 code (ln_f); LLaMA code (self.norm); P10.A4',
  },
  {
    short: 'RMSNorm', title: 'LayerNorm to RMSNorm', changed: ['norm1', 'norm2', 'normF'], flags: { ...F0, pre: true, finalNorm: true, rms: true },
    why: 'Divide by the root mean square and skip the mean subtraction and the shift. Zhang and Sennrich suppose that re-centering is not needed, and report comparable performance with 7% to 64% less running time on their tasks. Each norm keeps one gain per number, so it has d parameters instead of 2d.',
    source: 'Zhang and Sennrich 2019, abstract and Eq. 4',
  },
  {
    short: 'SwiGLU', title: 'ReLU MLP to SwiGLU', changed: ['mlp'], flags: { ...F0, pre: true, finalNorm: true, rms: true, swiglu: true },
    why: 'The MLP has three matrices: a gate, an up map and a down map, with SiLU on the gate. Three matrices at width 4d would be too many, so the hidden size is 2/3 of 4d to keep the weights about equal (LLaMA rounds it up to a multiple of 256). Shazeer reports lower held-out log-perplexity at equal parameters on T5, and writes “we offer no explanation”.',
    source: 'Shazeer 2020, Sections 2 to 4; Touvron et al. 2023, Section 2.2',
  },
  {
    short: 'RoPE', title: 'Positions inside attention', changed: ['attn'], flags: { ...F0, pre: true, finalNorm: true, rms: true, swiglu: true, rope: true },
    why: 'The position vector at the input is dropped. Instead each query and key is turned by an angle that depends on its position, inside every attention layer. The angles come from a formula, so the block has no new parameters (P7.14 teaches the rotation).',
    source: 'Su et al. 2021; Touvron et al. 2023, Section 2.2',
  },
  {
    short: 'no biases', title: 'Remove the biases', changed: ['attn', 'mlp'], flags: { ...F0, pre: true, finalNorm: true, rms: true, swiglu: true, rope: true, bias: false },
    why: 'The bias vectors of the linear layers are dropped. PaLM reports that with no biases in any dense kernel or layer norm it found “increased training stability for large models”. Biases are a tiny part of the parameters, so this is not a way to save size.',
    source: 'Chowdhery et al. 2022, Section 2; LLaMA code (bias=False)',
  },
  {
    short: 'GQA', title: 'Fewer key and value heads', changed: ['attn'], flags: { ...F0, pre: true, finalNorm: true, rms: true, swiglu: true, rope: true, bias: false, gqa: true },
    why: 'Several query heads share one key head and one value head. W_K and W_V shrink, and so does the key-value cache used when generating text. P10.C3 teaches grouped-query attention and P10.C2 the cache.',
    source: 'Touvron et al. 2023b, Table 1; Dubey et al. 2024, Section 3.2',
  },
];

export const fmtInt = (n: number) => n.toLocaleString('en-US');
export const signed = (n: number) => (n === 0 ? '0' : (n > 0 ? '+' : '−') + fmtInt(Math.abs(n)));
