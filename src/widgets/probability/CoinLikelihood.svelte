<script lang="ts">
  // P1.D10: the likelihood of a coin's bias theta after k heads in N flips: Lik(theta) = theta^k (1 - theta)^(N - k).
  // The curve is drawn relative to its peak (the peak itself can be 1e-30). The area under it over [0, 1] is not 1.
  import Plot, { type Scales } from '../kit/Plot.svelte';
  import Slider from '../kit/Slider.svelte';
  import { fmt, clamp } from '../kit/math';
  import { coinLn, coinAreaLn, sciFromLn } from './likelihoodMath';

  const PRESETS = [
    { key: 'hht', name: 'H, H, T', k: 2, N: 3 },
    { key: 'hhh', name: '3 heads in 3', k: 3, N: 3 },
    { key: 'ten', name: '6 in 10', k: 6, N: 10 },
    { key: 'hundred', name: '60 in 100', k: 60, N: 100 },
  ];
  let { initial = 'hht' }: { initial?: string } = $props();
  const first = PRESETS.find((p) => p.key === initial) ?? PRESETS[0];

  let N = $state(first.N);
  let k = $state(first.k);
  let th = $state(0.5);
  let view = $state<'lik' | 'log'>('lik');

  const thHat = $derived(k / N);
  const peakLn = $derived(coinLn(k, N, thHat));
  const LnNow = $derived(coinLn(k, N, th));
  const rel = $derived(Math.exp(LnNow - peakLn));
  const areaLn = $derived(coinAreaLn(k, N));
  const sd = $derived(Math.sqrt((thHat * (1 - thHat)) / N));
  const edge = $derived(k === 0 || k === N);

  const NG = 400;
  const grid = Array.from({ length: NG + 1 }, (_, i) => i / NG);
  const lnGrid = $derived(grid.map((t) => coinLn(k, N, t)));
  const relGrid = $derived(lnGrid.map((v) => Math.exp(v - peakLn)));
  const yLog = $derived<[number, number]>([peakLn - 8, peakLn + 1]);

  function setN(v: number) {
    N = Math.round(v);
    if (k > N) k = N;
  }
  const setK = (v: number) => (k = clamp(Math.round(v), 0, N));
  const setTh = (v: number) => (th = Number(clamp(v, 0, 1).toFixed(3)));
  function preset(p: (typeof PRESETS)[number]) {
    N = p.N;
    k = p.k;
  }
  let dragging = false;
  function down(e: PointerEvent, s: Scales) {
    dragging = true;
    (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
    setTh(s.toData(e).x);
    e.preventDefault();
  }
  const move = (e: PointerEvent, s: Scales) => { if (dragging) setTh(s.toData(e).x); };
  function up(e: PointerEvent) {
    dragging = false;
    (e.currentTarget as Element).releasePointerCapture?.(e.pointerId);
  }
  function keys(e: KeyboardEvent) {
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') setTh(th + 0.01);
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') setTh(th - 0.01);
    else if (e.key === 'PageUp') setTh(th + 0.1);
    else if (e.key === 'PageDown') setTh(th - 0.1);
    else if (e.key === 'Home') setTh(0);
    else if (e.key === 'End') setTh(1);
    else return;
    e.preventDefault();
  }

  const status = $derived.by(() => {
    const data = `${k} head${k === 1 ? '' : 's'} in ${N} flip${N === 1 ? '' : 's'}`;
    const peakTxt = edge
      ? `All ${N} flips are ${k === N ? 'heads' : 'tails'}, so the likelihood keeps rising toward θ = ${k === N ? 1 : 0}: the maximum-likelihood estimate is ${k === N ? 1 : 0}, which says the other outcome is impossible. One later flip of the other kind would then have likelihood 0 (the problem P1.D11 fixes).`
      : `The peak is at θ̂ = k/N = ${k}/${N} = ${fmt(thHat, 3)}, and the bump is narrower with more data: its width (roughly one standard deviation) is about √(θ̂(1−θ̂)/N) = ${fmt(sd, 3)}.`;
    let here: string;
    if (!edge && (th === 0 || th === 1)) here = `At θ = ${th} the likelihood is exactly 0: that coin could not have produced both heads and tails.`;
    else if (Math.abs(th - thHat) < 0.0051) here = `θ = ${fmt(th, 2)} is at the peak.`;
    else here = `At θ = ${fmt(th, 2)} the likelihood is ${fmt(rel, 3)} of its peak.`;
    return `${data}. ${peakTxt} ${here} The area under the likelihood over θ from 0 to 1 is ${sciFromLn(areaLn, 3)}, not 1.`;
  });
</script>

<div class="widget coin" data-k={k} data-n={N} data-th={String(th)} data-view={view}>
  <p class="widget-title">Likelihood of a coin’s bias</p>

  <div class="widget-row presets" role="group" aria-label="Data">
    {#each PRESETS as p (p.key)}
      <button type="button" class="btn btn-small" class:active={k === p.k && N === p.N} aria-pressed={k === p.k && N === p.N} data-testid={`cl-p-${p.key}`} onclick={() => preset(p)}>{p.name}</button>
    {/each}
  </div>
  <div class="widget-row tabs" role="group" aria-label="What to plot">
    <button type="button" class="btn btn-small" class:active={view === 'lik'} aria-pressed={view === 'lik'} data-testid="cl-v-lik" onclick={() => (view = 'lik')}>Likelihood</button>
    <button type="button" class="btn btn-small" class:active={view === 'log'} aria-pressed={view === 'log'} data-testid="cl-v-log" onclick={() => (view = 'log')}>Log-likelihood</button>
  </div>

  <Plot x={[0, 1]} y={view === 'lik' ? [0, 1.12] : yLog} aspect={0.5} minHeight={170} maxHeight={250} grid={false}
    pad={{ top: 10, right: 14, bottom: 24, left: 44 }} xLabel="θ"
    label={`The ${view === 'lik' ? 'likelihood, as a fraction of its peak,' : 'log-likelihood'} of the coin bias θ after ${k} heads in ${N} flips. The peak is at ${fmt(thHat, 3)}.`}>
    {#snippet children(s)}
      {#if view === 'lik'}
        <polygon class="area" points={`${s.sx(0)},${s.sy(0)} ${grid.map((t, i) => `${s.sx(t)},${s.sy(relGrid[i])}`).join(' ')} ${s.sx(1)},${s.sy(0)}`} />
        <polyline class="curve" points={grid.map((t, i) => `${s.sx(t)},${s.sy(relGrid[i])}`).join(' ')} />
      {:else}
        <polyline class="curve" points={grid.map((t, i) => `${s.sx(t)},${s.sy(Math.max(lnGrid[i], yLog[0] - 50))}`).join(' ')} />
      {/if}
      <line class="hat" x1={s.sx(thHat)} x2={s.sx(thHat)} y1={s.box.top} y2={s.box.bottom} />
      <line class="cur-line" x1={s.sx(th)} x2={s.sx(th)} y1={s.sy(view === 'lik' ? rel : Math.max(LnNow, yLog[0]))} y2={s.box.bottom} />
      <rect class="grab" data-testid="cl-grab" x={s.box.left} y={s.box.top} width={s.box.right - s.box.left} height={s.box.bottom - s.box.top}
        onpointerdown={(e) => down(e, s)} onpointermove={(e) => move(e, s)} onpointerup={up} onpointercancel={up} />
      <g class="handle" role="slider" tabindex="0" data-testid="cl-handle" aria-label="Coin bias θ" aria-valuemin="0" aria-valuemax="1" aria-valuenow={th}
        aria-valuetext={`θ = ${fmt(th, 2)}`} onkeydown={keys}>
        <circle class="ring" cx={s.sx(th)} cy={s.sy(view === 'lik' ? rel : Math.max(LnNow, yLog[0]))} r="14" />
        <circle class="face" cx={s.sx(th)} cy={s.sy(view === 'lik' ? rel : Math.max(LnNow, yLog[0]))} r="8" />
      </g>
    {/snippet}
  </Plot>
  <p class="legend">
    {#if view === 'lik'}<span>Vertical axis: Lik(θ) divided by its largest value, so the peak is always 1. The shaded area is what a density would need to make 1.</span>
    {:else}<span>Vertical axis: ln Lik(θ). The log keeps the numbers readable when the likelihood itself is 1e−30.</span>{/if}
    <span class="lg"><span class="sw sw-hat"></span>peak θ̂ = k/N</span>
  </p>

  <div class="widget-controls two">
    <Slider label="Flips N" value={N} min={1} max={100} step={1} digits={0} oninput={setN} />
    <Slider label="Heads k" value={k} min={0} max={N} step={1} digits={0} oninput={setK} />
    <Slider label="Bias θ (the point being tried)" value={th} min={0} max={1} step={0.01} digits={2} oninput={setTh} />
  </div>

  <div class="readouts two" data-testid="cl-readouts">
    <div>data: <b data-testid="cl-data">{k} of {N}</b></div>
    <div>θ-hat = k/N = <b data-testid="cl-hat">{fmt(thHat, 3)}</b></div>
    <div>Lik at the peak = <b data-testid="cl-peak">{sciFromLn(peakLn, 3)}</b></div>
    <div>Lik(θ) at the point = <b data-testid="cl-now">{sciFromLn(LnNow, 3)}</b></div>
    <div>ln Lik at the peak = <b data-testid="cl-lnpeak">{fmt(peakLn, 3)}</b></div>
    <div>ln Lik(θ) = <b data-testid="cl-lnnow">{fmt(LnNow, 3)}</b></div>
    <div class="full">area under Lik over θ ∈ [0, 1] = k!(N−k)!/(N+1)! = <b data-testid="cl-area">{sciFromLn(areaLn, 4)}</b> (a density would have 1)</div>
  </div>
  <p class={`status ${edge ? 'warn' : ''}`} data-testid="cl-status" aria-live="polite">{status}</p>
  <p class="widget-hint">Drag on the plot, or focus the dot and use the arrow keys (Page Up and Page Down move 0.1; Home and End jump to 0 and 1).</p>
</div>

<style>
  .presets .active, .tabs .active { border-color: var(--accent); background: var(--accent-soft); }
  .presets { margin-top: 0; }
  .area { fill: var(--c-value); fill-opacity: 0.18; stroke: none; }
  .curve { fill: none; stroke: var(--text); stroke-width: 2.5; stroke-linejoin: round; }
  .hat { stroke: var(--c-second); stroke-width: 1.5; stroke-dasharray: 5 4; }
  .cur-line { stroke: var(--c-value); stroke-width: 1.25; stroke-dasharray: 3 4; }
  .grab { fill: transparent; cursor: ew-resize; }
  .handle { pointer-events: none; outline: none; }
  .handle .face { fill: var(--c-value); stroke: var(--bg-elev); stroke-width: 2.5; }
  .handle .ring { fill: none; stroke: transparent; stroke-width: 3; }
  .handle:focus-visible .ring { stroke: var(--text); }
  .legend { margin: 0.2rem 0.25rem 0.4rem; font-size: 0.82rem; color: var(--text-muted); display: flex; flex-wrap: wrap; gap: 0.15rem 0.9rem; align-items: center; }
  .lg { display: inline-block; }
  .sw { display: inline-block; vertical-align: middle; margin-right: 0.3rem; }
  .sw-hat { width: 14px; height: 0; border-top: 2px dashed var(--c-second); }
  .readouts div { overflow-wrap: anywhere; }
  .readouts b { color: var(--c-value); }
</style>
