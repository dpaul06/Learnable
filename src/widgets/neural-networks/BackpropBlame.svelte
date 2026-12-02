<script lang="ts">
  // P4.7: "Blame flowing backward". A two-layer toy network. Forward animates values left → right (blue),
  // backward animates gradients right → left (orange; edge width = size of the gradient).
  // A nudge test compares the gradient with a real re-run of the forward pass (finite difference).
  import { onMount } from 'svelte';
  import Slider from '../kit/Slider.svelte';
  import { fmt } from '../kit/math';
  import { DEFAULT, WEIGHTS, backward, gradOf, nudge, type Params, type WeightName } from './backpropIntuitionFns';

  let pr = $state<Params>({ ...DEFAULT });
  const g = $derived(backward(pr));
  const n = (v: number) => fmt(v, 2);
  const n3 = (v: number) => fmt(v, 3);
  const n4 = (v: number) => fmt(v, 4);
  const p = (v: number) => (v < 0 ? `(${n(v)})` : n(v));

  const SUB: Record<string, string> = { w11: 'w₁₁', w12: 'w₁₂', w21: 'w₂₁', w22: 'w₂₂', v1: 'v₁', v2: 'v₂' };

  type NodeId = 'x1' | 'x2' | 'h1' | 'h2' | 'yhat' | 'L';

  // ---------- steps ----------
  type Step = { phase: 'start' | 'forward' | 'backward'; focus: NodeId[]; hot: string[]; title: string; text: string };
  const steps: Step[] = $derived([
    { phase: 'start', focus: [], hot: [], title: 'The setup',
      text: `A network with two inputs, two hidden units (each squashes its sum with a sigmoid) and one output. It has 6 weights. For the input (${n(pr.x1)}, ${n(pr.x2)}) and target ${n(pr.y)} we want to know which weights to blame for the loss. Press Step, or Play.` },
    { phase: 'forward', focus: ['h1'], hot: ['x1>h1', 'x2>h1'], title: 'Forward 1 of 4: hidden unit 1',
      text: `z₁ = ${p(pr.w11)}×${p(pr.x1)} + ${p(pr.w12)}×${p(pr.x2)} = ${n3(g.z1)}, so h₁ = σ(z₁) = ${n3(g.h1)}` },
    { phase: 'forward', focus: ['h2'], hot: ['x1>h2', 'x2>h2'], title: 'Forward 2 of 4: hidden unit 2',
      text: `z₂ = ${p(pr.w21)}×${p(pr.x1)} + ${p(pr.w22)}×${p(pr.x2)} = ${n3(g.z2)}, so h₂ = σ(z₂) = ${n3(g.h2)}` },
    { phase: 'forward', focus: ['yhat'], hot: ['h1>yhat', 'h2>yhat'], title: 'Forward 3 of 4: the output',
      text: `ŷ = v₁h₁ + v₂h₂ = ${p(pr.v1)}×${n3(g.h1)} + ${p(pr.v2)}×${n3(g.h2)} = ${n3(g.yhat)}` },
    { phase: 'forward', focus: ['L'], hot: ['yhat>L'], title: 'Forward 4 of 4: the loss',
      text: `L = (ŷ − y)² = (${n3(g.yhat)} − ${p(pr.y)})² = ${n3(g.L)}. One number for 6 weights. Which weights are to blame? Now go backward.` },
    { phase: 'backward', focus: ['L'], hot: [], title: 'Backward 1 of 5: start at the loss',
      text: `∂L/∂L = 1. Nudge the loss by a little and the loss changes by that much. Every blame below is "how much does L change if I nudge this value?"` },
    { phase: 'backward', focus: ['yhat'], hot: ['yhat>L'], title: 'Backward 2 of 5: through the square',
      text: `Square rule: slope 2e. ∂L/∂ŷ = 2 × (ŷ − y) = 2 × ${p(g.yhat - pr.y)} = ${n3(g.gyhat)}. ${g.gyhat < 0 ? 'Negative: raising ŷ would lower the loss.' : g.gyhat > 0 ? 'Positive: lowering ŷ would lower the loss.' : 'Zero: ŷ already equals the target.'}` },
    { phase: 'backward', focus: ['h1', 'h2'], hot: ['h1>yhat', 'h2>yhat'], title: 'Backward 3 of 5: through the output sum',
      text: `Multiply swaps: a weight's blame is the incoming blame × the value it multiplied. ∂L/∂v₁ = ${p(g.gyhat)}×${n3(g.h1)} = ${n3(g.gv1)}, ∂L/∂v₂ = ${p(g.gyhat)}×${n3(g.h2)} = ${n3(g.gv2)}. Each hidden unit receives the incoming blame × its output weight: ∂L/∂h₁ = ${n3(g.gh1)}, ∂L/∂h₂ = ${n3(g.gh2)}.` },
    { phase: 'backward', focus: ['h1', 'h2'], hot: [], title: 'Backward 4 of 5: through the sigmoids',
      text: `A nonlinearity scales the blame by its slope σ′(z) = h(1 − h). The slopes are ${n3(g.h1 * (1 - g.h1))} and ${n3(g.h2 * (1 - g.h2))} (never above 0.25). ∂L/∂z₁ = ${p(g.gh1)}×${n3(g.h1 * (1 - g.h1))} = ${n3(g.gz1)}, ∂L/∂z₂ = ${p(g.gh2)}×${n3(g.h2 * (1 - g.h2))} = ${n3(g.gz2)}.` },
    { phase: 'backward', focus: ['x1', 'x2'], hot: ['x1>h1', 'x2>h1', 'x1>h2', 'x2>h2'], title: 'Backward 5 of 5: to the first-layer weights',
      text: `Multiply swaps again: ∂L/∂w₁₁ = ∂L/∂z₁ × x₁ = ${n3(g.gw11)}, ∂L/∂w₁₂ = ${n3(g.gw12)}, ∂L/∂w₂₁ = ${n3(g.gw21)}, ∂L/∂w₂₂ = ${n3(g.gw22)}. Done: one backward sweep gave all 6 blames. (The inputs are data, so we ignore their blame. But x₁ feeds both hidden units, so its blame is the sum of two: ${p(pr.w11 * g.gz1)} + ${p(pr.w21 * g.gz2)} = ${n3(g.gx1)}.)` },
  ]);
  const LAST = 9;
  let i = $state(0);
  const s = $derived(steps[i]);

  // ---------- play / lite ----------
  let lite = $state(false);
  let reduced = $state(false);
  const calm = $derived(lite || reduced);
  let playing = $state(false);
  let timer: ReturnType<typeof setInterval> | undefined;
  function stop() { playing = false; clearInterval(timer); }
  function play() {
    if (playing) { stop(); return; }
    if (calm) { i = LAST; return; } // Lite Mode: show the final values at once
    if (i >= LAST) i = 0;
    playing = true;
    timer = setInterval(() => { if (i >= LAST) stop(); else i += 1; }, 1300);
  }
  function step() { stop(); if (i < LAST) i += 1; }
  function reset() { stop(); i = 0; pr = { ...DEFAULT }; ran = null; nudgeMsg = ''; eps = 0.01; sel = 'w11'; }
  onMount(() => {
    const read = () => { lite = document.documentElement.dataset.lite === 'true'; if (lite) stop(); };
    const mq = matchMedia('(prefers-reduced-motion: reduce)');
    const readMq = () => { reduced = mq.matches; };
    read(); readMq();
    window.addEventListener('lml-lite-change', read);
    mq.addEventListener('change', readMq);
    return () => { stop(); window.removeEventListener('lml-lite-change', read); mq.removeEventListener('change', readMq); };
  });

  // ---------- which things are known ----------
  const valueKnown = (id: NodeId) => id === 'x1' || id === 'x2' || (id === 'h1' && i >= 1) || (id === 'h2' && i >= 2) || (id === 'yhat' && i >= 3) || (id === 'L' && i >= 4);
  // the hidden units show ∂L/∂h first and ∂L/∂z after the sigmoid step
  function gradText(id: NodeId): string | null {
    switch (id) {
      case 'L': return i >= 5 ? '∂L/∂L = 1' : null;
      case 'yhat': return i >= 6 ? `∂L/∂ŷ = ${n(g.gyhat)}` : null;
      case 'h1': return i >= 8 ? `∂L/∂z₁ = ${n(g.gz1)}` : i >= 7 ? `∂L/∂h₁ = ${n(g.gh1)}` : null;
      case 'h2': return i >= 8 ? `∂L/∂z₂ = ${n(g.gz2)}` : i >= 7 ? `∂L/∂h₂ = ${n(g.gh2)}` : null;
      case 'x1': return i >= 9 ? `∂L/∂x₁ = ${n(g.gx1)}` : null;
      case 'x2': return i >= 9 ? `∂L/∂x₂ = ${n(g.gx2)}` : null;
    }
    return null;
  }
  const nodeValue = (id: NodeId) => ({ x1: pr.x1, x2: pr.x2, h1: g.h1, h2: g.h2, yhat: g.yhat, L: g.L })[id];
  const nodeLabel: Record<NodeId, string> = { x1: 'x₁ (input)', x2: 'x₂ (input)', h1: 'hidden 1', h2: 'hidden 2', yhat: 'output', L: 'loss' };
  const nodeSym: Record<NodeId, string> = { x1: 'x₁', x2: 'x₂', h1: 'h₁', h2: 'h₂', yhat: 'ŷ', L: 'L' };

  type Edge = { id: string; a: NodeId; b: NodeId; w?: WeightName; fwd: number; back: number; t: number };
  const EDGES: Edge[] = [
    { id: 'x1>h1', a: 'x1', b: 'h1', w: 'w11', fwd: 1, back: 9, t: 0.55 },
    { id: 'x2>h1', a: 'x2', b: 'h1', w: 'w12', fwd: 1, back: 9, t: 0.28 },
    { id: 'x1>h2', a: 'x1', b: 'h2', w: 'w21', fwd: 2, back: 9, t: 0.28 },
    { id: 'x2>h2', a: 'x2', b: 'h2', w: 'w22', fwd: 2, back: 9, t: 0.55 },
    { id: 'h1>yhat', a: 'h1', b: 'yhat', w: 'v1', fwd: 3, back: 7, t: 0.5 },
    { id: 'h2>yhat', a: 'h2', b: 'yhat', w: 'v2', fwd: 3, back: 7, t: 0.5 },
    { id: 'yhat>L', a: 'yhat', b: 'L', fwd: 4, back: 6, t: 0.5 },
  ];
  const edgeGrad = (e: Edge) => (e.w ? gradOf(g, e.w) : g.gyhat);
  const gmax = $derived(Math.max(1e-9, ...EDGES.map((e) => Math.abs(edgeGrad(e)))));
  const gmaxW = $derived(Math.max(1e-9, ...WEIGHTS.map((k) => Math.abs(gradOf(g, k)))));
  const edgeWidth = (e: Edge) => 2 + (8 * Math.abs(edgeGrad(e))) / gmax;
  const weightKnown = (k: WeightName) => i >= (k.startsWith('v') ? 7 : 9);

  // ---------- layout: wide (left → right) or narrow (top → bottom) ----------
  let width = $state(700);
  const narrow = $derived(width < 560);
  const POS: Record<NodeId, [number, number]> = { x1: [0, 0], x2: [0, 1], h1: [1, 0], h2: [1, 1], yhat: [2, 0.5], L: [3, 0.5] };
  const geo = $derived.by(() => {
    const bw = narrow ? 96 : 112, bh = 56;
    const colPos = narrow ? [0, 104, 196, 288] : [0, 215, 383, 551];
    const rowGap = narrow ? 188 : 92;
    const pts = Object.fromEntries((Object.keys(POS) as NodeId[]).map((k) => {
      const [c, r] = POS[k];
      return [k, narrow ? { cx: 6 + bw / 2 + r * rowGap, cy: 6 + bh / 2 + colPos[c] } : { cx: 6 + bw / 2 + colPos[c], cy: 6 + bh / 2 + r * rowGap }];
    })) as Record<NodeId, { cx: number; cy: number }>;
    const W = Math.max(...Object.values(pts).map((q) => q.cx)) + bw / 2 + 6;
    const H = Math.max(...Object.values(pts).map((q) => q.cy)) + bh / 2 + 6;
    return { bw, bh, pts, W, H };
  });
  function ends(e: Edge) {
    const { pts, bw, bh } = geo;
    const A = pts[e.a], B = pts[e.b];
    return narrow
      ? { x1: A.cx, y1: A.cy + bh / 2, x2: B.cx, y2: B.cy - bh / 2 }
      : { x1: A.cx + bw / 2, y1: A.cy, x2: B.cx - bw / 2, y2: B.cy };
  }
  function ctrl(e: Edge) {
    const { x1, y1, x2, y2 } = ends(e);
    return narrow ? [x1, (y1 + y2) / 2, x2, (y1 + y2) / 2] : [(x1 + x2) / 2, y1, (x1 + x2) / 2, y2];
  }
  const path = (e: Edge) => { const { x1, y1, x2, y2 } = ends(e); const [a, b, c, d] = ctrl(e); return `M${x1},${y1} C${a},${b} ${c},${d} ${x2},${y2}`; };
  function at(e: Edge, t: number) {
    const { x1, y1, x2, y2 } = ends(e); const [a, b, c, d] = ctrl(e);
    const u = 1 - t, k = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
    return { x: k[0] * x1 + k[1] * a + k[2] * c + k[3] * x2, y: k[0] * y1 + k[1] * b + k[2] * d + k[3] * y2 };
  }

  // ---------- nudge test ----------
  let sel = $state<WeightName>('w11');
  let eps = $state(0.01);
  let ran = $state<string | null>(null);
  const key = () => JSON.stringify([pr, sel, eps]);
  const result = $derived(ran === key() ? nudge(pr, sel, eps) : null);
  const backDone = $derived(i >= LAST);
  let nudgeMsg = $state('');
  function runNudge() {
    if (!backDone) { nudgeMsg = 'Finish the backward pass first (press Step or Play): the gradients are not computed yet.'; ran = null; return; }
    nudgeMsg = '';
    ran = key();
  }
  const PHASES = [
    { key: 'forward', label: 'Forward', from: 1, to: 4 },
    { key: 'backward', label: 'Backward', from: 5, to: 9 },
  ];
</script>

<div class="widget bb" data-testid="bb-root" bind:clientWidth={width}>
  <div class="phases" aria-hidden="true">
    {#each PHASES as ph (ph.key)}
      <div class="phase" class:on={s.phase === ph.key}>
        <span>{ph.label}</span>
        <span class="dots">{#each Array.from({ length: ph.to - ph.from + 1 }) as _, k (k)}<i class:lit={i >= ph.from + k}></i>{/each}</span>
      </div>
    {/each}
  </div>

  <svg viewBox={`0 0 ${geo.W} ${geo.H}`} width="100%" style:max-width={`${geo.W}px`} role="img"
    aria-label={`Network graph. ${s.title}. ${s.text}`}>
    {#each EDGES as e (e.id)}
      {@const known = i >= e.back}
      {@const hot = s.hot.includes(e.id)}
      <path d={path(e)} class="edge" class:fwd={!known && i >= e.fwd} class:grad={known} style:stroke-width={known ? edgeWidth(e) : undefined}
        class:sel={e.w === sel} />
      {#if hot && !calm}<path d={path(e)} class={`flow ${s.phase}`} />{/if}
    {/each}
    {#each EDGES as e (e.id + 'l')}
      {#if e.w}
        {@const q = at(e, e.t)}
        <g class="elabel" class:sel={e.w === sel} transform={`translate(${q.x}, ${q.y})`}>
          <rect x="-15" y="-9" width="30" height="18" rx="5" />
          <text text-anchor="middle" y="4">{SUB[e.w]}</text>
        </g>
      {/if}
    {/each}
    {#each Object.keys(POS) as k (k)}
      {@const id = k as NodeId}
      {@const pt = geo.pts[id]}
      {@const gt = gradText(id)}
      <g class="node" class:data={id === 'x1' || id === 'x2'} class:focus={s.focus.includes(id)} class:narrow
        transform={`translate(${pt.cx - geo.bw / 2}, ${pt.cy - geo.bh / 2})`}>
        <rect width={geo.bw} height={geo.bh} rx="9" />
        <text x={geo.bw / 2} y="16" class="nlabel" text-anchor="middle">{nodeLabel[id]}</text>
        <text x={geo.bw / 2} y="34" class="nvalue" text-anchor="middle" data-testid={`bb-val-${id}`}>{valueKnown(id) ? `${nodeSym[id]} = ${n(nodeValue(id))}` : '?'}</text>
        {#if gt}<text x={geo.bw / 2} y="50" class="ngrad" class:muted={id === 'x1' || id === 'x2'} text-anchor="middle" data-testid={`bb-grad-${id}`}>{gt}</text>{/if}
      </g>
    {/each}
  </svg>

  <div class="explain" aria-live="polite" data-testid="bb-explain">
    <p class="explain-title">{s.title}</p>
    <p class="explain-text">{s.text}</p>
  </div>

  <div class="widget-row">
    <button class="btn btn-small btn-primary" type="button" data-testid="bb-step" aria-disabled={i >= LAST} onclick={step}>Step →</button>
    <button class="btn btn-small" type="button" data-testid="bb-play" aria-pressed={playing} onclick={play}>{playing ? 'Pause' : calm ? 'Show all' : 'Play'}</button>
    <button class="btn btn-small" type="button" data-testid="bb-reset" onclick={reset}>Reset</button>
  </div>

  <div class="widget-controls two">
    <Slider label="Target y" bind:value={pr.y} min={-2} max={3} step={0.1} digits={1} />
    <Slider label="Output weight v₂" bind:value={pr.v2} min={-3} max={3} step={0.1} digits={1} />
  </div>
  <details class="more">
    <summary>Change more numbers</summary>
    <div class="widget-controls two">
      <Slider label="Input x₁" bind:value={pr.x1} min={-3} max={3} step={0.1} digits={1} />
      <Slider label="Input x₂" bind:value={pr.x2} min={-3} max={3} step={0.1} digits={1} />
      <Slider label="Weight w₁₁" bind:value={pr.w11} min={-2} max={2} step={0.1} digits={1} />
      <Slider label="Weight w₁₂" bind:value={pr.w12} min={-2} max={2} step={0.1} digits={1} />
      <Slider label="Weight w₂₁" bind:value={pr.w21} min={-2} max={2} step={0.1} digits={1} />
      <Slider label="Weight w₂₂" bind:value={pr.w22} min={-2} max={2} step={0.1} digits={1} />
      <Slider label="Output weight v₁" bind:value={pr.v1} min={-3} max={3} step={0.1} digits={1} />
    </div>
  </details>

  <p class="table-title">The 6 weights and their blame</p>
  <div class="wtable" role="group" aria-label="Weights and their gradients. Choose one for the nudge test.">
    {#each WEIGHTS as k (k)}
      {@const gr = gradOf(g, k)}
      <button type="button" class="wrow" class:sel={sel === k} aria-pressed={sel === k} data-testid={`bb-row-${k}`} onclick={() => (sel = k)}>
        <span class="wname">{SUB[k]}</span>
        <span class="wval" data-testid={`bb-w-${k}`}>{n(pr[k])}</span>
        <span class="wgrad" data-testid={`bb-g-${k}`}>{weightKnown(k) ? n3(gr) : '—'}</span>
        <span class="wbar" aria-hidden="true"><i style:width={weightKnown(k) ? `${Math.max(3, (100 * Math.abs(gr)) / gmaxW)}%` : '0%'}></i></span>
      </button>
    {/each}
    <p class="wcap"><span class="c-value">Blue</span>: the weight. <span class="c-grad">Orange</span>: its gradient ∂L/∂weight, with a bar for its size. Tap a row to choose the weight for the nudge test. A negative gradient means: raise this weight to lower the loss.</p>
  </div>

  <div class="nudge">
    <p class="table-title">Nudge test for {SUB[sel]}</p>
    <div class="widget-row tight">
      <span class="lbl" id="bb-eps-l">Nudge size ε:</span>
      {#each [0.1, 0.01, 0.001] as v (v)}
        <button class="btn btn-small" type="button" aria-pressed={eps === v} aria-describedby="bb-eps-l" data-testid={`bb-eps-${v}`} onclick={() => (eps = v)}>{v}</button>
      {/each}
      <button class="btn btn-small btn-primary" type="button" data-testid="bb-nudge" onclick={runNudge}>Nudge and re-run</button>
    </div>
    <div class="result" aria-live="polite" data-testid="bb-nudge-out">
      {#if result}
        <p>Set {SUB[sel]} from {n(pr[sel])} to {n3(pr[sel] + eps)} and run the whole forward pass again: the loss goes from <span class="c-value">{n4(result.before)}</span> to <span class="c-value">{n4(result.after)}</span>, a change of <b data-testid="bb-delta">{n4(result.delta)}</b>.</p>
        <p>The backward pass said: gradient × ε = <span class="c-grad">{n4(result.grad)}</span> × {eps} = <b class="c-grad" data-testid="bb-pred">{n4(result.predicted)}</b>.</p>
        <p>{Math.abs(result.delta - result.predicted) <= 0.15 * Math.abs(result.predicted) + 1e-9 ? 'The two agree, apart from a small error that shrinks as ε does.' : 'ε is large here, so the loss curve has bent away from its tangent. Try a smaller ε.'}</p>
      {:else}
        <p>{nudgeMsg || 'Run the backward pass, then press the button. It changes one weight by ε, re-runs the network and compares the change in the loss with the gradient × ε.'}</p>
      {/if}
      <p class="cost">Finding all 6 gradients by nudging costs <b>6 extra forward passes</b>. The backward pass found all 6 in <b>one sweep</b>. With a million weights it would be a million forward passes against one backward sweep.</p>
    </div>
  </div>
</div>

<style>
  .bb svg { display: block; margin: 0.25rem auto 0; font-family: var(--font-sans); }
  .phases { display: grid; grid-template-columns: 4fr 5fr; gap: 0.35rem; margin-bottom: 0.5rem; }
  .phase { display: grid; gap: 0.2rem; padding: 0.3rem 0.5rem; border-radius: var(--radius-sm); background: var(--bg-sunken); font-size: 0.78rem; font-weight: 700; color: var(--text-muted); }
  .phase.on { color: var(--text); background: var(--accent-soft); }
  .dots { display: flex; gap: 3px; }
  .dots i { flex: 1; height: 4px; border-radius: 2px; background: var(--border-strong); }
  .dots i.lit { background: var(--accent); }
  .edge { fill: none; stroke: var(--border-strong); stroke-width: 2; stroke-linecap: round; }
  .edge.fwd { stroke: var(--c-value); stroke-width: 2.5; }
  .edge.grad { stroke: var(--c-grad); opacity: 0.85; }
  .edge.sel { filter: drop-shadow(0 0 3px var(--accent)); }
  .flow { fill: none; stroke: var(--bg-elev); stroke-width: 3; stroke-dasharray: 4 14; }
  .flow.forward { animation: flowF 0.9s linear infinite; }
  .flow.backward { animation: flowB 0.9s linear infinite; }
  @keyframes flowF { to { stroke-dashoffset: -36; } }
  @keyframes flowB { to { stroke-dashoffset: 36; } }
  .elabel rect { fill: var(--bg-elev); stroke: var(--border-strong); stroke-width: 1; }
  .elabel.sel rect { stroke: var(--accent); stroke-width: 2.5; }
  .elabel text { font-size: 11px; font-weight: 700; fill: var(--text); }
  .node rect { fill: var(--bg-elev); stroke: var(--border-strong); stroke-width: 1.5; }
  .node.data rect { fill: var(--bg-sunken); stroke-dasharray: 4 3; }
  .node.focus rect { stroke: var(--accent); stroke-width: 3.5; fill: var(--accent-soft); }
  .nlabel { font-size: 11.5px; font-weight: 700; fill: var(--text); }
  .nvalue { font-size: 13.5px; font-weight: 700; fill: var(--c-value); font-variant-numeric: tabular-nums; }
  .ngrad { font-size: 11.5px; font-weight: 700; fill: var(--c-grad); font-variant-numeric: tabular-nums; }
  .ngrad.muted { opacity: 0.7; }
  .narrow .nlabel, .narrow .ngrad { font-size: 10.5px; }
  .narrow .nvalue { font-size: 12.5px; }
  .explain { margin-top: 0.6rem; padding: 0.7rem 0.85rem; border-radius: var(--radius-sm); background: var(--bg-sunken); min-height: 8.5rem; }
  .explain-title { margin: 0 0 0.25rem; font-weight: 700; }
  .explain-text { margin: 0; font-family: var(--font-mono); font-size: 0.85rem; line-height: 1.6; overflow-wrap: anywhere; }
  .btn[aria-disabled='true'] { opacity: 0.5; cursor: default; }
  .btn[aria-pressed='true'] { outline: 2px solid var(--accent); outline-offset: 1px; }
  .more { margin-top: 0.5rem; }
  .more summary { cursor: pointer; font-weight: 600; min-height: 40px; padding: 0.4rem 0; }
  .table-title { margin: 0.9rem 0.25rem 0.35rem; font-weight: 700; font-size: 0.92rem; }
  .wtable { display: grid; gap: 0.25rem; }
  .wrow { display: grid; grid-template-columns: 2.6rem 3.2rem 4.4rem minmax(0, 1fr); gap: 0.4rem; align-items: center; min-height: 40px; padding: 0.2rem 0.5rem; font: inherit; color: var(--text); text-align: left; background: var(--bg); border: 1px solid var(--border); border-radius: var(--radius-sm); cursor: pointer; }
  .wrow.sel { border-color: var(--accent); background: var(--accent-soft); box-shadow: 0 0 0 1px var(--accent) inset; }
  .wname { font-weight: 700; }
  .wval { color: var(--c-value); font-weight: 700; font-family: var(--font-mono); font-size: 0.85rem; font-variant-numeric: tabular-nums; }
  .wgrad { color: var(--c-grad); font-weight: 700; font-family: var(--font-mono); font-size: 0.85rem; font-variant-numeric: tabular-nums; }
  .wbar { display: block; height: 10px; border-radius: 5px; background: var(--bg-sunken); overflow: hidden; }
  .wbar i { display: block; height: 100%; background: var(--c-grad); transition: width 0.3s; }
  .wcap { margin: 0.2rem 0.25rem 0; font-size: 0.82rem; color: var(--text-muted); }
  .nudge .widget-row.tight { margin-top: 0.2rem; }
  .lbl { font-size: 0.88rem; font-weight: 600; }
  .result { margin-top: 0.5rem; padding: 0.6rem 0.8rem; border-radius: var(--radius-sm); background: var(--bg-sunken); font-size: 0.9rem; }
  .result p { margin: 0 0 0.4rem; }
  .result p:last-child { margin-bottom: 0; }
  .cost { color: var(--text-muted); }
  :global(html[data-lite='true']) .wbar i { transition: none; }
</style>
