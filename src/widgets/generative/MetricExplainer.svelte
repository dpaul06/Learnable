<script lang="ts">
  // P8.15 signature widget: held-out real points (blue circles) against the points of an adjustable generator (pink squares).
  // Six scores are recomputed live; the list under them names the ones that have left their honest-generator values.
  import Plot from '../kit/Plot.svelte';
  import Slider from '../kit/Slider.svelte';
  import { fmt } from '../kit/math';
  import { TEST, generate, evaluate, baseline, realNearest, meanCov, ellipse, flags, HONEST, type Setting, type Pt } from './metricsFns';

  type Preset = { id: string; label: string; s: Setting };
  const PRESETS: Preset[] = [
    { id: 'honest', label: 'Honest', s: HONEST },
    { id: 'shifted', label: 'Shifted', s: { ...HONEST, shift: 1.5 } },
    { id: 'narrow', label: 'Too narrow', s: { ...HONEST, spread: 0.25 } },
    { id: 'dropped', label: 'Dropped mode', s: { ...HONEST, modes: 2 } },
    { id: 'wide', label: 'Too wide', s: { ...HONEST, spread: 1.8 } },
    { id: 'copy', label: 'Copies training set', s: { ...HONEST, copy: true } },
  ];

  let shift = $state(0);
  let spread = $state(1);
  let modes = $state(3);
  let copy = $state(false);
  let active = $state<string | null>('honest');

  const setting = $derived<Setting>({ modes, spread, shift, copy });
  const gen = $derived(generate(setting));
  const m = $derived(evaluate(gen));
  const fl = $derived(flags(m));
  const base = baseline();
  const realNN = realNearest();
  const flagKeys = $derived(new Set(fl.map((f) => f.key)));

  const real = meanCov(TEST);
  const realEll = ellipse(real.m, real.c);
  const genEll = $derived.by(() => { const g = meanCov(gen); return ellipse(g.m, g.c); });

  function pick(p: Preset) {
    shift = p.s.shift; spread = p.s.spread; modes = p.s.modes; copy = p.s.copy; active = p.id;
  }
  const touched = () => { active = null; };

  const circles = (pts: Pt[], sx: (v: number) => number, sy: (v: number) => number, r: number) =>
    pts.map((p) => `M${(sx(p[0]) - r).toFixed(1)} ${sy(p[1]).toFixed(1)}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`).join('');
  const squares = (pts: Pt[], sx: (v: number) => number, sy: (v: number) => number, r: number) =>
    pts.map((p) => `M${(sx(p[0]) - r).toFixed(1)} ${(sy(p[1]) - r).toFixed(1)}h${2 * r}v${2 * r}h${-2 * r}z`).join('');
  const line = (pts: Pt[], sx: (v: number) => number, sy: (v: number) => number) =>
    pts.map((p, i) => `${i ? 'L' : 'M'}${sx(p[0]).toFixed(1)} ${sy(p[1]).toFixed(1)}`).join('');

  type Row = { key: string; name: string; hint: string; val: string; ref: string };
  const rows = $derived<Row[]>([
    { key: 'fd', name: 'Fréchet distance', hint: '', val: m.fd.toFixed(3), ref: base.fd.toFixed(3) },
    { key: 'precision', name: 'Precision (k = 3)', hint: '', val: m.precision.toFixed(2), ref: base.precision.toFixed(2) },
    { key: 'recall', name: 'Recall (k = 3)', hint: '', val: m.recall.toFixed(2), ref: base.recall.toFixed(2) },
    { key: 'is', name: 'Toy Inception score', hint: '', val: m.is.toFixed(2), ref: base.is.toFixed(2) },
    { key: 'bpd', name: 'Held-out bits per dimension', hint: '', val: m.bpd.toFixed(2), ref: base.bpd.toFixed(2) },
    { key: 'nn', name: 'Median distance to nearest training point', hint: 'fresh real data: ' + realNN.toFixed(2), val: m.nn.toFixed(2), ref: base.nn.toFixed(2) },
  ]);
</script>

<div
  class="widget me"
  data-testid="me-root"
  data-fd={m.fd.toFixed(4)}
  data-precision={m.precision.toFixed(4)}
  data-recall={m.recall.toFixed(4)}
  data-is={m.is.toFixed(4)}
  data-bpd={m.bpd.toFixed(4)}
  data-nn={m.nn.toFixed(4)}
  data-shift={shift}
  data-spread={spread}
  data-modes={modes}
  data-copy={copy}
  data-flags={fl.map((f) => f.key).join(',')}
>
  <p class="widget-title">Which score notices which failure?</p>
  <div class="presets" role="group" aria-label="Presets">
    {#each PRESETS as p}
      <button type="button" class="chip" aria-pressed={active === p.id} data-testid={`me-preset-${p.id}`} onclick={() => pick(p)}>{p.label}</button>
    {/each}
  </div>

  <div class="legend" aria-hidden="true">
    <span><svg width="14" height="14"><circle cx="7" cy="7" r="4.5" class="lr" /></svg> real (solid ellipse)</span>
    <span><svg width="14" height="14"><rect x="2.5" y="2.5" width="9" height="9" class="lg" /></svg> generated (dashed ellipse)</span>
  </div>
  <Plot x={[-5.5, 5.5]} y={[-4.8, 4.8]} aspect={0.86} minHeight={250} maxHeight={430} pad={{ top: 8, right: 10, bottom: 8, left: 10 }} grid={false}
    label={`Real held-out points in three clusters and ${copy ? 'a copy of the training set' : `generated points with ${modes} cluster${modes === 1 ? '' : 's'} covered, spread ${fmt(spread, 2)}, shifted ${fmt(shift, 1)} to the right`}. Fréchet distance ${fmt(m.fd, 2)}, precision ${m.precision.toFixed(2)}, recall ${m.recall.toFixed(2)}.`}>
    {#snippet children(s)}
      <path class="eR" d={line(realEll, s.sx, s.sy) + 'Z'} />
      <path class="eG" d={line(genEll, s.sx, s.sy) + 'Z'} />
      <path class="pR" d={circles(TEST, s.sx, s.sy, 3.2)} />
      <path class="pG" d={squares(gen, s.sx, s.sy, 2.6)} />
    {/snippet}
  </Plot>

  <div class="sliders">
    <Slider label="Shift to the right" bind:value={shift} min={-2.5} max={2.5} step={0.1} digits={1} oninput={touched} />
    <Slider label="Spread (1 = honest)" bind:value={spread} min={0.1} max={2} step={0.05} digits={2} oninput={touched} />
    <Slider label="Clusters covered" bind:value={modes} min={1} max={3} step={1} digits={0} oninput={touched} />
  </div>
  <label class="check">
    <input type="checkbox" bind:checked={copy} onchange={touched} data-testid="me-copy" />
    <span>Copy the training set (ignores the sliders)</span>
  </label>

  <ul class="rows" data-testid="me-rows">
    {#each rows as r}
      <li class:hit={flagKeys.has(r.key)} data-testid={`me-row-${r.key}`}>
        <div class="nm"><b>{r.name}</b>{#if r.hint}<span class="hint">{r.hint}</span>{/if}</div>
        <div class="vl"><b data-testid={`me-${r.key}`}>{r.val}</b><span class="hint">honest: {r.ref}</span></div>
      </li>
    {/each}
  </ul>

  <div class="status" data-testid="me-status" aria-live="polite">
    {#if fl.length === 0}
      <p>No score has left its honest value: to these six numbers, this generator looks like real data.</p>
    {:else}
      <p>Scores that left their honest values:</p>
      <ul>
        {#each fl as f}<li><span class="mk" aria-hidden="true">{f.dir === 'up' ? '▲' : '▼'}</span> {f.text}</li>{/each}
      </ul>
    {/if}
  </div>
  <p class="widget-hint">Scores compare the generated set with the 300 held-out points, except the last row (the 300 training points). Precision and recall use k = 3; the toy Inception score a fixed classifier that knows the three clusters; the likelihood a kernel density estimate (bandwidth 0.35) of the generated points. A row is marked when it moved clearly from its honest value.</p>
</div>

<style>
  .presets { display: flex; flex-wrap: wrap; gap: 0.4rem; margin-bottom: 0.6rem; }
  .chip { min-height: 44px; padding: 0 0.8rem; border: 1px solid var(--border); border-radius: 999px; background: var(--bg-elev); color: var(--text); font: inherit; font-size: 0.88rem; cursor: pointer; }
  .chip[aria-pressed='true'] { background: var(--accent); color: #fff; border-color: var(--accent); font-weight: 600; }
  .legend { display: flex; flex-wrap: wrap; gap: 0.2rem 1rem; font-size: 0.82rem; color: var(--text-muted); margin-bottom: 0.2rem; }
  .legend span { display: inline-flex; align-items: center; gap: 0.3rem; }
  .lr { fill: none; stroke: var(--c-value); stroke-width: 2; }
  .lg { fill: var(--c-second); }
  .pR { fill: none; stroke: var(--c-value); stroke-width: 1.4; }
  .pG { fill: var(--c-second); fill-opacity: 0.8; stroke: none; }
  .eR { fill: none; stroke: var(--c-value); stroke-width: 2; }
  .eG { fill: none; stroke: var(--c-second); stroke-width: 2; stroke-dasharray: 6 4; }
  .cap { font-size: 0.8rem; color: var(--text-muted); margin: 0.2rem 0 0.6rem; }
  .sliders { display: grid; gap: 0.3rem; }
  @media (min-width: 640px) { .sliders { grid-template-columns: repeat(3, 1fr); gap: 1rem; } }
  .check { display: flex; align-items: center; gap: 0.6rem; min-height: 44px; font-size: 0.92rem; cursor: pointer; }
  .check input { width: 22px; height: 22px; accent-color: var(--accent); }
  .rows { list-style: none; padding: 0; margin: 0.6rem 0; display: grid; gap: 0.3rem; }
  .rows li { display: grid; grid-template-columns: 1fr auto; gap: 0.6rem; padding: 0.4rem 0.6rem; border: 1px solid var(--border); border-left-width: 5px; border-radius: 6px; }
  .rows li.hit { border-color: var(--accent); background: color-mix(in srgb, var(--accent) 10%, transparent); }
  .nm, .vl { display: flex; flex-direction: column; min-width: 0; }
  .vl { text-align: right; font-variant-numeric: tabular-nums; }
  .vl b { font-size: 1.05rem; }
  .hint { font-size: 0.76rem; color: var(--text-muted); overflow-wrap: anywhere; }
  .status { border-top: 1px solid var(--border); padding-top: 0.4rem; font-size: 0.9rem; }
  .status p { margin: 0.2rem 0; }
  .status ul { margin: 0.2rem 0 0 0; padding-left: 0; list-style: none; }
  .mk { color: var(--accent); font-weight: 700; }
</style>
