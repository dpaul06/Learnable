<script lang="ts">
  // P4.4 signature widget, part 2: the same made-up 2-D task (a disc inside a ring) trained from the same start with a chosen
  // activation in the two hidden layers. Shows the decision boundary and loss after N steps, and the size of the gradient in each
  // layer of a deeper stack (6 hidden layers) at its starting weights.
  import { onDestroy, onMount } from 'svelte';
  import Slider from '../kit/Slider.svelte';
  import { fmt } from '../kit/math';
  import { ACTS, actById, makeData, startTraining, trainTiny, accuracy, deepGradients, probGrid, contourSegments, sci, STEPS, SNAP_EVERY, EXTENT, LR, N_POINTS, type ActId, type TinyRun } from './activationFns';

  const G = 40;
  const { X, y } = makeData();
  const cache = new Map<ActId, { run: TinyRun; deep: number[] }>();
  function get(id: ActId) {
    let e = cache.get(id);
    if (!e) { e = { run: trainTiny(id), deep: deepGradients(id) }; cache.set(id, e); }
    return e;
  }

  // `selected` is the pressed button; `actId` is the activation whose results are shown (the same, except for the moment while a new one trains).
  let selected = $state<ActId>('relu');
  let actId = $state<ActId>('relu');
  let training = $state(0); // steps done so far while a new activation trains, 0 when idle
  let token = 0;
  let steps = $state(STEPS);
  let playing = $state(false);
  let timer: ReturnType<typeof setInterval> | null = null;
  let cw = $state(340);
  let themeTick = $state(0);
  let canvas = $state<HTMLCanvasElement | null>(null);

  const data = $derived(get(actId));
  const snap = $derived(data.run.snaps[Math.round(steps / SNAP_EVERY)]);
  const loss = $derived(data.run.losses[steps]);
  const acc = $derived(accuracy(snap, actId));
  const grid = $derived(probGrid(snap, actId, G));
  const S = $derived(Math.max(240, Math.min(cw, 420)));
  const k = $derived(S / G);
  const segs = $derived(contourSegments(grid));
  const px = (v: number) => ((v + EXTENT) / (2 * EXTENT)) * S;
  const py = (v: number) => S - ((v + EXTENT) / (2 * EXTENT)) * S;

  const CW = 300, CH = 70;
  const maxLoss = $derived(Math.max(...data.run.losses));
  const curve = $derived(data.run.losses.filter((_, i) => i % 5 === 0).map((l, i, a) => `${i ? 'L' : 'M'}${(4 + (i / (a.length - 1)) * (CW - 8)).toFixed(1)} ${(4 + (1 - l / maxLoss) * (CH - 8)).toFixed(1)}`).join(''));
  const curveX = $derived(4 + (steps / STEPS) * (CW - 8));
  const curveY = $derived(4 + (1 - loss / maxLoss) * (CH - 8));

  function rgb(name: string, fallback: string) {
    const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    const m = /^#([0-9a-f]{6})$/i.exec(v) ?? /^#([0-9a-f]{6})$/i.exec(fallback)!;
    const n = parseInt(m[1], 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  $effect(() => {
    void themeTick;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const c0 = rgb('--c-value', '#1f6fd1');
    const c1 = rgb('--c-second', '#c2307a');
    const img = ctx.createImageData(G + 1, G + 1);
    for (let r = 0; r <= G; r++) for (let c = 0; c <= G; c++) {
      const p = grid[r][c];
      const col = p > 0.5 ? c1 : c0;
      const a = 0.12 + 0.4 * Math.abs(2 * p - 1);
      const o = (r * (G + 1) + c) * 4;
      img.data[o] = col[0]; img.data[o + 1] = col[1]; img.data[o + 2] = col[2]; img.data[o + 3] = Math.round(a * 255);
    }
    ctx.putImageData(img, 0, 0);
  });
  onMount(() => {
    const mo = new MutationObserver(() => themeTick++);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => mo.disconnect();
  });

  function stopPlay() {
    playing = false;
    if (timer) { clearInterval(timer); timer = null; }
  }
  onDestroy(stopPlay);
  // A new activation trains in pieces of 100 steps, so the page stays responsive (a few tens of milliseconds per piece on a phone).
  function pick(id: ActId) {
    stopPlay();
    selected = id;
    const mine = ++token;
    if (cache.has(id)) {
      training = 0;
      actId = id;
      return;
    }
    const tr = startTraining(id);
    training = 1;
    const piece = () => {
      if (mine !== token) return;
      const finished = tr.advance(100);
      if (finished) {
        cache.set(id, { run: tr.run, deep: deepGradients(id) });
        training = 0;
        actId = id;
      } else {
        training = Math.max(1, tr.stepsDone());
        setTimeout(piece, 0);
      }
    };
    setTimeout(piece, 0);
  }
  function togglePlay() {
    if (playing) return stopPlay();
    if (document.documentElement.dataset.lite === 'true') { steps = STEPS; return; }
    if (steps >= STEPS) steps = 0;
    playing = true;
    timer = setInterval(() => {
      steps = Math.min(STEPS, steps + SNAP_EVERY);
      if (steps >= STEPS) stopPlay();
    }, 45);
  }
  function setSteps(v: number) {
    stopPlay();
    steps = Math.round(v / SNAP_EVERY) * SNAP_EVERY;
  }

  const L7 = $derived(data.deep[data.deep.length - 1]);
  const L1 = $derived(data.deep[0]);
  const ratio = $derived(L1 === 0 ? null : L7 / L1);
  function barW(v: number) {
    if (!(v > 0)) return 0;
    return Math.max(0, Math.min(1, (Math.log10(v) + 7) / 7));
  }
  const fmtLoss = (v: number) => (v < 0.001 ? '< 0.001' : v.toFixed(3));
  const stepNote = $derived(actId === 'step' ? 'The step has slope 0 everywhere it has a slope, so no gradient reaches the first two weight matrices and only the output weights learn.' : '');
</script>

<div class="widget tn" data-testid="tn-root" aria-busy={training > 0} data-act={actId} data-selected={selected} data-steps={steps} data-loss={loss} data-acc={acc} data-losses={JSON.stringify(data.run.losses.filter((_, i) => i % SNAP_EVERY === 0))} data-deep={JSON.stringify(data.deep)}>
  <div class="widget-row" role="group" aria-label="Activation used in the hidden layers">
    {#each ACTS as a (a.id)}
      <button type="button" class="btn btn-small" class:active={selected === a.id} aria-pressed={selected === a.id} data-testid={`tn-btn-${a.id}`} onclick={() => pick(a.id)}>{a.name}</button>
    {/each}
  </div>

  <div class="plane" class:dim={training > 0} bind:clientWidth={cw}>
    <div class="stack" style={`width:${S}px;height:${S}px`}>
      <canvas bind:this={canvas} width={G + 1} height={G + 1} class="heat" style={`width:${S + k}px;height:${S + k}px;left:${-k / 2}px;top:${-k / 2}px`} aria-hidden="true"></canvas>
      <svg viewBox={`0 0 ${S} ${S}`} width={S} height={S} role="img" aria-label={`Decision regions of the network with ${actById(actId).name} hidden units after ${steps} steps. Class 0 (circles) lies inside, class 1 (squares) in a ring. Accuracy ${fmt(acc * 100, 1)} percent, loss ${fmtLoss(loss)}.`} data-testid="tn-plane">
        <rect class="frame" x="0.5" y="0.5" width={S - 1} height={S - 1} />
        {#each segs as sg, i (i)}
          <line class="contour" x1={sg[0] * k} y1={sg[1] * k} x2={sg[2] * k} y2={sg[3] * k} />
        {/each}
        {#each X as p, i (i)}
          {#if y[i] === 0}
            <circle class="p0" cx={px(p[0])} cy={py(p[1])} r="4" />
          {:else}
            <rect class="p1" x={px(p[0]) - 3.8} y={py(p[1]) - 3.8} width="7.6" height="7.6" />
          {/if}
        {/each}
      </svg>
    </div>
  </div>

  <Slider label="Training steps" value={steps} min={0} max={STEPS} step={SNAP_EVERY} digits={0} oninput={setSteps} />
  <div class="widget-row">
    <button type="button" class="btn btn-small primary" data-testid="tn-play" aria-pressed={playing} onclick={togglePlay}>{playing ? 'Pause' : steps >= STEPS ? 'Play again' : 'Play'}</button>
    <button type="button" class="btn btn-small" data-testid="tn-end" onclick={() => { stopPlay(); steps = STEPS; }}>Go to step {STEPS}</button>
  </div>

  <p class="widget-hint" aria-live="polite" data-testid="tn-busy">{training > 0 ? `Training with ${actById(selected).name}: ${Math.min(STEPS, training)} of ${STEPS} steps…` : ''}</p>
  <div class="readouts two" class:dim={training > 0}>
    <div class="c-value">loss after <b data-testid="tn-steps">{steps}</b> steps: <b data-testid="tn-loss">{fmtLoss(loss)}</b></div>
    <div>points on the right side: <b data-testid="tn-acc">{Math.round(acc * N_POINTS)}</b> of {N_POINTS}</div>
  </div>
  <svg viewBox={`0 0 ${CW} ${CH}`} width="100%" height={CH} class="spark" role="img" aria-label="Loss at every step, falling or staying high">
    <path class="line" d={curve} />
    <circle class="dot" cx={curveX} cy={curveY} r="4" />
  </svg>
  <p class="widget-hint">The line is the loss at every step (the top of the box is the largest loss on it), and the dot marks the step on the slider. {stepNote}</p>

  <h4 class="sub">Gradient size in each layer of a deeper stack</h4>
  <p class="widget-hint">6 hidden layers of 8 units, at their starting weights. Each bar is the root-mean-square gradient of one layer&#39;s weights, on a log scale from 10⁻⁷ to 1. Layer 1 is next to the input and layer 7 is the output layer.</p>
  <ul class="bars" aria-label="Gradient size per layer">
    {#each data.deep as v, i (i)}
      {@const sc = sci(v)}
      <li data-testid={`tn-deep-${i}`}>
        <span class="lab">Layer {i + 1}</span>
        <span class="track"><span class="bar" style={`width:${(barW(v) * 100).toFixed(1)}%`}></span></span>
        <span class="val">{#if sc}{sc.m}×10<sup>{sc.e < 0 ? '−' : ''}{Math.abs(sc.e)}</sup>{:else}0{/if}</span>
      </li>
    {/each}
  </ul>
  <p class="status" aria-live="polite" data-testid="tn-ratio">{#if ratio === null}With {actById(actId).name} the gradient in layers 1 to 6 is exactly 0.{:else}The output layer&#39;s gradient is about {ratio >= 10 ? Math.round(ratio).toLocaleString('en-US') : ratio.toFixed(1)} times the gradient in layer 1.{/if}</p>
  <p class="widget-hint">Made-up data: 40 circles in a disc and 40 squares in a ring. Plain gradient descent, learning rate {LR}, Glorot-uniform start. Other starts and weight scales (P4.12) change the numbers. The line is where the network&#39;s probability is 0.5. In Lite Mode, Play jumps to the last step.</p>
</div>

<style>
  .widget-row .active { border-color: var(--accent); background: var(--accent-soft); }
  .plane { width: 100%; display: flex; justify-content: center; margin-top: 0.6rem; }
  .stack { position: relative; max-width: 100%; overflow: hidden; }
  .heat { position: absolute; image-rendering: auto; }
  .stack svg { position: absolute; inset: 0; max-width: 100%; height: auto; }
  .frame { fill: none; stroke: var(--c-axis); stroke-width: 1; }
  .contour { stroke: var(--text); stroke-width: 2; stroke-linecap: round; }
  .p0 { fill: var(--c-value); stroke: var(--bg-elev); stroke-width: 1.2; }
  .p1 { fill: var(--c-second); stroke: var(--bg-elev); stroke-width: 1.2; }
  .spark { display: block; margin-top: 0.5rem; }
  .spark .line { fill: none; stroke: var(--text-muted); stroke-width: 1.6; }
  .spark .dot { fill: var(--text); }
  .dim { opacity: 0.5; }
  [data-testid="tn-busy"] { min-height: 1.5em; margin: 0.4rem 0 0; }
  .sub { margin: 1rem 0 0.2rem; font-size: 1rem; }
  .bars { list-style: none; margin: 0.4rem 0 0; padding: 0; display: grid; gap: 0.3rem; font-size: 0.85rem; font-variant-numeric: tabular-nums; }
  .bars li { display: grid; grid-template-columns: 4.2rem 1fr 5.2rem; gap: 0.4rem; align-items: center; }
  .track { display: block; height: 12px; background: var(--c-grid); border-radius: 2px; overflow: hidden; }
  .bar { display: block; height: 100%; background: var(--c-grad); }
  .val { text-align: right; color: var(--c-grad); font-weight: 600; white-space: nowrap; }
</style>
