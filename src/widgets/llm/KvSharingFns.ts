// P10.C3: KV-cache arithmetic for the head-sharing widget. Shapes are read from the published config.json files
// named in each entry (read 2026-12-08). All sizes assume 2-byte (16-bit) numbers and one sequence.

export type Scheme = 'mha' | 'gqa' | 'mqa' | 'mla';

export type Model = {
  id: string;
  name: string;
  layers: number; // L
  heads: number; // h, query heads
  dk: number; // head dimension
  published: Scheme;
  kvHeads: number; // published number of KV heads (the config's num_key_value_heads, or 1 for multi_query)
  ctxMax: number | null; // longest context the model card or config states, if any
  source: string;
  licence: string;
  note?: string;
};

export const MODELS: Model[] = [
  {
    id: 'gpt2', name: 'GPT-2 small', layers: 12, heads: 12, dk: 64, published: 'mha', kvHeads: 12, ctxMax: 1024,
    source: 'huggingface.co/openai-community/gpt2, config.json', licence: 'MIT',
  },
  {
    id: 'falcon7', name: 'Falcon-7B', layers: 32, heads: 71, dk: 64, published: 'mqa', kvHeads: 1, ctxMax: null,
    source: 'huggingface.co/tiiuae/falcon-7b, config.json (head size 4544/71 = 64)',
    licence: 'Apache-2.0',
  },
  {
    id: 'mistral', name: 'Mistral-7B v0.3', layers: 32, heads: 32, dk: 128, published: 'gqa', kvHeads: 8, ctxMax: 32768,
    source: 'huggingface.co/mistralai/Mistral-7B-v0.3, config.json',
    licence: 'Apache-2.0',
  },
  {
    id: 'qwen', name: 'Qwen2.5-7B', layers: 28, heads: 28, dk: 128, published: 'gqa', kvHeads: 4, ctxMax: 131072,
    source: 'huggingface.co/Qwen/Qwen2.5-7B, config.json',
    licence: 'Apache-2.0',
  },
  {
    id: 'dsv2', name: 'DeepSeek-V2', layers: 60, heads: 128, dk: 128, published: 'mla', kvHeads: 128, ctxMax: 163840,
    source: 'huggingface.co/deepseek-ai/DeepSeek-V2, config.json (max_position_embeddings 163,840), and arXiv 2405.04434 Section 3.1.2',
    licence: 'DeepSeek model licence',
    note: 'The config also lists 128 key-value heads, but MLA does not store them: it stores the latent.',
  },
];

export const CTXS = [1024, 8192, 32768, 131072];
export const BYTES = 2;

/** Allowed group counts for GQA: divisors of h strictly between 1 and h. */
export function groupOptions(h: number): number[] {
  const out: number[] = [];
  for (let g = 2; g < h; g++) if (h % g === 0) out.push(g);
  return out;
}

/** MLA sizes for a what-if: DeepSeek-V2's ratios d_c = 4 d_k and d_R = d_k / 2. */
export function mlaDims(m: Model): { dc: number; dr: number } {
  return { dc: 4 * m.dk, dr: m.dk / 2 };
}

/** Number of cached numbers per token (all layers). */
export function elementsPerToken(m: Model, s: Scheme, g: number): number {
  switch (s) {
    case 'mha': return 2 * m.heads * m.dk * m.layers;
    case 'gqa': return 2 * g * m.dk * m.layers;
    case 'mqa': return 2 * m.dk * m.layers;
    case 'mla': { const { dc, dr } = mlaDims(m); return (dc + dr) * m.layers; }
  }
}

export const bytesPerToken = (m: Model, s: Scheme, g: number) => elementsPerToken(m, s, g) * BYTES;

export function fmtInt(n: number): string {
  return Math.round(n).toLocaleString('en-US');
}

export function fmtSize(bytes: number): string {
  const KI = 1024, MI = KI * 1024, GI = MI * 1024;
  if (bytes >= GI) return `${(bytes / GI).toFixed(2)} GiB`;
  if (bytes >= MI) return `${(bytes / MI).toFixed(1)} MiB`;
  if (bytes >= KI) return `${(bytes / KI).toFixed(1)} KiB`;
  return `${bytes} B`;
}

/** How the 8 drawn query heads are grouped: number of drawn KV boxes. */
export function drawnGroups(m: Model, s: Scheme, g: number): number {
  if (s === 'mqa') return 1;
  if (s === 'mha') return 8;
  if (s === 'mla') return 8;
  const r = (8 * g) / m.heads; // share of 8
  return r <= 2 ? 2 : 4;
}

export function describe(m: Model, s: Scheme, g: number): string {
  const h = m.heads;
  switch (s) {
    case 'mha': return `${h} query heads, ${h} key-value heads: every head has its own keys and values.`;
    case 'mqa': return `${h} query heads share 1 key-value head.`;
    case 'gqa': return `${h} query heads share ${g} key-value heads, so ${h / g} query heads use each one.`;
    case 'mla': {
      const { dc, dr } = mlaDims(m);
      return `${h} heads each get their own keys and values, rebuilt from one stored latent of ${dc} numbers, plus a shared RoPE key of ${dr}.`;
    }
  }
}
