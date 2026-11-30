<script lang="ts">
  // P1.A5: overlaid squashing functions with a draggable input z, each output value, the horizontal
  // asymptotes, and a local slope measured with numbers: (f(z + 0.01) - f(z)) / 0.01.
  import Plot from '../kit/Plot.svelte';
  import Slider from '../kit/Slider.svelte';
  import { draggable } from '../kit/drag';
  import { clamp, fmt } from '../kit/math';
  import { curvePath } from './curve';

  type Curve = { id: string; name: string; eq: string; color: string; dash: string; f: (z: number) => number; lo: number; hi: number };
  const stableSigmoid = (z: number) => (z >= 0 ? 1 / (1 + Math.exp(-z)) : Math.exp(z) / (1 + Math.exp(z)));
  const CURVES: Curve[] = [
    { id: 'sigmoid', name: 'sigmoid σ', eq: '1 / (1 + e^(−z))', color: 'var(--c-value)', dash: '', f: stableSigmoid, lo: 0, hi: 1 },
    { id: 'tanh', name: 'tanh', eq: '(e^z − e^(−z)) / (e^z + e^(−z))', color: 'var(--c-second)', dash: '', f: Math.tanh, lo: -1, hi: 1 },
    { id: 'softsign', name: 'softsign', eq: 'z / (1 + |z|)', color: 'var(--c-good)', dash: '2 5', f: (z) => z / (1 + Math.abs(z)), lo: -1, hi: 1 },
    { id: 'hard', name: 'hard sigmoid (PyTorch form)', eq: 'clip(z/6 + 0.5, 0, 1)', color: 'var(--c-neutral)', dash: '9 4', f: (z) => clamp(z / 6 + 0.5, 0, 1), lo: 0, hi: 1 },
    { id: 'step', name: 'step', eq: '1 if z > 0, else 0', color: 'var(--text)', dash: '12 4 2 4', f: (z) => (z > 0 ? 1 : 0), lo: 0, hi: 1 },
  ];

  const H = 0.01;
  const VIEW = 6;
  let z = $state(1);
  let on = $state<string[]>(['sigmoid', 'tanh']);
  let focusPick = $state('sigmoid');

  const visible = $derived(CURVES.filter((c) => on.includes(c.id)));
  const focus = $derived(visible.find((c) => c.id === focusPick) ?? visible.find((c) => c.id !== 'step') ?? visible[0]);

  function toggle(id: string) {
    if (on.includes(id)) { if (on.length > 1) on = on.filter((x) => x !== id); }
    else on = [...on, id];
  }
  const slopeOf = (c: Curve) => (c.f(z + H) - c.f(z)) / H;
  const isJump = (s: number) => s > 20;
  const slopeText = (s: number) => (isJump(s) ? 'jump' : fmt(s, 3));

  const rows = $derived(visible.map((c) => { const s = slopeOf(c); return { c, y: c.f(z), s }; }));
  const fs = $derived(focus ? slopeOf(focus) : 0);

  const status = $derived.by(() => {
    if (!focus) return '';
    if (isJump(fs)) return `The ${focus.name} jumps at z = 0: no useful slope there. Everywhere else its slope is exactly 0.`;
    if (Math.abs(fs) < 0.01) return `${focus.name}: slope ${fmt(fs, 3)}. Saturated: the curve is almost flat here, so changing z hardly changes the output.`;
    if (Math.abs(fs) < 0.1) return `${focus.name}: slope ${fmt(fs, 3)}. Getting flat: a step in z moves the output only a little.`;
    return `${focus.name}: slope ${fmt(fs, 3)}. Still responsive: the output reacts to changes in z.`;
  });

  function keyMove(e: KeyboardEvent) {
    const step = e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -0.1 : e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 0.1
      : e.key === 'PageDown' ? -1 : e.key === 'PageUp' ? 1 : 0;
    if (e.key === 'Home') { e.preventDefault(); z = 0; return; }
    if (!step) return;
    e.preventDefault();
    z = clamp(+(z + step).toFixed(2), -VIEW, VIEW);
  }
  const label = $derived(`Curves ${visible.map((c) => c.name).join(', ')} for inputs from −6 to 6, with a vertical marker at z = ${fmt(z)}. ` + rows.map((r) => `${r.c.name} outputs ${fmt(r.y, 3)}`).join('; ') + '.');
</script>

<div class="widget squash">
  <p class="widget-title">Squashing functions: drag the input z</p>
  <div class="tabs" role="group" aria-label="Choose which curves to show">
    {#each CURVES as c (c.id)}
      <button type="button" class="btn btn-small" aria-pressed={on.includes(c.id)} onclick={() => toggle(c.id)} data-testid={`sq-toggle-${c.id}`}>
        <span class="sw" style={`border-top-color:${c.color}; border-top-style:${c.dash ? 'dashed' : 'solid'}`}></span>{c.name}
      </button>
    {/each}
  </div>

  <Plot x={[-VIEW, VIEW]} y={[-1.4, 1.4]} aspect={0.75} minHeight={240} maxHeight={420} axesAtZero xLabel="z" {label}
    pad={{ top: 10, right: 12, bottom: 12, left: 12 }}>
    {#snippet children(s)}
      {#each [-1, 0, 1] as a (a)}
        <line x1={s.box.left} x2={s.box.right} y1={s.sy(a)} y2={s.sy(a)} class="asym" />
      {/each}
      <text x={s.box.right - 4} y={s.sy(1) - 4} text-anchor="end" class="asym-label">y = 1</text>
      {#if visible.some((c) => c.lo === -1)}
        <text x={s.box.right - 4} y={s.sy(-1) + 13} text-anchor="end" class="asym-label">y = −1</text>
      {/if}
      {#if visible.some((c) => c.lo === 0)}
        <text x={s.box.left + 4} y={s.sy(0) - 5} class="asym-label">y = 0</text>
      {/if}
      {#each visible as c (c.id)}
        <path d={curvePath(c.f, -VIEW, VIEW, s.sx, s.sy, 480)} class="curve" style={`stroke:${c.color}`} stroke-dasharray={c.dash} />
      {/each}
      <line x1={s.sx(z)} x2={s.sx(z)} y1={s.box.top} y2={s.box.bottom} class="vl" />
      {#if focus && !isJump(fs)}
        <line class="tangent" x1={s.sx(z - 0.9)} y1={s.sy(focus.f(z) - 0.9 * fs)} x2={s.sx(z + 0.9)} y2={s.sy(focus.f(z) + 0.9 * fs)} />
      {/if}
      {#each rows as r (r.c.id)}
        <circle cx={s.sx(z)} cy={s.sy(r.y)} r="5" fill={r.c.color} stroke="var(--bg-elev)" stroke-width="2" />
      {/each}
      <g class="handle" tabindex="0" role="slider" aria-label="Input z" aria-valuemin={-VIEW} aria-valuemax={VIEW} aria-valuenow={z}
        aria-valuetext={`z = ${fmt(z)}`} onkeydown={keyMove} data-testid="sq-handle"
        {@attach draggable(() => s, (px) => { z = clamp(+px.toFixed(2), -VIEW, VIEW); })}>
        <circle cx={s.sx(z)} cy={s.sy(-1.25)} r="22" fill="transparent" />
        <circle class="handle-ring" cx={s.sx(z)} cy={s.sy(-1.25)} r="9" fill="var(--bg-elev)" stroke="var(--text)" stroke-width="3" />
      </g>
    {/snippet}
  </Plot>

  <div class="zrow"><Slider label="Input z" bind:value={z} min={-VIEW} max={VIEW} step={0.1} digits={1} /></div>

  <div class="table" role="table" aria-label="Output and slope at the chosen z">
    <div class="tr th" role="row"><span role="columnheader">curve</span><span role="columnheader">output f(z)</span><span role="columnheader" class="g">slope at z</span></div>
    {#each rows as r (r.c.id)}
      <div class="tr" role="row" data-testid={`sq-row-${r.c.id}`}>
        <span role="cell"><span class="sw" style={`border-top-color:${r.c.color}; border-top-style:${r.c.dash ? 'dashed' : 'solid'}`}></span>{r.c.name}</span>
        <span role="cell" class="num">{fmt(r.y, 3)}</span>
        <span role="cell" class="num g">{slopeText(r.s)}<span class="bar" aria-hidden="true"><i style={`width:${isJump(r.s) ? 100 : Math.min(100, Math.max(0, r.s) * 100)}%`}></i></span></span>
      </div>
    {/each}
  </div>

  {#if visible.length > 1}
    <div class="tabs focus" role="group" aria-label="Draw the orange slope line on">
      <span class="lab">Orange slope line on:</span>
      {#each visible.filter((c) => c.id !== 'step') as c (c.id)}
        <button type="button" class="btn btn-small" aria-pressed={focus?.id === c.id} onclick={() => (focusPick = c.id)}>{c.name}</button>
      {/each}
    </div>
  {/if}

  <p class="status" aria-live="polite" data-testid="sq-status">{status}</p>
  <p class="widget-hint">Drag the ring under the plot, use the slider, or focus the ring and press the arrow keys (Page Up and Page Down move by 1, Home returns to 0). <span class="g">Slope</span> is measured with numbers: (f(z + 0.01) − f(z)) / 0.01. The orange line shows it as a tilt. Dashed grey lines mark 1, 0 and −1, the edges of the ranges: sigmoid and tanh approach them without touching, while the hard sigmoid and step reach them.</p>
</div>

<style>
  .tabs { display: flex; flex-wrap: wrap; gap: 0.4rem; margin-bottom: 0.5rem; align-items: center; }
  .tabs.focus { margin-top: 0.6rem; margin-bottom: 0; }
  .tabs .lab { font-size: 0.85rem; font-weight: 600; }
  .tabs button[aria-pressed='true'] { background: var(--accent); border-color: var(--accent); color: var(--bg); }
  .sw { display: inline-block; width: 1.3rem; height: 0; border-top-width: 3px; margin-right: 0.35rem; vertical-align: middle; }
  .curve { fill: none; stroke-width: 3; stroke-linecap: round; stroke-linejoin: round; }
  .asym { stroke: var(--c-neutral); stroke-width: 1; stroke-dasharray: 3 4; }
  .asym-label { fill: var(--text-muted); font-size: 11px; }
  .vl { stroke: var(--text-muted); stroke-width: 1.5; stroke-dasharray: 5 4; }
  .tangent { stroke: var(--c-grad); stroke-width: 3; stroke-linecap: round; }
  .handle { cursor: ew-resize; outline: none; }
  .handle:focus-visible .handle-ring { stroke: var(--accent); stroke-width: 4; }
  .zrow { margin-top: 0.4rem; }
  .table { margin-top: 0.5rem; font-size: 0.9rem; }
  .tr { display: grid; grid-template-columns: 1.5fr 1fr 1.2fr; gap: 0.4rem; padding: 0.25rem 0.25rem; border-top: 1px solid var(--border, var(--c-grid)); align-items: center; }
  .th { font-weight: 700; font-size: 0.8rem; border-top: none; }
  .num { font-family: var(--font-mono); font-variant-numeric: tabular-nums; }
  .g { color: var(--c-grad); font-weight: 700; }
  .bar { display: block; height: 5px; background: var(--c-grid); border-radius: 3px; margin-top: 2px; }
  .bar i { display: block; height: 100%; background: var(--c-grad); border-radius: 3px; }
  .status { margin: 0.6rem 0.25rem 0; font-size: 0.92rem; font-weight: 600; }
</style>
