<script lang="ts">
  // P11.8: test accuracy against the share of weights pruned, for six ways of pruning a 64-64-32-10 network on 8x8 digits.
  // Recorded runs (20 seeds, scripts/p11-8-pruning.py); nothing is trained here. The reader moves the sparsity slider and
  // switches methods on and off; three small pictures show which first-layer connections each mask keeps (seed 0).
  import Slider from '../kit/Slider.svelte';
  import {
    METHODS, K_MAX, N_WEIGHTS, N_SEEDS, DENSE_PCT, kept, keptPct, sparsityPct, meanPct, minPct, maxPct, pixelMap, xOf,
    type MethodId, type Marker,
  } from './pruneLab';

  let k = $state(10);
  let on = $state<Record<MethodId, boolean>>({ oneshot: true, oneshot_ft: true, iter_ft: false, imp: true, reinit: false, random: true });

  const CW = 340, CH = 238, PL = 34, PR = 10, PT = 22, PB = 44;
  const X = (i: number) => PL + (CW - PL - PR) * xOf(i);
  const Y = (v: number) => CH - PB - ((CH - PT - PB) * v) / 100;
  const TICKS = [0, 3, 7, 10, 13, 17, 21];
  const fmt1 = (x: number) => (Math.round(x * 10) / 10).toFixed(1);
  const fmtInt = (n: number) => n.toLocaleString('en-US');
  const ks = Array.from({ length: K_MAX + 1 }, (_, i) => i);

  const visible = $derived(METHODS.filter((m) => on[m.id]));
  const series = $derived(
    METHODS.map((m) => ({ ...m, vals: ks.map((i) => meanPct(m.id, i)) })).filter((m) => on[m.id]),
  );
  const rows = $derived(visible.map((m) => ({ ...m, mean: meanPct(m.id, k), lo: minPct(m.id, k), hi: maxPct(m.id, k) })));

  function markerPath(kind: Marker, x: number, y: number, r: number): string {
    switch (kind) {
      case 'square': return `M${x - r},${y - r}h${2 * r}v${2 * r}h${-2 * r}z`;
      case 'triangle': return `M${x},${y - r * 1.2}L${x + r * 1.1},${y + r * 0.8}L${x - r * 1.1},${y + r * 0.8}z`;
      case 'diamond': return `M${x},${y - r * 1.2}L${x + r * 1.2},${y}L${x},${y + r * 1.2}L${x - r * 1.2},${y}z`;
      case 'cross': return `M${x - r},${y - r}L${x + r},${y + r}M${x - r},${y + r}L${x + r},${y - r}`;
      case 'plus': return `M${x - r * 1.2},${y}h${2.4 * r}M${x},${y - r * 1.2}v${2.4 * r}`;
      default: return `M${x - r},${y}a${r},${r} 0 1,0 ${2 * r},0a${r},${r} 0 1,0 ${-2 * r},0z`;
    }
  }
  const line = (vals: number[]) => vals.map((v, i) => `${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join(' ');
  const allMarkers = (kind: Marker, vals: number[]) => vals.map((v, i) => markerPath(kind, X(i), Y(v), 2.6)).join('');

  const maps = $derived([
    { kind: 'oneshot' as const, title: 'Prune once by size', px: pixelMap('oneshot', k) },
    { kind: 'imp' as const, title: 'Lottery ticket mask', px: pixelMap('imp', k) },
    { kind: 'random' as const, title: 'Random mask', px: pixelMap('random', k) },
  ]);
  const sum = (a: number[]) => a.reduce((s, v) => s + v, 0);
  const top = $derived(Math.max(1, ...maps.flatMap((m) => m.px)));

  const label = $derived(
    `Test accuracy at ${fmt1(sparsityPct(k))} percent pruned, ${fmtInt(kept(k))} of ${fmtInt(N_WEIGHTS)} weights kept: ` +
      rows.map((r) => `${r.short} ${fmt1(r.mean)} percent`).join(', ') + `. The dense network scores ${fmt1(DENSE_PCT)} percent.`,
  );
</script>

<div class="widget pl" data-testid="pl-root" data-k={k}>
  <div class="widget-row" role="group" aria-label="Methods to draw">
    {#each METHODS as m (m.id)}
      <button type="button" class="btn btn-small tog" class:active={on[m.id]} aria-pressed={on[m.id]} data-testid={`pl-tog-${m.id}`}
        onclick={() => (on[m.id] = !on[m.id])}>
        <svg class="sw" viewBox="0 0 24 12" aria-hidden="true">
          <line x1="1" y1="6" x2="23" y2="6" stroke={m.color} stroke-width="2.4" stroke-dasharray={m.dash} />
          <path d={markerPath(m.marker, 12, 6, 3.2)} fill={m.marker === 'cross' || m.marker === 'plus' ? 'none' : m.color} stroke={m.color} stroke-width="1.6" />
        </svg>
        {m.label}
      </button>
    {/each}
  </div>

  <svg class="chart" viewBox={`0 0 ${CW} ${CH}`} role="img" aria-label={label}>
    {#each [0, 25, 50, 75, 100] as v}
      <line class="grid" x1={PL} y1={Y(v)} x2={CW - PR} y2={Y(v)} />
      <text class="tk" x={PL - 4} y={Y(v) + 3.5} text-anchor="end">{v}</text>
    {/each}
    {#each TICKS as i}
      <text class="tk" x={X(i)} y={CH - PB + 13} text-anchor={i === 0 ? 'start' : i === K_MAX ? 'end' : 'middle'}>{keptPct(i) >= 10 ? Math.round(keptPct(i)) : fmt1(keptPct(i))}</text>
    {/each}
    <text class="tk" x={(PL + CW - PR) / 2} y={CH - 18} text-anchor="middle">weights kept (%, log scale)</text>
    <text class="tk" x={(PL + CW - PR) / 2} y={CH - 5} text-anchor="middle">fewer weights kept: more to the right</text>
    <text class="tk" x="2" y="10">test accuracy (%)</text>
    <line class="ref" x1={PL} y1={Y(DENSE_PCT)} x2={CW - PR} y2={Y(DENSE_PCT)} />
    <text class="tk" x={CW - PR - 2} y={Y(DENSE_PCT) + 12} text-anchor="end">dense {fmt1(DENSE_PCT)}</text>
    <line class="ref" x1={PL} y1={Y(10)} x2={CW - PR} y2={Y(10)} />
    <text class="tk" x={PL + 3} y={Y(10) - 3}>chance 10</text>
    <line class="cur" x1={X(k)} y1={PT} x2={X(k)} y2={CH - PB} />
    {#each series as s (s.id)}
      <polyline fill="none" stroke={s.color} stroke-width="2.2" stroke-dasharray={s.dash} stroke-linejoin="round" points={line(s.vals)} />
      <path d={allMarkers(s.marker, s.vals)} fill={s.marker === 'cross' || s.marker === 'plus' ? 'none' : s.color} fill-opacity="0.35" stroke={s.color} stroke-width="1" />
      <path d={markerPath(s.marker, X(k), Y(s.vals[k]), 4.6)} fill={s.marker === 'cross' || s.marker === 'plus' ? 'none' : s.color} stroke={s.color} stroke-width="2" />
    {/each}
  </svg>

  <div class="sl">
    <Slider label="Weights pruned" bind:value={k} min={0} max={K_MAX} step={1} digits={0} format={(v) => `${fmt1(sparsityPct(Math.round(v)))}%`} />
    <p class="when" data-testid="pl-when">{fmtInt(kept(k))} of {fmtInt(N_WEIGHTS)} weights kept. Each step removes 20% of the weights still left.</p>
  </div>

  <table class="tb" data-testid="pl-table">
    <thead><tr><th>Method</th><th>Mean</th><th>Low to high</th></tr></thead>
    <tbody>
      {#each rows as r (r.id)}
        <tr data-testid={`pl-row-${r.id}`}>
          <th><svg class="sw" viewBox="0 0 24 12" aria-hidden="true"><line x1="1" y1="6" x2="23" y2="6" stroke={r.color} stroke-width="2.4" stroke-dasharray={r.dash} /><path d={markerPath(r.marker, 12, 6, 3.2)} fill={r.marker === 'cross' || r.marker === 'plus' ? 'none' : r.color} stroke={r.color} stroke-width="1.6" /></svg>{r.short}</th>
          <td data-testid={`pl-mean-${r.id}`}>{fmt1(r.mean)}%</td>
          <td class="rng">{fmt1(r.lo)} to {fmt1(r.hi)}</td>
        </tr>
      {/each}
    </tbody>
  </table>
  <p class="note">Test accuracy on 270 digits, mean of {N_SEEDS} runs that differ in the starting weights. The last column is the lowest and the highest run.</p>

  <div class="maps" data-testid="pl-maps">
    {#each maps as mp (mp.kind)}
      <figure class="map">
        <svg viewBox="0 0 80 80" role="img" aria-label={`${mp.title}: ${fmtInt(sum(mp.px))} of 4,096 first-layer weights kept; each of the 64 pixels keeps between ${Math.min(...mp.px)} and ${Math.max(...mp.px)} connections`}>
          <rect x="0" y="0" width="80" height="80" class="mbg" />
          {#each mp.px as c, i}
            <rect x={(i % 8) * 10} y={Math.floor(i / 8) * 10} width="10" height="10" class="mc" fill-opacity={c / top} />
          {/each}
          <rect x="0.5" y="0.5" width="79" height="79" class="mfr" />
        </svg>
        <figcaption><strong>{mp.title}</strong><br /><span data-testid={`pl-l1-${mp.kind}`}>{fmtInt(sum(mp.px))}</span> of 4,096</figcaption>
      </figure>
    {/each}
  </div>
  <p class="note">First layer, run 0: each square is one of the 64 pixels of the image; the stronger the blue, the more of the 64 hidden units still read it (empty means none; the strongest square here has {top}).</p>
</div>

<style>
  .widget-row { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.4rem; }
  .widget-row .active { border-color: var(--accent); background: var(--accent-soft); }
  .tog { display: inline-flex; align-items: center; gap: 0.35rem; min-height: 44px; text-align: left; line-height: 1.15; padding: 0.3rem 0.5rem; }
  .sw { width: 1.5rem; height: 0.8rem; flex: none; overflow: visible; }
  .chart { display: block; width: 100%; max-width: 30rem; height: auto; margin: 0.4rem auto 0; }
  .grid { stroke: var(--border); stroke-width: 1; opacity: 0.7; }
  .tk { font-size: 10.5px; fill: var(--text-muted); }
  .ref { stroke: var(--text-muted); stroke-width: 1; stroke-dasharray: 1 3; }
  .cur { stroke: var(--text-muted); stroke-width: 1.2; stroke-dasharray: 3 3; }
  .sl { margin-top: 0.4rem; max-width: 30rem; display: grid; gap: 0.3rem; }
  .when { margin: 0; font-size: 0.85rem; color: var(--text-muted); }
  .tb { width: 100%; max-width: 30rem; border-collapse: collapse; font-size: 0.82rem; font-variant-numeric: tabular-nums; margin-top: 0.5rem; table-layout: fixed; }
  .tb th:first-child { width: 50%; }
  .tb th:nth-child(2) { width: 20%; }
  .tb th, .tb td { padding: 0.25rem 0.35rem; border-bottom: 1px solid var(--border); text-align: left; }
  .tb thead th { font-size: 0.78rem; }
  .tb tbody th { font-weight: 600; white-space: nowrap; }
  .tb td { text-align: right; font-weight: 700; }
  .tb td.rng { font-weight: 400; color: var(--text-muted); white-space: nowrap; }
  .tb thead th:nth-child(2), .tb thead th:nth-child(3) { text-align: right; }
  .tb .sw { margin-right: 0.35rem; vertical-align: middle; }
  .note { margin: 0.4rem 0.1rem 0; font-size: 0.8rem; color: var(--text-muted); }
  .maps { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0.6rem; max-width: 30rem; margin-top: 0.8rem; }
  .map { margin: 0; text-align: center; font-size: 0.78rem; line-height: 1.25; }
  .map svg { display: block; width: 100%; max-width: 8.5rem; height: auto; margin: 0 auto 0.25rem; }
  .mbg { fill: var(--bg-elev); }
  .mc { fill: var(--c-value); stroke: none; }
  .mfr { fill: none; stroke: var(--text-muted); stroke-width: 1; }
</style>
