<script lang="ts">
  // P4.2 signature widget: the perceptron learning rule on small 2-D data sets, one example at a time.
  // The update is the one in the lesson: on a mistake, w <- w + eta*y*x and b <- b + eta*y (labels +1 / -1).
  import { onMount } from 'svelte';
  import Plot from '../kit/Plot.svelte';
  import Slider from '../kit/Slider.svelte';
  import { fmt, arrowGeometry } from '../kit/math';
  import {
    PRESETS, STARTS, initState, stepOnce, runEpoch, converged, cycle, isMistake, misclassified, score,
    type State, type StartKey, type StepInfo,
  } from './perceptronRuleFns';

  let presetId = $state('xor');
  let start = $state<StartKey>('zero');
  let eta = $state(1);
  let st = $state<State>(initState('zero'));
  let last = $state<StepInfo | null>(null);
  let playing = $state(false);
  let calm = $state(false);
  let timer: ReturnType<typeof setInterval> | undefined;

  const preset = $derived(PRESETS.find((p) => p.id === presetId)!);
  const pts = $derived(preset.pts);
  const n = $derived(pts.length);
  const done = $derived(converged(st));
  const cyc = $derived(cycle(st));
  const wrongNow = $derived(misclassified(st.w, st.b, pts));
  const MAXEP = 200;

  onMount(() => {
    const check = () => {
      calm = matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.lite === 'true';
      if (calm) stop();
    };
    check();
    const obs = new MutationObserver(check);
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-lite'] });
    return () => {
      obs.disconnect();
      stop();
    };
  });

  function stop() {
    playing = false;
    if (timer) clearInterval(timer);
    timer = undefined;
  }
  function reset() {
    stop();
    st = initState(start);
    last = null;
  }
  function pickPreset(id: string) {
    presetId = id;
    reset();
  }
  function pickStart(k: StartKey) {
    start = k;
    reset();
  }
  function onEta() {
    // A new learning rate changes the dynamics, so an old "the weights came back" record no longer applies.
    st = { ...st, ends: [] };
  }
  function step() {
    const r = stepOnce(st, pts, eta);
    st = r.state;
    last = r.info;
  }
  function epoch() {
    stop();
    st = runEpoch(st, pts, eta);
    last = null;
  }
  function play() {
    if (playing) return stop();
    if (calm) {
      // Lite Mode: no animation. One press runs up to 10 whole epochs, or stops at the first mistake-free one.
      for (let k = 0; k < 10 && !converged(st); k++) st = runEpoch(st, pts, eta);
      last = null;
      return;
    }
    playing = true;
    timer = setInterval(() => {
      if (converged(st) || st.epochsDone >= MAXEP) return stop();
      step();
    }, 380);
  }

  const lastText = $derived.by(() => {
    if (!last) return '';
    const p = pts[last.i];
    const sgn = p.y > 0 ? '+1' : '−1';
    const head = `Example ${last.i + 1} at (${fmt(p.x[0])}, ${fmt(p.x[1])}), label ${sgn}: score ${fmt(last.z, 2)}.`;
    return last.mistake
      ? `${head} Mistake, so w ← w ${p.y > 0 ? '+' : '−'} ${fmt(eta)}·x and b ← b ${p.y > 0 ? '+' : '−'} ${fmt(eta)}.`
      : `${head} Correct, so nothing changes.`;
  });

  const status = $derived.by(() => {
    if (done) return `Converged: epoch ${st.epochsDone} had no mistakes, so the rule stops. It took ${st.updates} updates in all.`;
    if (!preset.separable && st.epochsDone >= 3) {
      const base = `Still ${st.history[st.history.length - 1]} mistake${st.history[st.history.length - 1] === 1 ? '' : 's'} in the last epoch. No straight line separates this data, so the mistakes never reach 0 and the rule never stops.`;
      return cyc
        ? `${base} The weights after epoch ${st.epochsDone} are exactly those after epoch ${cyc.from}: the run is going round in a cycle of ${cyc.period} epoch${cyc.period === 1 ? '' : 's'}.`
        : base;
    }
    if (st.epochsDone === 0) return st.idx === 0 ? 'Press Step to look at the first example, or Epoch to run a whole pass.' : 'Keep pressing Step, or press Epoch to finish this pass.';
    return `Epoch ${st.epochsDone} done with ${st.history[st.history.length - 1]} mistake${st.history[st.history.length - 1] === 1 ? '' : 's'}. Keep going until an epoch has none.`;
  });

  // ---- drawing ----
  const LO = -0.3;
  const HI = 1.3;
  type P2 = [number, number];
  // Clip the square to the half-plane w.x + b > 0 (Sutherland-Hodgman, one edge).
  function clipPositive(w: P2, b: number): P2[] {
    const sq: P2[] = [[LO, LO], [HI, LO], [HI, HI], [LO, HI]];
    const out: P2[] = [];
    for (let i = 0; i < 4; i++) {
      const a = sq[i], c = sq[(i + 1) % 4];
      const fa = w[0] * a[0] + w[1] * a[1] + b;
      const fc = w[0] * c[0] + w[1] * c[1] + b;
      if (fa > 0) out.push(a);
      if ((fa > 0) !== (fc > 0)) {
        const t = fa / (fa - fc);
        out.push([a[0] + t * (c[0] - a[0]), a[1] + t * (c[1] - a[1])]);
      }
    }
    return out;
  }
  const hasLine = $derived(Math.hypot(st.w[0], st.w[1]) > 1e-9);
  const region = $derived(hasLine ? clipPositive(st.w, st.b) : []);
  // Two ends of the boundary line inside the square.
  const lineEnds = $derived.by((): [P2, P2] | null => {
    if (!hasLine) return null;
    const [w1, w2] = st.w;
    const hits: P2[] = [];
    for (const x of [LO, HI]) if (Math.abs(w2) > 1e-12) { const y = -(st.b + w1 * x) / w2; if (y >= LO - 1e-9 && y <= HI + 1e-9) hits.push([x, y]); }
    for (const y of [LO, HI]) if (Math.abs(w1) > 1e-12) { const x = -(st.b + w2 * y) / w1; if (x >= LO - 1e-9 && x <= HI + 1e-9) hits.push([x, y]); }
    return hits.length >= 2 ? [hits[0], hits[1]] : null;
  });
  // The arrow for w starts at the foot of the perpendicular from the middle of the data, if that is inside the square.
  const arrow = $derived.by(() => {
    if (!hasLine || !lineEnds) return null;
    const [w1, w2] = st.w;
    const nrm = Math.hypot(w1, w2);
    const c: P2 = [0.5, 0.5];
    const d = (w1 * c[0] + w2 * c[1] + st.b) / nrm;
    let base: P2 = [c[0] - (d * w1) / nrm, c[1] - (d * w2) / nrm];
    if (base[0] < LO + 0.05 || base[0] > HI - 0.05 || base[1] < LO + 0.05 || base[1] > HI - 0.05) {
      base = [(lineEnds[0][0] + lineEnds[1][0]) / 2, (lineEnds[0][1] + lineEnds[1][1]) / 2];
    }
    const len = 0.3;
    return { from: base, to: [base[0] + (len * w1) / nrm, base[1] + (len * w2) / nrm] as P2 };
  });

  // ---- chart of mistakes per epoch ----
  let cw = $state(320);
  const CH = 150;
  const shown = $derived(st.history.slice(-30));
  const firstEpoch = $derived(st.history.length - shown.length + 1);
  const yMax = $derived(Math.max(n, 1));
  const L = 34, R = 8, T = 10, B = 28;
  const bw = $derived(((cw - L - R) / 30) * 0.74);
  const bx = (i: number) => L + (cw - L - R) / 30 * i + ((cw - L - R) / 30 - bw) / 2;
  const by = (v: number) => T + (CH - T - B) * (1 - v / yMax);
</script>

<div class="widget" data-testid="pf-root" data-preset={presetId}>
  <div class="widget-row" role="group" aria-label="Data set">
    {#each PRESETS as p (p.id)}
      <button type="button" class="btn btn-small" class:active={presetId === p.id} aria-pressed={presetId === p.id} data-testid={`pf-preset-${p.id}`} onclick={() => pickPreset(p.id)}>{p.name}</button>
    {/each}
  </div>

  <Plot x={[LO, HI]} y={[LO, HI]} aspect={1} minHeight={230} maxHeight={420} xLabel="x₁" yLabel="x₂"
    pad={{ top: 10, right: 12, bottom: 30, left: 36 }}
    label={`${preset.name} data with ${n} points. The line is w·x + b = 0 with w = (${fmt(st.w[0])}, ${fmt(st.w[1])}) and b = ${fmt(st.b)}. ${wrongNow} point${wrongNow === 1 ? ' is' : 's are'} on the wrong side or on the line.`}>
    {#snippet children(s)}
      {#if region.length >= 3}
        <polygon class="pos-region" points={region.map(([a, b]) => `${s.sx(a)},${s.sy(b)}`).join(' ')} />
      {/if}
      {#if lineEnds}
        <line class="bound" data-testid="pf-line" x1={s.sx(lineEnds[0][0])} y1={s.sy(lineEnds[0][1])} x2={s.sx(lineEnds[1][0])} y2={s.sy(lineEnds[1][1])} />
      {/if}
      {#if arrow}
        {@const g = arrowGeometry(s.sx(arrow.from[0]), s.sy(arrow.from[1]), s.sx(arrow.to[0]), s.sy(arrow.to[1]), 11)}
        <line class="warrow" x1={g.shaft.x1} y1={g.shaft.y1} x2={g.shaft.x2} y2={g.shaft.y2} />
        <polygon class="warrow-head" points={g.head} />
      {/if}
      {#each pts as p, i (i)}
        {@const cx = s.sx(p.x[0])}
        {@const cy = s.sy(p.x[1])}
        {#if st.idx < n && i === st.idx}<circle class="ring" cx={cx} cy={cy} r="12" />{/if}
        {#if p.y > 0}<rect class="ppos" x={cx - 5} y={cy - 5} width="10" height="10" />{:else}<circle class="pneg" cx={cx} cy={cy} r="5.5" />{/if}
        {#if isMistake(st.w, st.b, p)}
          <path class="cross-bg" d={`M${cx - 7},${cy - 7}L${cx + 7},${cy + 7}M${cx - 7},${cy + 7}L${cx + 7},${cy - 7}`} />
          <path class="cross" d={`M${cx - 7},${cy - 7}L${cx + 7},${cy + 7}M${cx - 7},${cy + 7}L${cx + 7},${cy - 7}`} />
        {/if}
      {/each}
    {/snippet}
  </Plot>
  <p class="widget-hint">
    <span class="c-value">■ label +1</span>, <span class="c-second">● label −1</span>. × marks a point the current line gets wrong (a score of exactly 0 counts as wrong). The black ring is the next example. The green side is where w·x + b &gt; 0, and the arrow shows the direction of w.
  </p>

  <div class="widget-row">
    <button type="button" class="btn btn-small" data-testid="pf-step" onclick={step}>Step (one example)</button>
    <button type="button" class="btn btn-small" data-testid="pf-epoch" onclick={epoch}>Epoch</button>
    <button type="button" class="btn btn-small" data-testid="pf-play" aria-pressed={playing} onclick={play}>{playing ? 'Pause' : calm ? 'Run 10 epochs' : 'Play'}</button>
    <button type="button" class="btn btn-small" data-testid="pf-reset" onclick={reset}>Reset</button>
  </div>
  <Slider label="Learning rate η" bind:value={eta} min={0.1} max={2} step={0.1} digits={1} oninput={onEta} />
  <div class="widget-row" role="group" aria-label="Starting weights">
    <button type="button" class="btn btn-small" class:active={start === 'zero'} aria-pressed={start === 'zero'} data-testid="pf-start-zero" onclick={() => pickStart('zero')}>Start at zero</button>
    <button type="button" class="btn btn-small" class:active={start === 'offset'} aria-pressed={start === 'offset'} data-testid="pf-start-offset" onclick={() => pickStart('offset')}>Start at w = (1, −1), b = 0.5</button>
  </div>

  <div class="readouts">
    <div>w₁: <b data-testid="pf-w1">{fmt(st.w[0], 2)}</b></div>
    <div>w₂: <b data-testid="pf-w2">{fmt(st.w[1], 2)}</b></div>
    <div>b: <b data-testid="pf-b">{fmt(st.b, 2)}</b></div>
    <div>epochs done: <b data-testid="pf-epochs">{st.epochsDone}</b></div>
    <div>updates: <b data-testid="pf-updates">{st.updates}</b></div>
    <div class="c-bad">wrong now: <b data-testid="pf-wrong">{wrongNow}</b> of {n}</div>
  </div>

  <div class="chart" bind:clientWidth={cw}>
    <p class="panel-title">Mistakes in each finished epoch</p>
    <svg viewBox={`0 0 ${cw} ${CH}`} width="100%" height={CH} role="img"
      aria-label={shown.length ? `Bar chart of mistakes per epoch. The last epoch had ${st.history[st.history.length - 1]} mistakes.` : 'Bar chart of mistakes per epoch, empty until an epoch finishes.'}>
      <g class="axis">
        <line x1={L} y1={by(0)} x2={cw - R} y2={by(0)} />
        <line x1={L} y1={T} x2={L} y2={by(0)} />
        <text x={L - 6} y={by(0) + 4} text-anchor="end">0</text>
        <text x={L - 6} y={by(yMax) + 4} text-anchor="end">{yMax}</text>
        <text x={(L + cw - R) / 2} y={CH - 4} text-anchor="middle">epoch{shown.length ? ` ${firstEpoch} to ${st.history.length}` : ''}</text>
      </g>
      {#each shown as v, i (i)}
        {#if v > 0}
          <rect class="bar" data-testid="pf-bar" x={bx(i)} y={by(v)} width={bw} height={by(0) - by(v)} />
        {:else}
          <path class="zero" data-testid="pf-bar-zero" d={`M${bx(i) + bw / 2},${by(0) - 9}l6,6l-6,6l-6,-6z`} />
        {/if}
      {/each}
    </svg>
  </div>

  <p class="status" data-testid="pf-last" aria-live="polite">{lastText}</p>
  <p class="status" data-testid="pf-status" aria-live="polite">{status}</p>
</div>

<style>
  .widget-row .active { border-color: var(--accent); background: var(--accent-soft); }
  .chart { width: 100%; min-width: 0; margin-top: 0.4rem; }
  .chart svg { display: block; font-family: var(--font-sans); }
  .status:empty { display: none; }
  .panel-title { margin: 0 0 0.2rem; font-size: 0.85rem; font-weight: 600; color: var(--text-muted); }
  .axis line { stroke: var(--c-axis); stroke-width: 1.25; }
  .axis text { fill: var(--text-muted); font-size: 12px; }
  .bar { fill: var(--c-bad); }
  .zero { fill: var(--c-good); stroke: var(--bg-elev); stroke-width: 1; }
  .pos-region { fill: var(--c-good); fill-opacity: 0.14; }
  .bound { stroke: var(--c-good); stroke-width: 2.5; }
  .warrow { stroke: var(--text); stroke-width: 2; }
  .warrow-head { fill: var(--text); }
  .ppos { fill: var(--c-value); stroke: var(--bg-elev); stroke-width: 1.2; }
  .pneg { fill: var(--c-second); stroke: var(--bg-elev); stroke-width: 1.2; }
  .ring { fill: none; stroke: var(--text); stroke-width: 2.5; }
  .cross-bg { stroke: var(--bg-elev); stroke-width: 5.6; fill: none; stroke-linecap: round; }
  .cross { stroke: var(--c-bad); stroke-width: 2.4; fill: none; stroke-linecap: round; paint-order: stroke; }
</style>
