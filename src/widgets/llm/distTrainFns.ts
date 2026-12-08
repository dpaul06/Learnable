// P10.B6 helpers: what each GPU holds and what is sent in one training step, for six ways of splitting the work.
// Model of the lesson: a 7-billion-parameter GPT-style model (32 layers, width 4096), mixed-precision Adam:
// weights 2 bytes, gradients 2 bytes, optimizer states 12 bytes (fp32 master copy, momentum, variance) per parameter
// (ZeRO paper, Section 3.1: 2Ψ + 2Ψ + KΨ with K = 12). Communication is counted in 16-bit numbers (2 bytes each).

export const PSI = 7e9;
export const LAYERS = 32;
export const WIDTH = 4096;
export const TOKENS = 16384; // tokens that one tensor-parallel group processes per step in the lesson (8 sequences of 2,048)
export const BYTES = { w: 2, g: 2, o: 12 };
export const GB = 1e9;
export const GPU_GB = 80;

export type Strategy = 'dp' | 'z1' | 'z2' | 'z3' | 'tp' | 'pp';
export const STRATEGIES: { id: Strategy; label: string }[] = [
  { id: 'dp', label: 'Data parallel' },
  { id: 'z1', label: 'ZeRO-1' },
  { id: 'z2', label: 'ZeRO-2' },
  { id: 'z3', label: 'ZeRO-3 / FSDP' },
  { id: 'tp', label: 'Tensor parallel' },
  { id: 'pp', label: 'Pipeline parallel' },
];

// 0 empty, 1 held (current), 2 just received, 3 local gradient not yet averaged, 4 held but out of date
export type Slot = 0 | 1 | 2 | 3 | 4;
export type CommKind = 'all-reduce' | 'reduce-scatter' | 'all-gather' | 'reduce-scatter + all-gather' | 'all-reduce (many, small)';
export interface Comm { kind: CommKind; gb: number; note: string }
export interface Step {
  title: string;
  text: string;
  w: Slot[][]; // [gpu][slot]
  g: Slot[][];
  o: Slot[][];
  temp: boolean; // slots marked 2 are a layer-at-a-time buffer, not stored in full
  comm: Comm | null;
}

const ring = (n: number) => (2 * (n - 1)) / n; // ring all-reduce: each GPU sends this many times the data size
const half = (n: number) => (n - 1) / n; // reduce-scatter or all-gather alone

const all = (n: number, v: Slot): Slot[][] => Array.from({ length: n }, () => Array(n).fill(v) as Slot[]);
const own = (n: number, mine: Slot, other: Slot): Slot[][] =>
  Array.from({ length: n }, (_, r) => Array.from({ length: n }, (_, s) => (s === r ? mine : other) as Slot));

export const gradBytes = BYTES.g * PSI; // 14 GB
export const actBytes = TOKENS * WIDTH * 2; // one activation tensor of the tensor-parallel group, 16 bit

export const fmtGb = (x: number) => String(Number(x.toFixed(2)));

export function tpCommGb(n: number): number {
  // 2 all-reduces per layer in the forward pass and 2 in the backward pass (Shoeybi et al. 2019), each of one tensor
  // of TOKENS x WIDTH numbers; every ring all-reduce sends 2(n-1)/n times the tensor from each GPU.
  return (2 * LAYERS * ring(n) * actBytes) / GB;
}

export function totalCommGb(s: Strategy, n: number): number {
  const g = gradBytes / GB;
  if (s === 'dp' || s === 'z2') return ring(n) * g;
  if (s === 'z1') return ring(n) * g + half(n) * g; // all-reduce of the gradients, then all-gather of the weights
  if (s === 'z3') return 3 * half(n) * g;
  if (s === 'tp') return 2 * tpCommGb(n);
  return 0;
}

export function stepsFor(s: Exclude<Strategy, 'pp'>, n: number): Step[] {
  const g = gradBytes / GB;
  const empty = all(n, 0);
  const full = all(n, 1);
  const local = all(n, 3);
  const mine = own(n, 1, 0);
  const rs: Comm = { kind: 'reduce-scatter', gb: half(n) * g, note: 'each GPU sends the parts of the gradient that belong to the others and receives the sum of its own part' };
  const ag: Comm = { kind: 'all-gather', gb: half(n) * g, note: 'each GPU sends its own part to all the others' };
  if (s === 'dp') {
    return [
      { title: 'Start', text: `Every GPU holds a full copy of the weights and of the optimizer states. All ${n} copies are identical.`, w: full, g: empty, o: full, temp: false, comm: null },
      { title: 'Forward and backward', text: 'Each GPU runs the model on its own share of the batch. The gradients it gets differ from GPU to GPU.', w: full, g: local, o: full, temp: false, comm: null },
      { title: 'All-reduce the gradients', text: 'The gradients are averaged over the GPUs. Afterwards every GPU holds the same averaged gradient, which equals the gradient of the whole batch.', w: full, g: full, o: full, temp: false, comm: { kind: 'all-reduce', gb: ring(n) * g, note: 'a ring all-reduce: a reduce-scatter followed by an all-gather' } },
      { title: 'Update', text: 'Every GPU applies the same optimizer step to its own full copy. The work is repeated on all GPUs, and the copies stay identical.', w: full, g: full, o: full, temp: false, comm: null },
    ];
  }
  if (s === 'z1') {
    return [
      { title: 'Start', text: `The weights are copied on every GPU. The optimizer states (the largest part) are split: GPU r keeps only part r, which is 1/${n} of them.`, w: full, g: empty, o: mine, temp: false, comm: null },
      { title: 'Forward and backward', text: 'As in data parallelism: each GPU works on its own share of the batch and gets a full-size local gradient.', w: full, g: local, o: mine, temp: false, comm: null },
      { title: 'All-reduce the gradients', text: 'As in data parallelism, the gradients are averaged and every GPU keeps the full averaged gradient. (The ZeRO paper analyses stages 2 and 3; this form of stage 1 is the lesson’s own description.)', w: full, g: full, o: mine, temp: false, comm: { kind: 'all-reduce', gb: ring(n) * g, note: 'the same all-reduce as plain data parallelism' } },
      { title: 'Update own part', text: 'Each GPU updates only its own part of the weights with its own part of the optimizer states. The other parts of its weights are now out of date.', w: own(n, 1, 4), g: full, o: mine, temp: false, comm: null },
      { title: 'All-gather the weights', text: 'Each GPU sends its updated part to all the others. Every GPU again holds a full, up to date copy of the weights.', w: own(n, 1, 2), g: full, o: mine, temp: false, comm: ag },
    ];
  }
  if (s === 'z2') {
    return [
      { title: 'Start', text: `The weights are copied on every GPU. The optimizer states are split into ${n} parts, one per GPU.`, w: full, g: empty, o: mine, temp: false, comm: null },
      { title: 'Forward', text: 'Each GPU runs the forward pass on its own share of the batch. No communication is needed.', w: full, g: empty, o: mine, temp: false, comm: null },
      { title: 'Backward with reduce-scatter', text: 'As each layer’s gradient is computed, it is summed and sent to the GPU that owns that part, and the other GPUs drop it at once. A GPU therefore keeps only its own part of the gradient.', w: full, g: mine, o: mine, temp: false, comm: rs },
      { title: 'Update own part', text: 'Each GPU updates its own part of the weights. The other parts of its weights are out of date.', w: own(n, 1, 4), g: mine, o: mine, temp: false, comm: null },
      { title: 'All-gather the weights', text: 'The updated parts are exchanged. Every GPU holds a full, up to date copy of the weights again.', w: own(n, 1, 2), g: mine, o: mine, temp: false, comm: ag },
    ];
  }
  if (s === 'z3') {
    return [
      { title: 'Start', text: `Nothing is replicated. GPU r holds part r of the weights, part r of the gradients and part r of the optimizer states: 1/${n} of everything.`, w: mine, g: empty, o: mine, temp: false, comm: null },
      { title: 'Forward with all-gather', text: 'Before each layer runs, the GPUs all-gather that layer’s weights. After the layer has run, the gathered copy is dropped. Only one layer is whole at a time.', w: own(n, 1, 2), g: empty, o: mine, temp: true, comm: { ...ag, note: 'layer by layer; in total each GPU receives all the parts it does not own' } },
      { title: 'Backward: all-gather and reduce-scatter', text: 'The weights of each layer are gathered again for its backward pass. Each gradient is then summed and sent to its owner, and the gathered weights are dropped.', w: own(n, 1, 2), g: mine, o: mine, temp: true, comm: { kind: 'reduce-scatter + all-gather', gb: 2 * half(n) * g, note: 'a second all-gather of the weights plus a reduce-scatter of the gradients' } },
      { title: 'Update own part', text: 'Each GPU updates its own part of the weights. No final all-gather is needed: the next forward pass gathers what it needs.', w: mine, g: mine, o: mine, temp: false, comm: null },
    ];
  }
  // tensor parallel
  const oneGb = (ring(n) * actBytes) / GB;
  return [
    { title: 'Start', text: `Every weight matrix is cut into ${n} slices and GPU r keeps slice r of every layer. The weights, gradients and optimizer states are all 1/${n} of the total. Every GPU gets the same tokens.`, w: mine, g: empty, o: mine, temp: false, comm: null },
    { title: 'Forward: 2 all-reduces per layer', text: `In each layer every GPU multiplies the same input by its own slice (the first matrix is cut by columns, the second by rows). The partial outputs are then added with an all-reduce: once after attention and once after the feed-forward part. One all-reduce moves ${oneGb.toFixed(2)} GB per GPU here (${TOKENS.toLocaleString('en-US')} tokens, width ${WIDTH}), and the model has ${LAYERS} layers.`, w: mine, g: empty, o: mine, temp: false, comm: { kind: 'all-reduce (many, small)', gb: tpCommGb(n), note: `${2 * LAYERS} all-reduces of ${(actBytes / 1e6).toFixed(0)} MB; they happen inside the layers and cannot be postponed` } },
    { title: 'Backward: 2 more per layer', text: 'The backward pass has the same structure and needs two more all-reduces per layer, on the gradient of the activations. Each GPU keeps the gradient of its own slice of the weights, so no gradient all-reduce over the slices is needed.', w: mine, g: mine, o: mine, temp: false, comm: { kind: 'all-reduce (many, small)', gb: tpCommGb(n), note: `${2 * LAYERS} all-reduces again` } },
    { title: 'Update own slice', text: 'Each GPU updates its own slice with its own slice of the optimizer states. Nothing more is sent.', w: mine, g: mine, o: mine, temp: false, comm: null },
  ];
}

// resident bytes per GPU for one step, by row; slots marked 2 do not count when `temp` (one layer at a time)
export function memory(step: Step, n: number, gpu = 0): { w: number; g: number; o: number; total: number } {
  const count = (row: Slot[]) => row.filter((v) => v === 1 || v === 3 || v === 4 || (v === 2 && !step.temp)).length;
  const w = (count(step.w[gpu]) * BYTES.w * PSI) / n / GB;
  const g = (count(step.g[gpu]) * BYTES.g * PSI) / n / GB;
  const o = (count(step.o[gpu]) * BYTES.o * PSI) / n / GB;
  return { w, g, o, total: w + g + o };
}

export function peak(steps: Step[], n: number): number {
  return Math.max(...steps.map((s) => memory(s, n).total));
}

export function pipelineMemory(n: number) {
  const f = 1 / n;
  const w = f * BYTES.w * PSI / GB, g = f * BYTES.g * PSI / GB, o = f * BYTES.o * PSI / GB;
  return { w, g, o, total: w + g + o };
}

// ---- pipeline schedules --------------------------------------------------------------------------------------
// A forward pass of one micro-batch through one stage takes 1 time unit and a backward pass takes 2
// (the assumption of the figures in Narayanan et al. 2021). Each stage runs its list of operations in order; an
// operation starts when the stage is free and the operation it depends on has finished.
export type Sched = 'gpipe' | '1f1b';
export interface Block { stage: number; mb: number; kind: 'F' | 'B'; start: number; end: number }
export interface Pipe { blocks: Block[]; total: number; idle: number; maxStored: number }

export function simulatePipeline(p: number, m: number, sched: Sched): Pipe {
  const ops: { kind: 'F' | 'B'; mb: number }[][] = [];
  for (let s = 0; s < p; s++) {
    const list: { kind: 'F' | 'B'; mb: number }[] = [];
    if (sched === 'gpipe') {
      for (let j = 0; j < m; j++) list.push({ kind: 'F', mb: j });
      for (let j = 0; j < m; j++) list.push({ kind: 'B', mb: j });
    } else {
      const warm = Math.min(p - 1 - s, m);
      let f = 0, b = 0;
      for (; f < warm; f++) list.push({ kind: 'F', mb: f });
      while (f < m) { list.push({ kind: 'F', mb: f++ }); list.push({ kind: 'B', mb: b++ }); }
      while (b < m) list.push({ kind: 'B', mb: b++ });
    }
    ops.push(list);
  }
  const end = new Map<string, number>();
  const free = Array(p).fill(0);
  const idx = Array(p).fill(0);
  const blocks: Block[] = [];
  let left = 2 * p * m;
  while (left > 0) {
    let progressed = false;
    for (let s = 0; s < p; s++) {
      while (idx[s] < ops[s].length) {
        const o = ops[s][idx[s]];
        let ready = 0;
        if (o.kind === 'F') {
          if (s > 0) { const d = end.get(`F${s - 1},${o.mb}`); if (d === undefined) break; ready = d; }
        } else {
          const own = end.get(`F${s},${o.mb}`);
          if (own === undefined) break;
          ready = own;
          if (s < p - 1) { const d = end.get(`B${s + 1},${o.mb}`); if (d === undefined) break; ready = Math.max(ready, d); }
        }
        const start = Math.max(free[s], ready);
        const dur = o.kind === 'F' ? 1 : 2;
        end.set(`${o.kind}${s},${o.mb}`, start + dur);
        free[s] = start + dur;
        blocks.push({ stage: s, mb: o.mb, kind: o.kind, start, end: start + dur });
        idx[s]++; left--; progressed = true;
      }
    }
    if (!progressed) throw new Error('pipeline schedule deadlocked');
  }
  const total = Math.max(...blocks.map((b) => b.end));
  const busy = 3 * m;
  // most micro-batches whose activations a stage holds at once: forward done, backward not finished
  let maxStored = 0;
  for (let s = 0; s < p; s++) {
    const ev: [number, number][] = [];
    for (const b of blocks) {
      if (b.stage !== s) continue;
      if (b.kind === 'F') ev.push([b.end, +1]);
      else ev.push([b.end, -1]);
    }
    ev.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    let cur = 0;
    for (const [, d] of ev) { cur += d; maxStored = Math.max(maxStored, cur); }
  }
  return { blocks, total, idle: (total - busy) / total, maxStored };
}

export const bubbleFraction = (p: number, m: number) => (p - 1) / (m + p - 1);
