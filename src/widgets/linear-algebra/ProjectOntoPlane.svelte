<script lang="ts">
  // P1.B11: a point b off a plane (or a line) in 3-D. Its perpendicular drop p is the closest point of the plane,
  // and the error e = b - p meets the plane at a right angle. A plain SVG projection, like SpanIn3D (P1.B7).
  import Slider from '../kit/Slider.svelte';
  import { arrowGeometry, fmt, clamp, snap } from '../kit/math';
  import { placeLabels, type LabelIn, type Rect } from './labels';
  import type { Scales } from '../kit/Plot.svelte';

  type V3 = [number, number, number];
  type Key = 'line' | 'plane' | 'ortho' | 'fit';
  type View = { yaw: number; tilt: number };
  const PRESETS: Record<Key, { name: string; cols: V3[]; colText: string[]; b: V3; inPlane: V3; perp: V3; view: View }> = {
    line: { name: 'A line (y = x on the floor)', cols: [[1, 1, 0]], colText: ['(1, 1, 0)'], b: [3, 1, 2], inPlane: [2, 2, 0], perp: [1, -1, 2], view: { yaw: 125, tilt: 35 } },
    plane: { name: 'The plane of P1.B7', cols: [[1, 0, 1], [0, 1, 1]], colText: ['(1, 0, 1)', '(0, 1, 1)'], b: [0, 1, 4], inPlane: [1, 2, 3], perp: [1, 1, -1], view: { yaw: 95, tilt: 25 } },
    ortho: { name: 'Orthonormal columns (P1.B10)', cols: [[1 / 3, 2 / 3, 2 / 3], [2 / 3, -2 / 3, 1 / 3]], colText: ['(1, 2, 2)/3', '(2, −2, 1)/3'], b: [3, 3, 3], inPlane: [1, 2, 2], perp: [2, 1, -2], view: { yaw: 115, tilt: 25 } },
    fit: { name: 'Fit a line to 3 points', cols: [[1, 1, 1], [0, 1, 2]], colText: ['(1, 1, 1)', '(0, 1, 2)'], b: [1, 3, 2], inPlane: [1, 2, 3], perp: [1, -2, 1], view: { yaw: 145, tilt: 25 } },
  };
  const ORDER: Key[] = ['line', 'plane', 'ortho', 'fit'];

  let key = $state<Key>('plane');
  let bx = $state(0);
  let by = $state(1);
  let bz = $state(4);
  let yaw = $state(95);
  let tilt = $state(25);
  let guessOn = $state(false);
  let w1 = $state(0);
  let w2 = $state(0);

  const dot3 = (p: V3, q: V3) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
  const add3 = (p: V3, q: V3): V3 => [p[0] + q[0], p[1] + q[1], p[2] + q[2]];
  const sub3 = (p: V3, q: V3): V3 => [p[0] - q[0], p[1] - q[1], p[2] - q[2]];
  const scale3 = (p: V3, k: number): V3 => [p[0] * k, p[1] * k, p[2] * k];
  const norm3 = (p: V3) => Math.hypot(p[0], p[1], p[2]);
  const O: V3 = [0, 0, 0];
  const TOL = 1e-9;

  const P = $derived(PRESETS[key]);
  const cols = $derived(P.cols);
  const k = $derived(cols.length);
  const thing = $derived(k === 1 ? 'line' : 'plane');
  const b = $derived<V3>([bx, by, bz]);

  // an orthonormal basis of the span (Gram-Schmidt), then p = sum of (q . b) q
  const Q = $derived.by(() => {
    const out: V3[] = [];
    for (const c of cols) {
      let v: V3 = c;
      for (const q of out) v = sub3(v, scale3(q, dot3(q, v)));
      const n = norm3(v);
      if (n > TOL) out.push(scale3(v, 1 / n));
    }
    return out;
  });
  const p = $derived.by(() => {
    let r: V3 = O;
    for (const q of Q) r = add3(r, scale3(q, dot3(q, b)));
    return r;
  });
  const e = $derived(sub3(b, p));
  // the coefficients x-hat of p in the columns: solve the normal equations
  const xhat = $derived.by((): number[] => {
    if (k === 1) return [dot3(cols[0], b) / dot3(cols[0], cols[0])];
    const [a1, a2] = cols;
    const g11 = dot3(a1, a1), g12 = dot3(a1, a2), g22 = dot3(a2, a2);
    const r1 = dot3(a1, b), r2 = dot3(a2, b);
    const det = g11 * g22 - g12 * g12;
    return [(g22 * r1 - g12 * r2) / det, (g11 * r2 - g12 * r1) / det];
  });
  const nb = $derived(norm3(b));
  const ne = $derived(norm3(e));
  const np = $derived(norm3(p));
  const ate = $derived(cols.map((c) => dot3(c, e)));

  // the guess q = w1 a1 + w2 a2, another point of the plane
  const q = $derived.by((): V3 => {
    let r: V3 = O;
    cols.forEach((c, i) => (r = add3(r, scale3(c, i === 0 ? w1 : w2))));
    return r;
  });
  // q's weights stop where q is still a reasonable distance from the origin, so q never leaves the picture
  const wMax = $derived(clamp(snap(12 / cols.reduce((a, c) => a + norm3(c), 0), 0.25), 3, 6));
  const distGuess2 = $derived(dot3(sub3(b, q), sub3(b, q)));
  const gapGuess2 = $derived(dot3(sub3(p, q), sub3(p, q)));

  function choose(next: Key) {
    key = next;
    [bx, by, bz] = PRESETS[next].b;
    yaw = PRESETS[next].view.yaw;
    tilt = PRESETS[next].view.tilt;
    if (guessOn) resetGuess();
  }
  function resetGuess() {
    w1 = clamp(snap(xhat[0] + 1, 0.25), -wMax, wMax);
    w2 = k === 2 ? clamp(snap(xhat[1] - 0.5, 0.25), -wMax, wMax) : 0;
  }
  function toggleGuess(ev: Event) {
    guessOn = (ev.currentTarget as HTMLInputElement).checked;
    if (guessOn) resetGuess();
  }
  const setB = (v: V3) => ([bx, by, bz] = v);

  const status = $derived.by(() => {
    if (nb < TOL) return `b is the zero vector. It lies in the ${thing} and is also perpendicular to it, so p = 0 and e = 0.`;
    if (ne < TOL) return `b is already in the ${thing}: dropping it changes nothing, so p = b and e = 0. The equation A x = b has an exact solution.`;
    if (np < TOL) return `b is perpendicular to the ${thing}: it casts no shadow in it. p = 0 and e = b.`;
    return `b is off the ${thing}. p is the closest point of the ${thing} to b, and e = b − p meets it at a right angle: every Aᵀe entry is 0.`;
  });

  // ---- the projection (the same idea as SpanIn3D in P1.B7) ----
  // The picture is a rotation about the vertical axis ("Turn the view", yaw) plus a fixed tilt of the camera.
  // Each preset has its own default yaw and tilt, chosen so the drop b -> p is long on screen and meets the plane obliquely.
  const W = 360, H = 400, MARGIN = 20;
  const rad = (d: number) => (d * Math.PI) / 180;
  const flat = (v: V3, yawDeg: number, tiltDeg: number) => {
    const th = rad(yawDeg), tl = rad(tiltDeg);
    const xr = v[0] * Math.cos(th) - v[1] * Math.sin(th);
    const yr = v[0] * Math.sin(th) + v[1] * Math.cos(th);
    return { x: xr, y: v[2] * Math.cos(tl) + yr * Math.sin(tl) };
  };

  // everything that is drawn as a point: b, p, the columns, and q when it is shown
  const shown = $derived<V3[]>([b, p, ...cols, ...(guessOn ? [q] : [])]);
  const R = $derived(Math.max(1, ...shown.map(norm3)) * 1.05);
  // axes only as long as needed: positive side past the largest coordinate, negative side short
  const axHi = $derived([0, 1, 2].map((i) => Math.max(1.5, 1.1 * Math.max(...shown.map((v) => v[i])) + 0.4)));
  const axLo = $derived([0, 1, 2].map((i) => Math.max(1, 1.1 * Math.max(...shown.map((v) => -v[i])) + 0.3)));
  const extent = $derived.by(() => {
    const pts: V3[] = [O, ...shown];
    for (let i = 0; i < 3; i++) {
      const hi: V3 = [0, 0, 0], lo: V3 = [0, 0, 0];
      hi[i] = axHi[i] + 0.6; lo[i] = -axLo[i];
      pts.push(hi, lo);
    }
    return pts;
  });
  const boxAt = (yawDeg: number) => {
    const f = extent.map((v) => flat(v, yawDeg, tilt));
    const xs = f.map((c) => c.x), ys = f.map((c) => c.y);
    return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
  };
  // one scale for every turn of the view, so nothing jumps while turning; the box is re-centred instead
  const S = $derived.by(() => {
    let s = 80;
    for (let d = 0; d < 360; d += 5) {
      const bx0 = boxAt(d);
      s = Math.min(s, (W - 2 * MARGIN) / Math.max(bx0.x1 - bx0.x0, 1e-6), (H - 2 * MARGIN) / Math.max(bx0.y1 - bx0.y0, 1e-6));
    }
    return s;
  });
  const view = $derived.by(() => {
    const bb = boxAt(yaw);
    return { cx: (bb.x0 + bb.x1) / 2, cy: (bb.y0 + bb.y1) / 2 };
  });
  const proj = (v: V3) => {
    const f = flat(v, yaw, tilt);
    return { u: W / 2 + S * (f.x - view.cx), v: H / 2 - S * (f.y - view.cy) };
  };
  const pt = (v: V3) => { const r = proj(v); return `${r.u.toFixed(1)},${r.v.toFixed(1)}`; };

  const axes = $derived(
    (['x', 'y', 'z'] as const).map((name, i) => {
      const hi = [0, 0, 0] as V3; hi[i] = axHi[i];
      const lo = [0, 0, 0] as V3; lo[i] = -axLo[i];
      const end = [0, 0, 0] as V3; end[i] = axHi[i] + 0.6;
      return { name, from: proj(lo), to: proj(hi), end: proj(end) };
    }),
  );
  // the plane patch: a square in the plane, about as big as the picture; p and q always lie inside it, and the frame cuts it off like a plane that goes on
  const inPlane = $derived(Math.max(...[p, ...cols, ...(guessOn ? [q] : [])].flatMap((v) => Q.map((u) => Math.abs(dot3(u, v))))));
  const L = $derived(Math.max((R * 0.95) / Math.SQRT2, 1.15 * inPlane + 0.3));
  const mix = (s: number, t: number): V3 => add3(scale3(Q[0], s * L), Q.length > 1 ? scale3(Q[1], t * L) : O);
  const patch = $derived(k === 2 ? [mix(-1, -1), mix(1, -1), mix(1, 1), mix(-1, 1)].map(pt).join(' ') : '');
  const gridLines = $derived(
    k === 2
      ? [-0.5, 0, 0.5].flatMap((t) => [
          { a: proj(mix(-1, t)), b: proj(mix(1, t)) },
          { a: proj(mix(t, -1)), b: proj(mix(t, 1)) },
        ])
      : [],
  );
  const spanLine = $derived(k === 1 ? { a: proj(scale3(Q[0], -R)), b: proj(scale3(Q[0], R)) } : null);

  // the little square that marks the right angle at p
  const rightAngle = $derived.by(() => {
    if (ne < 1e-6) return '';
    const s = 0.09 * R;
    const eh = scale3(e, 1 / ne);
    const d = np > 1e-6 ? scale3(p, -1 / np) : Q[0];
    return [add3(p, scale3(eh, s)), add3(add3(p, scale3(eh, s)), scale3(d, s)), add3(p, scale3(d, s))].map(pt).join(' ');
  });

  const o = $derived(proj(O));
  const pB = $derived(proj(b));
  const pP = $derived(proj(p));
  const pQ = $derived(proj(q));
  const eArrow = $derived(arrowGeometry(pP.u, pP.v, pB.u, pB.v, 11));

  // labels: drawn last, next to their points, inside the picture, off every dot and arrow where a free spot exists
  type Pix = { u: number; v: number };
  const angle = (from: Pix, to: Pix) => (Math.hypot(to.u - from.u, to.v - from.v) < 1e-6 ? -Math.PI / 4 : Math.atan2(to.v - from.v, to.u - from.u));
  const segRects = (a: Pix, c: Pix, half = 5): Rect[] => {
    const n = Math.max(1, Math.ceil(Math.hypot(c.u - a.u, c.v - a.v) / 8));
    return Array.from({ length: n + 1 }, (_, i) => {
      const x = a.u + ((c.u - a.u) * i) / n, y = a.v + ((c.v - a.v) * i) / n;
      return { l: x - half, r: x + half, t: y - half, b: y + half };
    });
  };
  const dotRect = (a: Pix, h = 11): Rect => ({ l: a.u - h, r: a.u + h, t: a.v - h, b: a.v + h });
  const SC = { box: { left: 0, top: 0, right: W, bottom: H } } as unknown as Scales;
  const labels = $derived.by(() => {
    const tips = cols.map(proj);
    const items: (LabelIn & { name: string; cls: string })[] = [];
    tips.forEach((t, i) => items.push({ name: `a${i + 1}`, cls: `a${i + 1}`, text: i === 0 ? 'a₁' : 'a₂', x: t.u, y: t.v, ang: angle(o, t), size: 20 }));
    const dropAng = ne >= TOL ? angle(pP, pB) : angle(o, pB);
    items.push({ name: 'b', cls: 'b', text: ne < TOL ? 'b = p' : 'b', x: pB.u, y: pB.v, ang: dropAng, size: 20 });
    if (ne >= TOL && np >= TOL) items.push({ name: 'p', cls: 'p', text: 'p', x: pP.u, y: pP.v, ang: dropAng + Math.PI, size: 20 });
    if (ne >= 1e-6) items.push({ name: 'e', cls: 'e', text: 'e', x: (pP.u + pB.u) / 2, y: (pP.v + pB.v) / 2, ang: dropAng + Math.PI / 2, size: 20 });
    if (guessOn) items.push({ name: 'q', cls: 'q', text: 'q', x: pQ.u, y: pQ.v, ang: angle(o, pQ), size: 20 });
    // the axis names go last: they give way to everything else
    axes.forEach((a) => items.push({ name: `axis-${a.name}`, cls: 'axis', text: a.name, x: a.to.u, y: a.to.v, ang: angle(o, a.to), size: 17 }));
    const hard: Rect[] = [o, pB, pP, ...tips, ...(guessOn ? [pQ] : [])].map((a) => dotRect(a));
    const soft: Rect[] = [
      ...tips.flatMap((t) => segRects(o, t)),
      ...segRects(o, pB, 3),
      ...(np >= TOL ? segRects(o, pP) : []),
      ...(ne >= 1e-6 ? segRects(pP, pB, 6) : []),
      ...(guessOn ? segRects(pQ, pB, 3) : []),
    ];
    const placed = placeLabels(items, SC, hard, soft);
    return placed.map((l, i) => ({ ...l, name: items[i].name, cls: items[i].cls }));
  });

  const tup = (v: V3, d = 2) => `(${v.map((x) => fmt(x, d)).join(', ')})`;
</script>

<div class="widget pp-widget">
  <p class="widget-title">Drop <b><i>b</i></b> straight onto the {thing}</p>
  <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" data-testid="pp-svg"
    aria-label={`A point b = ${tup(b)} and the ${thing} spanned by ${P.colText.join(' and ')}. Its perpendicular drop is p = ${tup(p)} and the error is e = ${tup(e)}, of length ${fmt(ne, 3)}.`}>
    {#each axes as ax (ax.name)}
      <line class="axis" x1={ax.from.u} y1={ax.from.v} x2={ax.to.u} y2={ax.to.v} />
    {/each}
    {#if k === 2}
      <polygon class="patch" points={patch} data-testid="pp-plane" />
      {#each gridLines as g, i (i)}<line class="pgrid" x1={g.a.u} y1={g.a.v} x2={g.b.u} y2={g.b.v} />{/each}
    {/if}
    {#if spanLine}<line class="spanline" x1={spanLine.a.u} y1={spanLine.a.v} x2={spanLine.b.u} y2={spanLine.b.v} data-testid="pp-line" />{/if}

    <!-- the columns of A -->
    {#each cols as c, i (i)}
      {@const t = proj(c)}
      <line class={`vec a${i + 1}`} x1={o.u} y1={o.v} x2={t.u} y2={t.v} />
      <circle class={`tip a${i + 1}`} cx={t.u} cy={t.v} r="5" />
    {/each}
    <!-- b from the origin (thin), p from the origin (green) -->
    <line class="bvec" x1={o.u} y1={o.v} x2={pB.u} y2={pB.v} />
    {#if np >= TOL}<line class="pvec" x1={o.u} y1={o.v} x2={pP.u} y2={pP.v} />{/if}
    {#if guessOn}
      <line class="guessline" x1={pQ.u} y1={pQ.v} x2={pB.u} y2={pB.v} />
      <circle class="qtip" cx={pQ.u} cy={pQ.v} r="6" data-testid="pp-q" />
    {/if}
    {#if ne >= 1e-6}
      <line class="earrow" x1={eArrow.shaft.x1} y1={eArrow.shaft.y1} x2={eArrow.shaft.x2} y2={eArrow.shaft.y2} data-testid="pp-e" />
      <polygon class="ehead" points={eArrow.head} />
      <polyline class="rightangle" points={rightAngle} data-testid="pp-rightangle" />
    {/if}
    {#if np >= TOL && ne >= TOL}<rect class="ptip" x={pP.u - 5} y={pP.v - 5} width="10" height="10" />{/if}
    <circle class="btip" cx={pB.u} cy={pB.v} r="6" />
    <circle cx={o.u} cy={o.v} r="3.5" fill="var(--text)" />
    {#each labels as l (l.name)}
      <rect class="lbl-bg" x={l.rect.l + 1} y={l.rect.t + 2} width={l.rect.r - l.rect.l - 2} height={l.rect.b - l.rect.t - 4} rx="4" />
      <text class={l.cls === 'axis' ? 'axis-label' : `lbl ${l.cls}`} x={l.x} y={l.y} text-anchor="middle" data-testid={`pp-label-${l.name}`}>{l.text}</text>
    {/each}
  </svg>

  <div class="widget-row" role="group" aria-label="Choose what to project onto">
    {#each ORDER as kk (kk)}
      <button class="btn btn-small" type="button" data-testid={`pp-preset-${kk}`} aria-pressed={key === kk} onclick={() => choose(kk)}>{PRESETS[kk].name}</button>
    {/each}
  </div>
  <div class="sliders">
    <Slider label="b, first entry" bind:value={bx} min={-4} max={4} step={0.5} />
    <Slider label="b, second entry" bind:value={by} min={-4} max={4} step={0.5} />
    <Slider label="b, third entry" bind:value={bz} min={-4} max={4} step={0.5} />
    <Slider label="Turn the view" bind:value={yaw} min={0} max={360} step={5} digits={0} format={(v) => `${v}°`} />
  </div>
  <div class="widget-row">
    <button class="btn btn-small" type="button" data-testid="pp-b-inplane" onclick={() => setB(P.inPlane)}>Put b in the {thing}</button>
    <button class="btn btn-small" type="button" data-testid="pp-b-perp" onclick={() => setB(P.perp)}>Make b perpendicular</button>
    <label class="chk"><input type="checkbox" data-testid="pp-guess" checked={guessOn} onchange={toggleGuess} /> Compare with another point q in the {thing}</label>
  </div>
  {#if guessOn}
    <div class="sliders">
      <Slider label={`q: weight of a₁`} bind:value={w1} min={-wMax} max={wMax} step={0.25} />
      {#if k === 2}<Slider label={`q: weight of a₂`} bind:value={w2} min={-wMax} max={wMax} step={0.25} />{/if}
    </div>
  {/if}

  <div class="readouts two">
    <div class="full">Columns: <span class="c-value"><b><i>a</i></b>₁</span> = {P.colText[0]}{#if k === 2}, <span class="c-second"><b><i>a</i></b>₂</span> = {P.colText[1]}{/if}</div>
    <div class="full" data-testid="pp-b">b = {tup(b, 2)}</div>
    <div class="full" data-testid="pp-xhat">coefficients x̂ = ({xhat.map((x) => fmt(x, 3)).join(', ')})</div>
    <div class="full" data-testid="pp-p"><span class="c-good"><b><i>p</i></b></span> = A x̂ = {tup(p, 3)}</div>
    <div class="full" data-testid="pp-e-read"><span class="c-bad"><b><i>e</i></b></span> = b − p = {tup(e, 3)}</div>
    <div data-testid="pp-norm-e">‖e‖ = {fmt(ne, 3)}</div>
    <div data-testid="pp-ate">Aᵀe = ({ate.map((x) => fmt(x, 3)).join(', ')})</div>
    <div class="full" data-testid="pp-pyth">‖b‖² = ‖p‖² + ‖e‖²: {fmt(nb * nb, 3)} = {fmt(np * np, 3)} + {fmt(ne * ne, 3)}</div>
    {#if guessOn}
      <div class="full" data-testid="pp-guess-read">q = {tup(q, 3)}: ‖b − q‖² = {fmt(distGuess2, 3)}. Pythagoras: ‖e‖² + ‖p − q‖² = {fmt(ne * ne, 3)} + {fmt(gapGuess2, 3)} = {fmt(ne * ne + gapGuess2, 3)}</div>
    {/if}
  </div>
  <p class="status" data-testid="pp-status" aria-live="polite">{status}</p>
  <p class="widget-hint">Blue and pink arrows: the columns of A. The tinted patch (or the thick line) is the part of the {thing} they span. Dark dot: <b>b</b>. Green square: <b>p</b>. Red arrow: <b>e</b>, with a small square marking the right angle. It is a flat picture of a 3-D scene, so turn the view to read depth.</p>
</div>

<style>
  svg { display: block; max-width: 460px; margin: 0 auto; font-family: var(--font-sans); }
  .axis { stroke: var(--c-axis); stroke-width: 1.25; }
  .axis-label { fill: var(--text-muted); font-size: 14px; font-style: italic; font-weight: 700; }
  .patch { fill: var(--text); fill-opacity: 0.08; stroke: var(--text); stroke-opacity: 0.3; stroke-width: 1; }
  .pgrid { stroke: var(--text); stroke-opacity: 0.15; stroke-width: 1; }
  .spanline { stroke: var(--text); stroke-width: 9; stroke-linecap: round; opacity: 0.18; }
  .vec { stroke-width: 3; stroke-linecap: round; }
  .vec.a1, .tip.a1 { stroke: var(--c-value); }
  .vec.a2, .tip.a2 { stroke: var(--c-second); }
  .tip { stroke-width: 0; }
  .tip.a1 { fill: var(--c-value); }
  .tip.a2 { fill: var(--c-second); }
  .bvec { stroke: var(--text-muted); stroke-width: 1.5; stroke-dasharray: 2 4; }
  .pvec { stroke: var(--c-good); stroke-width: 3; stroke-linecap: round; opacity: 0.75; }
  .earrow { stroke: var(--c-bad); stroke-width: 3; stroke-linecap: round; }
  .ehead { fill: var(--c-bad); }
  .rightangle { fill: none; stroke: var(--c-bad); stroke-width: 1.5; }
  .ptip { fill: var(--c-good); stroke: var(--bg-elev); stroke-width: 1.5; }
  .btip { fill: var(--text); stroke: var(--bg-elev); stroke-width: 1.5; }
  .qtip { fill: var(--bg-elev); stroke: var(--text); stroke-width: 2.5; }
  .guessline { stroke: var(--text-muted); stroke-width: 1.5; stroke-dasharray: 5 4; }
  .lbl { font-size: 17px; font-weight: 800; font-style: italic; paint-order: stroke; stroke: var(--bg-elev); stroke-width: 5px; stroke-linejoin: round; }
  .lbl-bg { fill: var(--bg-elev); opacity: 0.8; pointer-events: none; }
  .lbl.a1 { fill: var(--c-value); }
  .lbl.a2 { fill: var(--c-second); }
  .lbl.b, .lbl.q { fill: var(--text); }
  .lbl.p { fill: var(--c-good); }
  .lbl.e { fill: var(--c-bad); }
  .sliders { display: grid; gap: 0.2rem 1.25rem; margin-top: 0.4rem; }
  @media (min-width: 40rem) { .sliders { grid-template-columns: 1fr 1fr; } }
  .chk { display: inline-flex; align-items: center; gap: 0.4rem; font-size: 0.9rem; min-height: 36px; cursor: pointer; }
  .chk input { width: 1.1rem; height: 1.1rem; accent-color: var(--accent); }
  button[aria-pressed='true'] { border-color: var(--accent); background: color-mix(in srgb, var(--accent) 14%, var(--bg-elev)); }
  .readouts div { overflow-wrap: anywhere; }
</style>
