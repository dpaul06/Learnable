<script lang="ts">
  // P6.13: forecasts recorded from the notebook (seed 0), drawn against the hours they try to predict. Nothing is trained or
  // computed by a network here: the model outputs are stored numbers; the baselines and the RMSE of the hours shown are
  // computed in the browser.
  //  "step": the test hours as predicted one hour ahead by each model (from the data before that hour).
  //  "day":  from one origin, the next 24 hours: seasonal naive, naive, recursive and direct TCN.
  import { onMount } from 'svelte';
  import Slider from '../kit/Slider.svelte';
  import data from './tcnForecast.json';

  type Key = 'naive' | 'seas' | 'tcn' | 'flat' | 'gru' | 'rec' | 'dir';
  const NAMES: Record<Key, string> = {
    naive: 'Naive (last value)', seas: 'Seasonal naive (24 h ago)', tcn: 'TCN, dilated', flat: 'TCN, no dilation', gru: 'GRU',
    rec: 'TCN, recursive', dir: 'TCN, direct',
  };
  const DASH: Record<Key, string> = { naive: '6 3', seas: '1 3', tcn: '', flat: '2 2', gru: '8 3 2 3', rec: '', dir: '6 2' };
  const COLOR: Record<Key, string> = {
    naive: 'var(--c-axis)', seas: 'var(--text-muted)', tcn: 'var(--c-value)', flat: 'var(--c-value)', gru: 'var(--c-second)',
    rec: 'var(--c-value)', dir: 'var(--c-second)',
  };
  const STEP_KEYS: Key[] = ['naive', 'seas', 'tcn', 'flat', 'gru'];
  const DAY_KEYS: Key[] = ['naive', 'seas', 'rec', 'dir'];

  const X: number[] = data.x;
  const WIN = 96;

  let mode = $state<'step' | 'day'>('step');
  let start = $state(48);
  let origin = $state(0);
  let on = $state<Record<Key, boolean>>({ naive: true, seas: false, tcn: true, flat: false, gru: false, rec: true, dir: false });
  let lite = $state(false);

  const keys = $derived(mode === 'step' ? STEP_KEYS : DAY_KEYS);

  // series to draw: arrays of {i, v} with i the hour on the shown axis
  const W = 340;
  const H = 190;
  const L = 30;
  const R = 8;
  const TOP = 10;
  const BOT = 26;

  const view = $derived.by(() => {
    if (mode === 'step') {
      const hours = Array.from({ length: WIN }, (_, j) => start + j);
      const truth = hours.map((h) => X[h]);
      const pred: Partial<Record<Key, number[]>> = {
        naive: hours.map((h) => X[h - 1]),
        seas: hours.map((h) => X[h - 24]),
        tcn: hours.map((h) => (data.pred.tcn as number[])[h]),
        flat: hours.map((h) => (data.pred.tcn_flat as number[])[h]),
        gru: hours.map((h) => (data.pred.gru as number[])[h]),
      };
      return { n: WIN, off: 0, truth, pred, hist: [] as number[], label: `Test hours ${start} to ${start + WIN - 1}` };
    }
    const o = data.origins[origin];
    const hist: number[] = o.hist;
    const pred: Partial<Record<Key, number[]>> = {
      naive: Array(24).fill(hist[hist.length - 1]),
      seas: hist.slice(hist.length - 24),
      rec: o.rec,
      dir: o.dir,
    };
    return { n: 24, off: hist.length, truth: o.truth as number[], pred, hist, label: `Origin: test hour ${o.h}` };
  });

  const total = $derived(view.hist.length + view.n);
  const xs = (i: number) => L + (i / (total - 1)) * (W - L - R);
  const lo = -2.5;
  const hi = 6;
  const ys = (v: number) => TOP + (1 - (v - lo) / (hi - lo)) * (H - TOP - BOT);
  const path = (vals: number[], off: number) => vals.map((v, j) => `${j ? 'L' : 'M'}${xs(off + j).toFixed(1)} ${ys(v).toFixed(1)}`).join('');
  const histPath = $derived(view.hist.length ? path(view.hist, 0) : '');
  const truthPath = $derived(path(view.truth, view.off));
  const rmse = (p: number[], t: number[]) => Math.sqrt(p.reduce((a, v, i) => a + (v - t[i]) ** 2, 0) / p.length);
  const scores = $derived(keys.map((k) => ({ k, v: rmse(view.pred[k] as number[], view.truth) })));
  const best = $derived(Math.min(...scores.map((s) => s.v)));
  const ticks = [-2, 0, 2, 4, 6];

  function toggle(k: Key) { on[k] = !on[k]; }
  function setMode(m: 'step' | 'day') { mode = m; }

  onMount(() => {
    const sync = () => { lite = document.documentElement.dataset.lite === 'true'; };
    sync();
    window.addEventListener('lml-lite-change', sync);
    return () => window.removeEventListener('lml-lite-change', sync);
  });
</script>

<div class="widget tf" data-testid="tf-root" data-mode={mode} data-start={start} data-origin={origin} data-shown={keys.filter((k) => on[k]).join(',')} data-scores={JSON.stringify(Object.fromEntries(scores.map((s) => [s.k, +s.v.toFixed(3)])))}>
  <div class="widget-row" role="group" aria-label="What to show">
    <button type="button" class="btn btn-small" class:active={mode === 'step'} aria-pressed={mode === 'step'} data-testid="tf-mode-step" onclick={() => setMode('step')}>One hour ahead</button>
    <button type="button" class="btn btn-small" class:active={mode === 'day'} aria-pressed={mode === 'day'} data-testid="tf-mode-day" onclick={() => setMode('day')}>Next 24 hours</button>
  </div>
  {#if mode === 'step'}
    <Slider label="First test hour shown" bind:value={start} min={24} max={X.length - WIN} step={12} digits={0} format={(v) => String(Math.round(v))} />
  {:else}
    <div class="widget-row" role="group" aria-label="Forecast origin">
      {#each data.origins as o, i (i)}
        <button type="button" class="btn btn-small" class:active={origin === i} aria-pressed={origin === i} data-testid={`tf-origin-${i}`} onclick={() => { origin = i; }}>Origin {i + 1}</button>
      {/each}
    </div>
  {/if}

  <svg class="plot" viewBox={`0 0 ${W} ${H}`} role="img" data-testid="tf-svg"
    aria-label={`${view.label}. The true series and the forecasts of ${keys.filter((k) => on[k]).map((k) => NAMES[k]).join(', ') || 'no model'}. Root mean square errors on the hours shown: ${scores.map((s) => `${NAMES[s.k]} ${s.v.toFixed(2)}`).join(', ')}.`}>
    {#each ticks as tk (tk)}
      <line class="grid" x1={L} x2={W - R} y1={ys(tk)} y2={ys(tk)} />
      <text class="lab" x={L - 4} y={ys(tk) + 3} text-anchor="end">{tk}</text>
    {/each}
    {#if mode === 'day'}
      <line class="origin" x1={xs(view.off - 0.5)} x2={xs(view.off - 0.5)} y1={TOP} y2={H - BOT} />
      <text class="lab" x={xs(view.off - 0.5) - 3} y={TOP + 8} text-anchor="end">known</text>
      <text class="lab" x={xs(view.off - 0.5) + 3} y={TOP + 8}>forecast</text>
      <path class="hist" d={histPath} />
    {/if}
    <path class="truth" d={truthPath} />
    {#each keys as k (k)}
      {#if on[k]}
        <path class="pred" d={path(view.pred[k] as number[], view.off)} stroke={COLOR[k]} stroke-dasharray={DASH[k]} />
      {/if}
    {/each}
    <text class="lab" x={L} y={H - 12} text-anchor="start">{mode === 'step' ? `hour ${start}` : '48 h before the origin'}</text>
    <text class="lab" x={W - R} y={H - 12} text-anchor="end">{mode === 'step' ? `hour ${start + WIN - 1}` : '24 h after'}</text>
  </svg>

  <div class="legend" role="group" aria-label="Choose which forecasts to draw">
    <span class="sw"><svg width="28" height="10" aria-hidden="true"><path d="M1 5H27" class="truth" /></svg>True value</span>
    {#each keys as k (k)}
      <button type="button" class="btn btn-small chip" class:active={on[k]} aria-pressed={on[k]} data-testid={`tf-${k}`} onclick={() => toggle(k)}>
        <svg width="28" height="10" aria-hidden="true"><path d="M1 5H27" fill="none" stroke={COLOR[k]} stroke-width="2.2" stroke-dasharray={DASH[k]} /></svg>{NAMES[k]}
      </button>
    {/each}
  </div>

  <ul class="readouts">
    {#each scores as s (s.k)}
      <li class:best={s.v === best}><span>RMSE, {NAMES[s.k]}</span><b data-testid={`tf-rmse-${s.k}`}>{s.v.toFixed(3)}</b></li>
    {/each}
  </ul>
  <p class="widget-hint">{view.label}. {mode === 'step' ? 'Each hour is predicted from the hours before it.' : 'Each line forecasts the next 24 hours from the known hours only.'} The RMSE is computed here for the {mode === 'step' ? `${WIN} hours shown` : '24 hours shown'}; the model outputs are recorded from the notebook (seed 0).</p>
</div>

<style>
  .tf .widget-row .active, .tf .chip.active { border-color: var(--accent); background: var(--accent-soft); }
  .tf button:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .plot { display: block; width: 100%; max-width: 26rem; height: auto; margin: 0.5rem auto 0; }
  .grid { stroke: var(--c-grid); stroke-width: 1; }
  .lab { font-size: 9px; fill: var(--text-muted); font-family: var(--font-mono); }
  .truth { fill: none; stroke: var(--text); stroke-width: 2; }
  .hist { fill: none; stroke: var(--text); stroke-width: 2; stroke-opacity: 0.55; }
  .pred { fill: none; stroke-width: 2; }
  .origin { stroke: var(--border-strong); stroke-dasharray: 3 3; }
  .legend { display: flex; flex-wrap: wrap; gap: 0.35rem 0.5rem; align-items: center; margin: 0.4rem 0; font-size: 0.82rem; }
  .sw { display: inline-flex; align-items: center; gap: 0.3rem; }
  .chip { display: inline-flex; align-items: center; gap: 0.3rem; }
  .readouts { list-style: none; margin: 0.4rem 0 0; padding: 0; display: grid; gap: 0.2rem; font-size: 0.9rem; }
  .readouts li { display: flex; justify-content: space-between; gap: 0.75rem; border-bottom: 1px solid var(--c-grid); padding: 0.15rem 0.25rem; }
  .readouts li.best b { color: var(--c-good); }
  .readouts b { font-variant-numeric: tabular-nums; white-space: nowrap; }
</style>
