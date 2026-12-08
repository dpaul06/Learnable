<script lang="ts">
  // P9.7 second widget: one-step actor-critic against REINFORCE with a learned baseline on the shared gridworld (P9.1), 20 seeds each.
  // The learners are in acFns.ts (checked against tests/data/P9.7-reference.py). Each seed is run in its own small time slice, so a
  // slice stays far below 300 ms even with a throttled CPU; the curves fill in seed by seed. Curves: mean over seeds of the moving
  // average (window 20) of the discounted return per episode; bands: mean +- one standard error over seeds.
  import { onMount } from 'svelte';
  import Slider from '../kit/Slider.svelte';
  import { fmt } from '../kit/math';
  import { runAc, movingAverage, vStarStart, AC_DEFAULTS, AC_EPISODES, type AcAlgo, type AcParams } from './acFns';

  const SEEDS = 20;
  const WIN = 20;
  let alphaTheta = $state(AC_DEFAULTS.alphaTheta);
  let alphaW = $state(AC_DEFAULTS.alphaW);
  let slipOn = $state(true);
  let done = $state(0);
  let running = $state(false);
  let runs = $state<Record<AcAlgo, number[][]>>({ reinforce: [], ac: [] });
  let token = 0;
  let timer = 0;

  const params = (): AcParams => ({ ...AC_DEFAULTS, alphaTheta, alphaW, slip: slipOn ? 0.2 : 0 });
  const vStar = $derived(vStarStart(slipOn ? 0.2 : 0, AC_DEFAULTS.gamma));

  function start() {
    const my = ++token;
    clearTimeout(timer);
    runs = { reinforce: [], ac: [] };
    done = 0;
    running = true;
    const p = params();
    const next = () => {
      if (my !== token) return;
      const seed = done + 1;
      runs = {
        reinforce: [...runs.reinforce, runAc('reinforce', seed, p)],
        ac: [...runs.ac, runAc('ac', seed, p)],
      };
      done++;
      if (done < SEEDS) timer = window.setTimeout(next, 0);
      else running = false;
    };
    timer = window.setTimeout(next, 0);
  }
  onMount(() => { start(); return () => { token++; clearTimeout(timer); }; });

  type Summary = { mean: number[]; se: number[]; first: [number, number]; last: [number, number] };
  function summarise(rs: number[][]): Summary | null {
    const n = rs.length;
    if (n === 0) return null;
    const sm = rs.map((x) => movingAverage(x, WIN));
    const mean = Array.from({ length: AC_EPISODES }, (_, i) => sm.reduce((a, x) => a + x[i], 0) / n);
    const se = Array.from({ length: AC_EPISODES }, (_, i) => (n > 1 ? Math.sqrt(sm.reduce((a, x) => a + (x[i] - mean[i]) ** 2, 0) / (n - 1) / n) : 0));
    const avg = (x: number[], a: number, b: number) => x.slice(a, b).reduce((u, w) => u + w, 0) / (b - a);
    const ms = (a: number, b: number): [number, number] => {
      const per = rs.map((x) => avg(x, a, b));
      const m = per.reduce((u, w) => u + w, 0) / n;
      return [m, n > 1 ? Math.sqrt(per.reduce((u, w) => u + (w - m) ** 2, 0) / (n - 1) / n) : 0];
    };
    return { mean, se, first: ms(0, 100), last: ms(AC_EPISODES - 50, AC_EPISODES) };
  }
  const sumR = $derived(summarise(runs.reinforce));
  const sumA = $derived(summarise(runs.ac));

  const W = 340, H = 190, L = 38, Rr = 10, T = 10, B = 36;
  const Y0 = -0.2, Y1 = 0.8;
  const px = (i: number) => L + (i / (AC_EPISODES - 1)) * (W - L - Rr);
  const py = (y: number) => H - B - ((Math.min(Y1, Math.max(Y0, y)) - Y0) / (Y1 - Y0)) * (H - T - B);
  const line = (m: number[]) => m.map((y, i) => `${px(i).toFixed(1)},${py(y).toFixed(1)}`).join(' ');
  const band = (s: Summary) =>
    s.mean.map((y, i) => `${px(i).toFixed(1)},${py(y + s.se[i]).toFixed(1)}`).join(' ') + ' ' +
    s.mean.map((y, i) => `${px(s.mean.length - 1 - i).toFixed(1)},${py(s.mean[s.mean.length - 1 - i] - s.se[s.mean.length - 1 - i]).toFixed(1)}`).join(' ');
  const pm = (x: [number, number]) => `${fmt(x[0], 3)} ± ${fmt(x[1], 3)}`;
</script>

<div class="widget acc" data-testid="ac-root" data-done={done} data-running={running} data-alpha-theta={alphaTheta} data-alpha-w={alphaW} data-slip={slipOn}
  data-last-r={sumR ? sumR.last[0].toFixed(6) : ''} data-last-a={sumA ? sumA.last[0].toFixed(6) : ''}
  data-first-r={sumR ? sumR.first[0].toFixed(6) : ''} data-first-a={sumA ? sumA.first[0].toFixed(6) : ''}>
  <div class="widget-row" role="group" aria-label="World">
    <button type="button" class="btn btn-small" class:active={slipOn} aria-pressed={slipOn} data-testid="ac-slip" onclick={() => { slipOn = !slipOn; start(); }}>Slip: {slipOn ? 'on (20%)' : 'off'}</button>
    <button type="button" class="btn btn-small btn-primary" data-testid="ac-run" onclick={start}>Run again</button>
  </div>
  <div class="sliders">
    <Slider label="Actor step size α_θ" bind:value={alphaTheta} min={0.1} max={1} step={0.05} digits={2} oninput={start} />
    <Slider label="Critic step size α_w" bind:value={alphaW} min={0.05} max={1} step={0.05} digits={2} oninput={start} />
  </div>
  <p class="status" aria-live="polite" data-testid="ac-status">{running ? `Running: seed ${done} of ${SEEDS}…` : `Done: ${SEEDS} seeds each, ${AC_EPISODES} episodes.`}</p>

  <svg viewBox={`0 0 ${W} ${H}`} role="img" data-testid="ac-chart"
    aria-label={`Learning curves, mean over ${done} seeds. Actor-critic ends at ${sumA ? fmt(sumA.last[0], 2) : 'not yet known'}, REINFORCE with a baseline at ${sumR ? fmt(sumR.last[0], 2) : 'not yet known'}. The dashed line is v-star of the start, ${fmt(vStar, 3)}.`}>
    {#each [0, 0.2, 0.4, 0.6, 0.8] as y (y)}
      <line x1={L} x2={W - Rr} y1={py(y)} y2={py(y)} class="grid" />
      <text x={L - 4} y={py(y) + 3} text-anchor="end" class="tick">{fmt(y, 1)}</text>
    {/each}
    <line x1={L} x2={L} y1={T} y2={H - B} class="axis" />
    <line x1={L} x2={W - Rr} y1={py(vStar)} y2={py(vStar)} class="vstar" data-testid="ac-vstar" />
    {#if sumR}<polygon points={band(sumR)} class="bandr" /><polyline points={line(sumR.mean)} class="liner" data-testid="ac-line-r" />{/if}
    {#if sumA}<polygon points={band(sumA)} class="banda" /><polyline points={line(sumA.mean)} class="linea" data-testid="ac-line-a" />{/if}
    {#each [0, 100, 200, 300] as x (x)}<text x={px(Math.min(x, AC_EPISODES - 1))} y={H - 21} text-anchor={x === 300 ? 'end' : 'middle'} class="tick">{x}</text>{/each}
    <text x={L + (W - L - Rr) / 2} y={H - 6} text-anchor="middle" class="tick">episodes</text>
  </svg>
  <p class="cap">
    <span class="key a"></span> one-step actor-critic &nbsp; <span class="key r"></span> REINFORCE with baseline &nbsp; <span class="key v"></span> <i>v</i><sub>*</sub>(start) = {fmt(vStar, 3)}. Lines: mean over seeds; bands: ± 1 standard error.
  </p>
  <table class="stats" data-testid="ac-stats">
    <thead><tr><th></th><th>actor-critic</th><th>REINFORCE</th></tr></thead>
    <tbody>
      <tr><th scope="row">ep. 1–100</th><td data-testid="ac-first-a">{sumA ? pm(sumA.first) : '–'}</td><td data-testid="ac-first-r">{sumR ? pm(sumR.first) : '–'}</td></tr>
      <tr><th scope="row">ep. 251–300</th><td data-testid="ac-last-a">{sumA ? pm(sumA.last) : '–'}</td><td data-testid="ac-last-r">{sumR ? pm(sumR.last) : '–'}</td></tr>
    </tbody>
  </table>
  <p class="widget-hint">Average discounted return per episode, mean ± standard error over seeds.</p>
</div>

<style>
  .widget-row .active { border-color: var(--accent); background: var(--accent-soft); }
  .sliders { display: grid; gap: 0.3rem; margin: 0.5rem 0 0.2rem; }
  .status { font-size: 0.85rem; margin: 0.3rem 0; }
  svg { width: 100%; max-width: 30rem; height: auto; display: block; }
  .grid { stroke: var(--c-grid); stroke-width: 1; }
  .axis { stroke: var(--c-axis); stroke-width: 1; }
  .tick { fill: var(--text-muted); font-size: 10px; }
  .linea { fill: none; stroke: var(--c-value); stroke-width: 2.5; stroke-linejoin: round; }
  .liner { fill: none; stroke: var(--c-second); stroke-width: 2.5; stroke-linejoin: round; stroke-dasharray: 7 3; }
  .banda { fill: var(--c-value); opacity: 0.22; }
  .bandr { fill: var(--c-second); opacity: 0.22; }
  .vstar { stroke: var(--c-good); stroke-width: 2; stroke-dasharray: 2 4; }
  .cap { font-size: 0.82rem; margin: 0.2rem 0; }
  .key { display: inline-block; width: 1.4rem; height: 0; border-top: 3px solid; vertical-align: middle; }
  .key.a { border-color: var(--c-value); }
  .key.r { border-color: var(--c-second); border-top-style: dashed; }
  .key.v { border-color: var(--c-good); border-top-style: dotted; }
  .stats { display: table; table-layout: fixed; width: 100%; border-collapse: collapse; font-size: 0.8rem; margin: 0.4rem 0; font-variant-numeric: tabular-nums; }
  .stats th, .stats td { padding: 0.15rem 0.3rem; border-bottom: 1px solid var(--c-grid); }
  .stats thead th { font-size: 0.78rem; text-align: right; }
  .stats tbody th { text-align: left; font-weight: 400; width: 26%; }
  .stats td { text-align: right; font-weight: 700; }
</style>
