<script lang="ts">
  // P11.10: a toy weather (Lorenz 1996 on a ring of 40 values) and learned one-step emulators, rolled out step by
  // step. The data are written by scripts/p11-10-reference.py; nothing is simulated in the browser.
  import Slider from '../kit/Slider.svelte';
  import { LEADS, EPSILONS, SINGLE_LINES, ENSEMBLE_LINES, MEMBERS, value, roughness, type LineId } from './scienceRollout';

  let view = $state<'single' | 'ensemble'>('single');
  let eps = $state(0.01);
  let k = $state(20);
  let on = $state<Record<string, boolean>>({ persist: true, lin: false, quad: true, quadExact: false, perfect: true, ensMeanErr: true, ensSpread: true });

  const lines = $derived(view === 'single' ? SINGLE_LINES : ENSEMBLE_LINES);
  const shown = $derived(view === 'single' ? lines.filter((l) => on[l.id]) : lines);
  const W = 340, H = 220, PL = 34, PR = 34, PT = 10, PB = 34;
  const YMAX = 1.6;
  const X = (i: number) => PL + ((W - PL - PR) * i) / (LEADS.length - 1);
  const Y = (v: number) => H - PB - ((H - PT - PB) * Math.min(v, YMAX)) / YMAX;
  const path = (id: LineId) => LEADS.map((_, i) => `${X(i).toFixed(1)},${Y(value(eps, id, i)).toFixed(1)}`).join(' ');
  const f2 = (v: number) => v.toFixed(2);
  const lead = $derived(LEADS[k]);
  const rough = $derived(roughness(eps, 'single', k));
  const roughMean = $derived(roughness(eps, 'mean', k));
  const readout = $derived(shown.map((l) => ({ l, v: value(eps, l.id, k) })));
  const flip = (id: string) => (on[id] = !on[id]);
</script>

<div class="widget sr" data-testid="sr-root" data-view={view} data-eps={eps} data-k={k} data-values={JSON.stringify(readout.map((r) => [r.l.id, +r.v.toFixed(5)]))}>
  <div class="widget-row" role="group" aria-label="What to plot">
    <button type="button" class="btn btn-small" class:active={view === 'single'} aria-pressed={view === 'single'} data-testid="sr-view-single" onclick={() => (view = 'single')}>Single forecasts</button>
    <button type="button" class="btn btn-small" class:active={view === 'ensemble'} aria-pressed={view === 'ensemble'} data-testid="sr-view-ensemble" onclick={() => (view = 'ensemble')}>Ensemble</button>
  </div>
  <div class="widget-row" role="group" aria-label="Size of the error in the starting state">
    <span class="lab">Start error</span>
    {#each EPSILONS as e (e)}
      <button type="button" class="btn btn-small" class:active={eps === e} aria-pressed={eps === e} data-testid={`sr-eps-${e}`} onclick={() => (eps = e)}>{e}</button>
    {/each}
  </div>

  <svg class="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Forecast error against lead time for start error ${eps}. ${readout.map((r) => `${r.l.label} ${f2(r.v)}`).join(', ')} at lead ${lead.toFixed(1)}.`}>
    {#each [0, 0.4, 0.8, 1.2, 1.6] as v}
      <line class="grid" x1={PL} y1={Y(v)} x2={W - PR} y2={Y(v)} />
      <text class="tk" x={PL - 4} y={Y(v) + 3.5} text-anchor="end">{v.toFixed(1)}</text>
    {/each}
    {#each [0, 1, 2, 3, 4, 5, 6] as t}
      <text class="tk" x={PL + ((W - PL - PR) * t) / 6} y={H - PB + 14} text-anchor="middle">{t}</text>
    {/each}
    <text class="tk" x={(PL + W - PR) / 2} y={H - 3} text-anchor="middle">lead time (toy time units)</text>
    <line class="ref" x1={PL} y1={Y(1)} x2={W - PR} y2={Y(1)} />
    <text class="rt" x={W - PR + 3} y={Y(1) + 3.5}>1.00</text>
    <line class="ref2" x1={PL} y1={Y(Math.SQRT2)} x2={W - PR} y2={Y(Math.SQRT2)} />
    <text class="rt" x={W - PR + 3} y={Y(Math.SQRT2) + 3.5}>1.41</text>
    {#each shown as l (l.id)}
      <polyline class={`ln ${l.css}`} points={path(l.id)} />
    {/each}
    <line class="cur" x1={X(k)} y1={PT} x2={X(k)} y2={H - PB} />
    {#each readout as r (r.l.id)}
      <circle class={`dot ${r.l.css}`} cx={X(k)} cy={Y(r.v)} r="3.5" />
    {/each}
  </svg>

  {#if view === 'single'}
    <div class="chips" role="group" aria-label="Lines to show">
      {#each SINGLE_LINES as l (l.id)}
        <button type="button" class="chip" aria-pressed={on[l.id]} data-testid={`sr-line-${l.id}`} onclick={() => flip(l.id)}>
          <svg width="26" height="8" aria-hidden="true"><line class={`ln ${l.css}`} x1="1" y1="4" x2="25" y2="4" /></svg>{l.label}
        </button>
      {/each}
    </div>
  {:else}
    <ul class="legend" aria-label="Legend">
      {#each ENSEMBLE_LINES as l (l.id)}
        <li><svg width="26" height="8" aria-hidden="true"><line class={`ln ${l.css}`} x1="1" y1="4" x2="25" y2="4" /></svg>{l.label}</li>
      {/each}
    </ul>
  {/if}

  <div class="sl"><Slider label="Lead time" bind:value={k} min={0} max={LEADS.length - 1} step={1} digits={0} format={(v) => lead.toFixed(1)} /></div>

  <table class="tb" data-testid="sr-table">
    <thead><tr><th>At lead {lead.toFixed(1)}</th><th>error / σ</th></tr></thead>
    <tbody>
      {#each readout as r (r.l.id)}
        <tr><th><svg width="22" height="8" aria-hidden="true"><line class={`ln ${r.l.css}`} x1="1" y1="4" x2="21" y2="4" /></svg>{r.l.short}</th><td data-testid={`sr-val-${r.l.id}`}>{f2(r.v)}</td></tr>
      {/each}
    </tbody>
  </table>
  <p class="note">Start error is in the toy’s own units (0.1 is about 0.03 σ). Error / σ: the error in units of the spread of the weather. The thin grey line at 1.00 is the error of always guessing the long-run average, and the one at 1.41 is the error between two unrelated states.</p>
  <p class="note" data-testid="sr-rough">
    {#if view === 'single'}Spatial spread of one forecast map (standard deviation across the 40 values, divided by the true map’s): {rough.toFixed(2)}.{:else}Spatial spread of the ensemble-mean map, as a share of the true map’s: {roughMean.toFixed(2)}. The ensemble has {MEMBERS} members.{/if}
  </p>
</div>

<style>
  .widget-row :global(.btn-small) { min-height: 44px; }
  .widget-row .active { border-color: var(--accent); background: var(--accent-soft); }
  .lab { font-size: 0.85rem; font-weight: 600; align-self: center; }
  .chart { display: block; width: 100%; max-width: 30rem; height: auto; margin: 0.4rem auto 0; }
  .grid { stroke: var(--border); stroke-width: 1; opacity: 0.7; }
  .tk { font-size: 10.5px; fill: var(--text-muted); }
  .rt { font-size: 10px; fill: var(--text-muted); }
  .ref, .ref2 { stroke: var(--text-muted); stroke-width: 1; stroke-dasharray: 8 4; opacity: 0.7; }
  .cur { stroke: var(--text-muted); stroke-width: 1; opacity: 0.6; }
  .ln { fill: none; stroke-width: 2.4; stroke-linejoin: round; }
  .l-persist { stroke: var(--c-neutral); stroke-dasharray: 2 3; }
  .l-lin { stroke: var(--c-second); stroke-dasharray: 7 3; }
  .l-quad { stroke: var(--c-value); }
  .l-exact { stroke: var(--c-value); stroke-dasharray: 2 3; }
  .l-perfect { stroke: var(--text); stroke-dasharray: 9 3 2 3; }
  .l-mean { stroke: var(--c-second); }
  .l-spread { stroke: var(--c-second); stroke-dasharray: 7 3; }
  .dot.l-persist { fill: var(--c-neutral); } .dot.l-lin { fill: var(--c-second); } .dot.l-quad, .dot.l-exact { fill: var(--c-value); }
  .dot.l-perfect { fill: var(--text); } .dot.l-mean, .dot.l-spread { fill: var(--c-second); }
  .chips { display: flex; flex-wrap: wrap; gap: 0.35rem; margin: 0.4rem 0; }
  .chip { display: inline-flex; align-items: center; gap: 0.35rem; min-height: 44px; padding: 0 0.6rem; font: inherit; font-size: 0.8rem; background: var(--bg-elev); color: var(--text); border: 1px solid var(--border-strong); border-radius: 999px; cursor: pointer; }
  .chip[aria-pressed='true'] { border-color: var(--accent); background: var(--accent-soft); font-weight: 600; }
  .chip[aria-pressed='false'] { opacity: 0.75; }
  .legend { list-style: none; margin: 0.4rem 0; padding: 0; display: flex; flex-wrap: wrap; gap: 0.2rem 0.9rem; font-size: 0.8rem; }
  .legend li { display: inline-flex; align-items: center; gap: 0.35rem; }
  .sl { max-width: 30rem; margin-top: 0.3rem; }
  .tb { display: table; width: 100%; border-collapse: collapse; font-size: 0.85rem; font-variant-numeric: tabular-nums; margin-top: 0.4rem; }
  .tb th, .tb td { text-align: left; padding: 0.25rem 0.35rem; border-bottom: 1px solid var(--border); }
  .tb td { text-align: right; font-weight: 700; width: 4rem; }
  .tb thead th { font-size: 0.78rem; vertical-align: bottom; white-space: nowrap; }
  .tb thead th:last-child { text-align: right; }
  .tb tbody th { font-weight: 500; }
  .tb tbody th svg { margin-right: 0.4rem; vertical-align: middle; }
  .note { margin: 0.4rem 0.1rem 0; font-size: 0.82rem; color: var(--text-muted); }
</style>
