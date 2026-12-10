// P10.F4: the sizing arithmetic of the "will it fit?" widget. Plain functions, so the tests can call them too.
// GB = 10^9 bytes. Nothing here is a measurement: it is bytes divided by bandwidth.

export type Model = { id: string; label: string; params: number; layers: number; kvHeads: number; headDim: number; maxCtx: number; licence: string };
export type Kind = 'gpu' | 'unified' | 'cpu';
export type Verdict = 'fits' | 'offload' | 'no';

export const CTX_STEPS = [1024, 2048, 4096, 8192, 16384, 32768, 65536, 131072];
export const KV8_BITS = 8.5; // llama.cpp's q8_0 cache type: blocks of 32 int8 values and one 16-bit scale

/** Bytes of cache for one token in 16 bits: keys and values, every layer. */
export const kvBytesPerToken = (m: Model) => 2 * m.layers * m.kvHeads * m.headDim * 2;

export const weightsGB = (params: number, bpw: number) => (params * bpw) / 8 / 1e9;
export const kvGB = (m: Model, ctx: number, kv8: boolean) => (kvBytesPerToken(m) * (kv8 ? KV8_BITS / 16 : 1) * ctx) / 1e9;

export type Plan = {
  w: number; kv: number; over: number; total: number; budget: number;
  verdict: Verdict; layersOnGpu: number | null; share: number; // share of weights and cache held by the fast memory
  tokPerS: number | null; msPerToken: number | null; readGB: number;
};

export function plan(opts: {
  model: Model; bpw: number; ctx: number; kv8: boolean; kind: Kind; mem: number; bw: number;
  reserve: number; overhead: number; ramGB: number; ramBw: number;
}): Plan {
  const { model, bpw, ctx, kv8, kind, mem, bw, reserve, overhead, ramGB, ramBw } = opts;
  const w = weightsGB(model.params, bpw);
  const kv = kvGB(model, ctx, kv8);
  const total = w + kv + overhead;
  const read = w + kv; // bytes read by one decode step when the cache is full
  // the fast memory: VRAM for a GPU, the whole pool minus the reserve otherwise
  const budget = kind === 'gpu' ? mem : Math.max(0, mem - reserve);
  const out = (verdict: Verdict, share: number, tok: number | null, layers: number | null): Plan => ({
    w, kv, over: overhead, total, budget, verdict, share, layersOnGpu: layers, tokPerS: tok, msPerToken: tok ? 1000 / tok : null, readGB: read,
  });
  if (total <= budget) return out('fits', 1, bw / read, kind === 'gpu' ? model.layers : null);
  if (kind !== 'gpu') return out('no', 0, null, null);
  // partial offload: whole layers go to the GPU while they fit, the rest is read from system RAM
  const perLayer = read / model.layers;
  const n = Math.max(0, Math.min(model.layers, Math.floor((budget - overhead) / perLayer)));
  const rest = read - n * perLayer;
  if (rest > Math.max(0, ramGB - reserve)) return out('no', n / model.layers, null, n);
  const seconds = (n * perLayer) / bw + rest / ramBw; // GB divided by GB/s gives seconds
  return out('offload', n / model.layers, 1 / seconds, n);
}

export const fmt = (x: number, d = 1) => x.toFixed(d);
