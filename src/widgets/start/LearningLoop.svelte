<script lang="ts">
  // P0.2: the learning loop. A line y = w·x + b fits itself to points, one loop phase per click:
  // Predict -> Measure loss -> Update. Internally the update is gradient descent on the mean squared error.
  import Plot from '../kit/Plot.svelte';
  import Slider from '../kit/Slider.svelte';
  import { draggable } from '../kit/drag';
  import { clamp, fmt } from '../kit/math';

  type Pt = { x: number; y: number };
  type Data = { key: string; name: string; pts: Pt[]; start: [number, number]; lrs: { small: number; good: number; big: number } };

  const mk = (xs: number[], ys: number[]): Pt[] => xs.map((x, i) => ({ x, y: ys[i] }));
  const DATA: Data[] = [
    { key: 'six', name: '6 points', pts: mk([0.8, 1.6, 2.5, 3.3, 4.2, 5.0], [1.6, 3.4, 3.1, 4.7, 5.2, 6.8]),
      start: [0, 0], lrs: { small: 0.003, good: 0.03, big: 0.12 } },
    { key: 'ex', name: 'Worked example (3 points)', pts: mk([1, 2, 3], [2, 3, 7]),
      start: [1, 0], lrs: { small: 0.005, good: 0.05, big: 0.2 } },
    { key: 'out', name: 'With an outlier', pts: mk([0.8, 1.6, 2.5, 3.3, 4.2, 5.0, 1.2], [1.6, 3.4, 3.1, 4.7, 5.2, 6.8, 7.5]),
      start: [0, 0], lrs: { small: 0.003, good: 0.03, big: 0.12 } },
  ];

  const XR: [number, number] = [0, 6];
  const YR: [number, number] = [-1, 8]; // starts below 0 so the initial line ŷ = 0 is visible above the axis
  const uid = Math.random().toString(36).slice(2, 8);

  let dataKey = $state('six');
  let pts = $state<Pt[]>(DATA[0].pts.map((p) => ({ ...p })));
  let w = $state(0);
  let b = $state(0);
  let lr = $state(0.03);
  let phase = $state(0); // 0 ready, 1 predicted, 2 loss measured, 3 updated
  let steps = $state(0); // number of updates done
  let measured = $state<[number, number][]>([]); // [step, loss] each time the loss was measured
  // The model before the most recent update, with the slopes and changes that update used.
  let prev = $state<{ w: number; b: number; gw: number; gb: number; dw: number; db: number } | null>(null);
  let playing = $state(false);
  let timer: ReturnType<typeof setInterval> | undefined;

  const D = $derived(DATA.find((d) => d.key === dataKey)!);
  const n = $derived(pts.length);
  const preds = $derived(pts.map((p) => w * p.x + b));
  const errs = $derived(pts.map((p, i) => preds[i] - p.y));
  const sqs = $derived(errs.map((e) => e * e));
  const loss = $derived(sqs.reduce((a, v) => a + v, 0) / n);
  const slopeW = $derived((2 / n) * errs.reduce((a, e, i) => a + e * pts[i].x, 0));
  const slopeB = $derived((2 / n) * errs.reduce((a, e) => a + e, 0));
  const diverged = $derived(!Number.isFinite(loss) || loss > 1e4);
  const best = $derived.by(() => {
    // the exact least-squares line, only used to tell the student when they are done
    const mx = pts.reduce((a, p) => a + p.x, 0) / n, my = pts.reduce((a, p) => a + p.y, 0) / n;
    const sxx = pts.reduce((a, p) => a + (p.x - mx) ** 2, 0), sxy = pts.reduce((a, p) => a + (p.x - mx) * (p.y - my), 0);
    const bw = sxx > 0 ? sxy / sxx : 0;
    return { w: bw, b: my - bw * mx };
  });
  const bestLoss = $derived(pts.reduce((a, p) => a + (best.w * p.x + best.b - p.y) ** 2, 0) / n);

  const nextLabel = $derived(phase === 1 ? 'Next: Measure loss' : phase === 2 ? 'Next: Update' : 'Next: Predict');
  const PHASES = ['Predict', 'Measure loss', 'Update'];

  const status = $derived.by(() => {
    if (diverged) return { cls: 'bad', text: `Diverged: the loss is exploding. Every update overshoots the bottom by more than the last one, so the step size (learning rate) is too big. Press Reset and try a smaller one.` };
    if (phase === 0) return { cls: '', text: 'Ready. The blue line is the model\'s current guess. Press Next to start the loop with the Predict step.' };
    if (phase === 1) return { cls: '', text: `Predict: for each input x, the line gives ŷ = w·x + b = ${fmt(w, 3)}·x + ${fmt(b, 3)}. The open circles are the predictions.` };
    if (phase === 2) {
      const m = measured;
      const flat = m.length >= 3 && Math.abs(m[m.length - 2][1] - loss) <= 0.01 * Math.max(loss, 1e-9);
      const tail = loss <= bestLoss * 1.05 + 1e-9
        ? ' This is within 5% of the lowest loss any line can reach on these points: a good time to stop.'
        : flat ? ' The loss has almost stopped falling, so more steps would change little.' : '';
      return { cls: tail ? 'good' : '', text: `Measure loss: each red gap is an error (prediction minus right answer). Square each, then average: loss = ${fmt(loss, 3)}.${tail}` };
    }
    const dw = prev ? prev.dw : 0, db = prev ? prev.db : 0;
    return { cls: '', text: `Update: nudge each number against its slope. w changed by ${fmt(dw, 3)} and b by ${fmt(db, 3)}. The dashed grey line is where the model was before.` };
  });

  function advance() {
    if (diverged) return;
    if (phase === 1) {
      measured = [...measured, [steps, loss]];
      phase = 2;
    } else if (phase === 2) {
      const gw = slopeW, gb = slopeB;
      prev = { w, b, gw, gb, dw: -lr * gw, db: -lr * gb };
      w = w - lr * gw;
      b = b - lr * gb;
      steps += 1;
      phase = 3;
    } else {
      phase = 1;
    }
  }

  function stop() { playing = false; if (timer) clearInterval(timer); }
  function run20() {
    if (playing) { stop(); return; }
    const target = steps + 20;
    // one round = advance until the next "loss measured" state
    const round = () => { do { advance(); } while (phase !== 2 && !diverged); };
    const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) { while (steps < target && !diverged) round(); return; }
    playing = true;
    timer = setInterval(() => { round(); if (diverged || steps >= target) stop(); }, 110);
  }

  function resetParams() {
    stop();
    w = D.start[0]; b = D.start[1];
    phase = 0; steps = 0; measured = []; prev = null;
  }
  function chooseData(key: string) {
    stop();
    dataKey = key;
    const d = DATA.find((x) => x.key === key)!;
    pts = d.pts.map((p) => ({ ...p }));
    lr = d.lrs.good;
    w = d.start[0]; b = d.start[1];
    phase = 0; steps = 0; measured = []; prev = null;
  }
  function preset(v: number) { lr = v; resetParams(); }

  function dataChanged() {
    stop();
    phase = 0; measured = []; prev = null;
  }
  function movePoint(i: number, x: number, y: number) {
    pts[i].x = +clamp(x, 0.2, 5.8).toFixed(1);
    pts[i].y = +clamp(y, 0.2, 7.8).toFixed(1);
    dataChanged();
  }
  function keyPoint(e: KeyboardEvent, i: number) {
    const k = e.key;
    const d = e.shiftKey ? 0.5 : 0.1;
    let dx = 0, dy = 0;
    if (k === 'ArrowLeft') dx = -d; else if (k === 'ArrowRight') dx = d;
    else if (k === 'ArrowUp') dy = d; else if (k === 'ArrowDown') dy = -d;
    else return;
    e.preventDefault();
    movePoint(i, pts[i].x + dx, pts[i].y + dy);
  }

  const lossTop = $derived.by(() => {
    const first = measured.length ? measured[0][1] : 1;
    const ok = measured.map((m) => m[1]).filter((v) => Number.isFinite(v) && v <= first * 3);
    return Math.max(first * 1.1, ...ok, 0.5);
  });
  const lossPoints = $derived(measured.filter((m) => Number.isFinite(m[1])));
</script>

<div class="widget loop">
  <div class="widget-row" role="radiogroup" aria-label="Data set">
    {#each DATA as d (d.key)}
      <button type="button" class="btn btn-small" role="radio" aria-checked={dataKey === d.key} class:active={dataKey === d.key} onclick={() => chooseData(d.key)}>{d.name}</button>
    {/each}
  </div>

  <ol class="stepper" aria-label="The three phases of one loop step">
    {#each PHASES as name, i (name)}
      <li class:on={phase === i + 1} aria-current={phase === i + 1 ? 'step' : undefined}><span class="num">{i + 1}</span> {name}</li>
    {/each}
  </ol>

  <Plot x={XR} y={YR} aspect={0.75} minHeight={230} maxHeight={380} xLabel="x (input)" yLabel="y (right answer)"
    label={`Scatter of ${n} data points with the line y = ${fmt(w, 2)}·x + ${fmt(b, 2)}. The loss is ${phase >= 2 ? fmt(loss, 3) : 'not measured yet'}. Each point can be moved with the arrow keys.`}>
    {#snippet children(s)}
      <defs>
        <clipPath id={`clip-${uid}`}><rect x={s.box.left} y={s.box.top} width={Math.max(0, s.box.right - s.box.left)} height={Math.max(0, s.box.bottom - s.box.top)} /></clipPath>
      </defs>
      <g clip-path={`url(#clip-${uid})`}>
        {#if prev && phase === 3}
          <line class="ghost" x1={s.sx(XR[0])} y1={s.sy(prev.w * XR[0] + prev.b)} x2={s.sx(XR[1])} y2={s.sy(prev.w * XR[1] + prev.b)} />
        {/if}
        {#if phase >= 2}
          {#each pts as p, i (i)}
            <line class="resid" x1={s.sx(p.x)} y1={s.sy(p.y)} x2={s.sx(p.x)} y2={s.sy(preds[i])} />
          {/each}
        {/if}
        <line class="model" x1={s.sx(XR[0])} y1={s.sy(w * XR[0] + b)} x2={s.sx(XR[1])} y2={s.sy(w * XR[1] + b)} />
        {#if phase === 1 || phase === 2}
          {#each pts as p, i (i)}
            <circle class="pred" cx={s.sx(p.x)} cy={s.sy(preds[i])} r="5" />
          {/each}
        {/if}
      </g>
      {#each pts as p, i (i)}
        <g class="handle" tabindex="0" role="slider" data-point={i}
          aria-label={`Data point ${i + 1}. Drag it, or use the arrow keys (hold Shift for bigger steps).`}
          aria-valuetext={`x = ${fmt(p.x, 1)}, y = ${fmt(p.y, 1)}`} aria-valuenow={p.y} aria-valuemin={0} aria-valuemax={8}
          onkeydown={(e) => keyPoint(e, i)}
          {@attach draggable(() => s, (px, py) => movePoint(i, px, py))}>
          <circle cx={s.sx(p.x)} cy={s.sy(p.y)} r="18" fill="transparent" />
          <circle class="handle-ring dot" cx={s.sx(p.x)} cy={s.sy(p.y)} r="8" />
          <text class="idx" x={s.sx(p.x) + 11} y={s.sy(p.y) - 9}>{i + 1}</text>
        </g>
      {/each}
    {/snippet}
  </Plot>

  <p class={`status ${status.cls}`} aria-live="polite" data-testid="loop-status">{status.text}</p>

  <div class="widget-row">
    <button class="btn btn-primary btn-small" type="button" data-testid="next" onclick={advance} disabled={diverged || playing}>{nextLabel}</button>
    <button class="btn btn-small" type="button" data-testid="run20" onclick={run20} disabled={diverged}>{playing ? '❚❚ Pause' : 'Run 20 steps'}</button>
    <button class="btn btn-small" type="button" data-testid="reset" onclick={resetParams}>Reset</button>
  </div>

  <div class="widget-controls">
    <Slider label="Learning rate η (step size)" bind:value={lr} min={0.001} max={0.2} step={0.001} digits={3} />
    <div class="widget-row lr-presets">
      <span class="muted">Try:</span>
      <button class="btn btn-small" type="button" onclick={() => preset(D.lrs.small)}>too small ({D.lrs.small})</button>
      <button class="btn btn-small" type="button" onclick={() => preset(D.lrs.good)}>about right ({D.lrs.good})</button>
      <button class="btn btn-small" type="button" onclick={() => preset(D.lrs.big)}>too big ({D.lrs.big})</button>
    </div>
  </div>

  <div class="readouts two">
    <div>updates so far: <b data-testid="steps">{steps}</b></div>
    <div class="c-value">model: ŷ = <b data-testid="w">{fmt(w, 3)}</b>·x + <b data-testid="b">{fmt(b, 3)}</b></div>
    <div>loss: <b data-testid="loss">{phase === 2 ? fmt(loss, 3) : 'not measured'}</b></div>
    <div>lowest possible loss: {fmt(bestLoss, 3)}</div>
    {#if phase === 3}
      <div class="full c-grad">slopes used: w {fmt(prev ? prev.gw : slopeW, 2)}, b {fmt(prev ? prev.gb : slopeB, 2)} (measured before the update, when w was {fmt(prev ? prev.w : w, 3)} and b was {fmt(prev ? prev.b : b, 3)})</div>
    {/if}
  </div>

  <div class="tbl-wrap">
    <table class="calc">
      <thead><tr><th>#</th><th>x</th><th>y</th><th>ŷ</th><th>error</th><th>error²</th></tr></thead>
      <tbody>
        {#each pts as p, i (i)}
          <tr>
            <td>{i + 1}</td><td>{fmt(p.x, 1)}</td><td>{fmt(p.y, 1)}</td>
            <td class="c-value">{phase === 1 || phase === 2 ? fmt(preds[i], 2) : '·'}</td>
            <td class="c-bad">{phase === 2 ? fmt(errs[i], 2) : '·'}</td>
            <td class="c-bad">{phase === 2 ? fmt(sqs[i], 2) : '·'}</td>
          </tr>
        {/each}
        <tr class="mean"><td colspan="5">mean of error² = loss</td><td>{phase === 2 ? fmt(loss, 3) : '·'}</td></tr>
      </tbody>
    </table>
  </div>

  <div class="loss-plot">
    <p class="widget-title">Loss each time it is measured (step 0 is before any update; it should go down)</p>
    <Plot x={[0, Math.max(10, steps + 1)]} y={[0, lossTop]} aspect={0.3} minHeight={120} maxHeight={170} xLabel="update step"
      label={`Loss each time it was measured: ${lossPoints.slice(-6).map((m) => fmt(m[1], 2)).join(', ') || 'none yet'}`}>
      {#snippet children(s)}
        <polyline class="loss-line" points={lossPoints.map((m) => `${s.sx(m[0])},${s.sy(Math.min(m[1], lossTop))}`).join(' ')} />
        {#each lossPoints as m, i (i)}
          <circle cx={s.sx(m[0])} cy={s.sy(Math.min(m[1], lossTop))} r="3" class="loss-dot" />
        {/each}
      {/snippet}
    </Plot>
  </div>
  <p class="widget-hint">Drag a point (or focus it with Tab and use the arrow keys) to change the data. The loss curve then starts again.</p>
</div>

<style>
  .widget-row .active { border-color: var(--accent); background: var(--accent-soft); }
  .stepper { display: flex; gap: 0.3rem; list-style: none; padding: 0; margin: 0.7rem 0 0.4rem; }
  .stepper li { flex: 1 1 0; min-width: 0; text-align: center; padding: 0.3rem 0.15rem; border: 2px solid var(--border); border-radius: var(--radius-sm); font-size: 0.78rem; font-weight: 600; color: var(--text-muted); }
  .stepper li.on { border-color: var(--accent); background: var(--accent-soft); color: var(--text); }
  .stepper .num { display: inline-block; width: 1.3rem; height: 1.3rem; line-height: 1.3rem; border-radius: 50%; background: var(--bg-sunken); font-size: 0.75rem; }
  .stepper li.on .num { background: var(--accent); color: var(--bg); }
  .model { stroke: var(--c-value); stroke-width: 3; stroke-linecap: round; }
  .ghost { stroke: var(--c-neutral); stroke-width: 2; stroke-dasharray: 6 5; }
  .resid { stroke: var(--c-bad); stroke-width: 3; opacity: 0.85; }
  .pred { fill: var(--bg-elev); stroke: var(--c-value); stroke-width: 2.5; }
  .dot { fill: var(--c-second); stroke: var(--bg-elev); stroke-width: 2; }
  .idx { fill: var(--text-muted); font-size: 11px; font-weight: 700; pointer-events: none; }
  .lr-presets { margin-top: 0; font-size: 0.875rem; }
  .tbl-wrap { margin-top: 0.75rem; overflow-x: auto; }
  .calc { width: 100%; border-collapse: collapse; font-family: var(--font-mono); font-size: 0.8rem; font-variant-numeric: tabular-nums; margin: 0; }
  .calc th, .calc td { padding: 0.15rem 0.35rem; text-align: right; border-bottom: 1px solid var(--border); }
  .calc th:first-child, .calc td:first-child { text-align: left; }
  .calc .mean td { font-weight: 700; border-bottom: 0; }
  .calc .mean td:first-child { text-align: left; }
  .loss-plot { margin-top: 1rem; }
  .loss-line { fill: none; stroke: var(--c-value); stroke-width: 2; }
  .loss-dot { fill: var(--c-value); }
</style>
