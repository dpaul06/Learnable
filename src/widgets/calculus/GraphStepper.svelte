<script lang="ts">
  // P1.C10: a computational graph for f(x, y) = (x + y) * sin(x). Forward values are blue, gradients are orange.
  // Reverse mode: a forward pass, then one backward pass from f gives the derivative with respect to every input.
  // Forward mode: derivatives travel forward with the values, for one seeded input at a time.
  import Slider from '../kit/Slider.svelte';
  import { g, fixed } from './numfmt';
  import {
    NODES, EDGES, FWD_STEPS, BWD_STEPS, values, local, formulaGrads, centralGrads, computed, reverseAfter, forwardAfter,
    activeEdges, activeNodes, type Mode, type NodeId, type Seed,
  } from './autodiff';

  let { initialMode = 'reverse' }: { initialMode?: Mode } = $props();

  let x = $state(1);
  let y = $state(2);
  let mode = $state<Mode>(initialMode);
  let seed = $state<Seed>('x');
  let fwd = $state(0);
  let bwd = $state(0);

  const v = $derived(values(x, y));
  const have = $derived(computed(fwd));
  const rev = $derived(reverseAfter(v, mode === 'reverse' ? bwd : 0));
  const tan = $derived(forwardAfter(v, seed, mode === 'forward' ? fwd : 0));
  const actE = $derived(activeEdges(mode, fwd, bwd));
  const actN = $derived(activeNodes(mode, fwd, bwd));

  const exact = $derived(formulaGrads(x, y));
  const fd = $derived(centralGrads(x, y));
  const done = $derived(mode === 'reverse' ? bwd === BWD_STEPS : fwd === FWD_STEPS);

  // node geometry in the 310 x 312 viewBox
  const W = 98;
  const H = 60;
  const POS: Record<NodeId, { cx: number; cy: number }> = {
    x: { cx: 62, cy: 36 }, y: { cx: 248, cy: 36 }, s: { cx: 62, cy: 150 }, a: { cx: 186, cy: 150 }, f: { cx: 124, cy: 270 },
  };
  const NAME: Record<NodeId, string> = { x: 'x (input)', y: 'y (input)', a: 'a = x + y', s: 's = sin x', f: 'f = a · s' };
  // edge anchor points (start at the bottom of the earlier node, end at the top of the later node) and label spots
  const EDGE_GEO: Record<string, { x1: number; y1: number; x2: number; y2: number }> = {
    xs: { x1: 44, y1: 67, x2: 44, y2: 119 },
    xa: { x1: 90, y1: 67, x2: 172, y2: 119 },
    ya: { x1: 248, y1: 67, x2: 204, y2: 119 },
    af: { x1: 172, y1: 181, x2: 142, y2: 239 },
    sf: { x1: 62, y1: 181, x2: 106, y2: 239 },
  };
  const mid = (k: string) => ({ mx: (EDGE_GEO[k].x1 + EDGE_GEO[k].x2) / 2, my: (EDGE_GEO[k].y1 + EDGE_GEO[k].y2) / 2 });
  const childStep: Record<string, number> = { xs: 3, xa: 2, ya: 2, af: 4, sf: 4 };
  const edgeShown = (k: string) => fwd >= childStep[k];
  const edgeLabel: Record<string, string> = { xs: 'cos x', xa: '1', ya: '1', af: 's', sf: 'a' };

  const num = (n: number) => (n === 0 || (Math.abs(n) >= 0.001 && Math.abs(n) < 100) ? fixed(n, 4) : g(n, 4));
  const neg = (n: number) => (n < 0 ? `(${num(n)})` : num(n));

  const seedName = $derived(seed);
  function gradText(n: NodeId): string {
    if (mode === 'reverse') {
      const val = rev.grad[n];
      return val === undefined ? '' : `∂f/∂${n}=${num(val)}${rev.final.has(n) ? '' : '…'}`;
    }
    if (fwd === 0 || !have.has(n)) return '';
    const val = tan[n];
    return val === undefined ? '' : `∂${n}/∂${seedName}=${num(val)}`;
  }
  const valText = (n: NodeId) => (have.has(n) ? num(v[n]) : '·');
  const fitLen = (t: string, per: number) => (t.length * per > W - 6 ? W - 6 : undefined);
  const gradLabel = (n: NodeId) => `Derivative at node ${n}: ${gradText(n) || 'not yet known'}`;

  const status = $derived.by(() => {
    const L = (k: string) => num(local(v, k));
    if (mode === 'reverse') {
      if (bwd === 0) {
        if (fwd === 0) return { state: 'start', cls: '', text: 'Nothing is computed yet. The graph has two inputs, x and y, and three operations. Press Step forward to compute the values one node at a time.' };
        if (fwd === 1) return { state: 'forward', cls: '', text: `The inputs: x = ${num(v.x)} and y = ${num(v.y)}.` };
        if (fwd === 2) return { state: 'forward', cls: '', text: `a = x + y = ${num(v.x)} + ${neg(v.y)} = ${num(v.a)}.` };
        if (fwd === 3) return { state: 'forward', cls: '', text: `s = sin x = sin ${num(v.x)} = ${num(v.s)}.` };
        return { state: 'forward-done', cls: 'good', text: `f = a · s = ${num(v.a)} × ${neg(v.s)} = ${num(v.f)}. The forward pass is done, and every value is kept for the backward pass. Press Step backward.` };
      }
      const r = rev;
      if (bwd === 1) return { state: 'backward', cls: '', text: 'Seed: how much does f change per unit change of f itself? Exactly 1. The backward pass starts here.' };
      if (bwd === 2) return { state: 'backward', cls: '', text: `f = a · s, so ∂f/∂a = s = ${L('af')} and ∂f/∂s = a = ${L('sf')}. Gradient at a: 1 × ${L('af')} = ${num(r.grad.a!)}. Gradient at s: 1 × ${L('sf')} = ${num(r.grad.s!)}.` };
      if (bwd === 3) return { state: 'backward', cls: '', text: `s = sin x, so the local derivative is cos x = ${L('xs')}. Along this path x receives ${num(r.grad.s!)} × ${L('xs')} = ${num(r.xParts[0])}. It is not the final gradient: x is also used in a.` };
      if (bwd === 4) return { state: 'backward', cls: '', text: `a = x + y, so the local derivative with respect to x is 1. Along this second path x receives ${num(r.grad.a!)} × 1 = ${num(r.xParts[1])}. Because x is used twice, the two gradients add: ${num(r.xParts[0])} + ${neg(r.xParts[1])} = ${num(r.grad.x!)}.` };
      return {
        state: 'done',
        cls: 'good',
        text: `The local derivative of a with respect to y is 1, so ∂f/∂y = ${num(r.grad.a!)} × 1 = ${num(r.grad.y!)}. One backward pass has given the derivative with respect to both inputs.`,
      };
    }
    // forward mode
    const t = tan;
    const sd = seed;
    if (fwd === 0) return { state: 'start', cls: '', text: `Forward mode carries a derivative along with every value. Choose which input to nudge (the seed), then press Step forward. Here the seed is ${sd}.` };
    if (fwd === 1) return { state: 'forward', cls: '', text: `The inputs, x = ${num(v.x)} and y = ${num(v.y)}, and their seeds: ∂x/∂${sd} = ${t.x}, ∂y/∂${sd} = ${t.y}. The seeded input is the one being nudged.` };
    if (fwd === 2) return { state: 'forward', cls: '', text: `a = x + y = ${num(v.a)}. Its derivative adds the derivatives of its inputs: ∂a/∂${sd} = ${num(t.x!)} + ${num(t.y!)} = ${num(t.a!)}.` };
    if (fwd === 3) return { state: 'forward', cls: '', text: `s = sin x = ${num(v.s)}. Its derivative is cos x times the derivative of x: ∂s/∂${sd} = ${L('xs')} × ${num(t.x!)} = ${num(t.s!)}.` };
    const other = sd === 'x' ? 'y' : 'x';
    return {
      state: 'done',
      cls: 'good',
      text: `f = a · s = ${num(v.f)}. By the product rule, ∂f/∂${sd} = ${num(t.a!)} × ${neg(v.s)} + ${num(v.a)} × ${neg(t.s!)} = ${num(t.f!)}. This one pass gave only ∂f/∂${sd}: for ∂f/∂${other} the seed must move to ${other} and the whole pass must run again.`,
    };
  });

  const zeroNote = $derived.by(() => {
    if (!done) return '';
    const zs: string[] = [];
    if (mode === 'reverse') {
      if (Math.abs(rev.grad.x!) < 1e-9) zs.push('x');
      if (Math.abs(rev.grad.y!) < 1e-9) zs.push('y');
    } else if (Math.abs(tan.f!) < 1e-9) zs.push(seed);
    return zs.length ? ` A derivative of 0 here means a tiny nudge to ${zs.join(' or ')} leaves f unchanged to first order.` : '';
  });

  const tol = 1e-7;
  const check = $derived.by(() => {
    if (!done) return null;
    if (mode === 'reverse') {
      const okx = Math.abs(rev.grad.x! - fd.dx) <= tol * Math.max(1, Math.abs(fd.dx));
      const oky = Math.abs(rev.grad.y! - fd.dy) <= tol * Math.max(1, Math.abs(fd.dy));
      return { ok: okx && oky, text: `Check with central differences (nudge each input by 0.00001 both ways, no rules used): ∂f/∂x ≈ ${num(fd.dx)} and ∂f/∂y ≈ ${num(fd.dy)}. The backward pass gave ${num(rev.grad.x!)} and ${num(rev.grad.y!)}: ${okx && oky ? 'they agree' : 'they disagree'}.` };
    }
    const mine = tan.f!;
    const theirs = seed === 'x' ? fd.dx : fd.dy;
    const ok = Math.abs(mine - theirs) <= tol * Math.max(1, Math.abs(theirs));
    return { ok, text: `Check with a central difference (no rules used): ∂f/∂${seed} ≈ ${num(theirs)}. The forward pass gave ${num(mine)}: ${ok ? 'they agree' : 'they disagree'}.` };
  });

  const passText = $derived(
    mode === 'reverse'
      ? 'Passes for the derivatives of f with respect to all 2 inputs: 1 backward pass (f is a single output) after the forward pass. Forward mode would need 2, one per input.'
      : 'Passes for the derivatives of f with respect to all 2 inputs: 2 forward passes, one per input. Reverse mode needs 1 backward pass (f is a single output).',
  );

  const summary = $derived(
    NODES.map((n) => `${n}: ${have.has(n) ? 'value ' + num(v[n]) : 'no value yet'}${gradText(n) ? ', ' + gradText(n) : ''}`).join('; '),
  );

  function stepForward() { if (fwd < FWD_STEPS) fwd += 1; }
  function stepBackward() { if (mode === 'reverse' && fwd === FWD_STEPS && bwd < BWD_STEPS) bwd += 1; }
  function undo() { if (bwd > 0) bwd -= 1; else if (fwd > 0) fwd -= 1; }
  function reset() { fwd = 0; bwd = 0; x = 1; y = 2; seed = 'x'; mode = initialMode; }
  function runAll() { fwd = FWD_STEPS; bwd = mode === 'reverse' ? BWD_STEPS : 0; }
  function setMode(m: Mode) { mode = m; bwd = 0; }
  const canBack = $derived(mode === 'reverse' && fwd === FWD_STEPS && bwd < BWD_STEPS);
</script>

<div class="widget gs-widget" data-mode={mode} data-fwd={fwd} data-bwd={bwd} data-state={status.state} data-gx={rev.grad.x ?? ''} data-gy={rev.grad.y ?? ''}>
  <p class="widget-title">Computational graph of f(x, y) = (x + y) · sin x</p>

  <div class="widget-row" role="group" aria-label="Which mode">
    <button type="button" class="btn btn-small" class:active={mode === 'reverse'} aria-pressed={mode === 'reverse'} data-testid="gs-mode-reverse" onclick={() => setMode('reverse')}>Reverse mode</button>
    <button type="button" class="btn btn-small" class:active={mode === 'forward'} aria-pressed={mode === 'forward'} data-testid="gs-mode-forward" onclick={() => setMode('forward')}>Forward mode</button>
    {#if mode === 'forward'}
      <span class="gs-lab">Seed (the input to nudge):</span>
      <button type="button" class="btn btn-small" class:active={seed === 'x'} aria-pressed={seed === 'x'} data-testid="gs-seed-x" onclick={() => (seed = 'x')}>x</button>
      <button type="button" class="btn btn-small" class:active={seed === 'y'} aria-pressed={seed === 'y'} data-testid="gs-seed-y" onclick={() => (seed = 'y')}>y</button>
    {/if}
  </div>

  <div class="widget-controls two">
    <Slider label="Input x" bind:value={x} min={-3} max={3} step={0.1} digits={1} oninput={(val) => (x = +val.toFixed(1))} />
    <Slider label="Input y" bind:value={y} min={-3} max={3} step={0.1} digits={1} oninput={(val) => (y = +val.toFixed(1))} />
  </div>

  <svg class="gs-svg" viewBox="0 0 310 312" role="img" aria-label={`Computational graph. ${summary}`} data-testid="gs-svg">
    <defs>
      <marker id="gs-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
        <path d="M0 1 L9 5 L0 9 z" class="gs-arrowhead" />
      </marker>
      <marker id="gs-arrow-on" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
        <path d="M0 1 L9 5 L0 9 z" class="gs-arrowhead-on" />
      </marker>
    </defs>

    {#each EDGES as e (e.key)}
      {@const geo = EDGE_GEO[e.key]}
      {@const on = actE.includes(e.key)}
      <line class="gs-edge" class:on x1={geo.x1} y1={geo.y1} x2={geo.x2} y2={geo.y2} marker-end={on ? 'url(#gs-arrow-on)' : 'url(#gs-arrow)'} />
    {/each}

    {#each EDGES as e (e.key)}
      {#if edgeShown(e.key)}
        {@const m = mid(e.key)}
        {@const on = actE.includes(e.key)}
        <g class="gs-elabel" class:on data-testid={`gs-edge-${e.key}`} data-local={local(v, e.key)}>
          <rect x={m.mx - 27} y={m.my - 9} width="54" height="18" rx="9" />
          <text x={m.mx} y={m.my + 4} text-anchor="middle">{num(local(v, e.key))}</text>
        </g>
      {/if}
    {/each}

    {#each NODES as n (n)}
      {@const p = POS[n]}
      {@const isOn = actN.includes(n)}
      <g class="gs-node" class:has={have.has(n)} class:on={isOn} data-testid={`gs-node-${n}`}>
        {#if n === 'x'}
          <rect class="gs-fan" x={p.cx - W / 2 - 4} y={p.cy - H / 2 - 4} width={W + 8} height={H + 8} rx="12" />
          <text class="gs-note" x={p.cx + W / 2 + 10} y={p.cy - 4}>used twice:</text>
          <text class="gs-note" x={p.cx + W / 2 + 10} y={p.cy + 9}>gradients add</text>
        {/if}
        <rect class="gs-box" x={p.cx - W / 2} y={p.cy - H / 2} width={W} height={H} rx="9" />
        <text class="gs-name" x={p.cx} y={p.cy - H / 2 + 16} text-anchor="middle">{NAME[n]}</text>
        <text class="gs-val" x={p.cx} y={p.cy - H / 2 + 35} text-anchor="middle" data-testid={`gs-val-${n}`} textLength={fitLen(valText(n), 8.9)} lengthAdjust="spacingAndGlyphs">{valText(n)}</text>
        <text class="gs-grad" x={p.cx} y={p.cy - H / 2 + 53} text-anchor="middle" data-testid={`gs-grad-${n}`} textLength={fitLen(gradText(n), 6.7)} lengthAdjust="spacingAndGlyphs">{gradText(n)}</text>
      </g>
    {/each}
  </svg>

  <div class="widget-row">
    <button type="button" class="btn btn-small btn-primary" data-testid="gs-fwd" disabled={fwd >= FWD_STEPS} onclick={stepForward}>Step forward</button>
    {#if mode === 'reverse'}
      <button type="button" class="btn btn-small btn-primary" data-testid="gs-bwd" disabled={!canBack} onclick={stepBackward}>Step backward</button>
    {/if}
    <button type="button" class="btn btn-small" data-testid="gs-undo" disabled={fwd === 0} onclick={undo}>Undo</button>
    <button type="button" class="btn btn-small" data-testid="gs-all" onclick={runAll}>Run all</button>
    <button type="button" class="btn btn-small" data-testid="gs-reset" onclick={reset}>Reset</button>
  </div>
  {#if mode === 'reverse' && fwd < FWD_STEPS}
    <p class="widget-hint" data-testid="gs-needfwd">Step backward unlocks when the forward pass is finished: the backward pass needs the stored values.</p>
  {/if}

  <p class={`status ${status.cls}`} data-testid="gs-status" data-state={status.state} aria-live="polite">{status.text}{zeroNote}</p>
  {#if check}
    <p class={`status ${check.ok ? 'good' : 'bad'}`} data-testid="gs-check" data-ok={check.ok}>{check.text}</p>
  {/if}
  <p class="gs-pass" data-testid="gs-pass">{passText}</p>
  <p class="widget-hint">Blue numbers are values going forward. Orange numbers are derivatives: in reverse mode, ∂f/∂node (how much f changes per unit change of that node), found going backward; in forward mode, ∂node/∂seed, carried forward. The number on each edge is the local derivative of the node it points to with respect to the node it leaves; the arrows show the forward direction.</p>
</div>

<style>
  .widget-row .active { border-color: var(--accent); background: var(--accent-soft); }
  .gs-lab { font-size: 0.85rem; font-weight: 700; color: var(--text-muted); }
  .gs-svg { display: block; width: 100%; max-width: 480px; margin: 0.6rem auto 0; height: auto; overflow: visible; }
  .gs-edge { stroke: var(--c-neutral); stroke-width: 1.5; transition: stroke 0.25s, stroke-width 0.25s; }
  .gs-edge.on { stroke: var(--c-grad); stroke-width: 3; }
  .gs-arrowhead { fill: var(--c-neutral); }
  .gs-arrowhead-on { fill: var(--c-grad); }
  .gs-elabel rect { fill: var(--bg); stroke: var(--c-grad); stroke-width: 1; opacity: 0.95; }
  .gs-elabel text { fill: var(--c-grad); font-family: var(--font-mono); font-size: 11.5px; font-weight: 700; }
  .gs-elabel.on rect { fill: color-mix(in srgb, var(--c-grad) 18%, var(--bg)); stroke-width: 2; }
  .gs-box { fill: var(--bg-elev); stroke: var(--border); stroke-width: 1.5; transition: stroke 0.25s; }
  .gs-node.has .gs-box { stroke: var(--c-value); }
  .gs-node.on .gs-box { stroke-width: 3.5; }
  .gs-node.on { animation: gs-pulse 0.6s ease-out; }
  .gs-fan { fill: none; stroke: var(--c-neutral); stroke-width: 1; stroke-dasharray: 4 3; }
  .gs-note { fill: var(--text-muted); font-size: 10.5px; }
  .gs-name { fill: var(--text); font-size: 12.5px; font-weight: 700; }
  .gs-val { fill: var(--c-value); font-family: var(--font-mono); font-size: 16px; font-weight: 700; }
  .gs-grad { fill: var(--c-grad); font-family: var(--font-mono); font-size: 11px; font-weight: 700; }
  .gs-pass { margin: 0.6rem 0.25rem 0; font-size: 0.9rem; font-weight: 600; }
  @keyframes gs-pulse { from { opacity: 0.35; } to { opacity: 1; } }
  :global(html[data-lite='true']) .gs-node.on { animation: none; }
  :global(html[data-lite='true']) .gs-edge, :global(html[data-lite='true']) .gs-box { transition: none; }
  @media (prefers-reduced-motion: reduce) {
    .gs-node.on { animation: none; }
  }
</style>
