<script lang="ts">
  // P12.2: active-learning lab. A recorded replay (scripts/p12-2-active-learning.py) of random sampling against
  // uncertainty sampling on a made-up 2-D pool with a logistic-regression model. Nothing is trained in the browser.
  import Slider from '../kit/Slider.svelte';
  import {
    STRATEGIES, RUNS, N_TEST, INIT, BUDGET, LINE_CORRECT, X_RANGE, Y_RANGE, LOGIT_75,
    has, rounds, labelsAt, pool, meanAcc, curve, run0, labelled, patchPicksRun0, lineEnds,
    type Kind, type Strategy, type Marker,
  } from './activeLab';

  let kind = $state<Kind>('clean');
  let batch = $state(10);
  let shown = $state<Strategy>('unc');
  let r = $state(1);

  const R_MAX = $derived(rounds(batch));
  const labels = $derived(labelsAt(batch, r));
  const avail = $derived(STRATEGIES.filter((s) => has(kind, batch, s.id)));
  const meta = $derived(STRATEGIES.find((s) => s.id === shown)!);
  const P = $derived(pool(kind));
  const lab = $derived(labelled(kind, batch, shown, r));
  const w = $derived(run0(kind, batch, shown).w[r]);
  const labSet = $derived(new Set(lab.all));
  const lastSet = $derived(new Set(lab.last));

  function setBatch(b: number) {
    const keep = labelsAt(batch, r);
    batch = b;
    r = Math.max(0, Math.min(rounds(b), Math.round((keep - INIT) / b)));
    if (!has(kind, b, shown)) shown = 'unc';
  }
  const next = () => { if (r < R_MAX) r += 1; };

  // scatter
  const SW = 340, SH = 282, SP = 6;
  const SX = (x: number) => SP + ((SW - 2 * SP) * (x - X_RANGE[0])) / (X_RANGE[1] - X_RANGE[0]);
  const SY = (y: number) => SH - SP - ((SH - 2 * SP) * (y - Y_RANGE[0])) / (Y_RANGE[1] - Y_RANGE[0]);
  const pt = (p: [number, number]) => `${SX(p[0]).toFixed(1)},${SY(p[1]).toFixed(1)}`;
  const boundary = $derived(lineEnds(w, 0).map(pt).join(' '));
  const band = $derived([...lineEnds(w, -LOGIT_75), ...lineEnds(w, LOGIT_75).reverse()].map(pt).join(' '));
  const uid = `ac-clip-${Math.random().toString(36).slice(2, 8)}`;
  const diamond = (x: number, y: number, q: number) => `M${x},${y - q * 1.25}L${x + q * 1.25},${y}L${x},${y + q * 1.25}L${x - q * 1.25},${y}z`;
  const nLast = $derived(lab.last.length);
  const patchNow = $derived(patchPicksRun0(kind, batch, shown, r));

  // learning curves
  const CW = 340, CH = 214, PL = 34, PR = 10, PT = 20, PB = 44;
  const Y0 = 92, Y1 = 100;
  const CX = (i: number) => PL + ((CW - PL - PR) * (labelsAt(batch, i) - INIT)) / (BUDGET - INIT);
  const CY = (v: number) => CH - PB - ((CH - PT - PB) * (v - Y0)) / (Y1 - Y0);
  const fmt1 = (x: number) => (Math.round(x * 10) / 10).toFixed(1);
  const series = $derived(avail.map((s) => ({ ...s, vals: curve(kind, batch, s.id).map((v) => 100 * v) })));
  const xticks = [6, 16, 26, 36, 46, 56, 66];
  const lineAcc = (100 * LINE_CORRECT) / N_TEST;

  function markerPath(m: Marker, x: number, y: number, q: number): string {
    switch (m) {
      case 'square': return `M${x - q},${y - q}h${2 * q}v${2 * q}h${-2 * q}z`;
      case 'triangle': return `M${x},${y - q * 1.2}L${x + q * 1.1},${y + q * 0.8}L${x - q * 1.1},${y + q * 0.8}z`;
      default: return `M${x - q},${y}a${q},${q} 0 1,0 ${2 * q},0a${q},${q} 0 1,0 ${-2 * q},0z`;
    }
  }
  const polyline = (vals: number[]) => vals.map((v, i) => `${CX(i).toFixed(1)},${CY(v).toFixed(1)}`).join(' ');
  const rows = $derived(avail.map((s) => ({ ...s, acc: 100 * meanAcc(kind, batch, s.id, r), patch: patchPicksRun0(kind, batch, s.id, r) })));

  const label = $derived(
    `After ${labels} labels, mean test accuracy over ${RUNS} runs: ` + rows.map((x) => `${x.short} ${fmt1(x.acc)} percent`).join(', ') + '.',
  );
</script>

<div class="widget al" data-testid="ac-root" data-r={r} data-labels={labels}>
  <div class="grp" role="group" aria-label="Pool">
    <button type="button" class="btn btn-small" class:active={kind === 'clean'} aria-pressed={kind === 'clean'} data-testid="ac-kind-clean" onclick={() => (kind = 'clean')}>Clean pool</button>
    <button type="button" class="btn btn-small" class:active={kind === 'patch'} aria-pressed={kind === 'patch'} data-testid="ac-kind-patch" onclick={() => (kind = 'patch')}>Pool with a noisy patch</button>
  </div>
  <div class="grp" role="group" aria-label="Labels per round">
    <button type="button" class="btn btn-small" class:active={batch === 1} aria-pressed={batch === 1} data-testid="ac-batch-1" onclick={() => setBatch(1)}>1 label per round</button>
    <button type="button" class="btn btn-small" class:active={batch === 10} aria-pressed={batch === 10} data-testid="ac-batch-10" onclick={() => setBatch(10)}>10 labels per round</button>
  </div>
  <div class="grp three" role="group" aria-label="Strategy drawn in the picture">
    {#each avail as s (s.id)}
      <button type="button" class="btn btn-small" class:active={shown === s.id} aria-pressed={shown === s.id} data-testid={`ac-show-${s.id}`} onclick={() => (shown = s.id)}>{s.label}</button>
    {/each}
  </div>

  <svg class="scatter" viewBox={`0 0 ${SW} ${SH}`} role="img" aria-label={`Run 0, ${meta.label}: ${labels} points labelled. ${nLast} picked in the last round. The model line is drawn through the points where the predicted probability is one half.`}>
    <defs><clipPath id={uid}><rect x={SP} y={SP} width={SW - 2 * SP} height={SH - 2 * SP} /></clipPath></defs>
    <rect class="frame" x={SP} y={SP} width={SW - 2 * SP} height={SH - 2 * SP} />
    <g clip-path={`url(#${uid})`}>
      <polygon class="band" points={band} />
      <line class="truth" x1={SX(0)} y1={SY(Y_RANGE[0])} x2={SX(0)} y2={SY(Y_RANGE[1])} />
      <polyline class="model" fill="none" points={boundary} />
    </g>
    {#if kind === 'patch'}
      <rect class="patchbox" x={SX(-0.35)} y={SY(2.8)} width={SX(0.35) - SX(-0.35)} height={SY(1.4) - SY(2.8)} />
      <text class="tk" x={SX(0.45)} y={SY(2.45)}>noisy patch</text>
    {/if}
    {#each P.x as p, i (i)}
      {#if !labSet.has(i)}<circle class="un" cx={SX(p[0])} cy={SY(p[1])} r="1.9" />{/if}
    {/each}
    {#each lab.all as i (i)}
      {#if P.y[i] === 0}
        <circle class="c0" cx={SX(P.x[i][0])} cy={SY(P.x[i][1])} r="4.4" />
      {:else}
        <path class="c1" d={diamond(SX(P.x[i][0]), SY(P.x[i][1]), 4.3)} />
      {/if}
    {/each}
    {#each lab.last as i (i)}
      <circle class="ring" cx={SX(P.x[i][0])} cy={SY(P.x[i][1])} r="8" />
    {/each}
  </svg>
  <div class="key" aria-hidden="true">
    <span><svg viewBox="0 0 12 12"><circle class="c0" cx="6" cy="6" r="4.4" /></svg> labelled, class 0</span>
    <span><svg viewBox="0 0 12 12"><path class="c1" d={diamond(6, 6, 4.3)} /></svg> labelled, class 1</span>
    <span><svg viewBox="0 0 12 12"><circle class="un" cx="6" cy="6" r="1.9" /></svg> not labelled</span>
    <span><svg viewBox="0 0 12 12"><circle class="ring" cx="6" cy="6" r="4.6" /></svg> picked this round</span>
  </div>
  <p class="note">Run 0 of the strategy you chose. The solid line is the model’s boundary (probability one half), the shaded band is where it says between 25% and 75%, the dotted line is the true boundary.</p>

  <div class="sl">
    <Slider label="Labels used" bind:value={r} min={0} max={R_MAX} step={1} digits={0} format={(v) => `${labelsAt(batch, Math.round(v))}`} />
    <div class="grp two">
      <button type="button" class="btn btn-small" data-testid="ac-next" disabled={r >= R_MAX} onclick={next}>Label the next batch</button>
      <button type="button" class="btn btn-small" data-testid="ac-reset" onclick={() => (r = 0)}>Start again (6 labels)</button>
    </div>
    <p class="when" data-testid="ac-when">{labels} labels used{r > 0 ? `, ${nLast} picked in the last round` : ', the 6 starting labels'}{kind === 'patch' ? `; ${patchNow} of the ${r * batch} picks so far are in the noisy patch` : ''}.</p>
  </div>

  <svg class="chart" viewBox={`0 0 ${CW} ${CH}`} role="img" aria-label={label}>
    {#each [92, 94, 96, 98, 100] as v}
      <line class="grid" x1={PL} y1={CY(v)} x2={CW - PR} y2={CY(v)} />
      <text class="tk" x={PL - 4} y={CY(v) + 3.5} text-anchor="end">{v}</text>
    {/each}
    {#each xticks as t}
      <text class="tk" x={PL + ((CW - PL - PR) * (t - INIT)) / (BUDGET - INIT)} y={CH - PB + 13} text-anchor={t === INIT ? 'start' : t === BUDGET ? 'end' : 'middle'}>{t}</text>
    {/each}
    <text class="tk" x={(PL + CW - PR) / 2} y={CH - 6} text-anchor="middle">number of labels used</text>
    <text class="tk" x="2" y="10">test accuracy (%)</text>
    <line class="ref" x1={PL} y1={CY(lineAcc)} x2={CW - PR} y2={CY(lineAcc)} />
    <text class="tk" x={PL + 4} y={CY(lineAcc) - 4}>true boundary {fmt1(lineAcc)}</text>
    <line class="cur" x1={CX(r)} y1={PT} x2={CX(r)} y2={CH - PB} />
    {#each series as s (s.id)}
      <polyline fill="none" stroke={s.color} stroke-width="2.2" stroke-dasharray={s.dash} stroke-linejoin="round" points={polyline(s.vals)} />
      <path d={markerPath(s.marker, CX(r), CY(s.vals[r]), 4.6)} fill={s.color} stroke={s.color} stroke-width="2" />
    {/each}
  </svg>
  <div class="key lines" aria-hidden="true">
    {#each series as s (s.id)}
      <span><svg viewBox="0 0 24 12"><line x1="1" y1="6" x2="23" y2="6" stroke={s.color} stroke-width="2.4" stroke-dasharray={s.dash} /><path d={markerPath(s.marker, 12, 6, 3.2)} fill={s.color} stroke={s.color} stroke-width="1.4" /></svg> {s.short}</span>
    {/each}
  </div>

  <table class="tb" data-testid="ac-table">
    <thead><tr><th>Strategy</th><th>Accuracy</th>{#if kind === 'patch'}<th>Picks in patch</th>{/if}</tr></thead>
    <tbody>
      {#each rows as x (x.id)}
        <tr data-testid={`ac-row-${x.id}`}>
          <th>{x.label}</th>
          <td data-testid={`ac-acc-${x.id}`}>{fmt1(x.acc)}%</td>
          {#if kind === 'patch'}<td data-testid={`ac-patch-${x.id}`}>{x.patch} of {r * batch}</td>{/if}
        </tr>
      {/each}
    </tbody>
  </table>
  <p class="note">Accuracy: mean over {RUNS} runs that start from different sets of 6 labels, on {N_TEST.toLocaleString('en-US')} fresh test points. The last column counts run 0 only. Made-up data; the numbers are for this toy, not a rule.</p>
</div>

<style>
  .grp { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.4rem; margin-bottom: 0.4rem; }
  .grp.three { grid-template-columns: repeat(auto-fit, minmax(7rem, 1fr)); }
  .grp .btn { min-height: 44px; line-height: 1.15; padding: 0.3rem 0.5rem; }
  .grp .active { border-color: var(--accent); background: var(--accent-soft); }
  .scatter, .chart { display: block; width: 100%; max-width: 30rem; height: auto; margin: 0.4rem auto 0; }
  .frame { fill: var(--bg-elev); stroke: var(--border); stroke-width: 1; }
  .band { fill: var(--accent-soft); opacity: 0.9; }
  .truth { stroke: var(--text-muted); stroke-width: 1.2; stroke-dasharray: 1 3; }
  .model { stroke: var(--text); stroke-width: 2.2; stroke-linejoin: round; }
  .patchbox { fill: none; stroke: var(--text-muted); stroke-width: 1.3; stroke-dasharray: 4 3; }
  .un { fill: var(--c-neutral); fill-opacity: 0.55; }
  .c0 { fill: var(--c-value); stroke: var(--bg); stroke-width: 1; }
  .c1 { fill: var(--c-second); stroke: var(--bg); stroke-width: 1; }
  .ring { fill: none; stroke: var(--text); stroke-width: 2; }
  .tk { font-size: 10.5px; fill: var(--text-muted); }
  .grid { stroke: var(--border); stroke-width: 1; opacity: 0.7; }
  .ref { stroke: var(--text-muted); stroke-width: 1; stroke-dasharray: 1 3; }
  .cur { stroke: var(--text-muted); stroke-width: 1.2; stroke-dasharray: 3 3; }
  .key { display: flex; flex-wrap: wrap; gap: 0.2rem 0.8rem; font-size: 0.78rem; color: var(--text-muted); margin: 0.3rem 0.1rem 0; max-width: 30rem; }
  .key span { display: inline-flex; align-items: center; gap: 0.3rem; }
  .key svg { width: 0.9rem; height: 0.9rem; flex: none; overflow: visible; }
  .key.lines svg { width: 1.5rem; height: 0.8rem; }
  .sl { margin-top: 0.5rem; max-width: 30rem; display: grid; gap: 0.3rem; }
  .sl .grp { margin: 0; }
  .when { margin: 0; font-size: 0.85rem; color: var(--text-muted); }
  .note { margin: 0.4rem 0.1rem 0; font-size: 0.8rem; color: var(--text-muted); max-width: 30rem; }
  .tb { display: table; width: 100%; max-width: 30rem; border-collapse: collapse; font-size: 0.82rem; font-variant-numeric: tabular-nums; margin-top: 0.5rem; table-layout: fixed; }
  .tb th, .tb td { padding: 0.25rem 0.35rem; border-bottom: 1px solid var(--border); text-align: left; }
  .tb thead th { font-size: 0.78rem; }
  .tb tbody th { font-weight: 600; }
  .tb td { text-align: right; font-weight: 700; }
  .tb thead th:not(:first-child) { text-align: right; }
</style>
