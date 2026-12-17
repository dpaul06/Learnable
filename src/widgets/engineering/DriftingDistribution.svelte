<script lang="ts">
  // P12.5 signature visual: one feature's live window drifting away from its training (reference) distribution, week by week.
  // Numbers come from driftData.json (scripts/p12-5-drift.py, seed 1251); nothing is computed from random numbers in the browser.
  import { onMount } from 'svelte';
  import D from './driftData.json';
  import Slider from '../kit/Slider.svelte';
  import { alertWeeks, firstAlert, fmtP, fmtPsi, type Row } from './drift';

  const PATTERNS = [['none', 'No drift'], ['incremental', 'Incremental'], ['sudden', 'Sudden'], ['seasonal', 'Seasonal'], ['tiny', 'Tiny shift']] as const;
  const SIZES = D.sizes as number[];
  const WEEKS = D.weeks.length;
  let pattern = $state<string>('incremental');
  let size = $state(1000);
  let week = $state(1);
  let thr = $state(0.1);
  let twice = $state(false);
  let playing = $state(false);
  let lite = $state(false);
  let timer = 0;

  const rows = $derived((D.patterns as Record<string, Record<string, Row[]>>)[pattern][String(size)]);
  const cur = $derived(rows[week - 1]);
  const alerts = $derived(alertWeeks(rows, thr, twice));
  const first = $derived(firstAlert(alerts));
  const pAlerts = $derived(rows.filter((r) => r.p < 0.05).length);
  const psiAlerts = $derived(alerts.filter(Boolean).length);

  function step() { if (week >= WEEKS) { playing = false; } else week += 1; }
  $effect(() => {
    if (!playing) { clearInterval(timer); return; }
    timer = window.setInterval(step, 800);
    return () => clearInterval(timer);
  });
  onMount(() => {
    const sync = () => {
      lite = document.documentElement.dataset.lite === 'true' || matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (lite) playing = false;
    };
    sync();
    window.addEventListener('lml-lite-change', sync);
    return () => { window.removeEventListener('lml-lite-change', sync); clearInterval(timer); };
  });

  // histogram: 20 bins from 10 to 90
  const W = 326, H = 150, L = 8, R = 8, T0 = 8, B = 24;
  const NB = D.ref_hist.length;
  const bw = (W - L - R) / NB;
  const ymax = 0.18;
  const yy = (v: number) => H - B - (Math.min(v, ymax) / ymax) * (H - B - T0);
  // PSI timeline
  const CH = 126, CT = 8, CB = 36, CL = 34;
  const psiMax = $derived(Math.max(0.4, ...rows.map((r) => r.psi)) * 1.05);
  const cx = (w: number) => CL + ((w - 1) / (WEEKS - 1)) * (W - CL - R);
  const cy = (v: number) => CH - CB - (v / psiMax) * (CH - CB - CT);
  const line = $derived(rows.map((r) => `${cx(r.w).toFixed(1)},${cy(r.psi).toFixed(1)}`).join(' '));
  const ticks = $derived([0, 0.1, 0.2, 0.3, 0.4].filter((v) => v <= psiMax));
</script>

<div class="widget dd" data-testid="dd-root" data-pattern={pattern} data-size={size} data-week={week} data-thr={thr} data-twice={twice}
  data-psi={cur.psi} data-ks={cur.ks} data-p={cur.p} data-first={first ?? ''} data-playing={playing} data-lite={lite}>
  <div class="widget-row" role="group" aria-label="Kind of drift">
    {#each PATTERNS as [k, label] (k)}
      <button type="button" class="btn" class:active={pattern === k} aria-pressed={pattern === k} data-testid={`dd-pattern-${k}`}
        onclick={() => { pattern = k; playing = false; }}>{label}</button>
    {/each}
  </div>
  <div class="widget-row" role="group" aria-label="Rows in each weekly window">
    <span class="lbl">Rows a week</span>
    {#each SIZES as s (s)}
      <button type="button" class="btn" class:active={size === s} aria-pressed={size === s} data-testid={`dd-size-${s}`} onclick={() => (size = s)}>{s.toLocaleString('en-US')}</button>
    {/each}
  </div>
  <Slider label="Week" bind:value={week} min={1} max={WEEKS} step={1} digits={0} oninput={() => (playing = false)} />
  <div class="widget-row">
    <button type="button" class="btn" data-testid="dd-step" disabled={week >= WEEKS} onclick={() => { playing = false; step(); }}>Step</button>
    <button type="button" class="btn" data-testid="dd-play" disabled={lite} aria-pressed={playing}
      onclick={() => { if (week >= WEEKS) week = 1; playing = !playing; }}>{playing ? 'Pause' : 'Play'}</button>
    <button type="button" class="btn" data-testid="dd-reset" onclick={() => { playing = false; week = 1; }}>Reset</button>
  </div>
  {#if lite}<p class="note" data-testid="dd-lite">Play is off in Lite Mode and with reduced motion. Use Step or the slider.</p>{/if}

  <svg viewBox={`0 0 ${W} ${H}`} role="img" data-testid="dd-hist"
    aria-label={`Histogram of the feature in week ${week}: the live window has mean ${cur.mean.toFixed(1)} against ${D.ref_mean.toFixed(1)} in the training data.`}>
    {#each cur.hist as v, i (i)}
      <rect class="live" x={L + i * bw + 1} y={yy(v)} width={bw - 2} height={H - B - yy(v)} />
    {/each}
    <polyline class="ref" points={D.ref_hist.map((v, i) => `${(L + i * bw + 1).toFixed(1)},${yy(v).toFixed(1)} ${(L + (i + 1) * bw - 1).toFixed(1)},${yy(v).toFixed(1)}`).join(' ')} />
    <line class="axis" x1={L} x2={W - R} y1={H - B} y2={H - B} />
    {#each [10, 30, 50, 70, 90] as t (t)}<text class="tk" x={L + ((t - 10) / 80) * (W - L - R)} y={H - B + 13} text-anchor="middle">{t}</text>{/each}
    <text class="tk" x={W - R} y={T0 + 8} text-anchor="end">outline: training data</text>
    <text class="tkv" x={W - R} y={T0 + 20} text-anchor="end">blue bars: this week</text>
  </svg>

  <svg viewBox={`0 0 ${W} ${CH}`} role="img" data-testid="dd-timeline"
    aria-label={`PSI for each week. ${first ? `The first alert is in week ${first}.` : 'No alert fires at this threshold.'}`}>
    <rect class="frame" x={CL} y={CT} width={W - CL - R} height={CH - CB - CT} />
    {#each ticks as v (v)}<text class="tk" x={CL - 4} y={cy(v) + 3} text-anchor="end">{v.toFixed(1)}</text>{/each}
    <line class="thr" x1={CL} x2={W - R} y1={cy(thr)} y2={cy(thr)} />
    
    <polyline class="curve" points={line} />
    {#each rows as r (r.w)}
      {#if alerts[r.w - 1]}
        <polygon class="alert" points={`${cx(r.w) - 5},${cy(r.psi) - 3} ${cx(r.w) + 5},${cy(r.psi) - 3} ${cx(r.w)},${cy(r.psi) - 12}`} />
      {/if}
      <circle class="dot" class:now={r.w === week} cx={cx(r.w)} cy={cy(r.psi)} r={r.w === week ? 5 : 2.5} />
    {/each}
    {#each [1, 4, 8, 12] as w (w)}<text class="tk" x={cx(w)} y={CH - CB + 13} text-anchor="middle">{w}</text>{/each}
    <text class="tk" x={(CL + W - R) / 2} y={CH - 4} text-anchor="middle">dashed line: threshold {thr.toFixed(2)}; ▲ alert week</text>
    <text class="tk" x={CL + 4} y={CT + 11}>PSI by week</text>
  </svg>

  <div class="widget-row">
    <Slider label="Alert when PSI is at least" bind:value={thr} min={0.05} max={0.4} step={0.05} digits={2} />
    <button type="button" class="btn" class:active={twice} aria-pressed={twice} data-testid="dd-twice" onclick={() => (twice = !twice)}>Need two weeks in a row</button>
  </div>

  <dl class="read" data-testid="dd-read">
    <dt>Mean, live (training {D.ref_mean.toFixed(1)})</dt><dd data-testid="dd-mean">{cur.mean.toFixed(1)} ({cur.shift >= 0 ? '+' : '−'}{Math.abs(cur.shift).toFixed(2)} training SDs)</dd>
    <dt>PSI</dt><dd data-testid="dd-psi"><strong>{fmtPsi(cur.psi)}</strong>{alerts[week - 1] ? ' ▲ alert' : ''}</dd>
    <dt>KS statistic</dt><dd data-testid="dd-ks">{cur.ks.toFixed(3)}</dd>
    <dt>KS p-value</dt><dd data-testid="dd-p">{fmtP(cur.p)}{cur.p < 0.05 ? ' (below 0.05)' : ''}</dd>
    <dt>First PSI alert</dt><dd data-testid="dd-first">{first ? `week ${first}` : 'none in 12 weeks'}</dd>
    <dt>Alert weeks (of 12)</dt><dd data-testid="dd-counts">{psiAlerts} with PSI at least {thr.toFixed(2)}{twice ? ' twice running' : ''}; {pAlerts} with KS p below 0.05</dd>
  </dl>
</div>

<style>
  .btn.active { background: var(--accent); border-color: var(--accent); color: var(--bg); }
  .lbl { font-size: 0.9rem; font-weight: 600; }
  .note { font-size: 0.85rem; color: var(--text-muted); margin: 0.2rem 0; }
  svg { display: block; width: 100%; max-width: 360px; height: auto; margin: 0.3rem auto; background: var(--bg-sunken); border-radius: var(--radius-sm); }
  .live { fill: var(--c-value); opacity: 0.75; }
  .ref { fill: none; stroke: var(--text); stroke-width: 1.5; }
  .axis, .frame { stroke: var(--border-strong); fill: none; }
  .tk { font-size: 10.5px; fill: var(--text-muted); }
  .tkv { font-size: 10.5px; fill: var(--c-value); font-weight: 600; }
  .thr { stroke: var(--c-bad); stroke-width: 1.5; stroke-dasharray: 6 4; }
  .curve { fill: none; stroke: var(--c-value); stroke-width: 2; }
  .dot { fill: var(--c-value); }
  .dot.now { fill: var(--c-second); stroke: var(--bg); stroke-width: 1.5; }
  .alert { fill: var(--c-bad); }
  .read { display: grid; grid-template-columns: minmax(0, 0.9fr) minmax(0, 1.4fr); gap: 0.2rem 0.7rem; margin: 0.3rem 0 0; font-size: 0.9rem; }
  .read dt { font-weight: 700; color: var(--text-muted); }
  .read dd { margin: 0; font-variant-numeric: tabular-nums; }
  :global(html[data-lite='true']) .dd * { transition: none; animation: none; }
</style>
