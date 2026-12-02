<script lang="ts">
  // P4.3: a tiny network trained live by gradient descent on made-up 2-D data. Left: the input plane with the decision boundary.
  // Right: where the same points (and a grid of lines) land after the LAST hidden layer, which always has two units, so it is a plane
  // too. The output unit draws one straight line in that plane; pulled back to the input plane it becomes the curved boundary.
  import { onMount } from 'svelte';
  import { fmt, niceTicks } from '../kit/math';
  import {
    PRESETS, ARCH, LRS, MAX_STEPS, NSEEDS, makeData, initNet, cloneNet, forward, hiddenOf, lossAcc, step, contourSegments,
    type Preset, type Act, type Arch, type Layer,
  } from './mlpPlaygroundFns';

  let { initialPreset = 'xor' }: { initialPreset?: Preset } = $props();

  const NAMES: Record<Preset, string> = { xor: 'XOR', circles: 'Circles', moons: 'Two moons', linear: 'Linear' };
  const ACTS: [Act, string][] = [['tanh', 'tanh'], ['relu', 'ReLU'], ['linear', 'none (linear)']];
  const ARCH_NAMES: Record<Arch, string> = { one: '2 → 2 → 1', two: '2 → 4 → 2 → 1' };

  let preset = $state<Preset>(initialPreset);
  let arch = $state<Arch>('one');
  let act = $state<Act>('tanh');
  let lrIdx = $state(1);
  let seed = $state(1);
  let steps = $state(0);
  let ver = $state(0);              // bumped whenever the weights change, so the pictures redraw
  let playing = $state(false);
  let lite = $state(false);
  let reduced = $state(false);
  let busy = $state(false);
  let timer: ReturnType<typeof setInterval> | undefined;

  let data = $state.raw(makeData(initialPreset));
  let net: Layer[] = initNet('one', 1);
  const eta = $derived(LRS[lrIdx]);
  const animOK = $derived(!lite && !reduced);
  const done = $derived(steps >= MAX_STEPS);

  function reset() {
    stop();
    data = makeData(preset);
    net = initNet(arch, seed);
    steps = 0;
    ver++;
  }
  function stop() { clearInterval(timer); timer = undefined; playing = false; busy = false; }
  function advance(n: number) {
    const k = Math.min(n, MAX_STEPS - steps);
    for (let i = 0; i < k; i++) step(net, act, data, eta);
    steps += k;
    ver++;
  }
  function stepOnce() { stop(); advance(1); }
  function plus100() { stop(); advance(100); }
  function toggle() {
    if (playing || busy) { stop(); return; }
    if (done) return;
    if (!animOK) {
      // Lite Mode or reduced motion: train to the end without animation, in chunks so the page stays responsive.
      busy = true;
      const chunk = () => {
        if (!busy) return;
        const k = Math.min(200, MAX_STEPS - steps);
        for (let i = 0; i < k; i++) step(net, act, data, eta);
        steps += k;
        if (steps >= MAX_STEPS) { busy = false; ver++; } else setTimeout(chunk, 0);
      };
      setTimeout(chunk, 0);
      return;
    }
    playing = true;
    timer = setInterval(() => {
      advance(15);
      if (steps >= MAX_STEPS) stop();
    }, 30);
  }
  const pick = (f: () => void) => () => { f(); reset(); };
  function newStart() { seed = (seed % NSEEDS) + 1; reset(); }

  onMount(() => {
    const readLite = () => { lite = document.documentElement.dataset.lite === 'true'; };
    readLite();
    reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.addEventListener('lml-lite-change', readLite);
    return () => { window.removeEventListener('lml-lite-change', readLite); clearInterval(timer); };
  });

  // ------------------------------------------------------------------ geometry
  const S = 330, PL = 34, PT = 10, PS = 288;           // svg size, plot left, plot top, plot side
  const XR = [-2, 2];
  const ix = (v: number) => PL + ((v - XR[0]) / (XR[1] - XR[0])) * PS;
  const iy = (v: number) => PT + PS - ((v - XR[0]) / (XR[1] - XR[0])) * PS;
  const GRID_C = [-2, -1.5, -1, -0.5, 0, 0.5, 1, 1.5, 2];
  const M = 40;                                        // shading cells per side
  const xticks = [-2, -1, 0, 1, 2];

  type Pic = {
    loss: number; acc: number;
    cells: { x: number; y: number; p: number }[];
    boundary: number[][];
    hpts: number[][];
    hr: { lo: [number, number]; hi: [number, number] };
    hcells: { x: number; y: number; p: number }[];
    hline: number[][] | null;
    vlines: string[]; hlines: string[];
    hCellW: number; hCellH: number;
  };

  const pic = $derived.by<Pic>(() => {
    ver; // re-run whenever the weights change
    const a = act;
    const nl = net.length;
    const { loss, acc } = lossAcc(net, a, data);
    // input plane: probability on a grid
    const cells: Pic['cells'] = [];
    const vals: number[] = [];
    const h = (XR[1] - XR[0]) / M;
    for (let j = 0; j <= M; j++) for (let i = 0; i <= M; i++) vals.push(forward(net, a, [XR[0] + i * h, XR[0] + j * h])[nl][0]);
    for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) {
      cells.push({ x: i, y: j, p: (vals[j * (M + 1) + i] + vals[j * (M + 1) + i + 1] + vals[(j + 1) * (M + 1) + i] + vals[(j + 1) * (M + 1) + i + 1]) / 4 });
    }
    const boundary = contourSegments(vals, M, 0.5, XR[0], XR[0], h);
    // hidden plane: where each data point lands, and the range to draw
    const hpts = data.X.map((x) => hiddenOf(net, a, x));
    let lo: [number, number], hi: [number, number];
    if (a === 'tanh') { lo = [-1.1, -1.1]; hi = [1.1, 1.1]; }
    else {
      const xs = hpts.map((p) => p[0]), ys = hpts.map((p) => p[1]);
      const mn = [Math.min(...xs), Math.min(...ys)], mx = [Math.max(...xs), Math.max(...ys)];
      const span = Math.max(mx[0] - mn[0], mx[1] - mn[1], 0.6) * 1.25;
      const c = [(mn[0] + mx[0]) / 2, (mn[1] + mx[1]) / 2];
      lo = [c[0] - span / 2, c[1] - span / 2]; hi = [c[0] + span / 2, c[1] + span / 2];
    }
    // hidden plane shading: the output unit sees only (h1, h2), so its probability is a function of them
    const out = net[nl - 1];
    const HM = 24;
    const hcells: Pic['hcells'] = [];
    const hw = (hi[0] - lo[0]) / HM, hh = (hi[1] - lo[1]) / HM;
    for (let j = 0; j < HM; j++) for (let i = 0; i < HM; i++) {
      const z = out.b[0] + out.W[0] * (lo[0] + (i + 0.5) * hw) + out.W[1] * (lo[1] + (j + 0.5) * hh);
      hcells.push({ x: lo[0] + i * hw, y: lo[1] + j * hh, p: 1 / (1 + Math.exp(-z)) });
    }
    // the straight line w . h + b = 0 inside the box
    const [w1, w2, b0] = [out.W[0], out.W[1], out.b[0]];
    const pts: number[][] = [];
    if (Math.abs(w2) > 1e-9) for (const hx of [lo[0], hi[0]]) { const hy = -(b0 + w1 * hx) / w2; if (hy >= lo[1] && hy <= hi[1]) pts.push([hx, hy]); }
    if (Math.abs(w1) > 1e-9) for (const hy of [lo[1], hi[1]]) { const hx = -(b0 + w2 * hy) / w1; if (hx >= lo[0] && hx <= hi[0]) pts.push([hx, hy]); }
    const hline = pts.length >= 2 ? [pts[0], pts[pts.length - 1]] : null;
    // the grid of lines, warped
    const toH = (u: number, v: number) => {
      const q = hiddenOf(net, a, [u, v]);
      return `${hx(q[0], lo, hi).toFixed(1)},${hy(q[1], lo, hi).toFixed(1)}`;
    };
    const vlines: string[] = [], hlines: string[] = [];
    for (const c of GRID_C) {
      const va: string[] = [], ha: string[] = [];
      for (let k = 0; k <= 40; k++) { const t = XR[0] + (k / 40) * (XR[1] - XR[0]); va.push(toH(c, t)); ha.push(toH(t, c)); }
      vlines.push(va.join(' ')); hlines.push(ha.join(' '));
    }
    return { loss, acc, cells, boundary, hpts, hr: { lo, hi }, hcells, hline, vlines, hlines, hCellW: PS / HM, hCellH: PS / HM };
  });

  const hx = (v: number, lo: number[], hi: number[]) => PL + ((v - lo[0]) / (hi[0] - lo[0])) * PS;
  const hy = (v: number, lo: number[], hi: number[]) => PT + PS - ((v - lo[1]) / (hi[1] - lo[1])) * PS;
  const hticks = $derived(niceTicks(pic.hr.lo[0], pic.hr.hi[0], 4).filter((t) => t >= pic.hr.lo[0] && t <= pic.hr.hi[0]));
  const hticksY = $derived(niceTicks(pic.hr.lo[1], pic.hr.hi[1], 4).filter((t) => t >= pic.hr.lo[1] && t <= pic.hr.hi[1]));
  const TRI = (x: number, y: number) => `M${x} ${y - 6}L${x + 5.5} ${y + 4}L${x - 5.5} ${y + 4}Z`;
  const cellFill = (p: number) => (p > 0.5 ? 'var(--c-second)' : 'var(--c-value)');
  const cellOp = (p: number) => (0.08 + 0.4 * Math.abs(p - 0.5) * 2).toFixed(3);
  const accPct = $derived(Math.round(pic.acc * 100));
  const dataAttr = $derived(ver >= 0 ? JSON.stringify(net.map((L) => ({ W: L.W, b: L.b }))) : '');

  const status = $derived.by(() => {
    if (steps === 0) {
      return act === 'linear'
        ? 'No squashing step: every layer is a straight-line map, so the right-hand plane is only a stretched, turned copy of the left one. Press Play.'
        : 'This is the random starting network. The right-hand plane shows where the first guess sends each point. Press Play.';
    }
    if (pic.acc >= 0.999) return `Step ${steps}: every point is on the correct side. In the right-hand plane one straight line now separates the two classes.`;
    if (act === 'linear' && done) return `Step ${steps}: ended at ${accPct}%. With no squashing step the whole network is one straight line in the input plane, whatever the data.`;
    return `Step ${steps}: ${accPct}% correct. ${done ? 'This run has reached the step limit. Try New start, a different squash or a bigger network.' : 'Keep training, or try a bigger network or New start.'}`;
  });
  const aria1 = $derived(`Input plane with ${data.X.length} points of two classes. The decision boundary and shading show the current network. ${accPct} percent of the points are classified correctly.`);
  const aria2 = $derived(`Hidden plane: the positions of the same points after the last hidden layer, with the straight line drawn by the output unit. ${accPct} percent are on the correct side.`);
</script>

<div class="widget mlp" data-testid="mlp-root" data-step={steps} data-loss={pic.loss} data-acc={pic.acc} data-seed={seed} data-weights={dataAttr} data-lite={lite} data-playing={playing}>
  <div class="widget-row" role="group" aria-label="Data set">
    <span class="lab">Data:</span>
    {#each PRESETS as p (p)}
      <button type="button" class="btn btn-small" class:active={preset === p} aria-pressed={preset === p} data-testid={`mlp-preset-${p}`} onclick={pick(() => (preset = p))}>{NAMES[p]}</button>
    {/each}
  </div>
  <div class="widget-row" role="group" aria-label="Network size">
    <span class="lab">Network:</span>
    {#each Object.keys(ARCH_NAMES) as k (k)}
      <button type="button" class="btn btn-small" class:active={arch === k} aria-pressed={arch === k} data-testid={`mlp-arch-${k}`} onclick={pick(() => (arch = k as Arch))}>{ARCH_NAMES[k as Arch]}</button>
    {/each}
  </div>
  <div class="widget-row" role="group" aria-label="Squashing function of the hidden units">
    <span class="lab">Squash:</span>
    {#each ACTS as [k, name] (k)}
      <button type="button" class="btn btn-small" class:active={act === k} aria-pressed={act === k} data-testid={`mlp-act-${k}`} onclick={pick(() => (act = k))}>{name}</button>
    {/each}
  </div>
  <div class="widget-row" role="group" aria-label="Learning rate">
    <span class="lab">Learning rate η:</span>
    {#each LRS as v, i (v)}
      <button type="button" class="btn btn-small" class:active={lrIdx === i} aria-pressed={lrIdx === i} data-testid={`mlp-lr-${i}`} onclick={() => (lrIdx = i)}>{v}</button>
    {/each}
  </div>

  <div class="panels">
    <figure class="panel">
      <figcaption><b>Input plane</b> <i>(x₁, x₂)</i></figcaption>
      <svg viewBox={`0 0 ${S} ${S}`} role="img" aria-label={aria1} data-testid="mlp-input-plane">
        <defs><clipPath id="mlp-clip-in"><rect x={PL} y={PT} width={PS} height={PS} /></clipPath></defs>
        <rect class="frame" x={PL} y={PT} width={PS} height={PS} />
        <g clip-path="url(#mlp-clip-in)">
          {#each pic.cells as c (c.x * 1000 + c.y)}
            <rect x={PL + (c.x * PS) / M} y={PT + PS - ((c.y + 1) * PS) / M} width={PS / M + 0.4} height={PS / M + 0.4} fill={cellFill(c.p)} fill-opacity={cellOp(c.p)} />
          {/each}
          {#each GRID_C as c, i (c)}
            <line class="g-v" x1={ix(c)} x2={ix(c)} y1={PT} y2={PT + PS} class:axis={c === 0} />
            <line class="g-h" x1={PL} x2={PL + PS} y1={iy(c)} y2={iy(c)} class:axis={c === 0} />
          {/each}
          {#each pic.boundary as s, i (i)}<line class="bound" x1={ix(s[0])} y1={iy(s[1])} x2={ix(s[2])} y2={iy(s[3])} />{/each}
          {#each data.X as p, i (i)}
            {#if data.y[i] === 0}<circle class="pt c0" cx={ix(p[0])} cy={iy(p[1])} r="4.6" />{:else}<path class="pt c1" d={TRI(ix(p[0]), iy(p[1]))} />{/if}
          {/each}
        </g>
        <g class="axes">
          {#each xticks as t (t)}<text x={ix(t)} y={PT + PS + 15} text-anchor="middle">{t}</text><text x={PL - 6} y={iy(t) + 4} text-anchor="end">{t}</text>{/each}
          <text class="axis-label" x={PL + PS} y={PT + PS + 28} text-anchor="end">x₁</text>
          <text class="axis-label" x={2} y={PT + 9}>x₂</text>
        </g>
      </svg>
    </figure>

    <figure class="panel">
      <figcaption><b>Hidden plane</b> <i>(h₁, h₂)</i>, last hidden layer</figcaption>
      <svg viewBox={`0 0 ${S} ${S}`} role="img" aria-label={aria2} data-testid="mlp-hidden-plane">
        <defs><clipPath id="mlp-clip-h"><rect x={PL} y={PT} width={PS} height={PS} /></clipPath></defs>
        <rect class="frame" x={PL} y={PT} width={PS} height={PS} />
        <g clip-path="url(#mlp-clip-h)">
          {#each pic.hcells as c, i (i)}
            <rect x={hx(c.x, pic.hr.lo, pic.hr.hi)} y={hy(c.y, pic.hr.lo, pic.hr.hi) - pic.hCellH} width={pic.hCellW + 0.4} height={pic.hCellH + 0.4} fill={cellFill(c.p)} fill-opacity={cellOp(c.p)} />
          {/each}
          {#each pic.vlines as pts, i (i)}<polyline class="g-v" class:axis={GRID_C[i] === 0} points={pts} fill="none" />{/each}
          {#each pic.hlines as pts, i (i)}<polyline class="g-h" class:axis={GRID_C[i] === 0} points={pts} fill="none" />{/each}
          {#if pic.hline}
            <line class="bound" x1={hx(pic.hline[0][0], pic.hr.lo, pic.hr.hi)} y1={hy(pic.hline[0][1], pic.hr.lo, pic.hr.hi)} x2={hx(pic.hline[1][0], pic.hr.lo, pic.hr.hi)} y2={hy(pic.hline[1][1], pic.hr.lo, pic.hr.hi)} data-testid="mlp-hidden-line" />
          {/if}
          {#each pic.hpts as p, i (i)}
            {#if data.y[i] === 0}<circle class="pt c0" cx={hx(p[0], pic.hr.lo, pic.hr.hi)} cy={hy(p[1], pic.hr.lo, pic.hr.hi)} r="4.6" />{:else}<path class="pt c1" d={TRI(hx(p[0], pic.hr.lo, pic.hr.hi), hy(p[1], pic.hr.lo, pic.hr.hi))} />{/if}
          {/each}
        </g>
        <g class="axes">
          {#each hticks as t (t)}<text x={hx(t, pic.hr.lo, pic.hr.hi)} y={PT + PS + 15} text-anchor="middle">{fmt(t, 1)}</text>{/each}
          {#each hticksY as t (t)}<text x={PL - 6} y={hy(t, pic.hr.lo, pic.hr.hi) + 4} text-anchor="end">{fmt(t, 1)}</text>{/each}
          <text class="axis-label" x={PL + PS} y={PT + PS + 28} text-anchor="end">h₁</text>
          <text class="axis-label" x={2} y={PT + 9}>h₂</text>
        </g>
      </svg>
    </figure>
  </div>

  <div class="legend">
    <span class="sw"><svg width="14" height="14" aria-hidden="true"><circle cx="7" cy="7" r="4.6" class="pt c0" /></svg> class 0 (blue)</span>
    <span class="sw"><svg width="14" height="14" aria-hidden="true"><path d={TRI(7, 8)} class="pt c1" /></svg> class 1 (pink)</span>
    <span class="sw"><svg width="30" height="14" aria-hidden="true"><line x1="2" y1="7" x2="28" y2="7" class="bound" /></svg> where the output is 0.5</span>
    <span class="sw"><svg width="30" height="14" aria-hidden="true"><line x1="2" y1="4" x2="28" y2="4" class="g-v" /><line x1="2" y1="10" x2="28" y2="10" class="g-h" /></svg> grid lines (solid: x₁ constant, dashed: x₂ constant)</span>
  </div>

  <div class="widget-row" role="group" aria-label="Training controls">
    <button type="button" class="btn" data-testid="mlp-play" onclick={toggle} disabled={done && !playing && !busy}>{playing || busy ? 'Pause' : done ? 'Done' : lite || reduced ? 'Train to the end' : 'Play'}</button>
    <button type="button" class="btn" data-testid="mlp-step" onclick={stepOnce} disabled={done}>Step</button>
    <button type="button" class="btn" data-testid="mlp-step100" onclick={plus100} disabled={done}>+100 steps</button>
    <button type="button" class="btn" data-testid="mlp-reset" onclick={reset}>Reset</button>
    <button type="button" class="btn" data-testid="mlp-newstart" onclick={newStart}>New start ({seed} of {NSEEDS})</button>
  </div>

  <div class="readouts" data-testid="mlp-readouts">
    <div>step = <b data-testid="mlp-steps">{steps}</b> of {MAX_STEPS}</div>
    <div>loss = <b data-testid="mlp-loss">{fmt(pic.loss, 3)}</b></div>
    <div>correct = <b data-testid="mlp-acc">{accPct}%</b></div>
  </div>
  <p class="status" aria-live="polite" data-testid="mlp-status">{status}</p>
  <p class="widget-hint">Made-up points, {data.X.length} per data set. Network: {ARCH_NAMES[arch]} (inputs, hidden units, output), η = {eta}, full-batch gradient descent on the cross-entropy loss. “New start” picks another random starting network. The right-hand plane is the output of the last hidden layer, which always has two units.{#if !animOK} Animation is off, so Play trains to the end in one go.{/if}</p>
</div>

<style>
  .lab { font-size: 0.9rem; font-weight: 600; }
  .active { border-color: var(--accent); background: var(--accent-soft); }
  .panels { display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 0.6rem; margin-top: 0.7rem; }
  .panel { margin: 0; }
  figcaption { font-size: 0.88rem; margin: 0 0.2rem 0.15rem; }
  svg { display: block; width: 100%; max-width: 420px; height: auto; margin: 0 auto; font-family: var(--font-sans); }
  .frame { fill: var(--bg-sunken); stroke: var(--border); }
  .axes text { fill: var(--text-muted); font-size: 11.5px; }
  .axes .axis-label { font-style: italic; font-size: 12.5px; }
  .g-v, .g-h { stroke: var(--text-muted); stroke-width: 0.8; opacity: 0.7; }
  .g-h { stroke-dasharray: 4 3; }
  .axis { stroke-width: 1.8; opacity: 0.9; }
  .bound { stroke: var(--text); stroke-width: 2.6; fill: none; stroke-linecap: round; }
  .pt { stroke: var(--bg-elev); stroke-width: 1.4; }
  .c0 { fill: var(--c-value); }
  .c1 { fill: var(--c-second); }
  .legend { display: flex; flex-wrap: wrap; justify-content: center; gap: 0.3rem 0.9rem; font-size: 0.8rem; color: var(--text-muted); margin-top: 0.4rem; }
  .sw { display: inline-flex; align-items: center; gap: 0.35rem; }
  .sw svg { flex: none; width: auto; margin: 0; }
  .readouts { display: flex; flex-wrap: wrap; gap: 0.2rem 1.2rem; margin: 0.6rem 0.25rem 0; font-size: 0.92rem; }
  .status { margin: 0.4rem 0.25rem 0; font-size: 0.92rem; }
</style>
