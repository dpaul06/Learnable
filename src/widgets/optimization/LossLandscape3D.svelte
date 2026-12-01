<script lang="ts">
  // P1.F1: a loss landscape you can turn. A shaded wireframe surface drawn with a simple projection in SVG (no WebGL, no library),
  // plus a contour-map view with a draggable point as the flat, accessible alternative. Drag (or use the sliders or the arrow keys) to turn the surface.
  import { onMount } from 'svelte';
  import Slider from '../kit/Slider.svelte';
  import { draggable } from '../kit/drag';
  import type { Scales } from '../kit/Plot.svelte';
  import { clamp, fmt } from '../kit/math';
  import { makeGrid, contour, segPath } from '../calculus/gradientFns';
  import { LANDSCAPES, meshFor } from './landscapes';

  let { initial = 'p02' }: { initial?: string } = $props();

  type Rect = { l: number; t: number; r: number; b: number };
  const first = LANDSCAPES.find((m) => m.key === initial) ?? LANDSCAPES[0];
  let key = $state(first.key);
  let view = $state<'3d' | 'map'>('3d');
  let yaw = $state(first.yaw);
  let tilt = $state(first.tilt);
  let px = $state(first.x0);
  let py = $state(first.y0);
  let auto = $state(false);
  let lite = $state(false);
  let reduced = $state(false);
  let W = $state(360);
  let svg3: SVGSVGElement | undefined = $state();
  let svgEl: SVGSVGElement | undefined = $state();

  const L = $derived(LANDSCAPES.find((m) => m.key === key)!);
  const animOK = $derived(!lite && !reduced);
  const Wp = $derived(Math.min(W > 60 ? W : 360, 560));

  // ---------------------------------------------------------------- values at the point
  const f0 = $derived(L.f(px, py));
  const g = $derived(L.grad(px, py));
  const gn = $derived(Math.hypot(g[0], g[1]));
  const lowValue = $derived(
    Math.min(
      ...L.lowPoints.map((p) => L.f(p[0], p[1])),
      ...L.lowCurves.flatMap((c) => c.map((p) => L.f(p[0], p[1]))),
    ),
  );
  const mesh = $derived(meshFor(L));
  const atLow = $derived(Math.abs(f0 - lowValue) < 1e-7);
  const atFlat = $derived(L.flats.find((q) => Math.abs(q.x - px) < 1e-4 && Math.abs(q.y - py) < 1e-4));
  const sym = $derived(L.vz);

  const status = $derived.by(() => {
    if (atLow) {
      if (L.lowKind === 'curve') return { cls: 'good', text: `You are on the valley floor: ${sym} = 0, the lowest value possible. Every point of the two curves ${L.vx}·${L.vy} = 2 is equally low, so the lowest point is not unique.` };
      if (L.lowKind === 'edge') return { cls: 'warn', text: `This is the lowest point inside the box (height ${fmt(f0, 2)}), but the surface keeps falling beyond the edge, so there is no true lowest point.` };
      return { cls: 'good', text: `You are at the lowest point of this landscape, the global minimum: height ${fmt(f0, 3)}. No point is lower, and the slope here is zero.` };
    }
    if (atFlat) {
      if (atFlat.kind === 'local') return { cls: 'warn', text: `A local minimum: every point close by is higher (height ${fmt(f0, 3)}). But the global minimum, in the other valley, is lower: ${fmt(lowValue, 3)}.` };
      return { cls: 'warn', text: `A flat point that is not a minimum: the slope is zero, but the surface goes down in some directions and up in others (a saddle). The height here is ${fmt(f0, 3)}.` };
    }
    const diff = f0 - lowValue;
    const near = gn < 0.02 * L.gref;
    const base = `Height ${fmt(f0, 3)}, which is ${fmt(diff, 3)} above the lowest height in this box (${fmt(lowValue, 3)}).`;
    return { cls: '', text: near ? `${base} The slope is almost zero (length ${fmt(gn, 3)}) but not exactly zero.` : `${base} The slope here has length ${fmt(gn, 3)}, so this is not a flat point.` };
  });

  // ---------------------------------------------------------------- colour of a height
  const shade = (t: number) => `color-mix(in srgb, var(--c-value) ${(6 + 64 * clamp(t, 0, 1)).toFixed(1)}%, var(--bg-elev))`;
  const tOf = (z: number) => (z - mesh.zlo) / (mesh.zhi - mesh.zlo || 1);

  // ---------------------------------------------------------------- the 3-D projection
  const H3 = $derived(Math.round(Math.min(Wp * 0.88, 410)));
  const geo = $derived.by(() => {
    const xspan = L.xr[1] - L.xr[0], yspan = L.yr[1] - L.yr[0];
    const u = 2 / Math.max(xspan, yspan);
    return { u, xc: (L.xr[0] + L.xr[1]) / 2, yc: (L.yr[0] + L.yr[1]) / 2, hx: (xspan * u) / 2, hy: (yspan * u) / 2, ZH: 1.1 };
  });
  const cam = $derived.by(() => {
    const th = (yaw * Math.PI) / 180, ph = (tilt * Math.PI) / 180;
    const cT = Math.cos(th), sT = Math.sin(th), cP = Math.cos(ph), sP = Math.sin(ph);
    const hz = geo.ZH / 2, Rxy = Math.hypot(geo.hx, geo.hy), m = 26;
    const S = Math.min((Wp / 2 - m) / Rxy, (H3 / 2 - m) / (hz * cP + Rxy * sP));
    return { cT, sT, cP, sP, S };
  });
  // data -> screen. Returns pixel position and a depth (larger = farther from the viewer).
  const P3 = (x: number, y: number, z: number) => {
    const X = (x - geo.xc) * geo.u, Y = (y - geo.yc) * geo.u, Z = tOf(z) * geo.ZH - geo.ZH / 2;
    const xr = X * cam.cT - Y * cam.sT, yr = X * cam.sT + Y * cam.cT;
    return { u: Wp / 2 + cam.S * xr, v: H3 / 2 - cam.S * (Z * cam.cP + yr * cam.sP), d: yr * cam.cP - Z * cam.sP };
  };
  const floorZ = $derived(mesh.zlo);

  const quads = $derived.by(() => {
    const n = mesh.n, stride = n + 1;
    const pr = new Array(stride * stride);
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) pr[j * stride + i] = P3(mesh.xs[i], mesh.ys[j], mesh.z[j * stride + i]);
    const out: { pts: string; d: number; fill: string }[] = [];
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const a = pr[j * stride + i], b = pr[j * stride + i + 1], c = pr[(j + 1) * stride + i + 1], dd = pr[(j + 1) * stride + i];
      const zavg = (mesh.z[j * stride + i] + mesh.z[j * stride + i + 1] + mesh.z[(j + 1) * stride + i + 1] + mesh.z[(j + 1) * stride + i]) / 4;
      out.push({
        pts: `${a.u.toFixed(1)},${a.v.toFixed(1)} ${b.u.toFixed(1)},${b.v.toFixed(1)} ${c.u.toFixed(1)},${c.v.toFixed(1)} ${dd.u.toFixed(1)},${dd.v.toFixed(1)}`,
        d: (a.d + b.d + c.d + dd.d) / 4,
        fill: shade(tOf(zavg)),
      });
    }
    out.sort((p, q) => q.d - p.d); // far faces first
    return out;
  });

  const floor = $derived.by(() => {
    const c = [[L.xr[0], L.yr[0]], [L.xr[1], L.yr[0]], [L.xr[1], L.yr[1]], [L.xr[0], L.yr[1]]].map(([x, y]) => P3(x, y, floorZ));
    return { c, pts: c.map((p) => `${p.u.toFixed(1)},${p.v.toFixed(1)}`).join(' ') };
  });
  const zAxis = $derived.by(() => {
    const far = floor.c.reduce((a, b) => (b.d > a.d ? b : a));
    const x = far === floor.c[0] || far === floor.c[3] ? L.xr[0] : L.xr[1];
    const y = far === floor.c[0] || far === floor.c[1] ? L.yr[0] : L.yr[1];
    return { from: P3(x, y, mesh.zlo), to: P3(x, y, mesh.zhi) };
  });
  const lowCurves3 = $derived(L.lowCurves.map((c) => c.map((p) => { const q = P3(p[0], p[1], L.f(p[0], p[1])); return `${q.u.toFixed(1)},${q.v.toFixed(1)}`; }).join(' ')));
  const pt3 = $derived(P3(px, py, f0));
  const pt3floor = $derived(P3(px, py, floorZ));

  // ---------------------------------------------------------------- label placement (inside the picture, no overlaps)
  type Item = { id: string; text: string; x: number; y: number; size: number; cls: string; dir?: [number, number] };
  function placeAll(items: Item[], w: number, h: number, avoid: Rect[]) {
    const taken: Rect[] = [...avoid];
    const hit = (a: Rect, b: Rect) => a.l < b.r && a.r > b.l && a.t < b.b && a.b > b.t;
    const out: (Item & { lx: number; ly: number; rect: Rect })[] = [];
    for (const it of items) {
      const tw = it.text.length * it.size * 0.62 + 8, th = it.size + 4;
      const cands: [number, number][] = [];
      const d0 = it.dir;
      const ring = [14, 26, 40];
      if (d0) for (const r of ring) { cands.push([d0[0] * r, d0[1] * r]); cands.push([d0[0] * r + d0[1] * 16, d0[1] * r - d0[0] * 16]); cands.push([d0[0] * r - d0[1] * 16, d0[1] * r + d0[0] * 16]); }
      for (const r of ring) for (const [ux, uy] of [[0, -1], [0, 1], [1, 0], [-1, 0], [0.7, -0.7], [-0.7, -0.7], [0.7, 0.7], [-0.7, 0.7]]) cands.push([ux * r, uy * r]);
      let pick: Rect | undefined, pcx = 0, pcy = 0;
      for (const [ox, oy] of cands) {
        const cx = it.x + ox + (ox > 0.5 ? tw / 2 : ox < -0.5 ? -tw / 2 : 0);
        const cy = it.y + oy + (oy > 0.5 ? th / 2 : oy < -0.5 ? -th / 2 : 0);
        const r: Rect = { l: cx - tw / 2, r: cx + tw / 2, t: cy - th / 2, b: cy + th / 2 };
        if (r.l < 2 || r.r > w - 2 || r.t < 2 || r.b > h - 2) continue;
        if (taken.some((q) => hit(q, r))) continue;
        pick = r; pcx = cx; pcy = cy; break;
      }
      if (!pick) continue; // no free spot: leave this label out (the readouts and the status still say it)
      taken.push(pick);
      out.push({ ...it, lx: pcx, ly: pcy + it.size * 0.35, rect: pick });
    }
    return out;
  }
  const dotRect = (x: number, y: number, h = 11): Rect => ({ l: x - h, r: x + h, t: y - h, b: y + h });

  const labels3 = $derived.by(() => {
    const items: Item[] = [];
    // axis names beside the two floor edges nearest to the viewer, and on top of the vertical axis
    const cc = floor.c;
    const mid = (a: { u: number; v: number }, b: { u: number; v: number }) => ({ u: (a.u + b.u) / 2, v: (a.v + b.v) / 2, d: ((a as any).d + (b as any).d) / 2 });
    const cx = (cc[0].u + cc[1].u + cc[2].u + cc[3].u) / 4, cy = (cc[0].v + cc[1].v + cc[2].v + cc[3].v) / 4;
    const outward = (m: { u: number; v: number }): [number, number] => { const dx = m.u - cx, dy = m.v - cy, n = Math.hypot(dx, dy) || 1; return [dx / n, dy / n]; };
    const xE = [mid(cc[0], cc[1]), mid(cc[3], cc[2])].reduce((a, b) => (b.d < a.d ? b : a)); // edges parallel to the first input
    const yE = [mid(cc[0], cc[3]), mid(cc[1], cc[2])].reduce((a, b) => (b.d < a.d ? b : a));
    items.push({ id: 'ax-x', text: L.vx, x: xE.u, y: xE.v, size: 16, cls: 'axis', dir: outward(xE) });
    items.push({ id: 'ax-y', text: L.vy, x: yE.u, y: yE.v, size: 16, cls: 'axis', dir: outward(yE) });
    items.push({ id: 'ax-z', text: L.vz, x: zAxis.to.u, y: zAxis.to.v, size: 16, cls: 'axis', dir: [0, -1] });
    // markers
    if (L.lowKind === 'curve') {
      const c = L.lowCurves[0], q = c[Math.floor(c.length / 2)];
      const p = P3(q[0], q[1], L.f(q[0], q[1]));
      items.push({ id: 'low-0', text: 'lowest', x: p.u, y: p.v, size: 13, cls: 'low' });
    } else {
      L.lowPoints.forEach((q, i) => { const p = P3(q[0], q[1], L.f(q[0], q[1])); items.push({ id: `low-${i}`, text: L.lowKind === 'edge' ? 'lowest here' : 'lowest', x: p.u, y: p.v, size: 13, cls: 'low' }); });
    }
    L.flats.forEach((q, i) => { const p = P3(q.x, q.y, L.f(q.x, q.y)); items.push({ id: `flat-${i}`, text: q.name, x: p.u, y: p.v, size: 13, cls: 'flat' }); });
    const avoid: Rect[] = [dotRect(pt3.u, pt3.v, 10)];
    for (const q of L.lowPoints) { const p = P3(q[0], q[1], L.f(q[0], q[1])); avoid.push(dotRect(p.u, p.v, 8)); }
    for (const q of L.flats) { const p = P3(q.x, q.y, L.f(q.x, q.y)); avoid.push(dotRect(p.u, p.v, 8)); }
    return placeAll(items, Wp, H3, avoid);
  });

  // ---------------------------------------------------------------- the contour map
  const padL = 34, padR = 12, padT = 12, padB = 28;
  const bw = $derived(Wp - padL - padR);
  const kk = $derived(bw / (L.xr[1] - L.xr[0]));
  const bh = $derived(kk * (L.yr[1] - L.yr[0]));
  const H2 = $derived(bh + padT + padB);
  const S2 = $derived<Scales>({
    sx: (x) => padL + (x - L.xr[0]) * kk,
    sy: (y) => padT + bh - (y - L.yr[0]) * kk,
    ix: (u) => L.xr[0] + (u - padL) / kk,
    iy: (v) => L.yr[0] + (padT + bh - v) / kk,
    toData: (e) => {
      const r = svgEl!.getBoundingClientRect();
      const u = ((e.clientX - r.left) / r.width) * Wp;
      const v = ((e.clientY - r.top) / r.height) * H2;
      return { x: L.xr[0] + (u - padL) / kk, y: L.yr[0] + (padT + bh - v) / kk };
    },
    width: Wp, height: H2, box: { left: padL, right: padL + bw, top: padT, bottom: padT + bh },
  });
  const levelCache = new Map<string, string>();
  const levelsD = $derived.by(() => {
    let d = levelCache.get(L.key);
    if (d === undefined) {
      const grid = makeGrid(L.f, L.xr, L.yr, 120);
      d = segPath(L.levels.flatMap((lv) => contour(grid, lv)));
      levelCache.set(L.key, d);
    }
    return d;
  });
  // a coarse colour map under the lines
  const heat = $derived.by(() => {
    const nx = 36, ny = Math.max(6, Math.round((nx * (L.yr[1] - L.yr[0])) / (L.xr[1] - L.xr[0])));
    const out: { x: number; y: number; w: number; h: number; fill: string }[] = [];
    const cw = (L.xr[1] - L.xr[0]) / nx, ch = (L.yr[1] - L.yr[0]) / ny;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const x = L.xr[0] + (i + 0.5) * cw, y = L.yr[0] + (j + 0.5) * ch;
      out.push({ x: i * cw, y: j * ch, w: cw, h: ch, fill: shade(tOf(L.f(x, y))) });
    }
    return { cells: out, cw, ch };
  });
  const o2 = $derived({ x: S2.sx(px), y: S2.sy(py) });
  const labels2 = $derived.by(() => {
    const items: Item[] = [];
    if (L.lowKind === 'curve') {
      const c = L.lowCurves[0], q = c[Math.floor(c.length / 2)];
      items.push({ id: 'low-0', text: 'lowest', x: S2.sx(q[0]), y: S2.sy(q[1]), size: 13, cls: 'low' });
    } else {
      L.lowPoints.forEach((q, i) => items.push({ id: `low-${i}`, text: L.lowKind === 'edge' ? 'lowest here' : 'lowest', x: S2.sx(q[0]), y: S2.sy(q[1]), size: 13, cls: 'low' }));
    }
    L.flats.forEach((q, i) => items.push({ id: `flat-${i}`, text: q.name, x: S2.sx(q.x), y: S2.sy(q.y), size: 13, cls: 'flat' }));
    items.push({ id: 'level', text: `${sym} = ${fmt(f0, 2)}`, x: o2.x, y: o2.y, size: 14, cls: 'level' });
    const avoid: Rect[] = [dotRect(o2.x, o2.y, 14)];
    for (const q of L.lowPoints) avoid.push(dotRect(S2.sx(q[0]), S2.sy(q[1]), 8));
    for (const q of L.flats) avoid.push(dotRect(S2.sx(q.x), S2.sy(q.y), 8));
    // keep the labels inside the map frame, not on the axis numbers
    return placeAll(items, Wp, padT + bh + 2, avoid.concat([{ l: 0, t: 0, r: padL - 2, b: H2 }])).filter((l) => l.rect.l >= padL - 1 && l.rect.r <= padL + bw + 1 && l.rect.t >= padT - 1 && l.rect.b <= padT + bh + 1);
  });
  const xt = $derived.by(() => {
    const out: number[] = [];
    const span = L.xr[1] - L.xr[0];
    const step = [0.5, 1, 2, 5].find((s) => span / s <= Math.max(3, bw / 70)) ?? 5;
    for (let v = Math.ceil(L.xr[0] / step) * step; v <= L.xr[1] + 1e-9; v += step) out.push(+v.toFixed(6));
    return out;
  });
  const yt = $derived.by(() => {
    const out: number[] = [];
    const span = L.yr[1] - L.yr[0];
    const step = [0.5, 1, 2, 5].find((s) => span / s <= Math.max(3, bh / 45)) ?? 5;
    for (let v = Math.ceil(L.yr[0] / step) * step; v <= L.yr[1] + 1e-9; v += step) out.push(+v.toFixed(6));
    return out;
  });

  // ---------------------------------------------------------------- actions
  const r4 = (v: number) => +v.toFixed(4);
  function setPoint(x: number, y: number, exact = false) {
    const cx = clamp(x, L.xr[0], L.xr[1]), cy = clamp(y, L.yr[0], L.yr[1]);
    px = exact ? cx : r4(cx);
    py = exact ? cy : r4(cy);
  }
  function choose(k: string) {
    const m = LANDSCAPES.find((q) => q.key === k)!;
    key = k; px = m.x0; py = m.y0; yaw = m.yaw; tilt = m.tilt; auto = false;
  }
  function stopAuto() { auto = false; }
  function wrap(a: number) { return ((((a + 180) % 360) + 360) % 360) - 180; }
  function pointKey(e: KeyboardEvent) {
    const sx = (L.xr[1] - L.xr[0]) / (e.shiftKey ? 8 : 100), sy = (L.yr[1] - L.yr[0]) / (e.shiftKey ? 8 : 100);
    const mv: Record<string, [number, number]> = { ArrowLeft: [-sx, 0], ArrowRight: [sx, 0], ArrowUp: [0, sy], ArrowDown: [0, -sy] };
    const m = mv[e.key];
    if (!m) return;
    e.preventDefault();
    setPoint(px + m[0], py + m[1]);
  }
  function turnKey(e: KeyboardEvent) {
    const big = e.shiftKey ? 3 : 1;
    if (e.key === 'ArrowLeft') yaw = wrap(yaw - 8 * big);
    else if (e.key === 'ArrowRight') yaw = wrap(yaw + 8 * big);
    else if (e.key === 'ArrowUp') tilt = clamp(tilt + 5 * big, 10, 85);
    else if (e.key === 'ArrowDown') tilt = clamp(tilt - 5 * big, 10, 85);
    else return;
    e.preventDefault();
    stopAuto();
  }
  // drag to turn: sideways turns the surface; up and down tilts it (mouse and pen; on a touch screen only sideways, so the page can still scroll)
  let drag: { id: number; x: number; y: number; type: string } | null = null;
  function down(e: PointerEvent) {
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, type: e.pointerType };
    (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
    stopAuto();
  }
  function move(e: PointerEvent) {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    drag.x = e.clientX; drag.y = e.clientY;
    yaw = wrap(yaw + dx * 0.7);
    if (drag.type !== 'touch') tilt = clamp(tilt - dy * 0.5, 10, 85);
  }
  function up(e: PointerEvent) { if (drag && e.pointerId === drag.id) drag = null; }

  // auto-rotate (only when Lite Mode and reduced motion are both off)
  $effect(() => { if (!animOK) auto = false; }); // turning Lite Mode off later must not start rotation by itself
  let raf = 0;
  $effect(() => {
    if (!(auto && animOK && view === '3d')) return;
    let last = performance.now();
    const tick = (t: number) => {
      yaw = wrap(yaw + ((t - last) / 1000) * 20);
      last = t;
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  });
  onMount(() => {
    const readLite = () => { lite = document.documentElement.dataset.lite === 'true'; };
    readLite();
    reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.addEventListener('lml-lite-change', readLite);
    return () => window.removeEventListener('lml-lite-change', readLite);
  });

  const ariaSurface = $derived(`3-D view of ${L.label}. The point is at ${L.vx} = ${fmt(px, 2)}, ${L.vy} = ${fmt(py, 2)}, height ${fmt(f0, 2)}. Left and right arrow keys turn the surface, up and down tilt it. The contour map button shows the same landscape from above.`);
</script>

<div class="widget ll-widget" data-key={key} data-view={view} data-lite={lite}>
  <p class="widget-title">A loss landscape you can turn</p>
  <div class="widget-row" role="group" aria-label="Choose a landscape">
    {#each LANDSCAPES as m (m.key)}
      <button type="button" class="btn btn-small" aria-pressed={key === m.key} data-testid={`ll-${m.key}`} onclick={() => choose(m.key)}>{m.name}</button>
    {/each}
  </div>
  <p class="fn-label" data-testid="ll-label">{L.label}<br /><span class="origin">This is {L.origin}.</span></p>

  <div class="widget-row" role="group" aria-label="Choose a view">
    <button type="button" class="btn btn-small" aria-pressed={view === '3d'} data-testid="ll-view-3d" onclick={() => (view = '3d')}>3-D surface</button>
    <button type="button" class="btn btn-small" aria-pressed={view === 'map'} data-testid="ll-view-map" onclick={() => { view = 'map'; auto = false; }}>Contour map (from above)</button>
    {#if view === '3d' && animOK}
      <button type="button" class="btn btn-small" aria-pressed={auto} data-testid="ll-auto" onclick={() => (auto = !auto)}>Auto-turn</button>
    {/if}
  </div>

  <div class="stage" bind:clientWidth={W}>
    {#if view === '3d'}
      <div class="turn" role="group" tabindex="0" aria-label={ariaSurface} data-testid="ll-surface"
        onkeydown={turnKey} onpointerdown={down} onpointermove={move} onpointerup={up} onpointercancel={up}>
        <svg bind:this={svg3} viewBox={`0 0 ${Wp} ${H3}`} width={Wp} height={H3} aria-hidden="true" data-testid="ll-svg3">
          <polygon class="floor" points={floor.pts} />
          <line class="zaxis" x1={zAxis.from.u} y1={zAxis.from.v} x2={zAxis.to.u} y2={zAxis.to.v} />
          <g class="surf" data-testid="ll-quads">
            {#each quads as q, i (i)}<polygon points={q.pts} style:fill={q.fill} />{/each}
          </g>
          {#each lowCurves3 as pts, i (i)}<polyline class="lowcurve" points={pts} data-testid="ll-lowcurve" />{/each}
          {#each L.flats as q, i (i)}
            {@const p = P3(q.x, q.y, L.f(q.x, q.y))}
            <rect class="flatmark" x={p.u - 5} y={p.v - 5} width="10" height="10" transform={`rotate(45 ${p.u} ${p.v})`} data-testid="ll-flatmark" />
          {/each}
          {#each L.lowPoints as q, i (i)}
            {@const p = P3(q[0], q[1], L.f(q[0], q[1]))}
            <circle class="lowmark" cx={p.u} cy={p.v} r="6.5" data-testid="ll-lowmark" />
          {/each}
          <line class="drop" x1={pt3.u} y1={pt3.v} x2={pt3floor.u} y2={pt3floor.v} />
          <circle class="pt" cx={pt3.u} cy={pt3.v} r="6.5" data-testid="ll-pt3" />
          {#each labels3 as l (l.id)}
            <text class={`lbl ${l.cls}`} x={l.lx} y={l.ly} text-anchor="middle" font-size={l.size} data-testid={`ll-lab-${l.id}`}>{l.text}</text>
          {/each}
        </svg>
      </div>
    {:else}
      <svg bind:this={svgEl} viewBox={`0 0 ${Wp} ${H2}`} width={Wp} height={H2} role="img" data-testid="ll-svg2"
        aria-label={`Contour map of ${L.label}. The point is at ${L.vx} = ${fmt(px, 2)}, ${L.vy} = ${fmt(py, 2)}, height ${fmt(f0, 2)}.`}>
        <defs><clipPath id={`ll-clip-${key}`}><rect x={padL} y={padT} width={bw} height={bh} /></clipPath></defs>
        <rect class="frame" x={padL} y={padT} width={bw} height={bh} />
        <g class="axes">
          {#each xt as t (t)}<text x={S2.sx(t)} y={padT + bh + 16} text-anchor="middle">{fmt(t)}</text>{/each}
          {#each yt as t (t)}<text x={padL - 5} y={S2.sy(t) + 4} text-anchor="end">{fmt(t)}</text>{/each}
          <text class="axis-label" x={padL + bw} y={padT + bh + 25} text-anchor="end">{L.vx}</text>
          <text class="axis-label" x={4} y={padT + 10}>{L.vy}</text>
        </g>
        <g clip-path={`url(#ll-clip-${key})`}>
          <g transform={`translate(${S2.sx(0)} ${S2.sy(0)}) scale(${kk} ${-kk})`}>
            {#each heat.cells as c, i (i)}<rect x={c.x + L.xr[0]} y={c.y + L.yr[0]} width={c.w * 1.02} height={c.h * 1.02} style:fill={c.fill} />{/each}
            <path class="levels" d={levelsD} data-testid="ll-levels" />
          </g>
          {#each L.lowCurves as c, i (i)}
            <polyline class="lowcurve" points={c.map((p) => `${S2.sx(p[0])},${S2.sy(p[1])}`).join(' ')} data-testid="ll-lowcurve2" />
          {/each}
        </g>
        {#each L.flats as q, i (i)}<rect class="flatmark" x={S2.sx(q.x) - 5} y={S2.sy(q.y) - 5} width="10" height="10" transform={`rotate(45 ${S2.sx(q.x)} ${S2.sy(q.y)})`} data-testid="ll-flatmark2" />{/each}
        {#each L.lowPoints as q, i (i)}<circle class="lowmark" cx={S2.sx(q[0])} cy={S2.sy(q[1])} r="6.5" data-testid="ll-lowmark2" />{/each}
        {#each labels2 as l (l.id)}
          <text class={`lbl ${l.cls}`} x={l.lx} y={l.ly} text-anchor="middle" font-size={l.size} data-testid={`ll-lab2-${l.id}`}>{l.text}</text>
        {/each}
        <rect class="tap" x={padL} y={padT} width={bw} height={bh} fill="transparent" role="presentation" data-testid="ll-tap"
          onclick={(e) => { const p = S2.toData(e); setPoint(p.x, p.y); }} />
        <g class="handle" tabindex="0" role="button" data-testid="ll-handle"
          aria-label={`The point, ${L.vx} = ${fmt(px, 2)}, ${L.vy} = ${fmt(py, 2)}, height ${fmt(f0, 2)}. Drag it, or use the arrow keys (hold Shift for bigger steps).`}
          onkeydown={pointKey}
          {@attach draggable(() => S2, (x, y) => setPoint(x, y))}>
          <circle cx={o2.x} cy={o2.y} r="22" fill="transparent" />
          <circle class="handle-ring" cx={o2.x} cy={o2.y} r="8" fill="var(--bg-elev)" stroke="var(--c-value)" stroke-width="3" />
        </g>
      </svg>
    {/if}
  </div>
  <div class="legend" aria-hidden="true"><span>low {fmt(mesh.zlo, 2)}</span><i class="bar"></i><span>high {fmt(mesh.zhi, 1)}</span></div>

  <div class="widget-controls two">
    {#if view === '3d'}
      <Slider label="Turn" bind:value={yaw} min={-180} max={180} step={1} digits={0} format={(v) => `${fmt(v, 0)}°`} oninput={stopAuto} />
      <Slider label="Tilt" bind:value={tilt} min={10} max={85} step={1} digits={0} format={(v) => `${fmt(v, 0)}°`} oninput={stopAuto} />
    {/if}
    <Slider label={`Point: ${L.vx}`} bind:value={px} min={L.xr[0]} max={L.xr[1]} step={0.01} oninput={(v) => (px = r4(v))} />
    <Slider label={`Point: ${L.vy}`} bind:value={py} min={L.yr[0]} max={L.yr[1]} step={0.01} oninput={(v) => (py = r4(v))} />
  </div>
  <div class="widget-row" role="group" aria-label="Move the point">
    <button type="button" class="btn btn-small" data-testid="ll-go-low" onclick={() => setPoint(L.lowJump[0], L.lowJump[1], true)}>Go to a lowest point</button>
    {#each L.flats as q, i (i)}
      <button type="button" class="btn btn-small" data-testid={`ll-go-flat-${i}`} onclick={() => setPoint(q.x, q.y, true)}>Go to the {q.name}</button>
    {/each}
    <button type="button" class="btn btn-small" data-testid="ll-reset" onclick={() => { setPoint(L.x0, L.y0); yaw = L.yaw; tilt = L.tilt; auto = false; }}>Reset</button>
  </div>

  <div class="readouts two" data-testid="ll-readouts">
    <div><span class="c-value">point</span> ({L.vx}, {L.vy}) = <b data-testid="ll-point">({fmt(px, 2)}, {fmt(py, 2)})</b></div>
    <div>height {sym} = <b data-testid="ll-height">{fmt(f0, 3)}</b></div>
    <div class="full">lowest in this box: <b data-testid="ll-low">{fmt(lowValue, 3)}</b>, {L.lowText}</div>
    <div class="full">slope length ‖∇‖ here = <b data-testid="ll-grad">{fmt(gn, 3)}</b> (zero exactly at flat points)</div>
  </div>
  <p class={`status ${status.cls}`} aria-live="polite" data-testid="ll-status">{status.text}</p>
  <p class="widget-hint">
    {#if view === '3d'}
      Drag the picture sideways to turn it (with a mouse or pen, up and down tilts it; on a touch screen use the Tilt slider, so the page can still scroll). Or focus it and press the arrow keys. The blue dot is your point, with a dashed line down to the floor; markers are drawn on top of the surface, even where a hill hides them. Each axis is scaled to fit: the surface is drawn from {L.vx} = {fmt(L.xr[0])} to {fmt(L.xr[1])} and {L.vy} = {fmt(L.yr[0])} to {fmt(L.yr[1])}.
    {:else}
      Tap or drag on the map, or use the arrow keys on the point. Thin lines are contour lines ({L.levelsText}); a darker blue is a higher height. Green marks the lowest points (for the Saddle, only the lowest inside the box); a diamond marks another flat point.
    {/if}
    {#if !animOK} Lite Mode or reduced motion is on, so nothing turns by itself.{/if}
  </p>
</div>

<style>
  .fn-label { margin: 0.1rem 0.25rem 0.2rem; font-size: 0.9rem; color: var(--text); overflow-wrap: anywhere; }
  .origin { color: var(--text-muted); font-size: 0.85rem; }
  .stage { max-width: 560px; margin: 0.4rem auto 0; }
  svg { display: block; margin: 0 auto; max-width: 100%; font-family: var(--font-sans); }
  .turn { touch-action: pan-y; cursor: grab; user-select: none; -webkit-user-select: none; border-radius: var(--radius-sm); }
  .turn:active { cursor: grabbing; }
  .turn:focus-visible { outline: 3px solid var(--accent); outline-offset: 2px; }
  .floor { fill: var(--bg-sunken); stroke: var(--c-axis); stroke-width: 1.25; stroke-dasharray: 4 4; }
  .zaxis { stroke: var(--c-axis); stroke-width: 1.5; }
  .surf polygon { stroke: var(--text-muted); stroke-opacity: 0.4; stroke-width: 0.6; stroke-linejoin: round; }
  .lowcurve { fill: none; stroke: var(--c-good); stroke-width: 3.5; stroke-linecap: round; stroke-linejoin: round; }
  .lowmark { fill: var(--c-good); stroke: var(--bg-elev); stroke-width: 2; }
  .flatmark { fill: var(--bg-elev); stroke: var(--text); stroke-width: 2; }
  .drop { stroke: var(--c-value); stroke-width: 1.5; stroke-dasharray: 3 3; opacity: 0.85; }
  .pt { fill: var(--c-value); stroke: var(--bg-elev); stroke-width: 2.5; }
  .lbl { font-weight: 800; paint-order: stroke; stroke: var(--bg-elev); stroke-width: 4px; stroke-linejoin: round; pointer-events: none; }
  .lbl.axis { fill: var(--text); font-style: italic; }
  .lbl.low { fill: var(--c-good); }
  .lbl.flat { fill: var(--text); }
  .lbl.level { fill: var(--text); font-weight: 700; }
  .frame { fill: var(--bg-sunken); stroke: var(--border); }
  .axes text { fill: var(--text-muted); font-size: 11.5px; }
  .axes .axis-label { font-style: italic; font-size: 13px; }
  .levels { fill: none; stroke: var(--text); stroke-width: 1; opacity: 0.55; vector-effect: non-scaling-stroke; }
  .tap { cursor: crosshair; }
  .handle { cursor: grab; touch-action: none; }
  .handle:focus-visible .handle-ring { stroke: var(--accent); stroke-width: 4; }
  .legend { display: flex; align-items: center; justify-content: center; gap: 0.5rem; font-size: 0.8rem; color: var(--text-muted); margin-top: 0.3rem; }
  .legend .bar { display: inline-block; width: 120px; height: 10px; border-radius: 5px; border: 1px solid var(--border); background: linear-gradient(to right, color-mix(in srgb, var(--c-value) 6%, var(--bg-elev)), color-mix(in srgb, var(--c-value) 70%, var(--bg-elev))); }
  .readouts div { overflow-wrap: anywhere; }
  button[aria-pressed='true'] { border-color: var(--accent); background: color-mix(in srgb, var(--accent) 14%, var(--bg-elev)); }
</style>
