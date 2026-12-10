<script lang="ts">
  // P10.F1: perplexity against bits per weight for every setting of the real run (SmolLM2-135M, one text, simulated).
  import run from './quantRun.json';

  type Res = { name: string; method: string; bits: number; granularity: string; bits_per_weight: number; ppl: number; model_MB: number };
  const all = run.results as Res[];
  const base = all.find((r) => r.method === 'none')!;
  type Fam = { id: string; label: string; color: string; shape: 'o' | 's' | 't' | 'd' | 'x' | 'p'; match: (r: Res) => boolean };
  const fams: Fam[] = [
    { id: 'tensor', label: 'RTN per tensor', color: 'var(--c-bad)', shape: 'o', match: (r) => r.method === 'rtn_sym' && r.granularity === 'tensor' },
    { id: 'channel', label: 'RTN per row', color: 'var(--c-second)', shape: 's', match: (r) => r.method === 'rtn_sym' && r.granularity === 'channel' },
    { id: 'group', label: 'RTN groups', color: 'var(--c-value)', shape: 't', match: (r) => (r.method === 'rtn_sym' || r.method === 'rtn_asym') && r.granularity.startsWith('group') },
    { id: 'nf4', label: 'NF4', color: 'var(--text)', shape: 'x', match: (r) => r.method === 'nf4' },
    { id: 'gptq', label: 'GPTQ', color: 'var(--c-good)', shape: 'p', match: (r) => r.method.startsWith('gptq') },
  ];
  let on = $state<Record<string, boolean>>({ tensor: true, channel: true, group: true, nf4: true, gptq: true });
  let showList = $state(false);

  const W = 320, H = 230, L = 38, R = 10, T = 10, B = 34;
  const XMIN = 2, XMAX = 8.5;
  const YMIN = 15, YMAX = 1000;
  const X = (b: number) => L + ((b - XMIN) / (XMAX - XMIN)) * (W - L - R);
  const Y = (p: number) => T + (Math.log(YMAX / Math.min(Math.max(p, YMIN), YMAX)) / Math.log(YMAX / YMIN)) * (H - T - B);
  const yTicks = [20, 50, 100, 300, 1000];
  const xTicks = [2, 3, 4, 5, 6, 7, 8];
  const shown = $derived(fams.filter((f) => on[f.id]).map((f) => ({ f, pts: all.filter((r) => f.match(r)) })));
  const off = (p: number) => p > YMAX;
  const rows = $derived(shown.flatMap((s) => s.pts.map((p) => ({ fam: s.f, p }))).sort((a, b) => a.p.bits_per_weight - b.p.bits_per_weight || a.p.ppl - b.p.ppl));
  const fmtPpl = (p: number) => (p >= 1e5 ? p.toExponential(1).replace('e+', 'e') : p.toFixed(2));
</script>

<div class="qt" data-testid="qt-root">
  <div class="qt-row" role="group" aria-label="Methods to show">
    {#each fams as f (f.id)}
      <button type="button" class="qt-pill" aria-pressed={on[f.id]} data-testid={`qt-fam-${f.id}`} onclick={() => (on[f.id] = !on[f.id])}>
        <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
          {#if f.shape === 'o'}<circle cx="7" cy="7" r="4.5" fill={f.color} />{:else if f.shape === 's'}<rect x="2.5" y="2.5" width="9" height="9" fill={f.color} />{:else if f.shape === 't'}<path d="M7 2 L12 11 L2 11 Z" fill={f.color} />{:else if f.shape === 'p'}<path d="M7 1.5 V12.5 M1.5 7 H12.5" stroke={f.color} stroke-width="3" />{:else}<path d="M2.5 2.5 L11.5 11.5 M11.5 2.5 L2.5 11.5" stroke={f.color} stroke-width="2.4" />{/if}
        </svg>
        {f.label}
      </button>
    {/each}
  </div>

  <svg class="qt-svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Perplexity on a logarithmic scale against bits per weight for the settings of the run that are switched on. Lower is better.">
    {#each yTicks as t (t)}
      <line x1={L} x2={W - R} y1={Y(t)} y2={Y(t)} class="qt-grid" />
      <text x={L - 4} y={Y(t) + 3} class="qt-tick" text-anchor="end">{t}</text>
    {/each}
    {#each xTicks as t (t)}
      <line x1={X(t)} x2={X(t)} y1={T} y2={H - B} class="qt-grid" />
      <text x={X(t)} y={H - B + 12} class="qt-tick" text-anchor="middle">{t}</text>
    {/each}
    <text x={(L + W - R) / 2} y={H - 4} class="qt-tick" text-anchor="middle">bits per weight, scales counted</text>
    <line x1={L} x2={W - R} y1={Y(base.ppl)} y2={Y(base.ppl)} class="qt-base" />
    <text x={W - R} y={Y(base.ppl) - 3} class="qt-tick" text-anchor="end">16-bit: {base.ppl.toFixed(2)}</text>
    {#each shown as s (s.f.id)}
      {#each s.pts as p (p.name)}
        {@const x = X(p.bits_per_weight)}
        {@const y = Y(p.ppl)}
        {#if s.f.shape === 'o'}<circle cx={x} cy={y} r="4" fill={s.f.color} />{:else if s.f.shape === 's'}<rect x={x - 3.6} y={y - 3.6} width="7.2" height="7.2" fill={s.f.color} />{:else if s.f.shape === 't'}<path d={`M${x} ${y - 4.5} L${x + 4.5} ${y + 3.5} L${x - 4.5} ${y + 3.5} Z`} fill={s.f.color} />{:else if s.f.shape === 'p'}<path d={`M${x} ${y - 5} V${y + 5} M${x - 5} ${y} H${x + 5}`} stroke={s.f.color} stroke-width="2.4" />{:else}<path d={`M${x - 4} ${y - 4} L${x + 4} ${y + 4} M${x + 4} ${y - 4} L${x - 4} ${y + 4}`} stroke={s.f.color} stroke-width="2" />{/if}
        {#if off(p.ppl)}<text x={x} y={y - 7} class="qt-up" text-anchor="middle">↑</text>{/if}
      {/each}
    {/each}
  </svg>
  <p class="qt-cap">An arrow marks a setting above {YMAX}: its value is in the list.</p>

  <button type="button" class="qt-pill" aria-pressed={showList} data-testid="qt-list-btn" onclick={() => (showList = !showList)}>{showList ? 'Hide' : 'Show'} the numbers</button>
  {#if showList}
    <table class="qt-table" data-testid="qt-table">
      <thead><tr><th>Setting</th><th>bits/wt</th><th>perplexity</th></tr></thead>
      <tbody>
        {#each rows as r (r.p.name)}
          <tr><td>{r.p.name}</td><td>{r.p.bits_per_weight.toFixed(3)}</td><td>{fmtPpl(r.p.ppl)}</td></tr>
        {/each}
      </tbody>
    </table>
  {/if}
</div>

<style>
  .qt { max-width: 34rem; margin-inline: auto; display: grid; gap: 0.4rem; min-width: 0; }
  .qt button:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .qt-row { display: flex; flex-wrap: wrap; gap: 0.35rem; }
  .qt-pill { display: inline-flex; align-items: center; gap: 0.4rem; min-height: 44px; padding: 0.2rem 0.5rem; font: 600 0.8rem var(--font-body, inherit); color: var(--text); background: var(--bg-elevated, var(--bg)); border: 1px solid var(--border); border-radius: 999px; cursor: pointer; justify-self: start; }
  .qt-pill[aria-pressed='true'] { border-color: var(--accent); box-shadow: inset 0 0 0 1px var(--accent); background: var(--accent-soft); }
  .qt-svg { width: 100%; height: auto; }
  .qt-grid { stroke: var(--border); stroke-width: 0.6; }
  .qt-tick { font-size: 9px; fill: var(--text-muted); }
  .qt-base { stroke: var(--c-neutral); stroke-width: 1; stroke-dasharray: 3 3; }
  .qt-up { font-size: 10px; fill: var(--text); }
  .qt-cap { margin: 0; font-size: 0.78rem; color: var(--text-muted); }
  .qt-table { width: 100%; border-collapse: collapse; font-size: 0.78rem; }
  .qt-table th, .qt-table td { text-align: left; padding: 0.15rem 0.3rem; border-bottom: 1px solid var(--border); }
  .qt-table td:nth-child(n + 2), .qt-table th:nth-child(n + 2) { text-align: right; font-variant-numeric: tabular-nums; }
</style>
