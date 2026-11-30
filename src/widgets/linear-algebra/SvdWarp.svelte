<script lang="ts">
  // P1.B13: rotate - stretch - rotate. A 2x2 matrix A = U S V^T. The unit circle (dashed grey) goes to an ellipse
  // (blue). The stage control applies V^T, then S, then U to the plane, step by step; the arrows v1, v2 (input) and
  // their images follow, and at stage 3 the images are s1 u1 and s2 u2, the semi-axes of the ellipse.
  import { onMount } from 'svelte';
  import Plot from '../kit/Plot.svelte';
  import Slider from '../kit/Slider.svelte';
  import { arrowGeometry, fmt } from '../kit/math';
  import { placeLabels, tickRects } from './labels';
  import { g, g3, type V } from './eigen';
  import { svd2, stageMatrix } from './svd';

  // The matrix is [[a, b], [c, d]]. Start: the shear of P1.B12, with singular values 1.618 and 0.618.
  let a = $state(1);
  let b = $state(1);
  let c = $state(0);
  let d = $state(1);
  let stage = $state(3);
  let playing = $state(false);
  const cid = `sv-${Math.random().toString(36).slice(2, 8)}`;
  const ELIM = 3; // matrix entries stay within -3..3

  const F = $derived(svd2(a, b, c, d));
  const M = $derived(stageMatrix(F, stage));
  const T = (p: V): V => ({ x: M[0] * p.x + M[1] * p.y, y: M[2] * p.x + M[3] * p.y });
  const Av = (p: V): V => ({ x: a * p.x + b * p.y, y: c * p.x + d * p.y });

  // Zoom out in steps, only as far as needed to hold the ellipse (it reaches s1 from the origin).
  const STEPS = [1.5, 2.5, 3.5, 5, 7];
  const R = $derived(STEPS.find((L) => Math.max(F.s1, 1) + 0.4 <= L) ?? STEPS[STEPS.length - 1]);

  const pair = (p: V) => `(${fmt(p.x, 3)}, ${fmt(p.y, 3)})`;
  const sub = (i: number) => (i === 0 ? '₁' : '₂');
  const deg = (r: number) => {
    let t = (r * 180) / Math.PI;
    while (t > 180) t -= 360;
    while (t <= -180) t += 360;
    return Math.abs(t) < 1e-9 ? 0 : t;
  };
  const turn = (t: number) => (Math.abs(t) < 0.05 ? 'by 0° (no turn)' : `by ${fmt(Math.abs(t), 1)}° ${t > 0 ? 'counterclockwise' : 'clockwise'}`);

  type State = 'zero' | 'rank1' | 'equal' | 'rank2';
  const nearlyFlat = $derived(F.kind === 'rank2' && F.s2 < 0.05 * F.s1);
  const info = $derived.by((): { state: State; text: string } => {
    const mirror = F.refl ? ' The determinant is negative, so U is a reflection: the picture is also mirrored (the ellipse is traversed the other way round).' : '';
    if (F.kind === 'zero')
      return { state: 'zero', text: 'A is the zero matrix: every point goes to the origin, the ellipse is a single point, rank 0 and σ₁ = σ₂ = 0. Any perpendicular pair would do for v₁, v₂ and for u₁, u₂, so the arrows drawn are only one choice.' };
    if (F.kind === 'rank1')
      return { state: 'rank1', text: `Rank 1: σ₂ = 0. The circle is flattened onto the line segment from −σ₁u₁ to σ₁u₁ (σ₁ = ${g(F.s1)}). The input v₂ is the direction that A sends to the origin (the null space), and u₂ is the direction that nothing reaches.` };
    if (F.kind === 'equal')
      return { state: 'equal', text: `σ₁ = σ₂ = ${g(F.s1)}: A is ${g(F.s1)} times a rotation or reflection, so the circle stays a circle of radius ${g(F.s1)}. No direction is longest, so any perpendicular pair would do for v₁, v₂ (the arrows drawn are one valid choice).${mirror}` };
    return { state: 'rank2', text: `Rank 2: the circle becomes an ellipse with semi-axes σ₁ = ${g(F.s1)} along u₁ and σ₂ = ${g(F.s2)} along u₂. The perpendicular inputs v₁, v₂ land on the ends of the axes: Av₁ = σ₁u₁ and Av₂ = σ₂u₂.${nearlyFlat ? ' σ₂ is tiny next to σ₁, so the ellipse is almost a flat segment and A is almost rank 1.' : ''}${mirror}` };
  });

  const stageText = $derived.by(() => {
    if (stage === 0) return 'Stage 0, the start: the unit circle and the perpendicular inputs v₁ and v₂.';
    if (stage === 1) return `Stage 1, after Vᵀ: a rotation ${turn(deg(F.theta))}. A circle looks the same turned, but v₁ and v₂ now lie on the axes (Vᵀv₁ = (1, 0), Vᵀv₂ = (0, 1)).`;
    if (stage === 2) return `Stage 2, after Σ: the stretch by σ₁ = ${g(F.s1)} along the horizontal axis and σ₂ = ${g(F.s2)} along the vertical one turns the circle into an axis-aligned ellipse.`;
    if (stage === 3) return F.refl
      ? `Stage 3, after U (this is A): U is a reflection in the line at ${fmt(deg(F.phi / 2), 1)}° from the horizontal axis (a single mirror). The ellipse ends up where A puts it. The in-between frames only blend the two pictures; the mirror itself keeps lengths.`
      : `Stage 3, after U (this is A): U is a rotation ${turn(deg(F.phi))}. The ellipse ends up where A puts it.`;
    return `Between stages (${fmt(stage, 2)}): the picture is part-way through ${stage < 1 ? 'Vᵀ' : stage < 2 ? 'Σ' : 'U'}.`;
  });
  const stageName = (s: number) => (s === 0 ? '0 (start)' : s === 1 ? '1 (after Vᵀ)' : s === 2 ? '2 (after Σ)' : s === 3 ? '3 (after U)' : fmt(s, 2));

  // ---- stepping, with a short animation unless the reader asked for less motion (or Lite Mode is on) ----
  let raf = 0;
  let calm = false;
  onMount(() => {
    const check = () => { calm = matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.lite === 'true'; };
    check();
    return () => cancelAnimationFrame(raf);
  });
  function goTo(target: number, perStage = 650) {
    cancelAnimationFrame(raf);
    const from = stage;
    const ms = Math.abs(target - from) * perStage;
    if (calm || ms < 1) { stage = target; playing = false; return; }
    const t0 = performance.now();
    playing = true;
    const tick = (now: number) => {
      const t = Math.min(1, (now - t0) / ms);
      const e = t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t);
      stage = t >= 1 ? target : from + (target - from) * e;
      if (t < 1) raf = requestAnimationFrame(tick);
      else playing = false;
    };
    raf = requestAnimationFrame(tick);
  }
  function play() {
    if (playing) { cancelAnimationFrame(raf); playing = false; return; }
    stage = 0;
    goTo(3, 800);
  }
  function slide(v: number) {
    cancelAnimationFrame(raf);
    playing = false;
    stage = v;
  }

  const c30 = Math.cos(Math.PI / 6);
  const s30 = Math.sin(Math.PI / 6);
  const presets: Record<string, [number, number, number, number]> = {
    shear: [1, 1, 0, 1],
    sym: [2, 1, 1, 2],
    diag: [2, 0, 0, 0.5],
    rot: [c30, -s30, s30, c30],
    rank1: [1, 2, 1, 2],
    refl: [0, 1, 1, 0],
    zero: [0, 0, 0, 0],
  };
  const labelsBtn: [string, string][] = [
    ['shear', 'Shear'], ['sym', 'Symmetric'], ['diag', 'Diagonal'], ['rot', 'Rotate 30°'], ['rank1', 'Rank 1'], ['refl', 'Reflect'], ['zero', 'Zero'],
  ];
  function preset(k: string) {
    [a, b, c, d] = presets[k];
  }

  const K = 14;
  const ks = Array.from({ length: 2 * K + 1 }, (_, i) => i - K);
  const NC = 120;
  const circ = Array.from({ length: NC + 1 }, (_, i) => ({ x: Math.cos((2 * Math.PI * i) / NC), y: Math.sin((2 * Math.PI * i) / NC) }));
</script>

<div class="widget sv-widget" data-stage={String(+stage.toFixed(3))} data-kind={F.kind}>
  <p class="widget-title">Rotate, stretch, rotate: the factorisation of a 2×2 matrix</p>
  <div class="square">
    <Plot x={[-R, R]} y={[-R, R]} aspect={1} maxHeight={520} axesAtZero grid={false} pad={{ top: 10, right: 10, bottom: 10, left: 10 }}
      label={`The matrix with first row ${fmt(a, 3)}, ${fmt(b, 3)} and second row ${fmt(c, 3)}, ${fmt(d, 3)} has singular values ${g(F.s1)} and ${g(F.s2)}. The unit circle goes to an ellipse with semi-axes ${g(F.s1)} and ${g(F.s2)}. ${info.text} ${stageText}`}>
      {#snippet children(s)}
        {@const P = (p: V) => ({ x: s.sx(p.x), y: s.sy(p.y) })}
        {@const o = P({ x: 0, y: 0 })}
        {@const arrow = (p: V, q: V, head = 12) => arrowGeometry(p.x, p.y, q.x, q.y, head)}
        {@const dir = (p: V, q: V) => (Math.hypot(q.x - p.x, q.y - p.y) < 1 ? -Math.PI / 4 : Math.atan2(q.y - p.y, q.x - p.x))}
        {@const vs = [F.v1, F.v2]}
        {@const ins = vs.map((v) => P(v))}
        {@const imgs = vs.map((v) => P(T(v)))}
        {@const ellipse = circ.map((p) => P(T(p)))}

        <clipPath id={cid}><rect x={s.box.left} y={s.box.top} width={Math.max(0, s.box.right - s.box.left)} height={Math.max(0, s.box.bottom - s.box.top)} /></clipPath>

        <!-- the original grid, faint -->
        <g class="orig">
          {#each [-7, -6, -5, -4, -3, -2, -1, 1, 2, 3, 4, 5, 6, 7].filter((k) => Math.abs(k) < R) as k (k)}
            <line x1={s.sx(k)} x2={s.sx(k)} y1={s.box.top} y2={s.box.bottom} />
            <line y1={s.sy(k)} y2={s.sy(k)} x1={s.box.left} x2={s.box.right} />
          {/each}
        </g>

        <!-- the grid after the current stage -->
        <g class="warp" data-testid="sv-grid" clip-path={`url(#${cid})`}>
          {#each ks as k (k)}
            {@const v1 = P(T({ x: k, y: -K }))}
            {@const v2 = P(T({ x: k, y: K }))}
            {@const h1 = P(T({ x: -K, y: k }))}
            {@const h2 = P(T({ x: K, y: k }))}
            <line x1={v1.x} y1={v1.y} x2={v2.x} y2={v2.y} class:axis={k === 0} />
            <line x1={h1.x} y1={h1.y} x2={h2.x} y2={h2.y} class:axis={k === 0} />
          {/each}
        </g>

        <!-- the unit circle (input), dashed -->
        <polyline class="circ" points={circ.map((p) => `${P(p).x},${P(p).y}`).join(' ')} />
        <!-- its image: the ellipse -->
        <polygon class="ell" data-testid="sv-ellipse" points={ellipse.map((p) => `${p.x},${p.y}`).join(' ')} />

        <!-- input arrows v1, v2 (thin), then image arrows (thick) -->
        {#each [0, 1] as i (i)}
          {@const gi = arrow(o, ins[i], 9)}
          <line {...gi.shaft} class={`vin c${i + 1}`} />
          <polygon points={gi.head} class={`vhead c${i + 1}`} />
        {/each}
        {#each [0, 1] as i (i)}
          {@const gi = arrow(o, imgs[i], 12)}
          {#if Math.hypot(imgs[i].x - o.x, imgs[i].y - o.y) > 3}
            <line {...gi.shaft} class={`vimg c${i + 1}`} data-testid={`sv-img-${i + 1}`} />
            <polygon points={gi.head} class={`fill c${i + 1}`} />
          {/if}
          <circle cx={imgs[i].x} cy={imgs[i].y} r="4.5" class={`fill c${i + 1}`} />
        {/each}
        <circle cx={o.x} cy={o.y} r="3.5" fill="var(--text)" />

        {@const marks = [o, ...ins, ...imgs].map((p) => ({ l: p.x - 11, r: p.x + 11, t: p.y - 11, b: p.y + 11 }))}
        {@const imgText = (i: number) => {
          const base = stage === 1 ? `e${sub(i)}` : stage === 2 ? `σ${sub(i)}e${sub(i)}` : `σ${sub(i)}u${sub(i)}`;
          return Math.hypot(imgs[i].x - o.x, imgs[i].y - o.y) < 1 ? `${base} = 0` : base;
        }}
        {@const items = [
          ...[0, 1].map((i) => ({ text: `v${sub(i)}`, x: ins[i].x, y: ins[i].y, ang: dir(o, ins[i]), size: 21 })),
          ...(stage === 1 || stage === 2 || stage === 3
            ? [0, 1].map((i) => ({ text: imgText(i), x: imgs[i].x, y: imgs[i].y, ang: dir(o, imgs[i]), size: 21 }))
            : []),
        ]}
        <!-- every text label is drawn last, on top of all shapes -->
        {#each placeLabels(items, s, [...tickRects(s, [-R, R], [-R, R])], marks) as l, i (i)}
          {@const second = l.text.includes('₂')}
          <rect class="lbl-bg" x={l.rect.l + 1} y={l.rect.t + 2} width={l.rect.r - l.rect.l - 2} height={l.rect.b - l.rect.t - 4} rx="4" />
          <text class={`lbl ${second ? 'c2t' : 'c1t'}`} x={l.x} y={l.y} text-anchor="middle"
            fill={second ? 'var(--c-second)' : 'var(--c-value)'} data-testid="sv-label">{l.text}</text>
        {/each}
      {/snippet}
    </Plot>
  </div>

  <div class="widget-row">
    <button class="btn btn-small" type="button" data-testid="sv-stage0" onclick={() => goTo(0)}>Start</button>
    <button class="btn btn-small" type="button" data-testid="sv-stage1" onclick={() => goTo(1)}>1: Vᵀ</button>
    <button class="btn btn-small" type="button" data-testid="sv-stage2" onclick={() => goTo(2)}>2: Σ</button>
    <button class="btn btn-small" type="button" data-testid="sv-stage3" onclick={() => goTo(3)}>3: U</button>
    <button class="btn btn-small" type="button" data-testid="sv-play" aria-pressed={playing} onclick={play}>{playing ? 'Stop' : 'Play all'}</button>
  </div>
  <div class="sliders one">
    <Slider label="Stage" bind:value={stage} min={0} max={3} step={0.01} format={stageName} oninput={slide} />
  </div>
  <p class="widget-hint stagetext" data-testid="sv-stage-text" aria-live="polite">{stageText}</p>

  <div class="widget-row">
    {#each labelsBtn as [k, name] (k)}
      <button class="btn btn-small" type="button" data-testid={`sv-${k}`} onclick={() => preset(k)}>{name}</button>
    {/each}
  </div>
  <div class="sliders">
    <Slider label="A₁₁" bind:value={a} min={-ELIM} max={ELIM} step={0.01} digits={3} />
    <Slider label="A₁₂" bind:value={b} min={-ELIM} max={ELIM} step={0.01} digits={3} />
    <Slider label="A₂₁" bind:value={c} min={-ELIM} max={ELIM} step={0.01} digits={3} />
    <Slider label="A₂₂" bind:value={d} min={-ELIM} max={ELIM} step={0.01} digits={3} />
  </div>

  <div class="readouts two">
    <div class="full mat" data-testid="sv-matrix" aria-label="The matrix">
      <span class="eq"><b>A</b> =</span>
      <span class="brk">
        <span>{fmt(a, 3)}</span><span>{fmt(b, 3)}</span>
        <span>{fmt(c, 3)}</span><span>{fmt(d, 3)}</span>
      </span>
    </div>
    <div class="full" data-testid="sv-sigma"><strong>σ₁ = {g(F.s1)}, σ₂ = {g(F.s2)}</strong> ({F.kind === 'zero' ? 'rank 0' : F.kind === 'rank1' ? 'rank 1' : 'rank 2'}; σ₁σ₂ = {g(F.s1 * F.s2)} = |det A| = {g(Math.abs(a * d - b * c))})</div>
    <div class="full" data-testid="sv-v1">v₁ = {pair(F.v1)}, v₂ = {pair(F.v2)} (perpendicular; the signs of a pair can be flipped together with its u)</div>
    <div class="full" data-testid="sv-u1">u₁ = {pair(F.u1)}, u₂ = {pair(F.u2)}</div>
    <div class="full" data-testid="sv-check1">Check: <b>A</b>v₁ = {pair(Av(F.v1))} = σ₁u₁ = {g(F.s1)} × {pair(F.u1)}</div>
    <div class="full" data-testid="sv-check2">Check: <b>A</b>v₂ = {pair(Av(F.v2))} = σ₂u₂ = {g(F.s2)} × {pair(F.u2)}</div>
  </div>
  <p class="status" data-testid="sv-status" data-state={info.state} data-refl={String(F.refl)} aria-live="polite">{info.text}</p>
  <p class="widget-hint">Dashed grey circle: the unit circle (the input). Thick blue curve: its image, an ellipse. The <span class="c-value">blue</span> arrows are <b>v₁</b> (thin, on the circle) and its image; the <span class="c-second">pink</span> arrows are <b>v₂</b> and its image. Thin blue lines: the grid after the current stage; grey lines: the original grid. Use the stage buttons or the slider to apply Vᵀ, then Σ, then U. Entries are shown rounded to 3 decimals; the signs of v and u pairs are a choice.</p>
</div>

<style>
  .square { max-width: 520px; margin: 0 auto; }
  .orig line { stroke: var(--c-grid); stroke-width: 1; }
  .warp line { stroke: var(--c-value); stroke-width: 1; opacity: 0.28; }
  .warp line.axis { stroke-width: 2; opacity: 0.5; }
  .circ { fill: none; stroke: var(--c-neutral); stroke-width: 1.75; stroke-dasharray: 5 4; }
  .ell { fill: color-mix(in srgb, var(--c-value) 10%, transparent); stroke: var(--c-value); stroke-width: 3; stroke-linejoin: round; }
  .vin { stroke-width: 2; stroke-linecap: round; opacity: 0.85; }
  .vhead { opacity: 0.85; }
  .vimg { stroke-width: 3.5; stroke-linecap: round; }
  .c1 { stroke: var(--c-value); fill: var(--c-value); }
  .c2 { stroke: var(--c-second); fill: var(--c-second); }
  .vin.c1, .vin.c2 { fill: none; }
  .vhead.c1, .vhead.c2, .fill.c1, .fill.c2 { stroke: none; }
  .lbl-bg { fill: var(--bg-elev); opacity: 0.8; pointer-events: none; }
  .lbl { pointer-events: none; font-weight: 800; font-style: italic; paint-order: stroke; stroke: var(--bg-elev); stroke-width: 5px; stroke-linejoin: round; word-spacing: 0.25em; font-size: 16px; }
  .sliders { display: grid; grid-template-columns: 1fr 1fr; gap: 0.2rem 1rem; margin-top: 0.6rem; }
  .sliders.one { grid-template-columns: 1fr; }
  .stagetext { margin-top: 0.3rem; }
  .mat { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem 0.9rem; }
  .brk { display: inline-grid; grid-template-columns: repeat(2, minmax(3.2rem, auto)); gap: 0.1rem 0.9rem; padding: 0.2rem 0.7rem; border-left: 2px solid var(--text); border-right: 2px solid var(--text); border-radius: 6px; text-align: right; font-weight: 700; }
  .c-value { color: var(--c-value); font-weight: 700; }
  .c-second { color: var(--c-second); font-weight: 700; }
</style>
