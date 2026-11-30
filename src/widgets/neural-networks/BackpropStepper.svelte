<script lang="ts">
  // P4.8: step through the forward pass, the backward pass and one weight update
  // for a one-neuron model ŷ = w·x + b with squared-error loss L = (ŷ − y)².
  import { fmt } from '../kit/math';

  type NodeId = 'x' | 'w' | 'b' | 'y' | 'u' | 'yhat' | 'e' | 'L';

  // Editable inputs
  let x = $state(2);
  let y = $state(3);
  let w = $state(1.5);
  let b = $state(-1);
  let lr = $state(0.05);
  let round = $state(1);
  let lossHistory = $state<number[]>([]);

  // Forward values
  const u = $derived(w * x);
  const yhat = $derived(u + b);
  const e = $derived(yhat - y);
  const L = $derived(e * e);
  // Backward gradients (∂L/∂·)
  const gL = 1;
  const ge = $derived(2 * e * gL);
  const gyhat = $derived(ge * 1);
  const gy = $derived(ge * -1);
  const gu = $derived(gyhat * 1);
  const gb = $derived(gyhat * 1);
  const gw = $derived(gu * x);
  const gx = $derived(gu * w);
  const wNew = $derived(w - lr * gw);
  const bNew = $derived(b - lr * gb);
  const LNew = $derived((wNew * x + bNew - y) ** 2);

  const n = (v: number) => fmt(v, 3);
  const p = (v: number) => (v < 0 ? `(${n(v)})` : n(v));

  type Step = {
    phase: 'start' | 'forward' | 'backward' | 'update';
    values: NodeId[];   // nodes whose value is known after this step
    grads: NodeId[];    // nodes whose gradient is known after this step
    focus: NodeId[];    // nodes highlighted in this step
    edges?: string[];   // edges carrying a gradient in this step ("from>to")
    title: string;
    text: string;
  };

  const steps: Step[] = $derived.by(() => {
    const F: NodeId[] = ['x', 'w', 'b', 'y'];
    return [
      { phase: 'start', values: F, grads: [], focus: [], title: 'The setup',
        text: `One input x = ${n(x)} with target y = ${n(y)}. The model has two parameters, w = ${n(w)} and b = ${n(b)}. We break the computation into tiny steps, one box each. Press Next.` },
      { phase: 'forward', values: [...F, 'u'], grads: [], focus: ['u'], title: 'Forward 1 of 4: multiply',
        text: `u = w · x = ${p(w)} × ${p(x)} = ${n(u)}` },
      { phase: 'forward', values: [...F, 'u', 'yhat'], grads: [], focus: ['yhat'], title: 'Forward 2 of 4: add',
        text: `ŷ = u + b = ${p(u)} + ${p(b)} = ${n(yhat)}. This is the model's prediction.` },
      { phase: 'forward', values: [...F, 'u', 'yhat', 'e'], grads: [], focus: ['e'], title: 'Forward 3 of 4: error',
        text: `e = ŷ − y = ${p(yhat)} − ${p(y)} = ${n(e)}. ${e === 0 ? 'A perfect prediction!' : e > 0 ? 'The prediction is too high.' : 'The prediction is too low.'}` },
      { phase: 'forward', values: [...F, 'u', 'yhat', 'e', 'L'], grads: [], focus: ['L'], title: 'Forward 4 of 4: loss',
        text: `L = e² = ${p(e)}² = ${n(L)}. Forward pass done. Now: how should w and b change to make L smaller?` },
      { phase: 'backward', values: ['x', 'w', 'b', 'y', 'u', 'yhat', 'e', 'L'], grads: ['L'], focus: ['L'], title: 'Backward 1 of 5: start at the loss',
        text: `∂L/∂L = 1. Trivially, nudging L by a tiny amount changes L by that same amount. Every gradient below is "how much does L change if I nudge this?"` },
      { phase: 'backward', values: ['x', 'w', 'b', 'y', 'u', 'yhat', 'e', 'L'], grads: ['L', 'e'], focus: ['e'], edges: ['e>L'], title: 'Backward 2 of 5: through the square',
        text: `Local rule for a square: d(e²)/de = 2e. Multiply by the gradient arriving from above: ∂L/∂e = 2e × 1 = 2 × ${p(e)} = ${n(ge)}` },
      { phase: 'backward', values: ['x', 'w', 'b', 'y', 'u', 'yhat', 'e', 'L'], grads: ['L', 'e', 'yhat', 'y'], focus: ['yhat', 'y'], edges: ['yhat>e', 'y>e'], title: 'Backward 3 of 5: through the subtraction',
        text: `e = ŷ − y, so ∂e/∂ŷ = 1 and ∂e/∂y = −1. Chain rule: ∂L/∂ŷ = ${p(ge)} × 1 = ${n(gyhat)}. (y also gets a gradient, ${n(gy)}, but y is data, so we never change it.)` },
      { phase: 'backward', values: ['x', 'w', 'b', 'y', 'u', 'yhat', 'e', 'L'], grads: ['L', 'e', 'yhat', 'y', 'u', 'b'], focus: ['u', 'b'], edges: ['u>yhat', 'b>yhat'], title: 'Backward 4 of 5: through the addition',
        text: `An add node passes its gradient unchanged to both inputs (both local derivatives are 1): ∂L/∂u = ${n(gu)} and ∂L/∂b = ${n(gb)}.` },
      { phase: 'backward', values: ['x', 'w', 'b', 'y', 'u', 'yhat', 'e', 'L'], grads: ['L', 'e', 'yhat', 'y', 'u', 'b', 'w', 'x'], focus: ['w', 'x'], edges: ['w>u', 'x>u'], title: 'Backward 5 of 5: through the multiplication',
        text: `A multiply node "swaps": each input's gradient is the incoming gradient times the other input. ∂L/∂w = ${p(gu)} × x = ${p(gu)} × ${p(x)} = ${n(gw)}, and ∂L/∂x = ${p(gu)} × w = ${n(gx)} (x is data, so we ignore it).` },
      { phase: 'update', values: ['x', 'w', 'b', 'y', 'u', 'yhat', 'e', 'L'], grads: ['L', 'e', 'yhat', 'y', 'u', 'b', 'w', 'x'], focus: ['w', 'b'], title: 'Update: one gradient-descent step',
        text: `Move each parameter against its gradient, scaled by the learning rate η = ${n(lr)}:  w ← ${n(w)} − ${n(lr)} × ${p(gw)} = ${n(wNew)},  b ← ${n(b)} − ${n(lr)} × ${p(gb)} = ${n(bNew)}. With the new values the loss would be ${n(LNew)} (it was ${n(L)}).` },
    ];
  });

  let i = $state(0);
  const s = $derived(steps[i]);
  const last = $derived(i === steps.length - 1);

  function nextRound() {
    lossHistory = [...lossHistory, L];
    w = +wNew.toFixed(6);
    b = +bNew.toFixed(6);
    round += 1;
    i = 1;
  }
  function restart() {
    x = 2; y = 3; w = 1.5; b = -1; lr = 0.05; round = 1; lossHistory = []; i = 0;
  }
  function edited() { i = 0; round = 1; lossHistory = []; }

  // ---------- Layout: wide (left → right) or narrow (top → bottom) ----------
  let width = $state(720);
  const narrow = $derived(width < 560);
  // grid positions: [column, row]
  const POS: Record<NodeId, [number, number]> = {
    x: [0, 0], w: [0, 1], u: [1, 0.5], b: [1, 1.6], yhat: [2, 1.05], y: [2, 2.25], e: [3, 1.65], L: [4, 1.65],
  };
  const geo = $derived.by(() => {
    const bw = narrow ? 90 : 122, bh = 66;
    const colGap = narrow ? 100 : 152, rowGap = narrow ? 96 : 80;
    const place = (id: NodeId) => {
      const [c, r] = POS[id];
      return narrow
        ? { cx: 12 + bw / 2 + r * rowGap, cy: 12 + bh / 2 + c * colGap }
        : { cx: 12 + bw / 2 + c * colGap, cy: 12 + bh / 2 + r * rowGap };
    };
    const pts = Object.fromEntries((Object.keys(POS) as NodeId[]).map((k) => [k, place(k)])) as Record<NodeId, { cx: number; cy: number }>;
    const W = Math.max(...Object.values(pts).map((q) => q.cx)) + bw / 2 + 12;
    const H = Math.max(...Object.values(pts).map((q) => q.cy)) + bh / 2 + 12;
    return { bw, bh, pts, W, H };
  });

  const EDGES: [NodeId, NodeId][] = [['x', 'u'], ['w', 'u'], ['u', 'yhat'], ['b', 'yhat'], ['yhat', 'e'], ['y', 'e'], ['e', 'L']];

  const META: Record<NodeId, { label: string; sym: string; kind: 'data' | 'param' | 'op'; value: () => number; grad: () => number }> = {
    x: { sym: 'x', label: 'x (input)', kind: 'data', value: () => x, grad: () => gx },
    y: { sym: 'y', label: 'y (target)', kind: 'data', value: () => y, grad: () => gy },
    w: { sym: 'w', label: 'w (weight)', kind: 'param', value: () => w, grad: () => gw },
    b: { sym: 'b', label: 'b (bias)', kind: 'param', value: () => b, grad: () => gb },
    u: { sym: 'u', label: 'u = w·x', kind: 'op', value: () => u, grad: () => gu },
    yhat: { sym: 'ŷ', label: 'ŷ = u + b', kind: 'op', value: () => yhat, grad: () => gyhat },
    e: { sym: 'e', label: 'e = ŷ − y', kind: 'op', value: () => e, grad: () => ge },
    L: { sym: 'L', label: 'L = e²', kind: 'op', value: () => L, grad: () => gL },
  };

  // Edge endpoints: leave the source box's far side, enter the target box's near side.
  function edgePath(a: NodeId, t: NodeId) {
    const { pts, bw, bh } = geo;
    const A = pts[a], B = pts[t];
    if (narrow) {
      const y1 = A.cy + bh / 2, y2 = B.cy - bh / 2, my = (y1 + y2) / 2;
      return `M${A.cx},${y1} C${A.cx},${my} ${B.cx},${my} ${B.cx},${y2}`;
    }
    const x1 = A.cx + bw / 2, x2 = B.cx - bw / 2, mx = (x1 + x2) / 2;
    return `M${x1},${A.cy} C${mx},${A.cy} ${mx},${B.cy} ${x2},${B.cy}`;
  }

  const PHASES = [
    { key: 'forward', label: 'Forward', from: 1, to: 4 },
    { key: 'backward', label: 'Backward', from: 5, to: 9 },
    { key: 'update', label: 'Update', from: 10, to: 10 },
  ];
</script>

<div class="widget bp" bind:clientWidth={width}>
  <div class="phases" aria-hidden="true">
    {#each PHASES as ph (ph.key)}
      <div class="phase" class:on={s.phase === ph.key} class:done={i > ph.to}>
        <span>{ph.label}</span>
        <span class="dots">{#each Array.from({ length: ph.to - ph.from + 1 }) as _, k (k)}<i class:lit={i >= ph.from + k}></i>{/each}</span>
      </div>
    {/each}
  </div>

  <svg viewBox={`0 0 ${geo.W} ${geo.H}`} width="100%" style:max-width={`${geo.W}px`} role="img"
    aria-label={`Computation graph. ${s.title}. ${s.text}`}>
    {#each EDGES as [a, t] (a + t)}
      {@const hot = s.edges?.includes(`${a}>${t}`)}
      <path d={edgePath(a, t)} class="edge" class:hot />
      {#if hot}<path d={edgePath(a, t)} class="edge-flow" />{/if}
    {/each}
    {#each Object.entries(geo.pts) as [id, pt] (id)}
      {@const k = id as NodeId}
      {@const m = META[k]}
      {@const hasV = s.values.includes(k)}
      {@const hasG = s.grads.includes(k)}
      {@const focus = s.focus.includes(k)}
      <g class={`node ${m.kind}`} class:focus class:narrow transform={`translate(${pt.cx - geo.bw / 2}, ${pt.cy - geo.bh / 2})`}>
        <rect width={geo.bw} height={geo.bh} rx="9" />
        <text x={geo.bw / 2} y="19" class="nlabel" text-anchor="middle">{m.label}</text>
        <text x={geo.bw / 2} y="39" class="nvalue" text-anchor="middle">{hasV ? n(m.value()) : '?'}</text>
        {#if hasG}
          <text x={geo.bw / 2} y="57" class="ngrad" text-anchor="middle" class:muted-grad={m.kind === 'data'}>∂L/∂{m.sym} = {n(m.grad())}</text>
        {/if}
      </g>
    {/each}
  </svg>

  <div class="explain" aria-live="polite">
    <p class="explain-title">{s.title}{round > 1 ? ` · round ${round}` : ''}</p>
    <p class="explain-text">{s.text}</p>
  </div>

  <div class="widget-row">
    <button class="btn btn-small" type="button" onclick={() => (i = Math.max(0, i - 1))} disabled={i === 0}>← Back</button>
    {#if !last}
      <button class="btn btn-small btn-primary" type="button" onclick={() => (i += 1)}>Next →</button>
    {:else}
      <button class="btn btn-small btn-primary" type="button" onclick={nextRound}>Apply update and run another round</button>
    {/if}
    <button class="btn btn-small" type="button" onclick={restart}>Start over</button>
  </div>

  {#if lossHistory.length}
    <p class="widget-hint">Loss by round: {[...lossHistory, L].map((v) => n(v)).join(' → ')}</p>
  {/if}

  <details class="inputs">
    <summary>Change the numbers</summary>
    <div class="input-grid">
      {#each [['x', 'input x'], ['y', 'target y'], ['w', 'weight w'], ['b', 'bias b'], ['lr', 'learning rate η']] as [key, label] (key)}
        <label>
          <span>{label}</span>
          {#if key === 'x'}<input type="number" step="0.5" inputmode="decimal" bind:value={x} oninput={edited} />
          {:else if key === 'y'}<input type="number" step="0.5" inputmode="decimal" bind:value={y} oninput={edited} />
          {:else if key === 'w'}<input type="number" step="0.5" inputmode="decimal" bind:value={w} oninput={edited} />
          {:else if key === 'b'}<input type="number" step="0.5" inputmode="decimal" bind:value={b} oninput={edited} />
          {:else}<input type="number" step="0.01" min="0" inputmode="decimal" bind:value={lr} oninput={edited} />{/if}
        </label>
      {/each}
    </div>
  </details>
  <p class="widget-hint"><span class="c-value">Blue</span> numbers are values computed going forward. <span class="c-grad">Orange</span> numbers are gradients computed going backward.</p>
</div>

<style>
  .bp svg { display: block; margin: 0.25rem auto 0; font-family: var(--font-sans); }
  .phases { display: grid; grid-template-columns: 4fr 5fr 2fr; gap: 0.35rem; margin-bottom: 0.5rem; }
  .phase { display: grid; gap: 0.2rem; padding: 0.3rem 0.5rem; border-radius: var(--radius-sm); background: var(--bg-sunken); font-size: 0.78rem; font-weight: 700; color: var(--text-muted); }
  .phase.on { color: var(--text); background: var(--accent-soft); }
  .dots { display: flex; gap: 3px; }
  .dots i { flex: 1; height: 4px; border-radius: 2px; background: var(--border-strong); }
  .dots i.lit { background: var(--accent); }
  .edge { fill: none; stroke: var(--border-strong); stroke-width: 2; }
  .edge.hot { stroke: var(--c-grad); stroke-width: 3; }
  .edge-flow { fill: none; stroke: var(--bg-elev); stroke-width: 3; stroke-dasharray: 4 14; animation: flow 0.9s linear infinite reverse; }
  @keyframes flow { to { stroke-dashoffset: -36; } }
  .node rect { fill: var(--bg-elev); stroke: var(--border-strong); stroke-width: 1.5; }
  .node.param rect { stroke: var(--c-value); stroke-width: 2; }
  .node.data rect { fill: var(--bg-sunken); stroke-dasharray: 4 3; }
  .node.op rect { fill: var(--bg-elev); }
  .node.focus rect { stroke: var(--accent); stroke-width: 3.5; fill: var(--accent-soft); }
  .nlabel { font-size: 12.5px; font-weight: 700; fill: var(--text); }
  .nvalue { font-size: 15px; font-weight: 700; fill: var(--c-value); font-variant-numeric: tabular-nums; }
  .ngrad { font-size: 12.5px; font-weight: 700; fill: var(--c-grad); font-variant-numeric: tabular-nums; }
  .muted-grad { opacity: 0.55; }
  .narrow .nlabel, .narrow .ngrad { font-size: 11.5px; }
  .explain { margin-top: 0.6rem; padding: 0.7rem 0.85rem; border-radius: var(--radius-sm); background: var(--bg-sunken); min-height: 6.5rem; }
  .explain-title { margin: 0 0 0.25rem; font-weight: 700; }
  .explain-text { margin: 0; font-family: var(--font-mono); font-size: 0.875rem; line-height: 1.6; }
  .inputs { margin-top: 0.75rem; }
  .inputs summary { cursor: pointer; font-weight: 600; min-height: 40px; padding: 0.4rem 0; }
  .input-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(8.5rem, 100%), 1fr)); gap: 0.6rem; }
  .input-grid label { display: grid; gap: 0.2rem; font-size: 0.85rem; font-weight: 600; }
  .input-grid input { width: 100%; min-width: 0; box-sizing: border-box; min-height: 40px; padding: 0.3rem 0.5rem; font: inherit; font-family: var(--font-mono); color: var(--text); background: var(--bg); border: 1px solid var(--border-strong); border-radius: var(--radius-sm); }
</style>
