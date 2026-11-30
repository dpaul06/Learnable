<script lang="ts">
  // P1.B12: eigen-directions of a 2x2 matrix. The matrix warps the grid; the lines that the warp only
  // stretches, flips or squashes (the eigen-directions) are drawn in green with their eigenvalues. A test
  // vector v and its image Av are drawn together, and the status says when Av = lambda v.
  import Plot from '../kit/Plot.svelte';
  import Slider from '../kit/Slider.svelte';
  import { draggable } from '../kit/drag';
  import { arrowGeometry, clamp, fmt, snap } from '../kit/math';
  import { placeLabels, tickRects } from './labels';
  import { eigen2, g, g3, pretty, sinTo, type V } from './eigen';

  // The matrix is [[a, b], [c, d]]. Start: the symmetric matrix of P1.B8, with eigenvalues 3 and 1.
  let a = $state(2);
  let b = $state(1);
  let c = $state(1);
  let d = $state(2);
  let v = $state<V>({ x: 1.5, y: 0.5 });
  let snapOn = $state(true);
  const cid = `ew-${Math.random().toString(36).slice(2, 8)}`;

  const ELIM = 3; // matrix entries stay within -3..3
  const VLIM = 3.5;

  const T = (p: V): V => ({ x: a * p.x + b * p.y, y: c * p.x + d * p.y });
  const Av = $derived(T(v));
  const E = $derived(eigen2(a, b, c, d));
  const vlen = $derived(Math.hypot(v.x, v.y));
  const Avlen = $derived(Math.hypot(Av.x, Av.y));

  // Zoom out in steps, only as far as needed to keep v and Av inside (Av is clipped if it is still too far).
  const STEPS = [2.5, 3.5, 5, 7, 9];
  const R = $derived.by(() => {
    const m = Math.max(Math.abs(v.x), Math.abs(v.y), Math.abs(Av.x), Math.abs(Av.y), 1);
    return STEPS.find((L) => m + 0.5 <= L) ?? STEPS[STEPS.length - 1];
  });

  const n = (t: number) => (t < 0 ? `(${fmt(t, 3)})` : fmt(t, 3));
  const pair = (p: V) => `(${fmt(p.x, 3)}, ${fmt(p.y, 3)})`;
  const sub = (i: number) => (i === 0 ? '₁' : '₂');
  const small = (lam: number) => Math.abs(lam) <= 1e-9 * Math.sqrt(Math.max(E.s2, 1e-300));

  // Which eigen-direction (if any) is v on? 'exact' when the sine of the angle is at rounding level.
  const hit = $derived.by(() => {
    if (vlen < 1e-9) return null;
    let best: { i: number; s: number } | null = null;
    E.dirs.forEach((dr, i) => {
      const s = sinTo(v, dr.u);
      if (s <= 0.035 && (!best || s < best.s)) best = { i, s };
    });
    return best as { i: number; s: number } | null;
  });
  const exact = $derived(hit !== null && hit.s <= 1e-9);
  const turn = $derived.by(() => {
    if (vlen < 1e-9 || Avlen < 1e-9) return 0;
    return (Math.atan2(v.x * Av.y - v.y * Av.x, v.x * Av.x + v.y * Av.y) * 180) / Math.PI;
  });

  const effect = (lam: number, almost: boolean) => {
    const same = almost ? 'almost the same way' : 'the same way';
    if (small(lam)) return `Av = 0·v: v is squashed onto the origin. Eigenvalue 0 is allowed (the matrix squashes this direction), but the zero vector itself is never an eigenvector.`;
    if (Math.abs(lam - 1) < 1e-9) return `v is not changed at all: same direction, same length.`;
    if (lam > 1) return `v is stretched to ${g(lam)} times its length, pointing ${same}.`;
    if (lam > 0) return `v is shrunk to ${g(lam)} times its length, pointing ${same}.`;
    if (Math.abs(lam + 1) < 1e-9) return `v is flipped: it ends up on the same line but on the other side of the origin, with the same length.`;
    return `v is flipped (it ends up on the same line, on the other side of the origin) and made ${g(-lam)} times as long.`;
  };

  type State = 'zero' | 'every' | 'complex' | 'on' | 'almost' | 'off';
  const info = $derived.by((): { state: State; lam?: number; text: string } => {
    if (vlen < 1e-9)
      return { state: 'zero', text: 'v is the zero vector. A·0 = 0 for every matrix, so the zero vector is never counted as an eigenvector: an eigenvector must be non-zero. Drag v away from the origin.' };
    if (E.kind === 'scalar') {
      const lam = E.lam1;
      if (small(lam)) return { state: 'every', lam, text: 'A is the zero matrix: every non-zero v is sent to the origin, so every direction is an eigen-direction, all with λ = 0.' };
      return { state: 'every', lam, text: `A = ${g(lam)}·I scales every vector by the same number, so every direction is an eigen-direction: Av = λv with λ = ${g(lam)} for every v, including this one. ${effect(lam, false)}` };
    }
    if (E.kind === 'complex')
      return { state: 'complex', text: `No real eigen-directions: the map turns every direction, so Av never lies on the line through v (here Av is v turned by ${fmt(Math.abs(turn), 1)}° ${turn >= 0 ? 'counterclockwise' : 'clockwise'}, and rescaled). The eigenvalues are complex numbers.` };
    if (hit) {
      const lam = E.dirs[hit.i].lam;
      const only = E.kind === 'repeated' ? ' This is the only eigen-direction of this matrix.' : '';
      if (exact) return { state: 'on', lam, text: `v is on eigen-direction ${E.kind === 'repeated' ? '' : hit.i + 1 + ' '}(green): Av = λv with λ = ${g(lam)}. ${effect(lam, false)}${only}` };
      const deg = (Math.asin(Math.min(1, hit.s)) * 180) / Math.PI;
      return { state: 'almost', lam, text: `v is within ${fmt(deg, 1)}° of an eigen-direction (green), so Av is almost λv with λ = ${g(lam)}. Drag v exactly onto the green line, or press the button below, to see Av = λv exactly.` };
    }
    const where = E.kind === 'repeated' ? 'the one eigen-direction' : 'an eigen-direction';
    return { state: 'off', text: `v is not on ${where}, so Av points a different way: Av is v turned by ${fmt(Math.abs(turn), 1)}° ${turn >= 0 ? 'counterclockwise' : 'clockwise'} and rescaled. The grid line through v is not kept on its line.` };
  });

  const eigText = $derived.by(() => {
    if (E.kind === 'complex') return `λ = ${g(E.lam1)} ± ${g(E.im)}i (a complex pair, size ${g(Math.sqrt(E.det))}), no real eigenvalues`;
    if (E.kind === 'scalar') return `λ = ${g(E.lam1)}, twice (A is ${g(E.lam1)} times the identity)`;
    if (E.kind === 'repeated') return `λ = ${g(E.lam1)}, repeated (twice)`;
    return `λ₁ = ${g(E.lam1)}, λ₂ = ${g(E.lam2)}`;
  });
  const term = (coef: number, sym: string, first = false) => {
    if (Math.abs(coef) < 1e-12) return '';
    const sgn = coef < 0 ? '−' : first ? '' : '+';
    const mag = Math.abs(coef);
    const body = sym && Math.abs(mag - 1) < 1e-12 ? sym : g(mag) + sym;
    return `${first ? sgn : ' ' + sgn + ' '}${body}`;
  };
  const charEq = $derived(`λ²${term(-E.tr, 'λ')}${term(E.det, '')} = 0`);
  const sumProd = $derived.by(() => {
    if (E.kind === 'complex') return `trace = ${g(E.tr)} = 2 × ${g(E.lam1)} (the two eigenvalues add up to it), det = ${g(E.det)} = ${g(E.lam1)}² + ${g(E.im)}² (they multiply to it)`;
    return `trace = ${g(E.tr)} = ${g(E.lam1)} + ${g(E.lam2)}, det = ${g(E.det)} = ${g(E.lam1)} × ${g(E.lam2)}`;
  });

  const dirLines = $derived.by(() =>
    E.dirs.map((dr, i) => {
      const p = pretty(dr.u);
      const ap = T(p);
      return `${E.kind === 'repeated' ? 'the one direction' : 'direction ' + (i + 1)}: ${pair(p)} for λ = ${g(dr.lam)}. Check: A${pair(p)} = ${pair(ap)} = ${n(dr.lam)} × ${pair(p)}`;
    }),
  );

  const c30 = Math.cos(Math.PI / 6);
  const s30 = Math.sin(Math.PI / 6);
  const presets: Record<string, [number, number, number, number]> = {
    sym: [2, 1, 1, 2],
    diag: [2, 0, 0, 0.5],
    tri: [2, 1, 0, 3],
    shear: [1, 1, 0, 1],
    rot: [c30, -s30, s30, c30],
    proj: [0.5, 0.5, 0.5, 0.5],
    refl: [0, 1, 1, 0],
    scal: [2, 0, 0, 2],
  };
  const labelsBtn: [string, string][] = [
    ['sym', 'Symmetric'], ['diag', 'Diagonal'], ['tri', 'Triangular'], ['shear', 'Shear'],
    ['rot', 'Rotate 30°'], ['proj', 'Project'], ['refl', 'Reflect'], ['scal', 'Scale (2I)'],
  ];
  function preset(k: string) {
    [a, b, c, d] = presets[k];
  }
  function snapTo(i: number) {
    const dr = E.dirs[i];
    if (!dr) return;
    const len = vlen < 0.5 ? 1.5 : Math.min(vlen, VLIM);
    const sign = v.x * dr.u.x + v.y * dr.u.y >= 0 ? 1 : -1;
    v = { x: sign * dr.u.x * len, y: sign * dr.u.y * len };
  }

  const placeV = (px: number, py: number) => {
    const s = snapOn ? 0.25 : 0.01;
    v = { x: clamp(snap(px, s), -VLIM, VLIM), y: clamp(snap(py, s), -VLIM, VLIM) };
  };
  function keyMove(e: KeyboardEvent) {
    const moves: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };
    const m = moves[e.key];
    if (!m) return;
    e.preventDefault();
    const step = snapOn ? 0.25 : 0.05;
    const gr = (t: number) => (snapOn ? Math.round(t / step) * step : t);
    v = { x: clamp(+gr(v.x + m[0] * step).toFixed(3), -VLIM, VLIM), y: clamp(+gr(v.y + m[1] * step).toFixed(3), -VLIM, VLIM) };
  }

  const K = 16;
  const ks = Array.from({ length: 2 * K + 1 }, (_, i) => i - K);
</script>

<div class="widget ew-widget">
  <p class="widget-title">Which directions does the matrix only stretch?</p>
  <div class="square">
    <Plot x={[-R, R]} y={[-R, R]} aspect={1} maxHeight={520} axesAtZero grid={false} pad={{ top: 10, right: 10, bottom: 10, left: 10 }}
      label={`The matrix with first row ${fmt(a, 3)}, ${fmt(b, 3)} and second row ${fmt(c, 3)}, ${fmt(d, 3)} has ${E.kind === 'complex' ? 'no real eigen-directions' : E.kind === 'scalar' ? 'every direction as an eigen-direction' : E.dirs.length === 1 ? 'one eigen-direction' : 'two eigen-directions'}. ${eigText}. The vector v = (${fmt(v.x)}, ${fmt(v.y)}) goes to Av = (${fmt(Av.x, 3)}, ${fmt(Av.y, 3)}). ${info.text}`}>
      {#snippet children(s)}
        {@const P = (p: V) => ({ x: s.sx(p.x), y: s.sy(p.y) })}
        {@const o = P({ x: 0, y: 0 })}
        {@const Vp = P(v)}
        {@const arrow = (p: V, q: V, head = 12) => arrowGeometry(p.x, p.y, q.x, q.y, head)}
        {@const dir = (p: V, q: V) => (Math.hypot(q.x - p.x, q.y - p.y) < 1 ? -Math.PI / 4 : Math.atan2(q.y - p.y, q.x - p.x))}
        {@const m0 = 14}
        {@const clipTip = (q: V) => {
          const dx = q.x - o.x, dy = q.y - o.y;
          let t = 1;
          if (q.x > s.box.right - m0) t = Math.min(t, (s.box.right - m0 - o.x) / dx);
          if (q.x < s.box.left + m0) t = Math.min(t, (s.box.left + m0 - o.x) / dx);
          if (q.y > s.box.bottom - m0) t = Math.min(t, (s.box.bottom - m0 - o.y) / dy);
          if (q.y < s.box.top + m0) t = Math.min(t, (s.box.top + m0 - o.y) / dy);
          return { x: o.x + dx * t, y: o.y + dy * t, cut: t < 1 };
        }}
        {@const AvP = clipTip(P(Av))}
        {@const reach = (dp: V, m: number) => {
          let t = Infinity;
          if (dp.x > 1e-9) t = Math.min(t, (s.box.right - m - o.x) / dp.x);
          else if (dp.x < -1e-9) t = Math.min(t, (s.box.left + m - o.x) / dp.x);
          if (dp.y > 1e-9) t = Math.min(t, (s.box.bottom - m - o.y) / dp.y);
          else if (dp.y < -1e-9) t = Math.min(t, (s.box.top + m - o.y) / dp.y);
          return t;
        }}

        <clipPath id={cid}><rect x={s.box.left} y={s.box.top} width={Math.max(0, s.box.right - s.box.left)} height={Math.max(0, s.box.bottom - s.box.top)} /></clipPath>

        <!-- the original grid, faint -->
        <g class="orig">
          {#each [-8, -7, -6, -5, -4, -3, -2, -1, 1, 2, 3, 4, 5, 6, 7, 8].filter((k) => Math.abs(k) < R) as k (k)}
            <line x1={s.sx(k)} x2={s.sx(k)} y1={s.box.top} y2={s.box.bottom} />
            <line y1={s.sy(k)} y2={s.sy(k)} x1={s.box.left} x2={s.box.right} />
          {/each}
        </g>

        <!-- the warped grid: the image of every grid line -->
        <g class="warp" data-testid="ew-grid" clip-path={`url(#${cid})`}>
          {#each ks as k (k)}
            {@const v1 = P(T({ x: k, y: -K }))}
            {@const v2 = P(T({ x: k, y: K }))}
            {@const h1 = P(T({ x: -K, y: k }))}
            {@const h2 = P(T({ x: K, y: k }))}
            <line x1={v1.x} y1={v1.y} x2={v2.x} y2={v2.y} class:axis={k === 0} />
            <line x1={h1.x} y1={h1.y} x2={h2.x} y2={h2.y} class:axis={k === 0} />
          {/each}
        </g>

        <!-- the eigen-directions: long green lines through the origin -->
        {#each E.dirs as dr, i (i)}
          {@const dp = { x: dr.u.x, y: -dr.u.y }}
          {@const tp = reach(dp, 2)}
          {@const tm = reach({ x: -dp.x, y: -dp.y }, 2)}
          <line class={`eigline ${i === 1 ? 'second' : ''}`} data-testid={`ew-line-${i + 1}`}
            x1={o.x - dp.x * tm} y1={o.y - dp.y * tm} x2={o.x + dp.x * tp} y2={o.y + dp.y * tp} />
        {/each}

        <!-- v (blue, dashed handle) and Av (pink) -->
        {@const gv = arrow(o, Vp, 11)}
        {@const gav = arrow(o, AvP, 13)}
        <line {...gv.shaft} class="varrow" />
        <polygon points={gv.head} fill="var(--c-value)" />
        {#if Avlen > 1e-9}
          <line {...gav.shaft} class="avarrow" />
          <polygon points={gav.head} fill="var(--c-second)" />
        {/if}
        <circle cx={AvP.x} cy={AvP.y} r="4.5" fill="var(--c-second)" data-testid="ew-av-dot" />
        <circle cx={o.x} cy={o.y} r="3.5" fill="var(--text)" />

        <g class="handle" tabindex="0" role="button" data-testid="ew-handle-v"
          aria-label={`The test vector v at (${fmt(v.x)}, ${fmt(v.y)}). Drag, or use the arrow keys.`}
          onkeydown={keyMove}
          {@attach draggable(() => s, placeV)}>
          <circle cx={Vp.x} cy={Vp.y} r="22" fill="transparent" />
          <circle class="handle-ring" cx={Vp.x} cy={Vp.y} r="8" fill="var(--bg-elev)" stroke="var(--c-value)" stroke-width="2.5" />
        </g>

        {@const marks = [o, Vp, AvP].map((p) => ({ l: p.x - 11, r: p.x + 11, t: p.y - 11, b: p.y + 11 }))}
        {@const lamItem = (text: string, dr: { u: V }) => {
          const dp = { x: dr.u.x, y: -dr.u.y };
          // the label goes beside the line, on the side of the plot centre, near the end that points up (or right)
          const up = dp.y < -1e-9 || (Math.abs(dp.y) <= 1e-9 && dp.x > 0) ? 1 : -1;
          const cx = (s.box.left + s.box.right) / 2, cy = (s.box.top + s.box.bottom) / 2;
          const at = (sign: number, f: number) => {
            const d = { x: dp.x * sign, y: dp.y * sign };
            const x = o.x + d.x * reach(d, 4) * f, y = o.y + d.y * reach(d, 4) * f;
            const side = (cx - x) * -d.y + (cy - y) * d.x >= 0 ? 1 : -1;
            return { x, y, ang: Math.atan2(d.x * side, -d.y * side) };
          };
          const main = at(up, 1);
          return { text, ...main, size: 17, alt: [at(up, 0.85), at(up, 0.7), at(up, 0.55), at(up, 0.4), at(-up, 1), at(-up, 0.8), at(-up, 0.6), at(up, 0.25)] };
        }}
        {@const items = [
          ...E.dirs.map((dr, i) => lamItem(E.kind === 'repeated' ? `λ = ${g3(dr.lam)}` : `λ${sub(i)} = ${g3(dr.lam)}`, dr)),
          { text: 'v', x: Vp.x, y: Vp.y, ang: dir(o, Vp), size: 21 },
          { text: Avlen < 1e-9 ? 'Av = 0' : 'Av', x: AvP.x, y: AvP.y, ang: Avlen < 1e-9 ? -Math.PI / 4 : dir(o, AvP), size: 21 },
        ]}
        <!-- every text label is drawn last, on top of all shapes -->
        {#each placeLabels(items, s, [...tickRects(s, [-R, R], [-R, R]), ...marks]) as l, i (i)}
          {@const kind = l.text === 'v' ? 'v' : l.text.startsWith('Av') ? 'av' : 'lam'}
          <rect class="lbl-bg" x={l.rect.l + 1} y={l.rect.t + 2} width={l.rect.r - l.rect.l - 2} height={l.rect.b - l.rect.t - 4} rx="4" />
          <text class={`lbl ${kind}`} x={l.x} y={l.y} text-anchor="middle"
            fill={kind === 'v' ? 'var(--c-value)' : kind === 'av' ? 'var(--c-second)' : 'var(--c-good)'}
            data-testid={`ew-label-${kind}`}>{l.text}</text>
        {/each}
      {/snippet}
    </Plot>
  </div>

  <div class="widget-row">
    {#each labelsBtn as [k, name] (k)}
      <button class="btn btn-small" type="button" data-testid={`ew-${k}`} onclick={() => preset(k)}>{name}</button>
    {/each}
  </div>

  <div class="sliders">
    <Slider label="A₁₁" bind:value={a} min={-ELIM} max={ELIM} step={0.01} digits={3} />
    <Slider label="A₁₂" bind:value={b} min={-ELIM} max={ELIM} step={0.01} digits={3} />
    <Slider label="A₂₁" bind:value={c} min={-ELIM} max={ELIM} step={0.01} digits={3} />
    <Slider label="A₂₂" bind:value={d} min={-ELIM} max={ELIM} step={0.01} digits={3} />
  </div>

  <div class="readouts two">
    <div class="full mat" data-testid="ew-matrix" aria-label="The matrix">
      <span class="eq"><b>A</b> =</span>
      <span class="brk">
        <span>{fmt(a, 3)}</span><span>{fmt(b, 3)}</span>
        <span>{fmt(c, 3)}</span><span>{fmt(d, 3)}</span>
      </span>
    </div>
    <div class="full" data-testid="ew-char">trace = {g(E.tr)}, det = {g(E.det)}, so the characteristic equation is <strong>{charEq}</strong></div>
    <div class="full" data-testid="ew-eigs"><strong>{eigText}</strong></div>
    <div class="full" data-testid="ew-sumprod">{sumProd}</div>
    {#each dirLines as line, i (i)}
      <div class="full" data-testid={`ew-dir-${i + 1}`}>{line}</div>
    {/each}
    {#if E.kind === 'scalar'}
      <div class="full" data-testid="ew-dir-all">every direction is an eigen-direction (nothing is drawn in green because every line would be)</div>
    {:else if E.kind === 'complex'}
      <div class="full" data-testid="ew-dir-none">no real eigen-directions, so no green line</div>
    {/if}
    <div class="full" data-testid="ew-v"><b>v</b> = {pair(v)}, <b>Av</b> = {pair(Av)}</div>
  </div>
  <p class="status" data-testid="ew-status" data-state={info.state} data-lambda={info.lam === undefined ? '' : String(+info.lam.toPrecision(6))} aria-live="polite">{info.text}</p>

  <div class="widget-row">
    <button class="btn btn-small" type="button" data-testid="ew-snap1" disabled={E.dirs.length < 1} onclick={() => snapTo(0)}>Put v on {E.kind === 'repeated' ? 'the eigen-direction' : 'eigen-direction 1'}</button>
    <button class="btn btn-small" type="button" data-testid="ew-snap2" disabled={E.dirs.length < 2} onclick={() => snapTo(1)}>Put v on eigen-direction 2</button>
    <label class="chk"><input type="checkbox" bind:checked={snapOn} data-testid="ew-snapgrid" /> Snap v to grid</label>
  </div>
  <p class="widget-hint">Thin blue lines: the grid after the warp. Grey lines: the original grid. <span class="c-good">Green</span> lines: the eigen-directions (two, one or none), labelled with their eigenvalues. The <span class="c-value">blue</span> arrow is <b>v</b> (drag its tip, or use the arrow keys) and the <span class="c-second">pink</span> arrow is <b>Av</b>. Entries are shown rounded to 3 decimals.</p>
</div>

<style>
  .square { max-width: 520px; margin: 0 auto; }
  .orig line { stroke: var(--c-grid); stroke-width: 1; }
  .warp line { stroke: var(--c-value); stroke-width: 1; opacity: 0.3; }
  .warp line.axis { stroke-width: 2; opacity: 0.55; }
  .eigline { stroke: var(--c-good); stroke-width: 3.5; stroke-linecap: round; opacity: 0.9; }
  .eigline.second { stroke-dasharray: 11 6; }
  .varrow { stroke: var(--c-value); stroke-width: 3.5; stroke-linecap: round; }
  .avarrow { stroke: var(--c-second); stroke-width: 3.5; stroke-linecap: round; }
  .lbl-bg { fill: var(--bg-elev); opacity: 0.8; pointer-events: none; }
  .lbl { pointer-events: none; font-weight: 800; font-style: italic; paint-order: stroke; stroke: var(--bg-elev); stroke-width: 5px; stroke-linejoin: round; word-spacing: 0.25em; font-size: 14px; }
  .lbl.v, .lbl.av { font-size: 16px; }
  .sliders { display: grid; grid-template-columns: 1fr 1fr; gap: 0.2rem 1rem; margin-top: 0.6rem; }
  .mat { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem 0.9rem; }
  .brk { display: inline-grid; grid-template-columns: repeat(2, minmax(3.2rem, auto)); gap: 0.1rem 0.9rem; padding: 0.2rem 0.7rem; border-left: 2px solid var(--text); border-right: 2px solid var(--text); border-radius: 6px; text-align: right; font-weight: 700; }
  .c-value { color: var(--c-value); }
  .c-second { color: var(--c-second); }
  .c-good { color: var(--c-good); font-weight: 700; }
  .chk { display: inline-flex; align-items: center; gap: 0.4rem; font-size: 0.9rem; min-height: 36px; cursor: pointer; }
  .chk input { width: 1.1rem; height: 1.1rem; accent-color: var(--accent); }
</style>
