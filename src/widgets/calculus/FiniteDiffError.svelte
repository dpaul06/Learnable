<script lang="ts">
  // P1.C1: finite-difference estimates of a derivative. Forward and central differences, their error against the true
  // derivative for h from 10^-1 down to 10^-16, with real double-precision arithmetic: the error falls, then round-off pushes it up.
  import Plot from '../kit/Plot.svelte';
  import Slider from '../kit/Slider.svelte';
  import { FD_FNS, fdAt, type FdFn } from './fns';
  import { g, sci, pow10 } from './numfmt';

  let { initial = 'cube' }: { initial?: string } = $props();

  let key = $state(FD_FNS.find((f) => f.key === initial)?.key ?? 'cube');
  let kExp = $state(2); // h = 10^-kExp
  const F = $derived(FD_FNS.find((f) => f.key === key)! as FdFn);
  const h = $derived(pow10(-kExp));

  const FLOOR = -17;
  const lg = (v: number) => (v > 0 ? Math.max(FLOOR, Math.log10(v)) : FLOOR);

  // one point every quarter decade
  const scan = $derived.by(() => {
    const out: { k: number; p: ReturnType<typeof fdAt> }[] = [];
    for (let q = 4; q <= 64; q++) out.push({ k: q / 4, p: fdAt(F, pow10(-q / 4)) });
    return out;
  });
  const best = $derived.by(() => {
    let bf = scan[0], bc = scan[0];
    for (const s of scan) {
      if (s.p.ef < bf.p.ef) bf = s;
      if (s.p.ec < bc.p.ec) bc = s;
    }
    return { fw: bf, ce: bc };
  });

  const now = $derived(fdAt(F, h));
  const lostF = $derived(F.x + h === F.x);
  const lostC = $derived(F.x + h === F.x && F.x - h === F.x);

  // which kind of error is the main one at this h? Compare the measured error with the size of the truncation error.
  function kind(err: number, trunc: number, lost: boolean) {
    if (lost) return { id: 'lost', text: 'x + h is the same number as x (h is too small to change it), so f(x + h) − f(x) is exactly 0 and the estimate is 0.' };
    if (err === 0) return { id: 'exact', text: 'the error is exactly 0 here (the rounding happens to cancel).' };
    if (err <= 1.5 * trunc) return { id: 'trunc', text: 'the error is no bigger than about the truncation error (the curve bending away from the straight line). Round-off is not the main part here.' };
    if (err >= 3 * trunc) return { id: 'round', text: 'the error is far above the truncation error: round-off in the subtraction is now the main cause. Making h smaller will usually make it worse.' };
    return { id: 'both', text: 'truncation error and round-off are both part of the error here.' };
  }
  const kf = $derived(kind(now.ef, now.tf, lostF));
  const kc = $derived(kind(now.ec, now.tc, lostC));

  const est = (v: number) => g(v, 10);
  const line = (f: (s: (typeof scan)[number]) => number, sc: (v: number) => number, sy: (v: number) => number) =>
    scan.map((s) => `${sc(-s.k)},${sy(f(s))}`).join(' ');
</script>

<div class="widget fd-widget" data-fn={key} data-k={String(kExp)} data-fw={kf.id} data-ce={kc.id}>
  <p class="widget-title">Finite differences: how small should h be?</p>

  <div class="widget-row fd-fns" aria-label="Function and point">
    {#each FD_FNS as f (f.key)}
      <button type="button" class="btn btn-small" class:active={key === f.key} aria-pressed={key === f.key}
        data-testid={`fd-f-${f.key}`} onclick={() => (key = f.key)}>{f.name}</button>
    {/each}
  </div>

  <Plot x={[-16.5, -0.5]} y={[FLOOR - 0.5, 2.4]} aspect={0.62} minHeight={230} maxHeight={380}
    pad={{ top: 12, right: 14, bottom: 32, left: 42 }} xLabel="log₁₀ h" yLabel="log₁₀ error"
    label={`Error of the forward and central difference estimates of the derivative of ${F.label}, against h on log scales. The marker is at h = ${sci(h)}: forward error ${sci(now.ef)}, central error ${sci(now.ec)}.`}>
    {#snippet children(s)}
      <!-- rough sizes of the two error sources -->
      <polyline class="g-trunc-f" points={line((q) => lg(q.p.tf), s.sx, s.sy)} />
      <polyline class="g-trunc-c" points={line((q) => lg(q.p.tc), s.sx, s.sy)} />
      <polyline class="g-round" points={line((q) => lg(q.p.ro), s.sx, s.sy)} />
      <!-- measured errors -->
      <polyline class="l-fw" data-testid="fd-line-fw" points={line((q) => lg(q.p.ef), s.sx, s.sy)} />
      <polyline class="l-ce" data-testid="fd-line-ce" points={line((q) => lg(q.p.ec), s.sx, s.sy)} />
      <!-- the current h -->
      <line class="now" x1={s.sx(-kExp)} x2={s.sx(-kExp)} y1={s.box.top} y2={s.box.bottom} />
      <circle class="d-fw" data-testid="fd-dot-fw" cx={s.sx(-kExp)} cy={s.sy(lg(now.ef))} r="6" />
      <circle class="d-ce" data-testid="fd-dot-ce" cx={s.sx(-kExp)} cy={s.sy(lg(now.ec))} r="6" />
    {/snippet}
  </Plot>
  <p class="legend">
    <span class="c-value">● forward difference error</span> · <span class="c-second">● central difference error</span> ·
    <span class="dashed">dashed: rough size of the truncation errors (blue, pink) and of the round-off (grey)</span>
  </p>

  <div class="widget-controls">
    <Slider label="Exponent k, where h = 10 to the power −k" bind:value={kExp} min={1} max={16} step={0.25} format={(v) => `k = ${v}`} />
  </div>

  <div class="readouts two" data-testid="fd-readouts">
    <div class="full" data-testid="fd-h">h = <b>{g(h, 3)}</b>{lostF ? ' (x + h is the same number as x)' : ''}</div>
    <div class="full c-grad" data-testid="fd-true">true derivative f′({F.x}) = <b>{g(F.df(F.x), 10)}</b> for {F.label}</div>
    <div class="c-value" data-testid="fd-fw">forward: (f(x + h) − f(x)) / h = <b>{est(now.fw)}</b></div>
    <div class="c-value" data-testid="fd-ef">forward error = <b>{sci(now.ef)}</b></div>
    <div class="c-second" data-testid="fd-ce">central: (f(x + h) − f(x − h)) / (2h) = <b>{est(now.ce)}</b></div>
    <div class="c-second" data-testid="fd-ec">central error = <b>{sci(now.ec)}</b></div>
    <div class="full" data-testid="fd-best">smallest error on this plot: forward <b>{sci(best.fw.p.ef)}</b> at h = {g(pow10(-best.fw.k), 3)}; central <b>{sci(best.ce.p.ec)}</b> at h = {g(pow10(-best.ce.k), 3)}</div>
  </div>
  <p class="status" data-testid="fd-status-fw" data-state={kf.id}><b>Forward:</b> {kf.text}</p>
  <p class="status" data-testid="fd-status-ce" data-state={kc.id}><b>Central:</b> {kc.text}</p>
  <p class="widget-hint">Values are computed with ordinary 64-bit floating-point numbers, the same as Python floats. The errors are measured against the exact derivative. If an error is exactly 0 it cannot be shown on a log scale, so it is drawn at the bottom edge.</p>
</div>

<style>
  .fd-fns { margin: 0 0 0.5rem; }
  .fd-fns .active { border-color: var(--accent); background: var(--accent-soft); }
  .l-fw { fill: none; stroke: var(--c-value); stroke-width: 2.5; stroke-linejoin: round; }
  .l-ce { fill: none; stroke: var(--c-second); stroke-width: 2.5; stroke-linejoin: round; }
  .g-trunc-f { fill: none; stroke: var(--c-value); stroke-width: 1.25; stroke-dasharray: 5 4; opacity: 0.6; }
  .g-trunc-c { fill: none; stroke: var(--c-second); stroke-width: 1.25; stroke-dasharray: 5 4; opacity: 0.6; }
  .g-round { fill: none; stroke: var(--c-neutral); stroke-width: 1.5; stroke-dasharray: 5 4; }
  .now { stroke: var(--text-muted); stroke-width: 1.25; stroke-dasharray: 2 4; }
  .d-fw { fill: var(--c-value); stroke: var(--bg-elev); stroke-width: 2; }
  .d-ce { fill: var(--c-second); stroke: var(--bg-elev); stroke-width: 2; }
  .legend { font-size: 0.85rem; margin: 0.4rem 0.25rem 0; color: var(--text-muted); }
  .status { margin-top: 0.4rem; }
  .readouts div { overflow-wrap: anywhere; }
</style>
