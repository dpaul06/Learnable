<script lang="ts">
  // P6.13 signature widget: a stack of causal dilated convolutions over a time axis. Pick an output time t and the
  // inputs it depends on (its receptive field) light up as a tree. Controls: kernel size, number of layers, dilation
  // pattern. Nothing after t is ever read. Pure logic in tcnFns.ts.
  import { onMount } from 'svelte';
  import Slider from '../kit/Slider.svelte';
  import { MODES, dilations, rfFormula, reads, type DilMode } from './tcnFns';

  const T = 32;
  const LEFT = 44;
  const CS = 9;
  const W = LEFT + (T - 1) * CS + 18;
  const TOP = 24;

  let k = $state(2);
  let layers = $state(4);
  let mode = $state<DilMode>('double');
  let t = $state(31);
  let playing = $state(false);
  let lite = $state(false);
  let timer: ReturnType<typeof setInterval> | undefined;

  const dil = $derived(dilations(mode, layers));
  const info = $derived(reads(k, dil, t));
  const rf = $derived(info.r);
  const flat = $derived(1 + (k - 1) * layers);
  const rs = $derived(Math.min(40, 168 / layers));
  const H = $derived(TOP + layers * rs + 26);
  const xs = (s: number) => LEFT + s * CS;
  const ys = (l: number) => TOP + (layers - l) * rs;
  const tr = $derived(info.tree);
  const future = $derived(tr.sets.reduce((a, l) => a + l.filter((s) => s > t).length, 0));
  const sets = $derived(tr.sets.map((a) => new Set(a)));

  // all edges, faint; tree edges, strong
  const allEdges = $derived.by(() => {
    let d = '';
    for (let l = 1; l <= layers; l++) {
      for (let s = 0; s < T; s++) {
        for (let j = 0; j < k; j++) {
          const u = s - (k - 1 - j) * dil[l - 1];
          if (u >= 0) d += `M${xs(u)} ${ys(l - 1)}L${xs(s)} ${ys(l)}`;
        }
      }
    }
    return d;
  });
  const treeEdges = $derived.by(() => {
    let d = '';
    for (let l = 1; l <= layers; l++) for (const [u, s] of tr.edges[l]) d += `M${xs(u)} ${ys(l - 1)}L${xs(s)} ${ys(l)}`;
    return d;
  });

  const nodes = $derived.by(() => {
    const out: { l: number; s: number; on: boolean; fut: boolean }[] = [];
    for (let l = 0; l <= layers; l++) for (let s = 0; s < T; s++) out.push({ l, s, on: sets[l].has(s), fut: s > t });
    return out;
  });

  const futureX = $derived(xs(t) + CS / 2);
  const first = $derived(tr.sets[0][0]);
  const last = $derived(tr.sets[0][tr.sets[0].length - 1]);
  const sumText = $derived(dil.join('+'));
  const dilText = $derived(dil.join(', '));
  const cut = $derived(info.tree.padReads > 0);

  function stop() { playing = false; if (timer) { clearInterval(timer); timer = undefined; } }
  function setT(v: number) { stop(); t = Math.max(0, Math.min(T - 1, Math.round(v))); }
  function back() { setT(t - 1); }
  function next() { setT(t + 1); }
  function play() {
    if (playing) { stop(); return; }
    if (t >= T - 1) t = 0;
    playing = true;
    timer = setInterval(() => { if (t < T - 1) t += 1; if (t >= T - 1) stop(); }, 160);
  }
  function pointer(e: PointerEvent) {
    const svg = e.currentTarget as SVGSVGElement;
    const box = svg.getBoundingClientRect();
    const x = ((e.clientX - box.left) / box.width) * W;
    setT((x - LEFT) / CS);
  }
  function drag(e: PointerEvent) { if (e.buttons) pointer(e); }

  onMount(() => {
    const sync = () => { lite = document.documentElement.dataset.lite === 'true'; if (lite) stop(); };
    lite = document.documentElement.dataset.lite === 'true';
    window.addEventListener('lml-lite-change', sync);
    return () => { stop(); window.removeEventListener('lml-lite-change', sync); };
  });
</script>

<div class="widget tl" data-testid="tl-root" data-k={k} data-layers={layers} data-mode={mode} data-t={t} data-rf={rf} data-reads={info.inside} data-holes={info.holes} data-flat={flat} data-future={future} data-dil={dil.join(',')} data-lite={lite}>
  <div class="widget-row" role="group" aria-label="Kernel size">
    <span class="tl-lab">Kernel size</span>
    {#each [2, 3] as kk (kk)}
      <button type="button" class="btn btn-small" class:active={k === kk} aria-pressed={k === kk} data-testid={`tl-k${kk}`} onclick={() => { k = kk; }}>k = {kk}</button>
    {/each}
  </div>
  <div class="widget-row" role="group" aria-label="Dilation pattern">
    <span class="tl-lab">Dilation</span>
    {#each MODES as m (m.id)}
      <button type="button" class="btn btn-small" class:active={mode === m.id} aria-pressed={mode === m.id} data-testid={`tl-mode-${m.id}`} onclick={() => { mode = m.id; }}>{m.label}</button>
    {/each}
  </div>
  <div class="widget-controls two">
    <Slider label="Layers" bind:value={layers} min={1} max={6} step={1} digits={0} format={(v) => String(Math.round(v))} />
    <Slider label="Output time t" value={t} min={0} max={T - 1} step={1} digits={0} format={(v) => String(Math.round(v))} oninput={setT} />
  </div>
  <div class="widget-row" role="group" aria-label="Move the output time">
    <button type="button" class="btn btn-small" data-testid="tl-back" onclick={back}>◀ Earlier</button>
    <button type="button" class="btn btn-small btn-primary" data-testid="tl-next" onclick={next}>Later ▶</button>
    {#if !lite}
      <button type="button" class="btn btn-small" data-testid="tl-play" aria-pressed={playing} onclick={play}>{playing ? 'Pause' : 'Play'}</button>
    {/if}
  </div>

  <svg class="tree" viewBox={`0 0 ${W} ${H}`} role="img" data-testid="tl-svg" onpointerdown={pointer} onpointermove={drag}
    aria-label={`Stack of ${layers} causal convolution layers with kernel size ${k} and dilations ${dilText}, over times 0 to ${T - 1}. The output at time ${t} reads ${info.inside} of the inputs, from time ${first} to time ${last}, and none after time ${t}.`}>
    <rect class="future" x={futureX} y={4} width={Math.max(0, W - futureX - 4)} height={H - 8} />
    {#if futureX < W - 70}
      <text class="lab" x={futureX + 6} y="14">future: never read</text>
    {:else}
      <text class="lab" x={W - 6} y="14" text-anchor="end">future</text>
    {/if}
    <path class="edge" d={allEdges} />
    <path class="edge on" d={treeEdges} />
    {#each nodes as n (n.l * 100 + n.s)}
      {#if n.l === layers && n.s === t}
        <circle class="node out" cx={xs(n.s)} cy={ys(n.l)} r="5.2" />
      {:else}
        <circle class="node" class:on={n.on} class:fut={n.fut && !n.on} cx={xs(n.s)} cy={ys(n.l)} r={n.on ? 3.6 : 2.4} />
      {/if}
    {/each}
    {#each dil as d, i (i)}
      <text class="lab" x={LEFT - 10} y={ys(i + 1) + 3} text-anchor="end">d={d}</text>
    {/each}
    <text class="lab" x={LEFT - 10} y={ys(0) + 3} text-anchor="end">input</text>
    <text class="lab halo" x={t < 8 ? xs(t) + 9 : xs(t) - 9} y={ys(layers) + 3} text-anchor={t < 8 ? 'start' : 'end'}>t={t}</text>
    <text class="lab" x={xs(0)} y={ys(0) + 17} text-anchor="middle">0</text>
    <text class="lab" x={xs(T - 1)} y={ys(0) + 17} text-anchor="middle">{T - 1}</text>
  </svg>
  <p class="widget-hint">Each row is one layer, a dot is its output at one time. Tap or drag on the picture to move t.</p>

  <ul class="readouts" aria-live="polite">
    <li><span>Field 1+(k−1)({sumText})</span><b data-testid="tl-rf">{rfFormula(k, dil)}</b></li>
    <li><span>Inputs read at t = {t}</span><b data-testid="tl-reads">{info.inside}{info.inside < rf ? ` of ${rf}` : ''}</b></li>
    <li><span>Future inputs read</span><b data-testid="tl-future">{future}</b></li>
    <li><span>Same layers, no dilation</span><b data-testid="tl-flat">{flat}</b></li>
  </ul>
  <p class="status" data-testid="tl-note" aria-live="polite">
    {#if cut}The window starts before time 0: {tr.padReads} tap{tr.padReads === 1 ? '' : 's'} fall{tr.padReads === 1 ? 's' : ''} on the zero padding, so only {info.inside} of the {rf} inputs exist. Move t to the right to see the full field.{:else if info.holes > 0}Holes: {info.holes} of the {Math.min(rf, t + 1)} times between {first} and {last} are never read. Equal dilations leave gaps; doubling does not.{:else}Every time from {first} to {last} is read: no holes.{/if}
  </p>
  {#if lite}<p class="widget-hint">Lite Mode is on, so there is no Play button and nothing moves by itself.</p>{/if}
</div>

<style>
  .tl .widget-row .active { border-color: var(--accent); background: var(--accent-soft); }
  .tl button:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .tl-lab { font-size: 0.85rem; font-weight: 600; min-width: 5.2rem; }
  .tree { display: block; width: 100%; max-width: 24rem; height: auto; margin: 0.5rem auto 0; touch-action: pan-y; cursor: pointer; }
  .future { fill: var(--c-grid); fill-opacity: 0.7; stroke: var(--border-strong); stroke-dasharray: 3 3; stroke-width: 1; }
  .edge { fill: none; stroke: var(--c-axis); stroke-opacity: 0.22; stroke-width: 0.8; }
  .edge.on { stroke: var(--c-value); stroke-opacity: 0.95; stroke-width: 1.5; }
  .node { fill: var(--bg-elev); stroke: var(--c-axis); stroke-width: 1; }
  .node.fut { stroke-opacity: 0.55; }
  .node.on { fill: var(--c-value); stroke: var(--c-value); }
  .node.out { fill: var(--c-value); stroke: var(--accent); stroke-width: 2.2; }
  .lab { font-size: 9px; fill: var(--text-muted); font-family: var(--font-mono); }
  .halo { fill: var(--text); stroke: var(--bg-elev); stroke-width: 3px; paint-order: stroke; }
  .readouts { list-style: none; margin: 0.4rem 0 0; padding: 0; display: grid; gap: 0.2rem; font-size: 0.9rem; }
  .readouts li { display: flex; justify-content: space-between; gap: 0.75rem; border-bottom: 1px solid var(--c-grid); padding: 0.15rem 0.25rem; }
  .readouts b { font-variant-numeric: tabular-nums; white-space: nowrap; }
  .status { margin: 0.4rem 0 0; font-size: 0.88rem; }
  :global(html[data-lite='true']) .tl * { transition: none; animation: none; }
</style>
