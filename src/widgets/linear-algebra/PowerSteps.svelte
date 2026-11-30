<script lang="ts">
  // P1.B12: repeated application. Apply the same 2x2 matrix k times to x and watch A^k x swing toward the
  // eigen-direction with the largest |eigenvalue| while its length is multiplied by about |lambda| per step.
  import Plot from '../kit/Plot.svelte';
  import Slider from '../kit/Slider.svelte';
  import { draggable } from '../kit/drag';
  import { arrowGeometry, clamp, fmt, snap } from '../kit/math';
  import { placeLabels, tickRects } from './labels';
  import { eigen2, g, g3, sinTo, type V } from './eigen';

  // Start: the symmetric matrix of P1.B8 (eigenvalues 3 and 1) and x = (1, 0), as in the lesson.
  let a = $state(2);
  let b = $state(1);
  let c = $state(1);
  let d = $state(2);
  let x0 = $state<V>({ x: 1, y: 0 });
  let k = $state(2);
  let unit = $state(false);
  let snapOn = $state(true);

  const ELIM = 3;
  const XLIM = 3;
  const KMAX = 10;

  const T = (p: V): V => ({ x: a * p.x + b * p.y, y: c * p.x + d * p.y });
  const E = $derived(eigen2(a, b, c, d));
  const xs = $derived.by(() => {
    const out: V[] = [x0];
    for (let i = 0; i < KMAX; i++) out.push(T(out[i]));
    return out;
  });
  const len = (p: V) => Math.hypot(p.x, p.y);
  const xk = $derived(xs[k]);
  const L0 = $derived(len(x0));

  // which real eigen-direction (if any) wins as k grows
  const dom = $derived.by(() => {
    if (E.kind !== 'two') return null;
    if (Math.abs(Math.abs(E.lam1) - Math.abs(E.lam2)) <= 1e-9 * Math.max(Math.abs(E.lam1), Math.abs(E.lam2), 1e-300)) return null;
    return Math.abs(E.lam1) > Math.abs(E.lam2) ? 0 : 1;
  });
  const small = (lam: number) => Math.abs(lam) <= 1e-9 * Math.sqrt(Math.max(E.s2, 1e-300));
  const angDom = $derived.by(() => {
    if (dom === null || len(xk) < 1e-12) return null;
    return (Math.asin(Math.min(1, sinTo(xk, E.dirs[dom].u))) * 180) / Math.PI;
  });
  const ratio = $derived(k >= 1 && len(xs[k - 1]) > 1e-12 ? len(xk) / len(xs[k - 1]) : null);

  const MANT = [1, 1.4, 2, 3, 5, 7];
  const STEPS = [2.5, 3.5, 5, 7, ...Array.from({ length: 9 }, (_, j) => MANT.map((m) => m * 10 ** (j + 1))).flat()];
  const R = $derived.by(() => {
    if (unit) return 2.5;
    const m = Math.max(...xs.slice(0, k + 1).flatMap((p) => [Math.abs(p.x), Math.abs(p.y)]), 1);
    return STEPS.find((L) => m * 1.08 + 0.5 <= L) ?? STEPS[STEPS.length - 1];
  });
  // In "direction only" mode every point is shown at length 1.
  const shown = (p: V): V => {
    if (!unit) return p;
    const l = len(p);
    return l < 1e-12 ? { x: 0, y: 0 } : { x: p.x / l, y: p.y / l };
  };

  const sup = (n: number) => String(n).replace(/\d/g, (ch) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[+ch]);
  const nameK = (i: number) => (i === 0 ? 'x' : i === 1 ? 'Ax' : `A${sup(i)}x`);
  // vectors and lengths keep 7 significant digits, so whole numbers such as 29525 are shown exactly
  const h = (v: number) => (Math.abs(v) < 1e-12 ? '0' : String(+v.toPrecision(7)).replace('-', '−'));
  const pair = (p: V) => `(${h(p.x)}, ${h(p.y)})`;

  type State = 'zero' | 'scalar' | 'complex' | 'repeated' | 'tie' | 'onfirst' | 'onsecond' | 'mix';
  const info = $derived.by((): { state: State; text: string } => {
    if (L0 < 1e-9) return { state: 'zero', text: 'x is the zero vector, and A·0 = 0, so every power gives 0. Drag x away from the origin.' };
    if (E.kind === 'scalar') {
      const l = E.lam1;
      if (small(l)) return { state: 'scalar', text: 'A is the zero matrix: x is sent to the origin in one step.' };
      return { state: 'scalar', text: `A = ${g(l)}·I multiplies every vector by ${g(l)}, so after ${k} steps x has been multiplied by ${l < 0 ? '(' + g(l) + ')' : g(l)}^${k} = ${g(l ** k)}. The direction never changes${l < 0 ? ' (it only flips sides at every step, because λ is negative)' : ''}.` };
    }
    if (E.kind === 'complex') {
      const rho = Math.sqrt(E.det);
      const th = (Math.atan2(E.im, E.lam1) * 180) / Math.PI;
      const trend = rho > 1 + 1e-9 ? 'growing' : rho < 1 - 1e-9 ? 'shrinking' : 'neither growing nor shrinking, on average';
      return { state: 'complex', text: `No real eigen-directions, so no direction wins: x keeps turning, by about ${fmt(th, 1)}° per step on average (the angle of the complex eigenvalue), and its size changes by roughly the factor |λ| = ${g(rho)} per step over many steps: ${trend}.` };
    }
    if (E.kind === 'repeated') {
      const l = E.lam1;
      if (small(l)) return { state: 'repeated', text: 'λ = 0 is repeated and there is only one eigen-direction, so A² is the zero matrix: after at most two steps x is sent to the origin.' };
      const on = E.dirs.length > 0 && sinTo(x0, E.dirs[0].u) <= 1e-9;
      if (on) return { state: 'repeated', text: `x is on the one eigen-direction (green), so each step just multiplies it by λ = ${g(l)} and it stays on the line.` };
      return { state: 'repeated', text: `Only one eigen-direction (a defective matrix, like a shear). Each step multiplies x by λ = ${g(l)} and also pushes it along the green line, so x creeps toward that line only slowly. ${Math.abs(Math.abs(l) - 1) < 1e-9 ? 'Even though |λ| = 1 the length keeps growing, roughly in proportion to k.' : Math.abs(l) > 1 ? 'Since |λ| is more than 1, the length grows.' : 'Since |λ| is less than 1, the length shrinks in the long run (it can grow for a few steps first).'}` };
    }
    if (dom === null) {
      return { state: 'tie', text: `The two eigenvalues, ${g(E.lam1)} and ${g(E.lam2)}, have the same size, so neither part of x wins: both parts are multiplied by the same factor ${g(Math.abs(E.lam1))} each step (so x ${Math.abs(E.lam1) > 1 + 1e-9 ? 'grows' : Math.abs(E.lam1) < 1 - 1e-9 ? 'shrinks' : 'keeps its size'}) and x does not settle toward one direction.` };
    }
    const dl = E.dirs[dom].lam;
    const ol = E.dirs[1 - dom].lam;
    const onDom = sinTo(x0, E.dirs[dom].u) <= 1e-9;
    const onOth = sinTo(x0, E.dirs[1 - dom].u) <= 1e-9;
    if (onDom) return { state: 'onfirst', text: `x is exactly on the dominant eigen-direction (λ = ${g(dl)}), so each step just multiplies it by ${g(dl)} and it never leaves the line.` };
    if (onOth) return { state: 'onsecond', text: `x is exactly on the other eigen-direction (λ = ${g(ol)}), so each step just multiplies it by ${g(ol)} and it never swings toward the line with the larger |λ|. Move x off that line and it will.` };
    const rho = Math.abs(dl);
    const trend = Math.abs(rho - 1) < 1e-9 ? 'neither grows nor shrinks' : rho > 1 ? 'grows' : 'shrinks toward the origin';
    return { state: 'mix', text: `x is a mix of the two eigen-directions. Each step multiplies the part along the solid green line by λ = ${g(dl)} and the other part by ${g(ol)}. Since |${g(dl)}| is bigger than |${g(ol)}|, the first part wins: x swings toward the solid green line${angDom !== null ? ` (after ${k} step${k === 1 ? '' : 's'} it is ${fmt(angDom, 1)}° from it)` : ''}, and the length is multiplied by about |λ| = ${g(rho)} per step, so it ${trend}.${dl < 0 ? ' Because λ is negative, x also flips to the other side of the origin at every step.' : ''}` };
  });

  const eigText = $derived.by(() => {
    if (E.kind === 'complex') return `λ = ${g(E.lam1)} ± ${g(E.im)}i (complex), |λ| = ${g(Math.sqrt(E.det))}`;
    if (E.kind === 'scalar') return `λ = ${g(E.lam1)}, twice`;
    if (E.kind === 'repeated') return `λ = ${g(E.lam1)}, repeated`;
    return `λ₁ = ${g(E.lam1)}, λ₂ = ${g(E.lam2)}`;
  });

  const c30 = Math.cos(Math.PI / 6);
  const s30 = Math.sin(Math.PI / 6);
  const presets: Record<string, [number, number, number, number]> = {
    lesson: [2, 1, 1, 2],
    grow: [0.85, 0.35, 0.35, 0.85],
    shrink: [0.5, 0.25, 0.25, 0.5],
    flip: [-0.35, -0.85, -0.85, -0.35],
    shear: [1, 1, 0, 1],
    spiral: [0.9 * c30, -0.9 * s30, 0.9 * s30, 0.9 * c30],
    refl: [0, 1, 1, 0],
  };
  const btns: [string, string][] = [
    ['lesson', 'Lesson matrix (3 and 1)'], ['grow', 'Growing (1.2 and 0.5)'], ['shrink', 'Shrinking (0.75 and 0.25)'],
    ['flip', 'Flipping (−1.2 and 0.5)'], ['shear', 'Shear'], ['spiral', 'Spiral (0.9 × rotate 30°)'], ['refl', 'Reflect'],
  ];
  function preset(name: string) {
    [a, b, c, d] = presets[name];
  }

  const placeX = (px: number, py: number) => {
    const s = snapOn ? 0.25 : 0.01;
    x0 = { x: clamp(snap(px, s), -XLIM, XLIM), y: clamp(snap(py, s), -XLIM, XLIM) };
  };
  function keyMove(e: KeyboardEvent) {
    const moves: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };
    const m = moves[e.key];
    if (!m) return;
    e.preventDefault();
    const step = snapOn ? 0.25 : 0.05;
    const gr = (t: number) => (snapOn ? Math.round(t / step) * step : t);
    x0 = { x: clamp(+gr(x0.x + m[0] * step).toFixed(3), -XLIM, XLIM), y: clamp(+gr(x0.y + m[1] * step).toFixed(3), -XLIM, XLIM) };
  }
  const cid = `ps-${Math.random().toString(36).slice(2, 8)}`;
</script>

<div class="widget ps-widget">
  <p class="widget-title">Apply the matrix again and again</p>
  <div class="square">
    <Plot x={[-R, R]} y={[-R, R]} aspect={1} maxHeight={520} axesAtZero grid={false} pad={{ top: 10, right: 10, bottom: 10, left: 10 }}
      label={`The matrix with first row ${fmt(a, 3)}, ${fmt(b, 3)} and second row ${fmt(c, 3)}, ${fmt(d, 3)}, with ${eigText}, applied ${k} times to x = (${fmt(x0.x)}, ${fmt(x0.y)}) gives ${nameK(k)} = ${pair(xk)}. ${info.text}`}>
      {#snippet children(s)}
        {@const P = (p: V) => ({ x: s.sx(shown(p).x), y: s.sy(shown(p).y) })}
        {@const o = { x: s.sx(0), y: s.sy(0) }}
        {@const arrow = (p: V, q: V, head = 12) => arrowGeometry(p.x, p.y, q.x, q.y, head)}
        {@const dir = (p: V, q: V) => (Math.hypot(q.x - p.x, q.y - p.y) < 1 ? -Math.PI / 4 : Math.atan2(q.y - p.y, q.x - p.x))}
        {@const reach = (dp: V, m: number) => {
          let t = Infinity;
          if (dp.x > 1e-9) t = Math.min(t, (s.box.right - m - o.x) / dp.x);
          else if (dp.x < -1e-9) t = Math.min(t, (s.box.left + m - o.x) / dp.x);
          if (dp.y > 1e-9) t = Math.min(t, (s.box.bottom - m - o.y) / dp.y);
          else if (dp.y < -1e-9) t = Math.min(t, (s.box.top + m - o.y) / dp.y);
          return t;
        }}
        <clipPath id={cid}><rect x={s.box.left} y={s.box.top} width={Math.max(0, s.box.right - s.box.left)} height={Math.max(0, s.box.bottom - s.box.top)} /></clipPath>

        <g class="orig">
          {#each [-8, -7, -6, -5, -4, -3, -2, -1, 1, 2, 3, 4, 5, 6, 7, 8].filter((q) => Math.abs(q) < R) as q (q)}
            <line x1={s.sx(q)} x2={s.sx(q)} y1={s.box.top} y2={s.box.bottom} />
            <line y1={s.sy(q)} y2={s.sy(q)} x1={s.box.left} x2={s.box.right} />
          {/each}
        </g>

        <!-- the eigen-directions: the solid one is the dominant (largest |λ|) one -->
        {#each E.dirs as dr, i (i)}
          {@const dp = { x: dr.u.x, y: -dr.u.y }}
          {@const tp = reach(dp, 2)}
          {@const tm = reach({ x: -dp.x, y: -dp.y }, 2)}
          <line class={`eigline ${dom !== null && i !== dom ? 'second' : ''}`} data-testid={`ps-line-${i + 1}`}
            x1={o.x - dp.x * tm} y1={o.y - dp.y * tm} x2={o.x + dp.x * tp} y2={o.y + dp.y * tp} />
        {/each}

        <!-- the trail x, Ax, A²x, ... up to A^k x -->
        <polyline class="trail" points={xs.slice(0, k + 1).map((p) => `${P(p).x},${P(p).y}`).join(' ')} />
        {#each xs.slice(0, k) as p, i (i)}
          <circle cx={P(p).x} cy={P(p).y} r="3.5" class="trail-dot" />
        {/each}
        {@const Xk = P(xk)}
        {@const gk = arrow(o, Xk, 12)}
        {#if k > 0}
          <line {...gk.shaft} class="karrow" />
          <polygon points={gk.head} fill="var(--c-second)" />
          <circle cx={Xk.x} cy={Xk.y} r="4.5" fill="var(--c-second)" data-testid="ps-xk-dot" />
        {/if}
        <circle cx={o.x} cy={o.y} r="3.5" fill="var(--text)" />

        {@const X0 = P(x0)}
        <g class="handle" tabindex="0" role="button" data-testid="ps-handle-x"
          aria-label={`The starting vector x at (${fmt(x0.x)}, ${fmt(x0.y)}). Drag, or use the arrow keys.`}
          onkeydown={keyMove}
          {@attach draggable(() => s, placeX)}>
          <circle cx={X0.x} cy={X0.y} r="22" fill="transparent" />
          <circle class="handle-ring" cx={X0.x} cy={X0.y} r="8" fill="var(--bg-elev)" stroke="var(--c-value)" stroke-width="2.5" />
        </g>

        {@const marks = [o, X0, ...(k > 0 ? [Xk] : [])].map((p) => ({ l: p.x - 11, r: p.x + 11, t: p.y - 11, b: p.y + 11 }))}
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
          { text: 'x', x: X0.x, y: X0.y, ang: dir(o, X0), size: 21 },
          ...(k > 0 ? [{ text: nameK(k), x: Xk.x, y: Xk.y, ang: dir(o, Xk), size: 21 }] : []),
          ...E.dirs.map((dr, i) => lamItem(E.kind === 'repeated' ? `λ = ${g3(dr.lam)}` : `λ${i === 0 ? '₁' : '₂'} = ${g3(dr.lam)}`, dr)),
        ]}
        {#each placeLabels(items, s, [...tickRects(s, [-R, R], [-R, R]), ...marks]) as l, i (i)}
          <rect class="lbl-bg" x={l.rect.l + 1} y={l.rect.t + 2} width={l.rect.r - l.rect.l - 2} height={l.rect.b - l.rect.t - 4} rx="4" />
          <text class={`lbl l${i}`} x={l.x} y={l.y} text-anchor="middle"
            fill={i === 0 ? 'var(--c-value)' : i === 1 && k > 0 ? 'var(--c-second)' : 'var(--c-good)'}
            data-testid={`ps-label-${i}`}>{l.text}</text>
        {/each}
      {/snippet}
    </Plot>
  </div>

  <div class="widget-row">
    {#each btns as [name, text] (name)}
      <button class="btn btn-small" type="button" data-testid={`ps-${name}`} onclick={() => preset(name)}>{text}</button>
    {/each}
  </div>

  <div class="sliders">
    <Slider label="A₁₁" bind:value={a} min={-ELIM} max={ELIM} step={0.01} digits={3} />
    <Slider label="A₁₂" bind:value={b} min={-ELIM} max={ELIM} step={0.01} digits={3} />
    <Slider label="A₂₁" bind:value={c} min={-ELIM} max={ELIM} step={0.01} digits={3} />
    <Slider label="A₂₂" bind:value={d} min={-ELIM} max={ELIM} step={0.01} digits={3} />
  </div>
  <div class="steps">
    <Slider label="Number of steps k" bind:value={k} min={0} max={KMAX} step={1} digits={0} />
  </div>

  <div class="readouts two">
    <div class="full" data-testid="ps-eigs">eigenvalues: <strong>{eigText}</strong></div>
    <div class="full" data-testid="ps-x"><b>x</b> = {pair(x0)}</div>
    <div class="full" data-testid="ps-xk"><b>{nameK(k)}</b> = {pair(xk)}, length = {h(len(xk))}</div>
    <div class="full" data-testid="ps-ratio">{#if ratio !== null}length of {nameK(k)} ÷ length of {nameK(k - 1)} = <strong>{g(ratio)}</strong>{:else}(take at least one step to see the length ratio){/if}</div>
    <div class="full" data-testid="ps-angle">{#if angDom !== null}angle between {nameK(k)} and the solid green line = <strong>{fmt(angDom, 1)}°</strong>{:else if E.kind === 'complex'}no real eigen-direction, so no green line to approach{:else}no single dominant eigen-direction{/if}</div>
  </div>
  <p class="status" data-testid="ps-status" data-state={info.state} aria-live="polite">{info.text}</p>

  <div class="widget-row">
    <label class="chk"><input type="checkbox" bind:checked={unit} data-testid="ps-unit" /> Direction only (show every point at length 1)</label>
    <label class="chk"><input type="checkbox" bind:checked={snapOn} /> Snap x to grid</label>
  </div>
  <p class="widget-hint">The <span class="c-value">blue</span> handle is the start <b>x</b> (drag it, or use the arrow keys). Grey dots: the earlier steps, joined by a line. The <span class="c-second">pink</span> arrow is the latest result. <span class="c-good">Green</span> lines: the eigen-directions, the solid one for the larger |λ|. In “direction only” mode the true lengths are still in the readout.</p>
</div>

<style>
  .square { max-width: 520px; margin: 0 auto; }
  .orig line { stroke: var(--c-grid); stroke-width: 1; }
  .eigline { stroke: var(--c-good); stroke-width: 3.5; stroke-linecap: round; opacity: 0.9; }
  .eigline.second { stroke-dasharray: 11 6; opacity: 0.8; }
  .trail { fill: none; stroke: var(--c-neutral); stroke-width: 1.75; stroke-linejoin: round; }
  .trail-dot { fill: var(--c-neutral); }
  .karrow { stroke: var(--c-second); stroke-width: 3.5; stroke-linecap: round; }
  .lbl-bg { fill: var(--bg-elev); opacity: 0.8; pointer-events: none; }
  .lbl { pointer-events: none; font-weight: 800; font-style: italic; paint-order: stroke; stroke: var(--bg-elev); stroke-width: 5px; stroke-linejoin: round; word-spacing: 0.25em; font-size: 14px; }
  .l0, .l1 { font-size: 16px; }
  .sliders { display: grid; grid-template-columns: 1fr 1fr; gap: 0.2rem 1rem; margin-top: 0.6rem; }
  .steps { margin-top: 0.3rem; }
  .c-value { color: var(--c-value); }
  .c-second { color: var(--c-second); }
  .c-good { color: var(--c-good); font-weight: 700; }
  .chk { display: inline-flex; align-items: center; gap: 0.4rem; font-size: 0.9rem; min-height: 36px; cursor: pointer; }
  .chk input { width: 1.1rem; height: 1.1rem; accent-color: var(--accent); }
</style>
