// P10.C8 helpers: two real config.json files (TinyLlama, Qwen2.5-0.5B), the counts computed from them, the field
// annotations and the forward-pass tour. The code excerpts are in archReadExcerpts.json, cut by line number from the
// installed transformers 4.57.6 files by a script, so every line is a quote.
import EXC from './archReadExcerpts.json';

export type Fam = 'llama' | 'qwen2';
export interface Line { n: number | null; t: string }
export interface Excerpt { file: string; cls: string; lines: Line[] }

export const VERSION = '4.57.6';

export interface Model {
  id: 'tiny' | 'qwen';
  name: string;
  repo: string;
  licence: string;
  fam: Fam;
  /** keys of config.json in file order, with the text of the value as written in the file */
  pairs: [string, string][];
  num: Record<string, number>;
  hubTotal: number;
  tied: boolean;
  qkvBias: boolean;
  beta: number;
}

const tiny: Model = {
  id: 'tiny', name: 'TinyLlama 1.1B Chat', repo: 'TinyLlama/TinyLlama-1.1B-Chat-v1.0', licence: 'Apache-2.0', fam: 'llama',
  pairs: [
    ['architectures', '["LlamaForCausalLM"]'], ['attention_bias', 'false'], ['bos_token_id', '1'], ['eos_token_id', '2'],
    ['hidden_act', '"silu"'], ['hidden_size', '2048'], ['initializer_range', '0.02'], ['intermediate_size', '5632'],
    ['max_position_embeddings', '2048'], ['model_type', '"llama"'], ['num_attention_heads', '32'],
    ['num_hidden_layers', '22'], ['num_key_value_heads', '4'], ['pretraining_tp', '1'], ['rms_norm_eps', '1e-05'],
    ['rope_scaling', 'null'], ['rope_theta', '10000.0'], ['tie_word_embeddings', 'false'], ['torch_dtype', '"bfloat16"'],
    ['transformers_version', '"4.35.0"'], ['use_cache', 'true'], ['vocab_size', '32000'],
  ],
  num: { hidden_size: 2048, intermediate_size: 5632, num_hidden_layers: 22, num_attention_heads: 32, num_key_value_heads: 4,
    vocab_size: 32000, max_position_embeddings: 2048, rope_theta: 10000, rms_norm_eps: 1e-5 },
  hubTotal: 1100048384, tied: false, qkvBias: false, beta: 2,
};
const qwen: Model = {
  id: 'qwen', name: 'Qwen2.5 0.5B', repo: 'Qwen/Qwen2.5-0.5B', licence: 'Apache-2.0', fam: 'qwen2',
  pairs: [
    ['architectures', '["Qwen2ForCausalLM"]'], ['attention_dropout', '0.0'], ['bos_token_id', '151643'],
    ['eos_token_id', '151643'], ['hidden_act', '"silu"'], ['hidden_size', '896'], ['initializer_range', '0.02'],
    ['intermediate_size', '4864'], ['max_position_embeddings', '32768'], ['max_window_layers', '24'],
    ['model_type', '"qwen2"'], ['num_attention_heads', '14'], ['num_hidden_layers', '24'], ['num_key_value_heads', '2'],
    ['rms_norm_eps', '1e-06'], ['rope_theta', '1000000.0'], ['sliding_window', '32768'], ['tie_word_embeddings', 'true'],
    ['torch_dtype', '"bfloat16"'], ['transformers_version', '"4.40.1"'], ['use_cache', 'true'], ['use_mrope', 'false'],
    ['use_sliding_window', 'false'], ['vocab_size', '151936'],
  ],
  num: { hidden_size: 896, intermediate_size: 4864, num_hidden_layers: 24, num_attention_heads: 14, num_key_value_heads: 2,
    vocab_size: 151936, max_position_embeddings: 32768, rope_theta: 1000000, rms_norm_eps: 1e-6 },
  hubTotal: 494032768, tied: true, qkvBias: true, beta: 2,
};
export const MODELS: Model[] = [tiny, qwen];

// ---------- counts from the config (the lesson's cell uses the same formulas) ----------
export interface Counts {
  d: number; h: number; L: number; V: number; H: number; kv: number; dh: number; groups: number;
  q: number; k: number; v: number; o: number; attn: number; biases: number; mlp: number; norms: number;
  layer: number; layers: number; emb: number; total: number; cache: number; weightBytes: number;
}
export function count(m: Model): Counts {
  const { hidden_size: d, intermediate_size: h, num_hidden_layers: L, vocab_size: V, num_attention_heads: H, num_key_value_heads: kv } = m.num;
  const dh = d / H;
  const q = d * H * dh, k = d * kv * dh, v = d * kv * dh, o = H * dh * d;
  const biases = m.qkvBias ? H * dh + 2 * kv * dh : 0;
  const attn = q + k + v + o + biases;
  const mlp = 3 * d * h;
  const norms = 2 * d;
  const layer = attn + mlp + norms;
  const emb = V * d;
  const total = emb + L * layer + d + (m.tied ? 0 : emb);
  const cache = 2 * L * kv * dh * m.beta;
  return { d, h, L, V, H, kv, dh, groups: H / kv, q, k, v, o, attn, biases, mlp, norms, layer, layers: L * layer, emb, total, cache, weightBytes: total * m.beta };
}

export const fmt = (n: number) => Math.round(n).toLocaleString('en-US');

// ---------- excerpts ----------
const E = EXC as unknown as { llama: Record<string, Excerpt>; qwen2: Record<string, Excerpt> };
export function excerpt(id: string, fam: Fam): Excerpt {
  return (fam === 'qwen2' && E.qwen2[id]) || E.llama[id];
}

export interface Hl { ex: string; hl: string[]; hlQ?: string[] }

// ---------- fields ----------
export type Kind = 'shape' | 'choice' | 'number' | 'record' | 'absent' | 'load' | 'code';
export interface FieldDef {
  key: string;
  kind: Kind;
  what: string;
  lesson?: string;
  ex: Hl[];
  facts?: (m: Model, c: Counts) => string[];
  /** only for a model that has it */
  only?: 'tiny' | 'qwen';
  /** the pill shows this instead of the file's value */
  virtual?: string;
}

const L_C1 = 'P10.C1 (anatomy of a modern decoder)';
const L_C2 = 'P10.C2 (the KV cache)';
const L_C3 = 'P10.C3 (MQA, GQA and MLA)';
const L_C4 = 'P10.C4 (FlashAttention)';
const L_C5 = 'P10.C5 (mixture of experts)';
const L_C6 = 'P10.C6 (long context)';
const L_B4 = 'P10.B4 (counting compute and memory)';
const L_B5 = 'P10.B5 (mixed-precision training)';
const L_A4 = 'P10.A4 (the residual stream view)';

const sh = (...a: number[]) => '(' + a.join(', ') + (a.length === 1 ? ',' : '') + ')';

export const KIND_LABEL: Record<Kind, string> = {
  shape: 'sets a size', choice: 'picks a variant', number: 'sets a number', record: 'bookkeeping, not read by the modelling file',
  absent: 'not in the file: the code supplies a default', load: 'a load option, not a config.json field', code: 'in the code, not in the file',
};

export const FIELDS: FieldDef[] = [
  { key: 'architectures', kind: 'record', ex: [{ ex: 'head', hl: ['self.model ='] }],
    what: 'Names the class the file was saved from. For this model it is the class that holds the decoder stack (`model`) and the output layer (`lm_head`). Loading code picks the class from `model_type`, not from this list.',
    facts: (m) => [`Class: ${m.fam === 'llama' ? 'LlamaForCausalLM' : 'Qwen2ForCausalLM'}`] },
  { key: 'model_type', kind: 'choice', ex: [], lesson: L_C1,
    what: 'Chooses which config class and which modelling file the library uses: `llama` leads to `modeling_llama.py`, `qwen2` to `modeling_qwen2.py`. Everything the file does not say is decided by that code.',
    facts: (m) => [`File read here: modeling_${m.fam}.py`] },
  { key: 'hidden_size', kind: 'shape', lesson: `${L_C1}, ${L_A4}`, ex: [{ ex: 'embed', hl: ['hidden_size'] }, { ex: 'mlp', hl: ['hidden_size'] }],
    what: 'The width d of the residual stream. It is the length of every embedding row and of every norm weight, the input size of the q, k, v and MLP matrices, and the output size of `o_proj` and `down_proj`.',
    facts: (_m, c) => [`embed_tokens.weight: ${sh(c.V, c.d)}`, `input_layernorm.weight: ${sh(c.d)}`] },
  { key: 'intermediate_size', kind: 'shape', lesson: L_C1, ex: [{ ex: 'mlp', hl: ['intermediate_size'] }],
    what: 'The hidden width of the gated MLP. `gate_proj` and `up_proj` map from d up to this size, and `down_proj` maps back.',
    facts: (m, c) => [`gate_proj.weight: ${sh(c.h, c.d)}`, `down_proj.weight: ${sh(c.d, c.h)}`, `MLP weights per layer: 3 × ${c.d} × ${c.h} = ${fmt(c.mlp)}`, ...(m.fam === 'llama' ? ['`mlp_bias` is also absent from the file and defaults to false'] : ['Qwen2 writes bias=False in the code'])] },
  { key: 'num_hidden_layers', kind: 'shape', lesson: `${L_C1}, ${L_A4}`, ex: [{ ex: 'layers', hl: ['num_hidden_layers'] }],
    what: 'How many decoder layers are built and run, one after the other. Each layer adds two updates to the residual stream.',
    facts: (_m, c) => [`${c.L} layers × ${fmt(c.layer)} = ${fmt(c.layers)}`, `Writes to the stream: 1 + 2 × ${c.L} = ${1 + 2 * c.L}`] },
  { key: 'num_attention_heads', kind: 'shape', lesson: L_C1, ex: [{ ex: 'attninit', hl: ['num_attention_heads'] }],
    what: 'The number of query heads. With no `head_dim` in the file, the head size is `hidden_size // num_attention_heads`, and `q_proj` has that many outputs for every head.',
    facts: (_m, c) => [`Head size: ${c.d} / ${c.H} = ${c.dh}`, `\`q_proj.weight\`: ${sh(c.H * c.dh, c.d)}`] },
  { key: 'num_key_value_heads', kind: 'shape', lesson: `${L_C3}, ${L_C2}`, ex: [{ ex: 'attninit', hl: ['num_key_value_heads', 'num_key_value_groups'] }, { ex: 'repeat', hl: ['num_key_value_heads', 'n_rep'] }],
    what: 'The number of key and value heads. It is smaller than the number of query heads here (grouped-query attention). It sets the size of `k_proj` and `v_proj`, the number of query heads that share one key head, and the size of the cache.',
    facts: (_m, c) => [`\`k_proj.weight\`: ${sh(c.kv * c.dh, c.d)}`, `Query heads per key head: ${c.H} / ${c.kv} = ${c.groups}`, `Cache: 2 × ${c.L} × ${c.kv} × ${c.dh} × 2 = ${fmt(c.cache)} bytes per token`] },
  { key: 'head_dim', kind: 'absent', lesson: L_C3, ex: [{ ex: 'attninit', hl: ['head_dim ='] }], virtual: 'absent',
    what: 'This file has no `head_dim`. The code asks for it with `getattr(config, "head_dim", …)` and falls back to `hidden_size // num_attention_heads`. A config that does contain `head_dim` can use a head size that is not the width divided by the heads.',
    facts: (_m, c) => [`Fallback used: ${c.d} // ${c.H} = ${c.dh}`] },
  { key: 'hidden_act', kind: 'choice', lesson: L_C1, ex: [{ ex: 'mlp', hl: ['act_fn'] }],
    what: 'The name of the activation function inside the gated MLP. `silu` applied to the `gate_proj` output, multiplied by the `up_proj` output, is SwiGLU.',
    facts: () => ['The model prints it as SiLUActivation'] },
  { key: 'rms_norm_eps', kind: 'number', lesson: L_C1, ex: [{ ex: 'norm', hl: ['variance_epsilon'] }, { ex: 'normuse', hl: ['rms_norm_eps'] }],
    what: 'The small number added to the mean of squares before the reciprocal square root, so the division is safe. Both norms of each layer and the final norm get the same value.',
    facts: (m) => [`eps = ${m.pairs.find((p) => p[0] === 'rms_norm_eps')![1]}`, 'Norm weights: one vector of length d each'] },
  { key: 'rope_theta', kind: 'number', lesson: `${L_C6}, ${L_C1}`, ex: [{ ex: 'ropebase', hl: ['base'] }],
    what: 'The base of the rotation angles. The inverse frequencies are `1 / base ** (arange(0, dim, 2) / dim)`, one for each pair of numbers in a head.',
    facts: (m, c) => { const th = m.num.rope_theta; const last = Math.pow(th, -(c.dh - 2) / c.dh); return [`${c.dh / 2} pairs; first frequency 1, last ${last.toExponential(3)}`]; } },
  { key: 'rope_scaling', kind: 'choice', lesson: L_C6, ex: [{ ex: 'ropeinit', hl: ['rope_scaling', 'rope_type', 'rope_init_fn'] }], only: 'tiny',
    what: 'When it is `null`, the code uses the type `default` (plain RoPE). A dictionary with a `rope_type` picks one of the scaling methods of P10.C6 instead.',
    facts: () => ['null gives rope_type = "default"'] },
  { key: 'max_position_embeddings', kind: 'number', lesson: L_C6, ex: [{ ex: 'maxpos', hl: ['max_position_embeddings'] }],
    what: 'The longest text the model was set up for. With `rope_scaling` null (type default) the rotary class only stores it as `max_seq_len_cached` and `original_max_seq_len`, and a plain forward pass does not check the length. With dynamic, yarn, longrope or llama3 scaling the frequencies are computed from it.',
    facts: (m) => [`${fmt(m.num.max_position_embeddings)} tokens`, 'Default RoPE: no length check (tested on a small random model)'] },
  { key: 'tie_word_embeddings', kind: 'choice', lesson: L_C1, ex: [{ ex: 'tie', hl: ['_tied_weights_keys'] }, { ex: 'tiefn', hl: ['tie_word_embeddings', '_tie_or_clone_weights'] }],
    what: 'If true, `lm_head.weight` is made to be the same tensor as `embed_tokens.weight`, so the table is stored once. If false, the model has two tables.',
    facts: (m, c) => m.tied ? [`Tied: one table of ${fmt(c.emb)} numbers`, `Two tables would add ${fmt(c.emb)}`] : [`Untied: two tables of ${fmt(c.emb)} numbers`, `Together ${fmt(2 * c.emb)}`] },
  { key: 'vocab_size', kind: 'shape', lesson: 'P10.A2 (tokenization deep dive)', ex: [{ ex: 'embed', hl: ['vocab_size'] }, { ex: 'head', hl: ['vocab_size'] }],
    what: 'The number of rows of the embedding table and of the output layer: one row per token id. The tokenizer decides what the ids mean; the model only sees the numbers.',
    facts: (_m, c) => [`embed_tokens.weight: ${sh(c.V, c.d)}`, `Logits per position: ${fmt(c.V)}`] },
  { key: 'torch_dtype', kind: 'record', lesson: `${L_B4}, ${L_B5}`, ex: [{ ex: 'norm', hl: ['input_dtype', 'float32'] }, { ex: 'softmax', hl: ['float32'] }],
    what: 'The number format of the saved weights (`bfloat16`: 2 bytes each). The forward pass does not read this field, and the memory at load time depends on the dtype requested when loading. The code itself computes the norm and the softmax in `float32`, so a low-precision model still does those parts in higher precision.',
    facts: (_m, c) => [`Weights: ${fmt(c.total)} × 2 = ${fmt(c.weightBytes)} bytes`, `In float32 the same weights take ${fmt(c.total * 4)} bytes`] },
  { key: 'use_cache', kind: 'choice', lesson: L_C2, ex: [{ ex: 'usecache', hl: ['use_cache', 'DynamicCache'] }, { ex: 'cache', hl: ['past_key_values'] }],
    what: 'Sets the default for whether a forward pass builds and returns a key-value cache. A decorator in `utils/generic.py` reads it from the config; when it is on and no cache is passed, `LlamaModel.forward` creates a `DynamicCache`, and each attention layer calls its `update` method.',
    facts: (_m, c) => [`Cache: ${fmt(c.cache)} bytes per token`, `At 2,048 tokens: ${fmt(c.cache * 2048)} bytes`] },
  { key: 'attention_bias', kind: 'choice', lesson: L_C1, ex: [{ ex: 'attninit', hl: ['attention_bias'] }], only: 'tiny',
    what: 'In the Llama code the four attention matrices have a bias only if this is true. It is false, so `q_proj`, `k_proj`, `v_proj` and `o_proj` have a weight and no bias.',
    facts: () => ['No bias vectors in the attention of this model'] },
  { key: 'qkv_bias', kind: 'code', lesson: L_C1, ex: [{ ex: 'attninit', hl: ['bias='] }], only: 'qwen', virtual: 'in code',
    what: 'The Qwen2 file has no `attention_bias` field. Its code writes `bias=True` for `q_proj`, `k_proj` and `v_proj` and `bias=False` for `o_proj`. A reader of the config alone would not see this; the parameter count only matches with it.',
    facts: (_m, c) => [`Biases per layer: ${c.H * c.dh} + ${c.kv * c.dh} + ${c.kv * c.dh} = ${fmt(c.biases)}`, `In all ${c.L} layers: ${fmt(c.L * c.biases)}`] },
  { key: 'use_sliding_window', kind: 'choice', lesson: L_C6, ex: [{ ex: 'qwencfg', hl: ['use_sliding_window'] }], only: 'qwen',
    what: 'Switches the sliding window on or off for the whole model. Here it is false.',
    facts: () => ['false: every layer is "full_attention"'] },
  { key: 'sliding_window', kind: 'number', lesson: L_C6, ex: [{ ex: 'qwencfg', hl: ['self.sliding_window ='] }, { ex: 'qwenlayers', hl: ['sliding_window'] }], only: 'qwen',
    what: 'A window size of 32,768 is written in the file, but the config class keeps it only if `use_sliding_window` is true. Otherwise `self.sliding_window` becomes `None`, and no layer is a sliding layer. A value in the file can be switched off by another field.',
    facts: () => ['Stored by the class as None here'] },
  { key: 'max_window_layers', kind: 'number', lesson: L_C6, ex: [{ ex: 'qwenlayers', hl: ['max_window_layers'] }], only: 'qwen',
    what: 'Used only to build the list of layer types, and only when a sliding window is set: layers from this index on would be `sliding_attention`. With the window switched off it has no effect.',
    facts: () => ['No layer is sliding here'] },
  { key: 'attention_dropout', kind: 'number', ex: [{ ex: 'dropout', hl: ['attention_dropout'] }], only: 'qwen',
    what: 'The probability of dropping attention weights. It is used only in training mode (`self.training`); in a forward pass for generation the code passes 0.0.',
    facts: () => ['0.0 either way'] },
  { key: 'use_mrope', kind: 'record', only: 'qwen', ex: [],
    what: 'This name does not appear in `configuration_qwen2.py` or `modeling_qwen2.py` of this library version, so the Qwen2 code does not read it.',
    facts: () => ['Found in neither Qwen2 file (searched in 4.57.6)'] },
  { key: 'pretraining_tp', kind: 'record', only: 'tiny', ex: [],
    what: 'Appears in the Llama config class but not in `modeling_llama.py` of this library version, so the model code does not read it. It is kept so that old configs still load.',
    facts: () => ['Not read by modeling_llama.py (searched in 4.57.6)'] },
  { key: 'initializer_range', kind: 'record', ex: [],
    what: 'The standard deviation used when weights are created at random, as in `_init_weights` of `modeling_utils.py`. Loading trained weights replaces those numbers, so it does not affect a trained model.',
    facts: () => ['Used only for random initialization'] },
  { key: 'bos_token_id', kind: 'record', ex: [],
    what: 'The id of the begin-of-sequence token. The model file does not read it (no match in `modeling_llama.py` or `modeling_qwen2.py`); the tokenizer and text generation use token ids like this one.',
    facts: () => ['Not read by the modelling file'] },
  { key: 'eos_token_id', kind: 'record', ex: [],
    what: 'The id of the end-of-sequence token. The modelling file does not read it, but `generate` uses it as a stopping token (P10.A5).',
    facts: () => ['Not read by the modelling file; used by generate'] },
  { key: 'transformers_version', kind: 'record', ex: [],
    what: 'Records which version of the library saved the file. It is a label. The code that reads the model is the version installed on the reader’s machine, which may differ; this lesson reads 4.57.6.',
    facts: () => ['Installed here: 4.57.6'] },
  { key: 'attn_implementation', kind: 'load', lesson: `${L_C4}, ${L_C3}`, ex: [{ ex: 'kernel', hl: ['_attn_implementation'] }, { ex: 'sdpa', hl: ['use_gqa_in_sdpa', 'repeat_kv', 'enable_gqa'] }], virtual: 'load option',
    what: 'Chooses the function that computes attention: `eager` is the plain code in the model file, and the other names (`sdpa`, `flash_attention_2`, `flex_attention`, …) are looked up in `ALL_ATTENTION_FUNCTIONS`. The same weights give the same model with a different kernel.',
    facts: () => ['A model built from this config reports "sdpa" (4.57.6, torch 2.9.1)', 'Keys seen: sdpa, flash_attention_2, flash_attention_3, flex_attention, …'] },
];

export function fieldsFor(m: Model): FieldDef[] {
  const inFile = new Set(m.pairs.map((p) => p[0]));
  const out: FieldDef[] = [];
  for (const [key] of m.pairs) {
    const f = FIELDS.find((x) => x.key === key && (!x.only || x.only === m.id));
    if (f) out.push(f);
  }
  for (const f of FIELDS) {
    if ((f.virtual) && (!f.only || f.only === m.id) && !inFile.has(f.key)) out.push(f);
  }
  return out;
}
export function valueText(m: Model, f: FieldDef): string {
  if (f.virtual) return f.virtual;
  return m.pairs.find((p) => p[0] === f.key)![1];
}

// ---------- the forward-pass tour ----------
export interface Step {
  title: string;
  ex: Hl[];
  text: string;
  lesson?: string;
  shape: (c: Counts) => string[];
}
const T = 5;
export const TOKENS = T;
export const TOUR: Step[] = [
  { title: 'Token ids become vectors', ex: [{ ex: 'embed', hl: ['embed_tokens'] }], lesson: L_A4,
    text: 'The first step is a table lookup: each id selects one row of `embed_tokens`. The result is the start of the residual stream.',
    shape: (c) => [`input_ids: (1, ${T})`, `stream: (1, ${T}, ${String(c.d)})`] },
  { title: 'Norm before attention', ex: [{ ex: 'layer', hl: ['input_layernorm', 'residual ='] }, { ex: 'norm', hl: ['variance', 'rsqrt'] }], lesson: L_C1,
    text: 'The layer keeps the stream aside as `residual`, then normalises a copy. This is the pre-norm order: the norm sits inside the branch, not on the stream itself.',
    shape: (c) => [`normed: (1, ${T}, ${String(c.d)})`] },
  { title: 'Project to queries, keys, values', ex: [{ ex: 'qkv', hl: ['q_proj', 'k_proj', 'v_proj'] }], lesson: L_C3,
    text: 'Three matrices make queries, keys and values. `view` splits the last axis into heads and `transpose(1, 2)` moves the head axis before the token axis. The key and value tensors have fewer heads than the query tensor.',
    shape: (c) => [`query: (1, ${c.H}, ${T}, ${c.dh})`, `key: (1, ${c.kv}, ${T}, ${c.dh})`, `value: (1, ${c.kv}, ${T}, ${c.dh})`] },
  { title: 'Rotate queries and keys', ex: [{ ex: 'rope', hl: ['apply_rotary_pos_emb'] }, { ex: 'ropefn', hl: ['rotate_half'] }], lesson: 'P10.C6 (long context), P7.14 (RoPE)',
    text: 'RoPE is applied to queries and keys only, never to values, and it comes before the cache is touched. The keys that are stored are therefore already rotated (checked on a small model).',
    shape: (c) => [`query: (1, ${c.H}, ${T}, ${c.dh})`, `key: (1, ${c.kv}, ${T}, ${c.dh})`] },
  { title: 'Update the cache', ex: [{ ex: 'cache', hl: ['past_key_values', 'update'] }], lesson: L_C2,
    text: 'If a cache object is passed, `update` stores the new keys and values for this layer and returns all of them, old and new. The stored tensors have `num_key_value_heads` heads. Without a cache this block is skipped.',
    shape: (c) => [`stored key: (1, ${c.kv}, ${T}, ${c.dh}) on a first pass`, 'Each later step appends 1 to the token axis'] },
  { title: 'Repeat keys and values for the query heads', ex: [{ ex: 'repeat', hl: ['expand', 'reshape'] }, { ex: 'eager', hl: ['repeat_kv'] }], lesson: L_C3,
    text: 'The plain (`eager`) attention function repeats each key and value head `num_key_value_groups` times so that shapes match the queries. This happens after the cache update, so the repeated copies are not stored.',
    shape: (c) => [`key after repeat_kv: (1, ${c.H}, ${T}, ${c.dh})`, `copies per key head: ${c.groups}`] },
  { title: 'Choose the attention kernel', ex: [{ ex: 'kernel', hl: ['_attn_implementation', 'ALL_ATTENTION_FUNCTIONS'] }, { ex: 'sdpa', hl: ['use_gqa_in_sdpa', 'enable_gqa'] }], lesson: L_C4,
    text: 'One line looks up the function. With `sdpa`, the repeat is skipped when `use_gqa_in_sdpa` is true (in 4.57.6: no attention mask and PyTorch 2.5 or newer) and `enable_gqa=True` is passed to PyTorch instead; with a mask, `sdpa` also calls `repeat_kv`. In a small test on a CPU the `eager` and `sdpa` outputs were equal.',
    shape: (c) => [`attention output: (1, ${T}, ${String(c.H * c.dh)})`] },
  { title: 'Output projection and first residual add', ex: [{ ex: 'layer', hl: ['residual + hidden_states'] }], lesson: L_A4,
    text: '`o_proj` maps the joined heads back to the width d. The result is added to the saved `residual`: the first write of this layer into the stream.',
    shape: (c) => [`\`o_proj\` output: (1, ${T}, ${String(c.d)})`, `stream: (1, ${T}, ${String(c.d)})`] },
  { title: 'Norm, MLP, second residual add', ex: [{ ex: 'layer', hl: ['post_attention_layernorm', 'self.mlp', 'residual'] }, { ex: 'mlp', hl: ['act_fn', 'down_proj'] }], lesson: L_C1,
    text: 'The second norm is called `post_attention_layernorm`, though it comes before the MLP. The gate and up projections widen to `intermediate_size`, are multiplied, and `down_proj` brings the result back. Then comes the second add.',
    shape: (c) => [`gate and up: (1, ${T}, ${String(c.h)})`, `stream: (1, ${T}, ${String(c.d)})`] },
  { title: 'Repeat for every layer', ex: [{ ex: 'layers', hl: ['num_hidden_layers'] }], lesson: L_A4,
    text: 'The same class is built `num_hidden_layers` times, each with its own weights, and the loop passes the stream through them in order.',
    shape: (c) => [`${c.L} layers, stream stays (1, ${T}, ${String(c.d)})`] },
  { title: 'Final norm and output layer', ex: [{ ex: 'ends', hl: ['self.norm'] }, { ex: 'head', hl: ['lm_head'] }], lesson: `${L_C1}, ${L_A4}`,
    text: 'Pre-norm leaves the stream unnormalised, so one last norm runs before `lm_head`. The output layer has one row per token id and gives one score (logit) for each.',
    shape: (c) => [`logits: (1, ${T}, ${String(c.V)})`] },
];

export function isLong(ex: Excerpt): boolean {
  return ex.lines.some((l) => l.t.length > 36);
}
