<script lang="ts">
  // P1.C8: the Taylor polynomial of a function at a centre a, with one more term each time you press "+".
  // The blue curve is f, the pink curve is the polynomial, the red bar is the error at the chosen x.
  import Plot from '../kit/Plot.svelte';
  import type { Scales } from '../kit/Plot.svelte';
  import Slider from '../kit/Slider.svelte';
  import { clamp } from '../kit/math';
  import { g } from './numfmt';
  import { TFNS, coeffs, poly, zone } from './taylorFns';

  let { initial = 'exp' }: { initial?: string } = $props();
  const first = TFNS.find((q) => q.key === initial) ?? TFNS[0];
  let key = $state(first.key);
  let a = $state(first.a0);
  let x = $state(first.x0);
  let n = $state(first.n0);
  let faint = $state(true);

  const F = $derived(TFNS.find((q) => q.key === key)!);
  const NMAX = 8;

  // ---- numbers ----
  const c = $derived(coeffs(F, a, NMAX));
  const h = $derived(x - a);
  const fx = $derived(F.f(x));
  const defined = $derived(Number.isFinite(fx) && Math.abs(fx) < 1e12);
  const pn = $derived(poly(c.slice(0, n + 1), a, x));
  const pPrev = $derived(n > 0 ? poly(c.slice(0, n), a, x) : NaN);
  const err = $derived(fx - pn);
  const errPrev = $derived(fx - pPrev);
  const terms = $derived(c.slice(0, n + 1).map((ck, k) => ck * h ** k));
  const R = $derived(F.radius(a));
  const Z = $derived(zone(F, a, x));

  function choose(k: string) {
    const q = TFNS.find((t) => t.key === k)!;
    key = k; a = q.a0; x = q.x0; n = q.n0;
  }
  function setA(v: number) { a = +clamp(Math.round(v * 10) / 10, F.ar[0], F.ar[1]).toFixed(1); }
  function setX(v: number) { x = +clamp(Math.round(v * 20) / 20, F.xs[0], F.xs[1]).toFixed(2); }
  const more = () => { n = Math.min(NMAX, n + 1); };
  const fewer = () => { n = Math.max(0, n - 1); };

  // ---- curves ----
  const SAMPLES = 260;
  function path(fn: (t: number) => number, S: Scales): string {
    let d = '';
    let pen = false;
    let prev = NaN;
    const [x0, x1] = F.xr;
    for (let i = 0; i <= SAMPLES; i++) {
      const t = x0 + ((x1 - x0) * i) / SAMPLES;
      const v = fn(t);
      const bad = !Number.isFinite(v) || Math.abs(v) > 1e4;
      // break the line at a pole: the value jumps across the window
      const jump = pen && Number.isFinite(prev) && Math.abs(v - prev) > 3 * (F.yr[1] - F.yr[0]);
      if (bad || jump) { pen = false; prev = bad ? NaN : v; continue; }
      d += `${pen ? 'L' : 'M'}${S.sx(t).toFixed(1)} ${S.sy(v).toFixed(1)}`;
      pen = true;
      prev = v;
    }
    return d;
  }
  const subs = '₀₁₂₃₄₅₆₇₈';
  const sup = '⁰¹²³⁴⁵⁶⁷⁸';
  const Pn = $derived(`P${subs[n]}`);

  // ---- text ----
  const coefText = $derived(c.slice(0, n + 1).map((ck, k) => `c${subs[k]} = ${g(ck, 4)}`).join(',  '));
  const termText = $derived(terms.map((t) => g(t, 4)).join(' + ').replace(/\+ −/g, '− '));
  const formula = $derived.by(() => {
    const parts = c.slice(0, n + 1).map((ck, k) => (k === 0 ? g(ck, 4) : k === 1 ? `${g(ck, 4)}·h` : `${g(ck, 4)}·h${sup[k]}`));
    return `${Pn}(x) = ${parts.join(' + ').replace(/\+ −/g, '− ')}   with h = x − a = ${g(h, 4)}`;
  });
  const verdict = $derived.by(() => {
    if (!defined) return null;
    if (Z === 'centre') return null;
    if (n === 0) return `Degree 0 is the constant f(a) = ${g(c[0], 4)}: a flat line at the height of f at the centre.`;
    if (Math.abs(c[n]) < 1e-12) return `The degree-${n} coefficient is 0 here, so adding it changed nothing: the polynomial is the same as for degree ${n - 1}.`;
    const better = Math.abs(err) < Math.abs(errPrev) - 1e-15 * Math.abs(fx);
    const worse = Math.abs(err) > Math.abs(errPrev) + 1e-15 * Math.abs(fx);
    const move = `The error at x went from ${g(errPrev, 3)} (degree ${n - 1}) to ${g(err, 3)} (degree ${n})`;
    return better ? `${move}: the new term helped.` : worse ? `${move}: the new term made the polynomial worse at this x.` : `${move}: no change.`;
  });
  const radiusText = $derived.by(() => {
    const dist = g(Math.abs(h), 3);
    switch (Z) {
      case 'centre': return 'x is the centre, so every polynomial is exact here (the error is 0). Move x away from the centre to see the error.';
      case 'unlimited': return `This series has no radius limit: for every x the error goes to 0 as terms are added. Far from the centre it only needs more terms than the ${NMAX} available here.`;
      case 'inside': return `x is ${dist} from the centre, inside the radius of convergence R = ${g(R, 3)} (the distance from the centre to the nearest trouble spot: ${F.trouble}). Adding terms forever would drive the error to 0.`;
      case 'edge': return `x is exactly R = ${g(R, 3)} from the centre, the borderline case: ${F.edge}.`;
      default: return `x is ${dist} from the centre, outside the radius of convergence R = ${g(R, 3)} (the distance from the centre to the nearest trouble spot: ${F.trouble}). Here more terms make the polynomial worse and worse: the error would grow without bound.`;
    }
  });
  const status = $derived.by(() => {
    if (!defined) return { cls: 'warn', text: `f is not defined at x = ${g(x, 3)} (${key === 'geo' ? 'the function blows up at x = 1' : 'ln(1 + x) needs x > −1'}), so there is no error to read. Move x.` };
    const good = Z === 'inside' || Z === 'unlimited' || Z === 'centre';
    return { cls: Z === 'outside' ? 'bad' : good ? 'good' : 'warn', text: [verdict, radiusText].filter(Boolean).join(' ') };
  });

  const ariaPlot = $derived(`Plot of ${F.label} in blue and its degree-${n} Taylor polynomial at the centre ${g(a, 3)} in pink. At x = ${g(x, 3)} the function is ${defined ? g(fx, 4) : 'not defined'} and the polynomial is ${g(pn, 4)}.`);
</script>

<div class="widget tt-widget" data-key={key}>
  <p class="widget-title">Add Taylor terms one at a time</p>
  <div class="widget-row" role="group" aria-label="Choose a function">
    {#each TFNS as q (q.key)}
      <button type="button" class="btn btn-small" aria-pressed={key === q.key} data-testid={`tt-${q.key}`} onclick={() => choose(q.key)}>{q.name}</button>
    {/each}
  </div>
  <p class="fn-label" data-testid="tt-label">{F.label}. {F.note}</p>

  <Plot x={F.xr} y={F.yr} axesAtZero grid xLabel="x" label={ariaPlot} minHeight={210} aspect={0.64}>
    {#snippet children(S: Scales)}
      {#if faint}
        {#each Array.from({ length: n }, (_, k) => k) as k (k)}
          <path class="lower" d={path((t) => poly(c.slice(0, k + 1), a, t), S)} />
        {/each}
      {/if}
      <path class="curve" d={path(F.f, S)} data-testid="tt-curve" />
      <path class="poly" d={path((t) => poly(c.slice(0, n + 1), a, t), S)} data-testid="tt-poly" />
      <line class="centre" x1={S.sx(a)} x2={S.sx(a)} y1={S.box.top} y2={S.box.bottom} />
      <line class="xmark" x1={S.sx(x)} x2={S.sx(x)} y1={S.box.top} y2={S.box.bottom} />
      {#if defined}
        <line class="gap" x1={S.sx(x)} x2={S.sx(x)} y1={S.sy(clamp(fx, F.yr[0] - 5, F.yr[1] + 5))} y2={S.sy(clamp(pn, F.yr[0] - 5, F.yr[1] + 5))} />
        <circle class="dot-f" cx={S.sx(x)} cy={S.sy(clamp(fx, F.yr[0] - 5, F.yr[1] + 5))} r="5" />
        <circle class="dot-p" cx={S.sx(x)} cy={S.sy(clamp(pn, F.yr[0] - 5, F.yr[1] + 5))} r="4.5" />
      {/if}
      <rect x={S.box.left} y={S.box.top} width={S.box.right - S.box.left} height={S.box.bottom - S.box.top} fill="transparent" role="presentation" data-testid="tt-tap"
        onclick={(e) => { setX(S.toData(e).x); }} />
    {/snippet}
  </Plot>
  <div class="legend" aria-hidden="true">
    <span><i class="sw f"></i> f(x)</span>
    <span><i class="sw p"></i> polynomial of degree {n}</span>
    {#if faint && n > 0}<span><i class="sw l"></i> lower degrees</span>{/if}
    <span><i class="sw m"></i> centre a (dashed) and x (solid line)</span>
  </div>

  <div class="widget-row" role="group" aria-label="Number of terms">
    <button type="button" class="btn btn-small" data-testid="tt-less" disabled={n === 0} onclick={fewer} aria-label="One term fewer">− term</button>
    <button type="button" class="btn btn-small" data-testid="tt-more" disabled={n === NMAX} onclick={more} aria-label="One term more">+ term</button>
    <label class="chk"><input type="checkbox" bind:checked={faint} data-testid="tt-faint" /> Show lower degrees</label>
  </div>

  <div class="widget-controls two">
    <Slider label="Degree n (highest power of h)" bind:value={n} min={0} max={NMAX} step={1} digits={0} oninput={(v) => (n = Math.round(v))} />
    <Slider label="Centre a" bind:value={a} min={F.ar[0]} max={F.ar[1]} step={0.1} digits={1} oninput={setA} />
    <Slider label="Read the error at x" bind:value={x} min={F.xs[0]} max={F.xs[1]} step={0.05} digits={2} oninput={setX} />
  </div>

  <div class="readouts" data-testid="tt-readouts">
    <div class="full">coefficients <span class="c-value">c<sub>k</sub> = f<sup>(k)</sup>(a)/k!</span>: <b data-testid="tt-coefs">{coefText}</b></div>
    <div class="full"><b data-testid="tt-formula">{formula}</b></div>
    {#if defined}
      <div class="full">terms c<sub>k</sub>hᵏ: <b data-testid="tt-terms">{termText}</b></div>
      <div><span class="c-second">{Pn}(x)</span> = <b data-testid="tt-p">{g(pn, 6)}</b></div>
      <div><span class="c-value">f(x)</span> = <b data-testid="tt-f">{g(fx, 6)}</b></div>
      <div>error f(x) − {Pn}(x) = <b data-testid="tt-err">{g(err, 3)}</b></div>
      <div>error one degree lower = <b data-testid="tt-errprev">{n > 0 ? g(errPrev, 3) : '—'}</b></div>
    {:else}
      <div class="full" data-testid="tt-undefined">f(x) is not defined at x = {g(x, 3)}.</div>
    {/if}
    <div class="full">radius of convergence at this centre: <b data-testid="tt-radius">{Number.isFinite(R) ? g(R, 4) : 'no limit'}</b></div>
  </div>
  <p class={`status ${status.cls}`} aria-live="polite" data-testid="tt-status">{status.text}</p>
  <p class="widget-hint">Degree n uses the terms up to hⁿ, so it has n + 1 terms (degree 0 is just the constant). h = x − a is the distance from the centre. Tap the plot to move x. The polynomial is only a local picture: it matches f perfectly at the centre and drifts away from it.</p>
</div>

<style>
  .fn-label { margin: 0.1rem 0.25rem 0.4rem; font-size: 0.88rem; color: var(--text-muted); overflow-wrap: anywhere; }
  .curve { fill: none; stroke: var(--c-value); stroke-width: 3; stroke-linejoin: round; }
  .poly { fill: none; stroke: var(--c-second); stroke-width: 3; stroke-linejoin: round; }
  .lower { fill: none; stroke: var(--c-second); stroke-width: 1.4; opacity: 0.28; }
  .centre { stroke: var(--text-muted); stroke-width: 1.2; stroke-dasharray: 4 4; }
  .xmark { stroke: var(--text-muted); stroke-width: 1; opacity: 0.55; }
  .gap { stroke: var(--c-bad); stroke-width: 4; stroke-linecap: round; }
  .dot-f { fill: var(--c-value); stroke: var(--bg-elev); stroke-width: 2; }
  .dot-p { fill: var(--c-second); stroke: var(--bg-elev); stroke-width: 2; }
  .legend { display: flex; flex-wrap: wrap; gap: 0.25rem 1rem; font-size: 0.82rem; color: var(--text-muted); margin: 0.35rem 0.25rem 0; }
  .sw { display: inline-block; width: 1.4rem; height: 0; border-top: 3px solid; vertical-align: middle; margin-right: 0.3rem; }
  .sw.f { border-color: var(--c-value); }
  .sw.p { border-color: var(--c-second); }
  .sw.l { border-color: var(--c-second); opacity: 0.4; border-top-width: 2px; }
  .sw.m { border-color: var(--text-muted); border-top-style: dashed; border-top-width: 2px; }
  .chk { display: inline-flex; align-items: center; gap: 0.4rem; font-size: 0.9rem; min-height: 36px; cursor: pointer; }
  .chk input { width: 1.1rem; height: 1.1rem; accent-color: var(--accent); }
  button[aria-pressed='true'] { border-color: var(--accent); background: color-mix(in srgb, var(--accent) 14%, var(--bg-elev)); }
  .readouts div { overflow-wrap: anywhere; }
  .c-second { color: var(--c-second); font-weight: 700; }
  .c-value { color: var(--c-value); }
</style>
