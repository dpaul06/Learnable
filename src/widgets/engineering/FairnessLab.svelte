<script lang="ts">
  // P12.7: one threshold per group on a made-up, seeded population (scripts/p12-7-fairness-data.py).
  // Counts come from fairnessData.json; every rate and gap is computed here (fairnessLab.ts).
  import Slider from '../kit/Slider.svelte';
  import { cm, summary, snap, holds, histogram, pct, GROUPS, BASE_RATE, POSITIVES, PER_GROUP, RATIOS, TOL, type Kind, type G } from './fairnessLab';

  let ta = $state(50);
  let tb = $state(50);
  let locked = $state(true);
  let r = $state<number>(1);
  let note = $state('Both groups start at the same threshold, 0.50.');

  const S = $derived(summary(ta, tb, r));
  const lowest = $derived(summary(...snap('cost', 50, r), r).cost);
  const f2 = (t: number) => (t / 100).toFixed(2);

  const SNAPS: { kind: Kind | 'same'; label: string; id: string }[] = [
    { kind: 'same', label: 'Same threshold, 0.50', id: 'same' },
    { kind: 'dp', label: 'Demographic parity', id: 'dp' },
    { kind: 'eo', label: 'Equal opportunity', id: 'eo' },
    { kind: 'odds', label: 'Equalized odds', id: 'odds' },
    { kind: 'pp', label: 'Predictive parity', id: 'pp' },
    { kind: 'cost', label: 'Lowest cost', id: 'cost' },
  ];

  function doSnap(kind: Kind | 'same') {
    if (kind === 'same') { ta = 50; tb = 50; locked = true; note = 'Both thresholds are 0.50 and locked together.'; return; }
    locked = false;
    const keep = ta;
    const [a, b] = snap(kind, ta, r);
    ta = a; tb = b;
    if (kind === 'cost') note = `Each group moved to its own lowest-cost threshold: A ${f2(a)}, B ${f2(b)}.`;
    else {
      const what = { dp: 'select the same share', eo: 'catch the same share of positives', odds: 'come as close as possible on true and false positive rates', pp: 'have the same precision' }[kind];
      note = `Group A stays at ${f2(keep)}. Group B moved to ${f2(b)} so that the groups ${what}.${kind === 'odds' && !holds(summary(a, b, r).gaps.odds) ? ' Two thresholds cannot meet both rates exactly here.' : ''}`;
    }
  }

  const ROWS: { id: 'sel' | 'tpr' | 'fpr' | 'ppv'; name: string; crit: string; gap: 'dp' | 'eo' | 'fpr' | 'pp' }[] = [
    { id: 'sel', name: 'Selected', crit: 'demographic parity', gap: 'dp' },
    { id: 'tpr', name: 'True positive rate', crit: 'equal opportunity', gap: 'eo' },
    { id: 'fpr', name: 'False positive rate', crit: 'with TPR: equalized odds', gap: 'fpr' },
    { id: 'ppv', name: 'Precision (PPV)', crit: 'predictive parity', gap: 'pp' },
  ];
  const val = (g: G, id: 'sel' | 'tpr' | 'fpr' | 'ppv') => (g === 'A' ? S.ra : S.rb)[id];
  const CRITS = $derived([
    { id: 'dp', name: 'demographic parity', gap: S.gaps.dp },
    { id: 'eo', name: 'equal opportunity', gap: S.gaps.eo },
    { id: 'odds', name: 'equalized odds', gap: S.gaps.odds },
    { id: 'pp', name: 'predictive parity', gap: S.gaps.pp },
  ]);
  const okNames = $derived(CRITS.filter((c) => holds(c.gap)).map((c) => c.name));
  const noNames = $derived(CRITS.filter((c) => !holds(c.gap)).map((c) => c.name));
  const verdict = $derived((okNames.length ? `Holding now: ${okNames.join(', ')}. ` : '') + (noNames.length ? `Not holding: ${noNames.join(', ')}.` : 'All four hold.'));

  // histograms
  const W = 326, H = 118, L = 30, Rt = 8, T0 = 8, B0 = 22, YMAX = 160;
  const PW = W - L - Rt, PH = H - T0 - B0;
  const BIN = PW / 20;
  const hist = { A: histogram('A'), B: histogram('B') };
  const Y = (v: number) => T0 + PH - (v / YMAX) * PH;
  const xt = (t: number) => L + Math.min(1, Math.max(0, (t - 0.5) / 100)) * PW;
</script>

<div class="widget fl" data-testid="fl-root" data-ta={ta} data-tb={tb} data-locked={locked} data-ratio={r} data-cost={S.cost} data-errors={S.errors}>
  <div class="widget-controls two">
    <Slider label="Group A threshold" bind:value={ta} min={0} max={100} step={1} format={f2} oninput={(v) => { if (locked) tb = v; note = locked ? 'The two thresholds move together.' : 'Thresholds set by hand.'; }} />
    <Slider label="Group B threshold" bind:value={tb} min={0} max={100} step={1} format={f2} oninput={(v) => { if (locked) ta = v; note = locked ? 'The two thresholds move together.' : 'Thresholds set by hand.'; }} />
  </div>
  <div class="widget-row">
    <button type="button" class="btn lock" class:active={locked} aria-pressed={locked} data-testid="fl-lock" onclick={() => { locked = !locked; if (locked) { tb = ta; note = `Both thresholds are ${f2(ta)} and locked together.`; } else note = 'Thresholds set by hand.'; }}>
      <span aria-hidden="true">{locked ? '\u2713' : '\u2717'}</span> Same threshold for both: {locked ? 'on' : 'off'}
    </button>
  </div>
  <div class="widget-row" role="group" aria-label="Move group B's threshold to meet one criterion">
    {#each SNAPS as s (s.id)}
      <button type="button" class="btn btn-small snapb" data-testid={`fl-snap-${s.id}`} onclick={() => doSnap(s.kind)}>{s.label}</button>
    {/each}
  </div>
  <div class="widget-row" role="group" aria-label="How much a miss costs, in false alarms">
    <span class="lbl">A missed positive costs</span>
    {#each RATIOS as v (v)}
      <button type="button" class="btn btn-small rb" class:active={r === v} aria-pressed={r === v} data-testid={`fl-r-${v}`} onclick={() => (r = v)}>{v}×</button>
    {/each}
    <span class="lbl">a false alarm</span>
  </div>

  <p class="status" data-testid="fl-note" aria-live="polite">{note}</p>

  {#each GROUPS as g (g)}
    {@const t = g === 'A' ? ta : tb}
    {@const c = g === 'A' ? S.A : S.B}
    <p class="gh">Group {g}: threshold {f2(t)}, {(c.tp + c.fp).toLocaleString('en-US')} of {PER_GROUP.toLocaleString('en-US')} selected</p>
    <svg viewBox={`0 0 ${W} ${H}`} role="img" data-testid={`fl-plot-${g}`}
      aria-label={`Group ${g}: scores from 0 to 1 in bins of 0.05. Positive outcomes ${POSITIVES[g]} of ${PER_GROUP}. Threshold ${f2(t)}: ${c.tp + c.fp} people selected, ${c.tp} of them positive.`}>
      <rect class="sel" x={xt(t)} y={T0} width={L + PW - xt(t)} height={PH} />
      {#each [0, 80, 160] as v (v)}
        <line class="grid" x1={L} x2={L + PW} y1={Y(v)} y2={Y(v)} />
        <text class="tk" x={L - 4} y={Y(v) + 3.5} text-anchor="end">{v}</text>
      {/each}
      {#each hist[g].neg as n, i (i)}
        <rect class="neg" x={L + i * BIN + 1} y={Y(n)} width={BIN - 2} height={PH - (Y(n) - T0)} />
        <rect class="pos" x={L + i * BIN + 1} y={Y(n + hist[g].pos[i])} width={BIN - 2} height={Y(n) - Y(n + hist[g].pos[i])} />
      {/each}
      {#each [0, 0.25, 0.5, 0.75, 1] as v (v)}<text class="tk" x={L + v * PW} y={H - 8} text-anchor="middle">{v}</text>{/each}
      <line class="thr" x1={xt(t)} x2={xt(t)} y1={T0 - 2} y2={T0 + PH} />
      <circle class="knob" cx={xt(t)} cy={T0 + 3} r="4" />
    </svg>
  {/each}
  <p class="key"><span class="sw posw" aria-hidden="true"></span> positive <span class="sw negw" aria-hidden="true"></span> negative outcome; tint = selected; people per 0.05 of score.</p>

  <table class="tbl" data-testid="fl-table">
    <thead><tr><th scope="col">Per group</th><th scope="col">A</th><th scope="col">B</th><th scope="col">Gap, points</th></tr></thead>
    <tbody>
      {#each ROWS as row (row.id)}
        {@const gp = S.gaps[row.gap]}
        <tr>
          <th scope="row">{row.name}<span class="crit">{row.crit}</span></th>
          <td data-testid={`fl-A-${row.id}`}>{pct(val('A', row.id))}%</td>
          <td data-testid={`fl-B-${row.id}`}>{pct(val('B', row.id))}%</td>
          <td class="gap" class:ok={row.gap !== 'fpr' && holds(gp)} data-testid={`fl-gap-${row.gap}`} data-holds={holds(gp)}>{pct(gp)}{row.gap === 'fpr' ? '' : holds(gp) ? ' \u2713' : ' \u2717'}</td>
        </tr>
      {/each}
      <tr>
        <th scope="row">TPR and FPR together<span class="crit">equalized odds</span></th>
        <td colspan="2" class="mid">larger of the two gaps</td>
        <td class="gap" class:ok={holds(S.gaps.odds)} data-testid="fl-gap-odds" data-holds={holds(S.gaps.odds)}>{pct(S.gaps.odds)}{holds(S.gaps.odds) ? ' \u2713' : ' \u2717'}</td>
      </tr>
    </tbody>
  </table>
  <p class="hint">{'\u2713'} = gap of at most {TOL * 100} point. Base rates: A {pct(BASE_RATE.A, 0)}%, B {pct(BASE_RATE.B, 0)}%.</p>
  <p class="verdict" data-testid="fl-verdict">{verdict}</p>

  <table class="tbl small" data-testid="fl-counts">
    <thead><tr><th scope="col">Counts</th><th scope="col">A</th><th scope="col">B</th></tr></thead>
    <tbody>
      <tr><th scope="row">Positive outcomes</th><td data-testid="fl-A-pos">{POSITIVES.A}</td><td data-testid="fl-B-pos">{POSITIVES.B}</td></tr>
      <tr><th scope="row">True pos. / false pos.</th><td data-testid="fl-A-tpfp">{S.A.tp} / {S.A.fp}</td><td data-testid="fl-B-tpfp">{S.B.tp} / {S.B.fp}</td></tr>
      <tr><th scope="row">False neg. / true neg.</th><td data-testid="fl-A-fntn">{S.A.fn} / {S.A.tn}</td><td data-testid="fl-B-fntn">{S.B.fn} / {S.B.tn}</td></tr>
      <tr><th scope="row">Errors (FP + FN)</th><td data-testid="fl-A-err">{S.A.fp + S.A.fn}</td><td data-testid="fl-B-err">{S.B.fp + S.B.fn}</td></tr>
    </tbody>
  </table>
  <p class="cost" data-testid="fl-cost">
    Errors: <strong data-testid="fl-errors">{S.errors}</strong>. Cost (false alarms + {r} × misses): <strong data-testid="fl-costv">{S.cost}</strong>. Lowest with a threshold per group: <span data-testid="fl-lowest">{lowest}</span>, so <strong data-testid="fl-extra">{S.cost - lowest >= 0 ? '+' : '\u2212'}{Math.abs(S.cost - lowest)}</strong>.
  </p>
</div>

<style>
  .fl .btn { min-height: 44px; }
  .fl .btn-small { min-height: 44px; }
  .fl :global(input[type='range']) { height: 44px; }
  .lock { width: 100%; text-align: left; font-size: 0.9rem; }
  .lock.active, .rb.active { border-color: var(--accent); background: var(--accent-soft); }
  .snapb { flex: 1 1 calc(50% - 0.5rem); font-size: 0.85rem; padding: 0.3rem 0.4rem; }
  .lbl { font-size: 0.88rem; font-weight: 600; }
  .rb { min-width: 44px; }
  .status { margin: 0.5rem 0.1rem 0.3rem; font-size: 0.88rem; font-weight: 600; min-height: 1.3em; overflow-wrap: anywhere; }
  .gh { margin: 0.6rem 0.1rem 0; font-size: 0.88rem; font-weight: 700; }
  svg { display: block; width: 100%; max-width: 360px; height: auto; margin: 0.15rem auto; background: var(--bg-sunken); border-radius: var(--radius-sm); }
  .grid { stroke: var(--border); stroke-dasharray: 3 3; }
  .tk { font-size: 10.5px; fill: var(--text-muted); }
  .sel { fill: var(--accent-soft); }
  .neg { fill: var(--c-neutral); opacity: 0.55; }
  .pos { fill: var(--c-value); }
  .thr { stroke: var(--text); stroke-width: 2; }
  .knob { fill: var(--text); stroke: var(--bg); stroke-width: 1.5; }
  .key { font-size: 0.78rem; color: var(--text-muted); margin: 0.2rem 0.1rem 0.4rem; }
  .sw { display: inline-block; width: 0.8rem; height: 0.8rem; vertical-align: -1px; border-radius: 2px; margin-right: 0.15rem; }
  .posw { background: var(--c-value); }
  .negw { background: var(--c-neutral); opacity: 0.55; margin-left: 0.4rem; }
  .tbl { width: 100%; border-collapse: collapse; font-size: 0.85rem; font-variant-numeric: tabular-nums; margin: 0.3rem 0; }
  .tbl th, .tbl td { padding: 0.25rem 0.3rem; border-bottom: 1px solid var(--border); text-align: right; }
  .tbl thead th { color: var(--text-muted); font-weight: 700; }
  .tbl tbody th { text-align: left; font-weight: 700; }
  .tbl th:first-child { width: 38%; }
  .crit { display: block; font-size: 0.72rem; font-weight: 400; color: var(--text-muted); }
  .mid { text-align: center; font-size: 0.78rem; color: var(--text-muted); }
  .gap { font-weight: 700; white-space: nowrap; }
  .gap.ok { color: var(--accent); }
  .small th, .small td { font-size: 0.8rem; }
  .hint { font-size: 0.78rem; color: var(--text-muted); margin: 0.2rem 0.1rem; }
  .verdict { margin: 0.2rem 0.1rem 0.4rem; font-size: 0.88rem; font-weight: 600; }
  .cost { margin: 0.3rem 0.1rem; font-size: 0.85rem; }
  :global(html[data-lite='true']) .fl * { transition: none; animation: none; }
</style>
