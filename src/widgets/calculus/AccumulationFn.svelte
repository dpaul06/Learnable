<script lang="ts">
  // P1.C9: the accumulation function A(x) = integral of f from 0 to x. Top: f with the area from 0 to x shaded.
  // Bottom: A, with its tangent at x. The slope of that tangent equals f(x): the first half of the fundamental theorem.
  import Plot from '../kit/Plot.svelte';
  import Slider from '../kit/Slider.svelte';
  import { g } from './numfmt';
  import { riemann } from './integrals';

  type Acc = { key: string; name: string; label: string; f: (t: number) => number; A: (x: number) => number; Alabel: string; xmax: number; step: number };
  const ACCS: Acc[] = [
    { key: 'lin', name: '2t', label: 'f(t) = 2t', f: (t) => 2 * t, A: (x) => x * x, Alabel: 'x²', xmax: 3, step: 0.05 },
    { key: 'cos', name: 'cos t', label: 'f(t) = cos t', f: Math.cos, A: Math.sin, Alabel: 'sin x', xmax: 2 * Math.PI, step: 0.05 },
    { key: 'quad', name: 't² − 1', label: 'f(t) = t² − 1', f: (t) => t * t - 1, A: (x) => (x * x * x) / 3 - x, Alabel: 'x³/3 − x', xmax: 2.5, step: 0.05 },
    { key: 'exp', name: 'e⁻ᵗ', label: 'f(t) = e⁻ᵗ', f: (t) => Math.exp(-t), A: (x) => 1 - Math.exp(-x), Alabel: '1 − e⁻ˣ', xmax: 5, step: 0.05 },
  ];

  let { initial = 'quad' }: { initial?: string } = $props();
  const uid = Math.random().toString(36).slice(2, 8);
  const first = ACCS.find((p) => p.key === initial) ?? ACCS[0];

  let key = $state(first.key);
  let x = $state(1.5);

  const P = $derived(ACCS.find((p) => p.key === key)!);
  const xs = $derived(Math.min(x, P.xmax));
  const fx = $derived(P.f(xs));
  const Ax = $derived(P.A(xs));
  const hh = 1e-4;
  const slopeA = $derived((P.A(xs + hh) - P.A(xs - hh)) / (2 * hh));
  // A(x) rebuilt from 2000 thin strips (midpoint rule), to show that the formula really is the area
  const strips = $derived(xs > 0 ? riemann(P.f, 0, xs, 2000, 'M').total : 0);

  const N = 240;
  const tt = $derived(Array.from({ length: N + 1 }, (_, i) => (P.xmax * i) / N));
  const fv = $derived(tt.map((t) => P.f(t)));
  const Av = $derived(tt.map((t) => P.A(t)));
  const fLo = $derived(Math.min(0, ...fv));
  const fHi = $derived(Math.max(0, ...fv));
  const aLo = $derived(Math.min(0, ...Av));
  const aHi = $derived(Math.max(0, ...Av));
  const yf = $derived<[number, number]>([fLo - 0.12 * (fHi - fLo || 1), fHi + 0.12 * (fHi - fLo || 1)]);
  const ya = $derived<[number, number]>([aLo - 0.12 * (aHi - aLo || 1), aHi + 0.12 * (aHi - aLo || 1)]);

  const FLAT = 0.02;
  const state = $derived(Math.abs(fx) < FLAT ? 'flat' : fx > 0 ? 'rising' : 'falling');
  const status = $derived(
    state === 'flat'
      ? (Math.abs(fx) < 1e-9
          ? `f(x) = 0 here, so A is flat at this instant: the area is neither growing nor shrinking.`
          : `f(x) = ${g(fx, 3)} is very close to 0, so the area A(x) is ${fx > 0 ? 'growing' : 'shrinking'} only very slowly here.`)
      : state === 'rising'
        ? `f(x) = ${g(fx, 4)} is above the axis, so the area A(x) is growing as x moves right, at the rate f(x) = ${g(fx, 4)} per unit of x.`
        : `f(x) = ${g(fx, 4)} is below the axis, so the area A(x) is shrinking as x moves right, at the rate f(x) = ${g(fx, 4)} per unit of x.`,
  );

  function choose(k: string) { key = k; x = Math.min(x, ACCS.find((q) => q.key === k)!.xmax); }
  function posPts(s: { sx: (v: number) => number; sy: (v: number) => number }, sign: 1 | -1) {
    const pts: string[] = [`${s.sx(0)},${s.sy(0)}`];
    const m = Math.max(2, Math.round((xs / P.xmax) * N));
    for (let i = 0; i <= m; i++) {
      const t = (xs * i) / m;
      const y = P.f(t);
      pts.push(`${s.sx(t)},${s.sy(sign > 0 ? Math.max(y, 0) : Math.min(y, 0))}`);
    }
    pts.push(`${s.sx(xs)},${s.sy(0)}`);
    return pts.join(' ');
  }
  const hid = `ac-hatch-${uid}`;
  const hasNeg = $derived.by(() => { for (let i = 0; i <= 200; i++) if (P.f((xs * i) / 200) < 0) return true; return false; });
  const w = $derived(P.xmax / 6);
</script>

<div class="widget ac-widget" data-preset={key} data-state={state} data-x={String(xs)}>
  <p class="widget-title">Accumulation function: area so far, and its slope</p>

  <div class="widget-row ac-presets" aria-label="Function">
    {#each ACCS as p (p.key)}
      <button type="button" class="btn btn-small" class:active={key === p.key} aria-pressed={key === p.key}
        data-testid={`ac-p-${p.key}`} onclick={() => choose(p.key)}>{p.name}</button>
    {/each}
  </div>

  <Plot x={[0, P.xmax]} y={yf} aspect={0.42} minHeight={150} maxHeight={260} axesAtZero grid={false}
    pad={{ top: 10, right: 14, bottom: 22, left: 40 }} xLabel="t"
    label={`The function ${P.label}, with the area between 0 and x = ${g(xs, 3)} shaded. At x its height is ${g(fx, 4)}.`}>
    {#snippet children(s)}
      <defs>
        <pattern id={hid} width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="7" height="7" fill="var(--c-bad)" fill-opacity="0.12" />
          <line x1="0" y1="0" x2="0" y2="7" stroke="var(--c-bad)" stroke-width="2.5" stroke-opacity="0.7" />
        </pattern>
      </defs>
      <polygon class="pos" data-testid="ac-area" points={posPts(s, 1)} />
      {#if hasNeg}<polygon class="neg" fill={`url(#${hid})`} data-testid="ac-area-neg" points={posPts(s, -1)} />{/if}
      <polyline class="curve" points={tt.map((t, i) => `${s.sx(t)},${s.sy(fv[i])}`).join(' ')} />
      <line class="drop" x1={s.sx(xs)} x2={s.sx(xs)} y1={s.sy(0)} y2={s.sy(fx)} />
      <circle class="dotf" cx={s.sx(xs)} cy={s.sy(fx)} r="6" />
    {/snippet}
  </Plot>
  <p class="legend"><span class="c-value">Top: f(t), the rate. Shaded: the area from 0 to x.</span></p>

  <Plot x={[0, P.xmax]} y={ya} aspect={0.5} minHeight={170} maxHeight={280} axesAtZero grid={false}
    pad={{ top: 10, right: 14, bottom: 22, left: 40 }} xLabel="x"
    label={`The accumulation function A(x) = ${P.Alabel}. At x = ${g(xs, 3)} it equals ${g(Ax, 4)} and its slope is ${g(slopeA, 4)}.`}>
    {#snippet children(s)}
      <polyline class="Aall" points={tt.map((t, i) => `${s.sx(t)},${s.sy(Av[i])}`).join(' ')} />
      <polyline class="Aso" data-testid="ac-curve" points={tt.filter((t) => t <= xs).concat([xs]).map((t) => `${s.sx(t)},${s.sy(P.A(t))}`).join(' ')} />
      <line class="tan" data-testid="ac-tangent" x1={s.sx(xs - w)} y1={s.sy(Ax - fx * w)} x2={s.sx(xs + w)} y2={s.sy(Ax + fx * w)} />
      <circle class="dotA" cx={s.sx(xs)} cy={s.sy(Ax)} r="6" />
    {/snippet}
  </Plot>
  <p class="legend"><span class="c-value">Bottom: A(x), the area so far (solid up to x).</span> <span class="c-grad">Orange: its tangent, with slope f(x).</span></p>

  <div class="widget-controls">
    <Slider label="Position x" value={x} min={0} max={P.xmax} step={P.step} digits={2} oninput={(v) => (x = +v.toFixed(2))} />
  </div>

  <div class="readouts two" data-testid="ac-readouts">
    <div data-testid="ac-x">x = <b>{g(xs, 4)}</b></div>
    <div data-testid="ac-fx">height f(x) = <b>{g(fx, 6)}</b></div>
    <div class="c-value" data-testid="ac-A">A(x) = {P.Alabel} = <b>{g(Ax, 6)}</b></div>
    <div class="c-value" data-testid="ac-strips">A(x) from 2000 thin strips = <b>{g(strips, 6)}</b></div>
    <div class="c-grad full" data-testid="ac-slope">slope of A at x, from (A(x + h) − A(x − h)) / 2h with h = 0.0001: <b>{g(slopeA, 6)}</b> (compare f(x) = {g(fx, 6)})</div>
  </div>
  <p class={`status ${state === 'flat' ? 'good' : ''}`} data-testid="ac-status" data-state={state} aria-live="polite">{status}</p>
  <p class="widget-hint">The area counts from 0. Where f is below the axis the hatched area is negative, so A goes down. A flat spot of A is where f is zero. The two plots use different scales, so read the slope from the numbers, not from the angle on screen.</p>
</div>

<style>
  .ac-presets { margin: 0 0 0.4rem; }
  .ac-presets .active { border-color: var(--accent); background: var(--accent-soft); }
  .pos { fill: var(--c-value); fill-opacity: 0.3; stroke: none; }
  .neg { stroke: none; }
  .curve { fill: none; stroke: var(--text); stroke-width: 2.5; stroke-linejoin: round; }
  .drop { stroke: var(--text-muted); stroke-width: 1.25; stroke-dasharray: 3 4; }
  .dotf { fill: var(--c-value); stroke: var(--bg-elev); stroke-width: 2.5; }
  .Aall { fill: none; stroke: var(--c-neutral); stroke-width: 1.75; stroke-dasharray: 4 4; }
  .Aso { fill: none; stroke: var(--c-value); stroke-width: 3; stroke-linejoin: round; }
  .tan { stroke: var(--c-grad); stroke-width: 5; opacity: 0.7; stroke-linecap: round; }
  .dotA { fill: var(--c-value); stroke: var(--bg-elev); stroke-width: 2.5; }
  .legend { font-size: 0.85rem; margin: 0.3rem 0.25rem 0.5rem; color: var(--text-muted); }
  .readouts div { overflow-wrap: anywhere; }
</style>
