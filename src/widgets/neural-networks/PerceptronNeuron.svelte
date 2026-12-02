<script lang="ts">
  // P4.1 widget 1: one artificial neuron with three inputs. Inputs flow along weighted edges to a summing node,
  // z = w·x + b is computed, and the step activation makes the output 1 (fires) or 0 (silent).
  // The pulse animation only runs when the reader presses the button; Lite Mode and reduced motion show the result at once.
  import { onDestroy } from 'svelte';
  import Slider from '../kit/Slider.svelte';
  import { fmt } from '../kit/math';
  import { score, step } from './perceptronFns';

  let x = $state([1, 0, 1]);
  let w = $state([2, 3, 1]);
  let b = $state(-2.5);
  let t = $state<number | null>(null); // animation progress 0..1.6, null = not running
  let raf = 0;

  const z = $derived(score(w, x, b));
  const out = $derived(step(z));

  // Layout in a 340 x 236 viewBox: bias node (constant 1) on top, then three inputs, summing node, output node.
  const ys = [40, 94, 148, 202];
  const nodes = $derived([
    { label: '1', sub: 'b', val: 1, wv: b, y: ys[0], bias: true },
    { label: 'x₁', sub: '', val: x[0], wv: w[0], y: ys[1], bias: false },
    { label: 'x₂', sub: '', val: x[1], wv: w[1], y: ys[2], bias: false },
    { label: 'x₃', sub: '', val: x[2], wv: w[2], y: ys[3], bias: false },
  ]);
  const IX = 34;
  const SX = 196;
  const SY = 121;
  const OX = 304;

  function stop() {
    cancelAnimationFrame(raf);
    t = null;
  }
  function play() {
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduce || document.documentElement.dataset.lite === 'true') return;
    stop();
    const t0 = performance.now();
    const loop = (now: number) => {
      const p = (now - t0) / 1000; // seconds
      if (p >= 1.8) return stop();
      t = p;
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
  }
  onDestroy(() => { if (typeof cancelAnimationFrame !== 'undefined') cancelAnimationFrame(raf); });

  const dot = (n: { y: number }) => {
    if (t === null || t > 1.1) return null;
    const p = Math.min(1, t / 1.0);
    return { cx: IX + 18 + (SX - 26 - IX - 18) * p, cy: n.y + (SY - n.y) * p };
  };
  const lit = $derived(t !== null && t >= 1.1 && t <= 1.8);
  const eq = $derived(`z = ${w.map((wi, i) => `${fmt(wi, 1)}×${fmt(x[i], 1)}`).join(' + ')} + (${fmt(b, 1)}) = ${fmt(z, 2)}`);
  const fmtv = (v: number) => fmt(v, 1);
  const wlabel = (n: (typeof nodes)[number]) => `${n.bias ? 'b' : 'w'} = ${fmtv(n.wv)}`;
</script>

<div class="widget pn" data-testid="pn-root" data-z={z} data-out={out}>
  <svg viewBox="0 0 340 250" width="100%" role="img" aria-label={`One neuron. Inputs ${x.map(fmtv).join(', ')} with weights ${w.map(fmtv).join(', ')} and bias ${fmtv(b)} give z equal to ${fmt(z, 2)}, so the output is ${out}.`}>
    {#each nodes as n (n.label)}
      <line class="edge" class:neg={n.wv < 0} x1={IX + 18} y1={n.y} x2={SX - 26} y2={SY} style={`stroke-width:${(1 + Math.min(Math.abs(n.wv), 4) * 0.9).toFixed(2)}px`} />
      {#if n.bias}
        <rect class="inp bias" x={IX - 18} y={n.y - 15} width="36" height="30" rx="6" />
      {:else}
        <circle class="inp" cx={IX} cy={n.y} r="18" />
      {/if}
      <text class="nl" x={IX} y={n.y + 4.5} text-anchor="middle">{n.bias ? '1' : fmtv(n.val)}</text>
      <text class="sub" x={n.bias ? IX - 18 : IX} y={n.y - 20} text-anchor={n.bias ? 'start' : 'middle'}>{n.bias ? 'constant input' : n.label}</text>
    {/each}
    {#each nodes as n (n.label)}
      <text class="wl" class:negt={n.wv < 0} x={IX + 18 + (SX - 26 - IX - 18) * 0.5} y={n.y + (SY - n.y) * 0.5 + 4} text-anchor="middle">{wlabel(n)}</text>
    {/each}
    <line class="edge out" x1={SX + 26} y1={SY} x2={OX - 22} y2={SY} />
    <circle class="sum" cx={SX} cy={SY} r="26" />
    <text class="nl" x={SX} y={SY - 2} text-anchor="middle">Σ</text>
    <text class="sub z" x={SX} y={SY + 13} text-anchor="middle">z = {fmt(z, 2)}</text>
    <text class="sub" x={SX} y={SY - 36} text-anchor="middle">fires if z ≥ 0</text>
    <circle class="outn" class:on={out === 1} class:glow={lit && out === 1} cx={OX} cy={SY} r="22" />
    <text class="nl big" class:onT={out === 1} x={OX} y={SY + 6} text-anchor="middle">{out}</text>
    <text class="sub" x={OX} y={SY + 38} text-anchor="middle">{out === 1 ? 'fires' : 'silent'}</text>
    {#if t !== null}
      {#each nodes as n (n.label)}
        {@const d = dot(n)}
        {#if d}<circle class="pulse" cx={d.cx} cy={d.cy} r="5" />{/if}
      {/each}
      {#if t > 1.0 && t <= 1.5}<circle class="pulse" cx={SX + 26 + (OX - 22 - SX - 26) * Math.min(1, (t - 1.0) / 0.5)} cy={SY} r="5" />{/if}
    {/if}
  </svg>

  <p class="eq" data-testid="pn-eq">{eq}</p>
  <p class="status" data-testid="pn-status" aria-live="polite">
    The step makes the output <b>{out}</b>, because z is {z >= 0 ? 'at least 0' : 'below 0'}.
    {#if z === 0}A sum of exactly 0 counts as firing in this lesson.{/if}
  </p>

  <div class="grid">
    <Slider label="x₁" value={x[0]} min={0} max={1} step={0.1} digits={1} oninput={(v) => (x[0] = v)} />
    <Slider label="w₁" value={w[0]} min={-4} max={4} step={0.5} digits={1} oninput={(v) => (w[0] = v)} />
    <Slider label="x₂" value={x[1]} min={0} max={1} step={0.1} digits={1} oninput={(v) => (x[1] = v)} />
    <Slider label="w₂" value={w[1]} min={-4} max={4} step={0.5} digits={1} oninput={(v) => (w[1] = v)} />
    <Slider label="x₃" value={x[2]} min={0} max={1} step={0.1} digits={1} oninput={(v) => (x[2] = v)} />
    <Slider label="w₃" value={w[2]} min={-4} max={4} step={0.5} digits={1} oninput={(v) => (w[2] = v)} />
    <Slider label="bias b" value={b} min={-5} max={5} step={0.5} digits={1} oninput={(v) => (b = v)} />
  </div>
  <div class="widget-row">
    <button type="button" class="btn btn-small primary" data-testid="pn-send" onclick={play}>Send the signals</button>
    <button type="button" class="btn btn-small" data-testid="pn-reset" onclick={() => { x = [1, 0, 1]; w = [2, 3, 1]; b = -2.5; }}>Reset</button>
  </div>
  <p class="widget-hint">Made-up numbers. Blue solid edge: positive weight. Red dashed edge: negative weight. The top box is the constant input 1, so its weight is the bias.</p>
</div>

<style>
  .pn svg { display: block; max-width: 420px; margin: 0 auto; font-family: var(--font-sans); }
  .edge { stroke: var(--c-value); fill: none; }
  .edge.neg { stroke: var(--c-bad); stroke-dasharray: 6 4; }
  .edge.out { stroke: var(--text-muted); stroke-width: 2px; }
  .inp { fill: var(--bg-elev); stroke: var(--c-value); stroke-width: 2; }
  .sum { fill: var(--bg-elev); stroke: var(--text); stroke-width: 2; }
  .outn { fill: var(--bg-elev); stroke: var(--text); stroke-width: 2.5; }
  .outn.on { fill: var(--c-value); stroke: var(--c-value); }
  .outn.glow { stroke: var(--text); stroke-width: 5; }
  .nl { fill: var(--text); font-size: 13px; font-weight: 700; font-variant-numeric: tabular-nums; }
  .nl.big { font-size: 20px; }
  .nl.onT { fill: #fff; }
  .sub { fill: var(--text-muted); font-size: 11.5px; }
  .sub.z { fill: var(--text); font-weight: 600; font-variant-numeric: tabular-nums; }
  .wl { fill: var(--c-value); font-size: 11.5px; font-weight: 600; font-variant-numeric: tabular-nums; paint-order: stroke; stroke: var(--bg-elev); stroke-width: 8px; stroke-linejoin: round; }
  .wl.negt { fill: var(--c-bad); }
  .pulse { fill: var(--c-value); stroke: var(--bg-elev); stroke-width: 1.5; }
  .eq { font-family: var(--font-mono); font-size: 0.85rem; margin: 0.5rem 0 0.2rem; overflow-wrap: anywhere; }
  .status { margin: 0.2rem 0 0.6rem; }
  .grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.2rem 1rem; }
</style>
