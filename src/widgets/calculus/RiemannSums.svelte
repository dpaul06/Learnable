<script lang="ts">
  // P1.C9: rectangles getting thinner. A Riemann sum (left, right, midpoint or trapezoid) with n strips is compared with the
  // exact integral F(b) − F(a). Strips below the axis count as negative and are drawn hatched in red.
  import Plot from '../kit/Plot.svelte';
  import Slider from '../kit/Slider.svelte';
  import { IPRESETS, N_LIST, RULES, riemann, type Rule } from './integrals';
  import { g, sci } from './numfmt';

  let { initial = 'sq', rule: initialRule = 'L' }: { initial?: string; rule?: Rule } = $props();

  const uid = Math.random().toString(36).slice(2, 8);
  const first = IPRESETS.find((p) => p.key === initial) ?? IPRESETS[0];

  let key = $state(first.key);
  let ai = $state(first.a0);
  let bi = $state(first.b0);
  let ni = $state(3); // index into N_LIST: n = 4
  let rule = $state<Rule>(initialRule);

  const P = $derived(IPRESETS.find((p) => p.key === key)!);
  const a = $derived(P.lo + ai * P.unit);
  const b = $derived(P.lo + bi * P.unit);
  const n = $derived(N_LIST[ni]);

  const S = $derived(riemann(P.f, a, b, n, rule));
  const exact = $derived(P.F(b) - P.F(a));
  const err = $derived(S.total - exact);
  const tol = $derived(1e-9 * (1 + Math.abs(exact)));
  const state = $derived(Math.abs(err) <= tol ? 'exact' : err < 0 ? 'under' : 'over');
  const ruleName = $derived(RULES.find((r) => r.key === rule)!);

  // the picture: x from a little left of a to a little right of b; y from the lowest to the highest value of f on [a, b] (and 0)
  const curveN = 300;
  const view = $derived.by(() => {
    let lo = 0, hi = 0;
    for (let i = 0; i <= curveN; i++) {
      const y = P.f(a + ((b - a) * i) / curveN);
      lo = Math.min(lo, y);
      hi = Math.max(hi, y);
    }
    // the rectangles can be taller than the curve (left and right rules): include them
    for (const s of S.shapes) for (const q of s.pts) { lo = Math.min(lo, q[1]); hi = Math.max(hi, q[1]); }
    const padY = 0.1 * (hi - lo || 1);
    const padX = 0.08 * (b - a);
    return { x: [a - padX, b + padX] as [number, number], y: [lo - (lo < 0 ? padY : 0.04 * (hi - lo || 1)), hi + padY] as [number, number] };
  });

  const num = (i: number) => {
    if (!P.piUnits) return g(P.lo + i * P.unit, 4);
    const k = i; // multiples of pi/4
    if (k === 0) return '0';
    const d = k % 4 === 0 ? 1 : k % 2 === 0 ? 2 : 4;
    const top = k / (4 / d);
    return `${top === 1 ? '' : top}π${d === 1 ? '' : '/' + d}`;
  };
  const cid = `rs-clip-${uid}`;
  const hid = `rs-hatch-${uid}`;

  function choose(k: string) {
    const p = IPRESETS.find((q) => q.key === k)!;
    key = k; ai = p.a0; bi = p.b0;
  }
  function reset() { choose(key); ni = 3; rule = 'L'; }

  const parts = $derived(S.neg > 0 && S.pos > 0);
  const status = $derived.by(() => {
    let t: string;
    if (state === 'exact') t = `The ${ruleName.name} sum with n = ${n} strips matches the exact integral (to the precision shown).`;
    else if (state === 'under') t = `The ${ruleName.name} sum with n = ${n} strips is ${g(-err, 3)} below the exact integral.`;
    else t = `The ${ruleName.name} sum with n = ${n} strips is ${g(err, 3)} above the exact integral.`;
    if (P.key === 'sin' && bi - ai === 8) t += ' Over a whole period of sin x the heights cancel by symmetry, so this case gives 0 for every n: a special case, not a sign that n is large enough.';
    if (S.neg > 0) t += ` Strips below the axis count as negative: they take ${g(S.neg, 4)} away from the ${g(S.pos, 4)} gained above it.`;
    return t;
  });
  const rel = $derived(exact !== 0 ? (100 * err) / Math.abs(exact) : NaN);
</script>

<div class="widget rs-widget" data-preset={key} data-rule={rule} data-n={String(n)} data-state={state} data-a={String(a)} data-b={String(b)}>
  <p class="widget-title">Rectangles getting thinner: a Riemann sum against the exact integral</p>

  <div class="widget-row rs-presets" aria-label="Function">
    {#each IPRESETS as p (p.key)}
      <button type="button" class="btn btn-small" class:active={key === p.key} aria-pressed={key === p.key}
        data-testid={`rs-p-${p.key}`} onclick={() => choose(p.key)}>{p.name}</button>
    {/each}
  </div>
  <p class="rs-fn" data-testid="rs-fn">{P.label}</p>

  <Plot x={view.x} y={view.y} aspect={0.62} minHeight={230} maxHeight={400} axesAtZero grid={false}
    pad={{ top: 14, right: 14, bottom: 26, left: 40 }} xLabel="x"
    label={`${P.label} from ${num(ai)} to ${num(bi)}, with ${n} strips of the ${ruleName.name} rule. Sum ${g(S.total, 6)}, exact integral ${g(exact, 6)}.`}>
    {#snippet children(s)}
      <defs>
        <pattern id={hid} width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="7" height="7" fill="var(--c-bad)" fill-opacity="0.12" />
          <line x1="0" y1="0" x2="0" y2="7" stroke="var(--c-bad)" stroke-width="2.5" stroke-opacity="0.7" />
        </pattern>
      </defs>
      {#each S.shapes as sh, i (i)}
        <polygon class={sh.sign > 0 ? 'pos' : 'neg'} class:thin={(s.sx(S.dx) - s.sx(0)) < 4} data-testid="rs-shape"
          fill={sh.sign > 0 ? undefined : `url(#${hid})`}
          points={sh.pts.map((q) => `${s.sx(q[0])},${s.sy(q[1])}`).join(' ')} />
      {/each}
      {#if n <= 40}
        {#each S.shapes as sh, i (i)}
          {#if sh.sx !== undefined && sh.sy !== undefined}<circle class="samp" cx={s.sx(sh.sx)} cy={s.sy(sh.sy)} r="3.5" />{/if}
        {/each}
      {/if}
      <polyline class="curve" data-testid="rs-curve"
        points={Array.from({ length: curveN + 1 }, (_, i) => { const x = a + ((b - a) * i) / curveN; return `${s.sx(x)},${s.sy(P.f(x))}`; }).join(' ')} />
      <line class="edge" x1={s.sx(a)} x2={s.sx(a)} y1={s.sy(0) - 9} y2={s.sy(0) + 9} />
      <line class="edge" x1={s.sx(b)} x2={s.sx(b)} y1={s.sy(0) - 9} y2={s.sy(0) + 9} />
    {/snippet}
  </Plot>
  <p class="legend">
    <span class="c-value">■ strip above the axis (adds)</span> · <span class="c-bad">▨ strip below the axis (subtracts)</span> · dots: where each height is read
  </p>

  <div class="widget-row rs-rules" aria-label="Rule">
    {#each RULES as r (r.key)}
      <button type="button" class="btn btn-small" class:active={rule === r.key} aria-pressed={rule === r.key}
        data-testid={`rs-rule-${r.key}`} onclick={() => (rule = r.key)}>{r.name}</button>
    {/each}
  </div>

  <div class="widget-controls two">
    <Slider label="Number of strips n" value={ni} min={0} max={N_LIST.length - 1} step={1} format={(v) => `n = ${N_LIST[Math.round(v)]}`} oninput={(v) => (ni = Math.round(v))} />
    <Slider label="Start a" value={ai} min={0} max={bi - 1} step={1} format={(v) => `a = ${num(Math.round(v))}`} oninput={(v) => (ai = Math.round(v))} />
    <Slider label="End b" value={bi} min={ai + 1} max={P.steps} step={1} format={(v) => `b = ${num(Math.round(v))}`} oninput={(v) => (bi = Math.round(v))} />
    <div class="widget-row"><button type="button" class="btn btn-small" data-testid="rs-reset" onclick={reset}>Reset</button></div>
  </div>

  <div class="readouts" data-testid="rs-readouts">
    <div data-testid="rs-width">strip width Δx = (b − a) / n = ({num(bi)} − {num(ai)}) / {n} = <b>{g(S.dx, 5)}</b></div>
    <div class="c-value" data-testid="rs-sum">{ruleName.name} sum = <b>{g(S.total, 8)}</b>{parts ? ` (= ${g(S.pos, 6)} above the axis − ${g(S.neg, 6)} below)` : ''}</div>
    <div class="c-second" data-testid="rs-exact">exact integral F(b) − F(a) = <b>{g(exact, 8)}</b></div>
    <div data-testid="rs-error">error = sum − exact = <b>{state === 'exact' ? '0 (up to rounding)' : sci(err, 3)}</b>{Number.isFinite(rel) && state !== 'exact' ? `, about ${g(rel, 3)}% of the exact value` : ''}</div>
    <div data-testid="rs-scale">error × n = <b>{state === 'exact' ? '0' : sci(err * n, 3)}</b>; error × n² = <b>{state === 'exact' ? '0' : sci(err * n * n, 3)}</b></div>
  </div>
  <p class={`status ${state === 'exact' ? 'good' : ''}`} data-testid="rs-status" data-state={state} aria-live="polite">{status}</p>
  <p class="widget-hint" data-testid="rs-note">{P.note} The exact value comes from an antiderivative F (the second half of the fundamental theorem of calculus, below). Sums and errors are computed in ordinary 64-bit floating point. Try doubling n and watch which of the two last numbers settles down.</p>
</div>

<style>
  .rs-presets, .rs-rules { margin: 0 0 0.4rem; }
  .rs-presets .active, .rs-rules .active { border-color: var(--accent); background: var(--accent-soft); }
  .rs-fn { margin: 0.2rem 0.25rem 0.5rem; font-family: var(--font-mono); font-size: 0.9rem; color: var(--text-muted); }
  .pos { fill: var(--c-value); fill-opacity: 0.3; stroke: var(--c-value); stroke-width: 1.25; stroke-linejoin: round; }
  .neg { stroke: var(--c-bad); stroke-width: 1.25; stroke-linejoin: round; }
  .thin { stroke-width: 0; }
  .curve { fill: none; stroke: var(--text); stroke-width: 2.5; stroke-linejoin: round; }
  .samp { fill: var(--text); stroke: var(--bg-elev); stroke-width: 1.5; }
  .edge { stroke: var(--text-muted); stroke-width: 2; }
  .legend { font-size: 0.85rem; margin: 0.4rem 0.25rem 0; color: var(--text-muted); }
  .readouts div { overflow-wrap: anywhere; }
</style>
