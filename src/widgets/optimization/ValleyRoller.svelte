<script lang="ts">
  // P1.F2: drop a ball, let gradient descent roll it, and see which valley it ends in.
  // The colour strip under the curve (and the coloured cells on the map) shows the basin of every start, found by running
  // gradient descent from many starts. A chord test shows whether a curve is convex.
  import { onMount } from 'svelte';
  import Plot from '../kit/Plot.svelte';
  import Slider from '../kit/Slider.svelte';
  import { draggable } from '../kit/drag';
  import type { Scales } from '../kit/Plot.svelte';
  import { clamp, fmt, niceTicks } from '../kit/math';
  import { makeGrid, contour, segPath } from '../calculus/gradientFns';
  import {
    FNS1, run1, basinOf, basinStrip1, chordTest, worstPair, F2, XR2, YR2, LEVELS2, CRIT2, run2, basinMap2, MAP_NX, MAP_NY, MAX_STEPS,
    type Basin, type Crit,
  } from './valleyRollerFns';
  import { TWO_HILL } from './landscapes';

  let { initial = 'tilted' }: { initial?: string } = $props();

  const first = FNS1.find((f) => f.key === initial) ?? FNS1[2];
  let key = $state(initial === 'map' ? 'map' : first.key);
  const is2d = $derived(key === 'map');
  const fn = $derived(FNS1.find((f) => f.key === key) ?? FNS1[0]);

  let eta = $state(first.eta0);
  let sx = $state(first.start0);
  let sy = $state(0.8);
  let ca = $state(first.chord0[0]);
  let cb = $state(first.chord0[1]);
  let found = $state<string>('');   // message from the "search for a failing chord" button
  let lite = $state(false);
  let reduced = $state(false);
  let W = $state(360);
  let shown = $state(1e9);          // how many path points are drawn (the roll animation)
  let timer: ReturnType<typeof setInterval> | undefined;
  const animOK = $derived(!lite && !reduced);
  const r4 = (v: number) => Math.round(v * 10000) / 10000;

  // ---------------------------------------------------------------- the runs
  const r1 = $derived(run1(fn, sx, eta));
  const r2 = $derived(run2(sx, sy, eta));
  const outcome = $derived(is2d ? r2.outcome : r1.outcome);
  const endCrit = $derived<Crit | undefined>(is2d ? r2.crit : r1.crit);
  const steps = $derived(is2d ? r2.steps : r1.steps);
  const endXY = $derived<[number, number]>(is2d ? r2.end : [r1.end, 0]);
  const endValue = $derived(is2d ? F2(r2.end[0], r2.end[1]) : fn.f(r1.end));
  const basin = $derived<Basin>(basinOf(endCrit, outcome));
  const nPath = $derived(is2d ? r2.path.length : r1.path.length);
  const idx = $derived(Math.min(shown, nPath - 1));
  const strip = $derived(is2d ? [] : basinStrip1(fn, eta));
  const map2 = $derived(is2d ? basinMap2(eta) : []);
  const globalValue = $derived(is2d ? F2(CRIT2[0].x, 0) : Math.min(...fn.crit.filter((c) => c.kind === 'min').map((c) => fn.f(c.x))));
  const nGlobal = $derived(is2d ? 1 : fn.crit.filter((c) => c.kind === 'min' && c.global).length);

  function replay() {
    clearInterval(timer);
    if (!animOK) { shown = 1e9; return; }
    shown = 0;
    const n = nPath;
    const per = Math.max(1, Math.ceil(n / 45));
    timer = setInterval(() => {
      shown += per;
      if (shown >= n - 1) { shown = 1e9; clearInterval(timer); }
    }, 30);
  }
  const running = $derived(shown < nPath - 1);

  function choose(k: string) {
    key = k;
    const f = FNS1.find((g) => g.key === k);
    if (f) { eta = f.eta0; sx = f.start0; ca = f.chord0[0]; cb = f.chord0[1]; }
    else { eta = 0.05; sx = 1.4; sy = 0.8; }
    found = '';
    replay();
  }
  /** `exact` keeps the numbers as given (the buttons that start exactly on a flat point); otherwise they are rounded to 4 decimals. */
  function setStart(x: number, y?: number, exact = false) {
    const xr = is2d ? XR2 : fn.xr;
    const rd = exact ? (v: number) => v : r4;
    sx = rd(clamp(x, xr[0], xr[1]));
    if (is2d && y !== undefined) sy = rd(clamp(y, YR2[0], YR2[1]));
    replay();
  }
  function startKey(e: KeyboardEvent) {
    const step = e.shiftKey ? 0.25 : 0.05;
    const mv: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] };
    const m = mv[e.key];
    if (!m) return;
    e.preventDefault();
    if (!is2d && m[0] === 0) return;
    setStart(sx + m[0], sy + m[1]);
  }
  function searchChord() {
    const w = worstPair(fn);
    if (!w) { found = 'No failing pair found among about 1,600 pairs of points (a grid of 61 points): every chord lies on or above the curve.'; return; }
    ca = r4(w.a); cb = r4(w.b);
    found = `Found one: the chord from ${fmt(w.a, 2)} to ${fmt(w.b, 2)} is crossed by the curve.`;
  }

  // ---------------------------------------------------------------- chord (1D)
  const chord = $derived(chordTest(fn, ca, cb));
  const chordStatus = $derived.by(() => {
    const lo = Math.min(ca, cb), hi = Math.max(ca, cb);
    if (hi - lo < 1e-6) return { cls: '', text: 'Move the two chord ends apart to test a chord.' };
    if (chord.ok) return { cls: 'good', text: `For this pair the chord lies on or above the curve everywhere between ${fmt(lo, 2)} and ${fmt(hi, 2)}. One pair that passes does not prove the curve is convex; the test must hold for every pair.` };
    return { cls: 'bad', text: `The curve rises above the chord at x = ${fmt(chord.worstX, 2)}, by ${fmt(chord.gap, 2)}. One pair that fails is enough to prove the curve is not convex.` };
  });

  // ---------------------------------------------------------------- status of the run
  const kindWord = (c?: Crit) => (c?.kind === 'max' ? 'hilltop' : c?.kind === 'saddle' ? 'pass (a saddle)' : c?.kind === 'inflection' ? 'flat bend' : 'bottom');
  const status = $derived.by(() => {
    const where = is2d ? `(${fmt(endXY[0], 3)}, ${fmt(endXY[1], 3)})` : `x = ${fmt(endXY[0], 3)}`;
    const n = steps;
    const nm = `${n} step${n === 1 ? '' : 's'}`;
    if (outcome === 'stayed') {
      if (endCrit?.kind === 'min') return { cls: 'good', text: `The ball starts exactly at a minimum, where the slope is 0, so it does not move (0 steps).` };
      return { cls: 'warn', text: `The ball starts exactly on a ${kindWord(endCrit)}, where the slope is 0. The step is slope × η = 0, so the ball stays put (0 steps) even though this is not a minimum. ${endCrit?.kind === 'inflection' ? 'Start a little to the right of the bend and the ball creeps slowly back toward it; start a little to the left and it slowly leaves toward the minimum.' : 'Move the start by 0.01 and it rolls away.'}` };
    }
    if (outcome === 'diverged') return { cls: 'bad', text: `The step size η = ${fmt(eta, 2)} is too big here: each step overshoots, the ball flies off the picture after ${nm}. Lower η.` };
    if (outcome === 'wandering') return { cls: 'bad', text: `After ${MAX_STEPS} steps the ball has not settled: with η = ${fmt(eta, 2)} it keeps hopping between valleys. Lower η.` };
    if (outcome === 'unfinished') return { cls: 'warn', text: `After ${MAX_STEPS} steps the ball is not finished: it is at ${where} and still moving downhill, but in tiny steps (η = ${fmt(eta, 2)} is small, so the slope-times-η steps are small). More steps or a larger η would get it there.` };
    if (outcome === 'crawling' && endCrit?.kind === 'min') return { cls: 'bad', text: `After ${MAX_STEPS} steps the ball is still bouncing from side to side around the minimum at ${where}: η = ${fmt(eta, 2)} is too big for this valley, so each step overshoots by as much as it corrects. Lower η.` };
    if (outcome === 'crawling') {
      return { cls: 'warn', text: `After ${MAX_STEPS} steps the ball is still creeping toward the ${kindWord(endCrit)} at ${is2d ? 'the pass' : `x = ${fmt(endCrit?.x ?? 0, 0)}`}, now at ${where}. The slope shrinks to 0 there, so the steps shrink too. ${endCrit?.kind === 'inflection' ? 'It will not get past, and it is not a minimum.' : 'The ground is nearly flat here, so progress is very slow.'}` };
    }
    if (endCrit?.kind === 'min') {
      if (endCrit.global) {
        const tie = nGlobal > 1 ? ' The other valley is exactly as low, so this is one of two global minima.' : '';
        return { cls: 'good', text: `Settled at the global minimum, ${where}, where f = ${fmt(endValue, 3)}, after ${nm}.${tie}` };
      }
      return { cls: 'warn', text: `Settled at a local minimum, ${where}, where f = ${fmt(endValue, 3)}, after ${nm}. It is not the lowest point: the global minimum is lower (f = ${fmt(globalValue, 3)}). The slope is 0 here, so gradient descent cannot tell.` };
    }
    return { cls: 'warn', text: `Settled at a flat point that is not a minimum: a ${kindWord(endCrit)}, ${where}.` };
  });
  const whichWord = $derived(
    basin === 'global' ? (nGlobal > 1 ? 'global minimum (tied)' : 'global minimum')
      : basin === 'local' ? 'local minimum, not the lowest'
        : outcome === 'stayed' ? 'did not move' : outcome === 'settled' ? 'flat point, not a minimum' : outcome === 'crawling' ? 'creeping to a flat point' : outcome === 'unfinished' ? 'not finished: still moving' : 'no minimum reached',
  );
  const curv = $derived(is2d ? null : fn.d2f(endXY[0]));

  // ---------------------------------------------------------------- 1D drawing
  const curve1 = $derived.by(() => {
    const pts: [number, number][] = [];
    const n = 200;
    for (let i = 0; i <= n; i++) { const x = fn.xr[0] + ((fn.xr[1] - fn.xr[0]) * i) / n; pts.push([x, fn.f(x)]); }
    return pts;
  });
  const trail1 = $derived.by(() => {
    const p = r1.path.slice(0, idx + 1).filter((v) => Math.abs(v) < 20);
    const k = Math.max(1, Math.ceil(p.length / 300));
    return p.filter((_, i) => i % k === 0 || i === p.length - 1);
  });
  const dots1 = $derived(r1.path.slice(0, Math.min(idx + 1, 41)).filter((v) => Math.abs(v) < 20));
  const ball1 = $derived(r1.path[idx]);

  // ---------------------------------------------------------------- 2D drawing
  const padL = 34, padR = 12, padT = 12, padB = 28;
  const Wp = $derived(Math.min(W > 60 ? W : 360, 560));
  const bw = $derived(Wp - padL - padR);
  const kk = $derived(bw / (XR2[1] - XR2[0]));
  const bh = $derived(kk * (YR2[1] - YR2[0]));
  const H2 = $derived(bh + padT + padB);
  let svgEl: SVGSVGElement | undefined = $state();
  const S2 = $derived<Scales>({
    sx: (x) => padL + (x - XR2[0]) * kk,
    sy: (y) => padT + bh - (y - YR2[0]) * kk,
    ix: (u) => XR2[0] + (u - padL) / kk,
    iy: (v) => YR2[0] + (padT + bh - v) / kk,
    toData: (e) => {
      const r = svgEl!.getBoundingClientRect();
      const u = ((e.clientX - r.left) / r.width) * Wp;
      const v = ((e.clientY - r.top) / r.height) * H2;
      return { x: XR2[0] + (u - padL) / kk, y: YR2[0] + (padT + bh - v) / kk };
    },
    width: Wp, height: H2, box: { left: padL, right: padL + bw, top: padT, bottom: padT + bh },
  });
  const levelsD = (() => { let d = ''; return () => { if (!d) { const g = makeGrid(F2, XR2, YR2, 120); d = segPath(LEVELS2.flatMap((lv) => contour(g, lv))); } return d; }; })();
  const xt2 = niceTicks(XR2[0], XR2[1], 6), yt2 = niceTicks(YR2[0], YR2[1], 5);
  const trail2 = $derived.by(() => {
    const p = r2.path.slice(0, idx + 1);
    const k = Math.max(1, Math.ceil(p.length / 300));
    return p.filter((_, i) => i % k === 0 || i === p.length - 1);
  });
  const ball2 = $derived(r2.path[idx]);

  onMount(() => {
    const readLite = () => { lite = document.documentElement.dataset.lite === 'true'; };
    readLite();
    reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.addEventListener('lml-lite-change', readLite);
    return () => { window.removeEventListener('lml-lite-change', readLite); clearInterval(timer); };
  });

  const markLetter = (c: Crit) => (c.kind === 'min' ? (c.global ? 'G' : 'L') : c.kind === 'max' ? 'H' : c.kind === 'saddle' ? 'S' : 'B');
  const flats = $derived(is2d ? CRIT2.filter((c) => c.kind !== 'min') : fn.crit.filter((c) => c.kind !== 'min'));
  const ariaPlot = $derived(is2d
    ? `Contour map of f(x, y) = (x² − 1)² + 0.3x + y². The ball starts at x = ${fmt(sx, 2)}, y = ${fmt(sy, 2)} and ends at ${fmt(endXY[0], 2)}, ${fmt(endXY[1], 2)}.`
    : `Plot of ${fn.label}. The ball starts at x = ${fmt(sx, 2)} and ends at x = ${fmt(endXY[0], 2)}, where f = ${fmt(endValue, 2)}.`);
</script>

<div class="widget vr-widget" data-key={key} data-lite={lite} data-anim={running ? 'running' : 'done'}>
  <svg width="0" height="0" style="position:absolute" aria-hidden="true" focusable="false">
    <defs>
      <pattern id="vr-p-local" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <rect width="7" height="7" style="fill: color-mix(in srgb, var(--c-bad) 14%, var(--bg-elev))" />
        <line x1="0" y1="0" x2="0" y2="7" stroke="var(--c-bad)" stroke-width="2.6" />
      </pattern>
      <pattern id="vr-p-slow" width="8" height="8" patternUnits="userSpaceOnUse">
        <rect width="8" height="8" style="fill: color-mix(in srgb, var(--c-value) 12%, var(--bg-elev))" />
        <line x1="0" y1="4" x2="8" y2="4" stroke="var(--c-value)" stroke-width="1.6" />
      </pattern>
      <pattern id="vr-p-none" width="6" height="6" patternUnits="userSpaceOnUse">
        <rect width="6" height="6" style="fill: color-mix(in srgb, var(--c-neutral) 16%, var(--bg-elev))" />
        <circle cx="3" cy="3" r="1.4" fill="var(--c-neutral)" />
      </pattern>
    </defs>
  </svg>

  <div class="widget-row fn-row" role="radiogroup" aria-label="Landscape">
    {#each FNS1 as f (f.key)}
      <button type="button" class="btn btn-small" role="radio" aria-checked={key === f.key} class:active={key === f.key} data-testid={`vr-preset-${f.key}`} onclick={() => choose(f.key)}>{f.name}</button>
    {/each}
    <button type="button" class="btn btn-small" role="radio" aria-checked={key === 'map'} class:active={key === 'map'} data-testid="vr-preset-map" onclick={() => choose('map')}>2-D map of P1.F1</button>
  </div>
  <p class="fn-label"><b>{is2d ? 'f(x, y) = (x² − 1)² + 0.3x + y²' : fn.label}</b> <span class="origin">({is2d ? 'the Two valleys landscape of P1.F1, made up' : fn.origin})</span></p>

  {#if !is2d}
    <Plot x={fn.xr} y={fn.yr} aspect={0.72} minHeight={230} maxHeight={380} xLabel="x" yLabel="f(x)" label={ariaPlot}>
      {#snippet children(s)}
        <!-- the colour strip: where gradient descent ends when it starts at each x -->
        <g data-testid="vr-strip">
          {#each strip as b, i (i)}
            {@const w = (s.box.right - s.box.left) / strip.length}
            <rect x={s.box.left + i * w} y={s.box.bottom - 12} width={w + 0.6} height="12"
              style={b === 'global' ? 'fill: color-mix(in srgb, var(--c-good) 55%, var(--bg-elev))' : b === 'local' ? 'fill: url(#vr-p-local)' : b === 'slow' ? 'fill: url(#vr-p-slow)' : 'fill: url(#vr-p-none)'} data-basin={b} />
          {/each}
        </g>
        <rect class="tap" x={s.box.left} y={s.box.top} width={s.box.right - s.box.left} height={s.box.bottom - s.box.top - 12} fill="transparent" role="presentation" data-testid="vr-tap"
          onclick={(e) => { setStart(s.toData(e).x); }} />
        <polyline class="curve" points={curve1.map(([a, b]) => `${s.sx(a)},${s.sy(b)}`).join(' ')} />

        <!-- the chord -->
        {#if Math.abs(ca - cb) > 1e-6}
          {#if !chord.ok}
            <line class="gap" x1={s.sx(chord.worstX)} y1={s.sy(fn.f(chord.worstX))} x2={s.sx(chord.worstX)}
              y2={s.sy(fn.f(Math.min(ca, cb)) + ((fn.f(Math.max(ca, cb)) - fn.f(Math.min(ca, cb))) * (chord.worstX - Math.min(ca, cb))) / (Math.abs(ca - cb)))} />
          {/if}
          <line class="chord" x1={s.sx(ca)} y1={s.sy(fn.f(ca))} x2={s.sx(cb)} y2={s.sy(fn.f(cb))} data-testid="vr-chord" />
          <circle class="chord-end" cx={s.sx(ca)} cy={s.sy(fn.f(ca))} r="5" />
          <circle class="chord-end" cx={s.sx(cb)} cy={s.sy(fn.f(cb))} r="5" />
        {/if}

        <!-- flat points: G global minimum, L local minimum, H hilltop, B flat bend -->
        {#each fn.crit as c (c.x)}
          <g class={`mk mk-${c.kind}`} data-testid={`vr-mark-${markLetter(c)}`}>
            <circle cx={s.sx(c.x)} cy={s.sy(fn.f(c.x))} r="9" />
            <text x={s.sx(c.x)} y={s.sy(fn.f(c.x)) + 4} text-anchor="middle">{markLetter(c)}</text>
          </g>
        {/each}

        {#each trail1 as v, i (i)}
          {#if i > 0}
            <line class="trail" x1={s.sx(trail1[i - 1])} y1={s.sy(fn.f(trail1[i - 1]))} x2={s.sx(v)} y2={s.sy(fn.f(v))} />
          {/if}
        {/each}
        {#each dots1 as v, i (i)}<circle class="past" cx={s.sx(v)} cy={s.sy(fn.f(v))} r="3" />{/each}
        {#if Number.isFinite(ball1) && Math.abs(ball1) < 20}
          <circle class="ball" cx={s.sx(ball1)} cy={s.sy(fn.f(ball1))} r="6.5" data-testid="vr-ball" />
        {/if}

        <!-- the start handle -->
        <g class="handle" tabindex="0" role="slider" aria-label="Start of the ball. Drag along the curve, or use the arrow keys."
          aria-valuemin={fn.xr[0]} aria-valuemax={fn.xr[1]} aria-valuenow={sx} data-testid="vr-handle"
          onkeydown={startKey} {@attach draggable(() => s, (px) => setStart(px))}>
          <circle cx={s.sx(sx)} cy={s.sy(fn.f(sx))} r="22" fill="transparent" />
          <circle class="handle-ring" cx={s.sx(sx)} cy={s.sy(fn.f(sx))} r="10" fill="none" stroke="var(--c-value)" stroke-width="3" />
        </g>
      {/snippet}
    </Plot>
  {:else}
    <div class="stage" bind:clientWidth={W}>
      <svg bind:this={svgEl} viewBox={`0 0 ${Wp} ${H2}`} width={Wp} height={H2} role="img" data-testid="vr-svg2" aria-label={ariaPlot}>
        <defs><clipPath id="vr-clip2"><rect x={padL} y={padT} width={bw} height={bh} /></clipPath></defs>
        <rect class="frame" x={padL} y={padT} width={bw} height={bh} />
        <g class="axes">
          {#each xt2 as t (t)}<text x={S2.sx(t)} y={padT + bh + 16} text-anchor="middle">{fmt(t)}</text>{/each}
          {#each yt2 as t (t)}<text x={padL - 5} y={S2.sy(t) + 4} text-anchor="end">{fmt(t)}</text>{/each}
          <text class="axis-label" x={padL + bw} y={padT + bh + 25} text-anchor="end">x</text>
          <text class="axis-label" x={4} y={padT + 10}>y</text>
        </g>
        <g clip-path="url(#vr-clip2)">
          <g data-testid="vr-cells">
            {#each map2 as b, i (i)}
              {@const cx = i % MAP_NX}
              {@const cy = Math.floor(i / MAP_NX)}
              {@const cw = (XR2[1] - XR2[0]) / MAP_NX}
              {@const chh = (YR2[1] - YR2[0]) / MAP_NY}
              <rect x={S2.sx(XR2[0] + cx * cw)} y={S2.sy(YR2[0] + (cy + 1) * chh)} width={cw * kk + 0.8} height={chh * kk + 0.8} data-basin={b}
                style={b === 'global' ? 'fill: color-mix(in srgb, var(--c-good) 40%, var(--bg-elev))' : b === 'local' ? 'fill: url(#vr-p-local)' : b === 'slow' ? 'fill: url(#vr-p-slow)' : 'fill: url(#vr-p-none)'} />
            {/each}
          </g>
          <g transform={`translate(${S2.sx(0)} ${S2.sy(0)}) scale(${kk} ${-kk})`}>
            <path class="levels" d={levelsD()} />
          </g>
        </g>
        {#each CRIT2 as c (c.x)}
          <g class={`mk mk-${c.kind}`} data-testid={`vr-mark2-${markLetter(c)}`}>
            <circle cx={S2.sx(c.x)} cy={S2.sy(c.y ?? 0)} r="9" />
            <text x={S2.sx(c.x)} y={S2.sy(c.y ?? 0) + 4} text-anchor="middle">{markLetter(c)}</text>
          </g>
        {/each}
        <polyline class="trail2" fill="none" points={trail2.map((p) => `${S2.sx(p[0])},${S2.sy(p[1])}`).join(' ')} />
        {#each r2.path.slice(0, Math.min(idx + 1, 41)) as p, i (i)}<circle class="past" cx={S2.sx(p[0])} cy={S2.sy(p[1])} r="2.6" />{/each}
        {#if ball2 && Math.abs(ball2[0]) < 20 && Math.abs(ball2[1]) < 20}<circle class="ball" cx={S2.sx(ball2[0])} cy={S2.sy(ball2[1])} r="6" data-testid="vr-ball" />{/if}
        <rect class="tap" x={padL} y={padT} width={bw} height={bh} fill="transparent" role="presentation" data-testid="vr-tap"
          onclick={(e) => { const p = S2.toData(e); setStart(p.x, p.y); }} />
        <g class="handle" tabindex="0" role="button" data-testid="vr-handle"
          aria-label={`Start of the ball, x = ${fmt(sx, 2)}, y = ${fmt(sy, 2)}. Drag it, or use the arrow keys (hold Shift for bigger steps).`}
          onkeydown={startKey} {@attach draggable(() => S2, (x, y) => setStart(x, y))}>
          <circle cx={S2.sx(sx)} cy={S2.sy(sy)} r="22" fill="transparent" />
          <circle class="handle-ring" cx={S2.sx(sx)} cy={S2.sy(sy)} r="10" fill="none" stroke="var(--c-value)" stroke-width="3" />
        </g>
      </svg>
    </div>
  {/if}

  <div class="legend" aria-hidden="false">
    <span class="sw"><svg width="22" height="14"><rect width="22" height="14" style="fill: color-mix(in srgb, var(--c-good) 55%, var(--bg-elev))" /></svg> ends at the global minimum</span>
    <span class="sw"><svg width="22" height="14"><rect width="22" height="14" fill="url(#vr-p-local)" /></svg> ends at a worse (local) minimum</span>
    <span class="sw"><svg width="22" height="14"><rect width="22" height="14" fill="url(#vr-p-none)" /></svg> does not end at a minimum</span>
    <span class="sw"><svg width="22" height="14"><rect width="22" height="14" fill="url(#vr-p-slow)" /></svg> not finished after {MAX_STEPS} steps (still moving)</span>
  </div>
  <p class="widget-hint">The {is2d ? 'colours on the map show' : 'strip along the bottom shows'} where the ball would end if it started there, for η = {fmt(eta, 2)}.
    Markers: G global minimum, L local minimum, H hilltop (maximum), B flat bend, S saddle (the pass). The ring is the start, the dot is the ball.</p>

  <p class={`status ${status.cls}`} aria-live="polite" data-testid="vr-status">{status.text}</p>

  <div class="widget-controls two">
    <Slider label={is2d ? 'Start x' : 'Start x'} bind:value={sx} min={is2d ? XR2[0] : fn.xr[0]} max={is2d ? XR2[1] : fn.xr[1]} step={0.01} oninput={(v) => { sx = r4(v); replay(); }} />
    {#if is2d}<Slider label="Start y" bind:value={sy} min={YR2[0]} max={YR2[1]} step={0.01} oninput={(v) => { sy = r4(v); replay(); }} />{/if}
    <Slider label="Step size η" bind:value={eta} min={0.01} max={0.3} step={0.01} oninput={(v) => { eta = v; replay(); }} />
  </div>
  <div class="widget-row" role="group" aria-label="Moves">
    {#each flats as c, i (i)}
      <button type="button" class="btn btn-small" data-testid={`vr-go-flat-${i}`}
        onclick={() => setStart(c.x, is2d ? 1 : undefined, true)}>{is2d ? 'Start on the pass line (y = 1)' : `Start exactly on the ${c.kind === 'max' ? 'hilltop' : 'flat bend'}`}</button>
    {/each}
    {#if is2d}<button type="button" class="btn btn-small" data-testid="vr-go-pass" onclick={() => setStart(TWO_HILL, 0, true)}>Start exactly at the pass</button>{/if}
    <button type="button" class="btn btn-small" data-testid="vr-replay" onclick={replay} disabled={!animOK}>Replay the roll</button>
  </div>

  <div class="readouts two" data-testid="vr-readouts">
    <div><span class="c-value">start</span> {is2d ? '(x, y)' : 'x'} = <b data-testid="vr-start">{is2d ? `(${fmt(sx, 2)}, ${fmt(sy, 2)})` : fmt(sx, 2)}</b></div>
    <div>end {is2d ? '(x, y)' : 'x'} = <b data-testid="vr-end">{is2d ? `(${fmt(endXY[0], 3)}, ${fmt(endXY[1], 3)})` : fmt(endXY[0], 3)}</b></div>
    <div>end value f = <b data-testid="vr-value">{fmt(endValue, 3)}</b></div>
    <div>steps = <b data-testid="vr-steps">{steps}</b></div>
    <div class="full">which minimum: <b data-testid="vr-which">{whichWord}</b></div>
    {#if curv !== null}<div class="full">curvature at the end, f″ = <b data-testid="vr-curv">{fmt(curv, 2)}</b> ({curv > 1e-9 ? 'positive: curves up' : curv < -1e-9 ? 'negative: curves down' : 'zero: the test cannot decide'})</div>{/if}
  </div>

  {#if !is2d}
    <div class="chord-box">
      <p class="widget-title">Chord test: is the curve always below the straight line between two of its points?</p>
      <div class="widget-controls two">
        <Slider label="Chord end a" bind:value={ca} min={fn.xr[0]} max={fn.xr[1]} step={0.05} oninput={() => (found = '')} />
        <Slider label="Chord end b" bind:value={cb} min={fn.xr[0]} max={fn.xr[1]} step={0.05} oninput={() => (found = '')} />
      </div>
      <div class="widget-row"><button type="button" class="btn btn-small" data-testid="vr-search" onclick={searchChord}>Search for a failing pair</button></div>
      <p class={`status ${chordStatus.cls}`} aria-live="polite" data-testid="vr-chord-status">{chordStatus.text}</p>
      {#if found}<p class="widget-hint" data-testid="vr-found">{found}</p>{/if}
    </div>
  {/if}
  {#if !animOK}<p class="widget-hint">Lite Mode or reduced motion is on, so the whole path appears at once.</p>{/if}
</div>

<style>
  .fn-row { margin: 0 0 0.4rem; }
  .fn-row .active { border-color: var(--accent); background: var(--accent-soft); }
  .fn-label { margin: 0.1rem 0.25rem 0.3rem; font-size: 0.9rem; overflow-wrap: anywhere; }
  .origin { color: var(--text-muted); font-size: 0.85rem; }
  .stage { max-width: 560px; margin: 0.2rem auto 0; }
  svg { font-family: var(--font-sans); }
  .stage svg { display: block; margin: 0 auto; max-width: 100%; }
  .curve { fill: none; stroke: var(--text); stroke-width: 2.5; stroke-linejoin: round; }
  .chord { stroke: var(--c-second); stroke-width: 2.5; stroke-dasharray: 7 4; }
  .chord-end { fill: var(--c-second); stroke: var(--bg-elev); stroke-width: 2; }
  .gap { stroke: var(--c-bad); stroke-width: 3; }
  .trail { stroke: var(--c-value); stroke-width: 2.2; }
  .trail2 { stroke: var(--c-value); stroke-width: 2.2; stroke-linejoin: round; }
  .past { fill: var(--c-value); opacity: 0.75; }
  .ball { fill: var(--c-value); stroke: var(--bg-elev); stroke-width: 2.5; }
  .mk circle { fill: var(--bg-elev); stroke: var(--text); stroke-width: 1.8; pointer-events: none; }
  .mk-min circle { stroke: var(--c-good); stroke-width: 2.4; }
  .mk text { font-size: 11px; font-weight: 800; fill: var(--text); pointer-events: none; }
  .tap { cursor: crosshair; }
  .handle { cursor: grab; touch-action: none; }
  .handle:focus-visible .handle-ring { stroke: var(--accent); stroke-width: 4.5; }
  .frame { fill: var(--bg-sunken); stroke: var(--border); }
  .axes text { fill: var(--text-muted); font-size: 11.5px; }
  .axes .axis-label { font-style: italic; font-size: 13px; }
  .levels { fill: none; stroke: var(--text); stroke-width: 1; opacity: 0.55; vector-effect: non-scaling-stroke; }
  .legend { display: flex; flex-wrap: wrap; justify-content: center; gap: 0.3rem 0.9rem; font-size: 0.8rem; color: var(--text-muted); margin-top: 0.4rem; }
  .sw { display: inline-flex; align-items: center; gap: 0.35rem; }
  .sw svg { border: 1px solid var(--border); border-radius: 3px; flex: none; }
  .chord-box { margin-top: 1rem; }
  .readouts div { overflow-wrap: anywhere; }
</style>
