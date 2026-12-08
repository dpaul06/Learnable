<script lang="ts">
  // P10.B2: annotated loss curves of REAL training runs of small character-level GPTs (the recipe of P7.11, Shakespeare).
  // Seven notes are stepped through; each one picks the run it is about. Nothing here is animated, so Lite Mode needs no special case.
  import { onMount } from 'svelte';
  import Slider from '../kit/Slider.svelte';
  import { fmt, niceTicks, clamp } from '../kit/math';
  import { D, RUN_KEYS, RUN_LABEL, lrAt, trailingMean, noiseSd, nearestEval, bits, perplexity, bestVal, type RunKey, type RunData } from './lossCurveFns';
  import { NOTES, VIEW, BATCH_SIZES, SPIKE_KEYS, SPIKE_LABEL, firstNoteOf } from './lossCurveNotes';

  let note = $state(0);
  let run = $state<RunKey>('main');
  let xlog = $state(false);
  let unit = $state<'nats' | 'bits'>('nats');
  let smooth = $state(false);
  let cursor = $state(0);
  let batchOn = $state<Record<number, boolean>>({ 4: true, 16: false, 64: false, 256: true });
  let repeatP = $state<'repeat0' | 'repeat2'>('repeat0');
  let spikeKey = $state<string>(SPIKE_KEYS[0]);
  let lite = $state(false);
  let W = $state(360);

  const cur = $derived(NOTES[note]);
  const view = $derived(VIEW[run]);
  const k = (v: number) => (unit === 'bits' ? v / Math.LN2 : v); // nats to the shown unit
  const unitName = $derived(unit === 'bits' ? 'bits per character' : 'nats per character');

  // The runs drawn for this tab
  const R = (key: string): RunData => D.runs[key];
  const stepsOfRun = $derived(run === 'main' ? 6000 : run === 'lr' ? 6000 : run === 'batch' ? 1500 : run === 'repeat' ? 3000 : 1500);
  const maxStep = $derived(stepsOfRun);

  function goNote(i: number) {
    note = (i + NOTES.length) % NOTES.length; // wraps, so the focused button stays usable
    const n = NOTES[note];
    run = n.run;
    cursor = n.cursor;
    if (n.set?.xlog !== undefined) xlog = n.set.xlog;
    if (n.set?.smooth !== undefined) smooth = n.set.smooth;
    if (n.set?.spike) spikeKey = n.set.spike;
    if (n.set?.zoom !== undefined) zoom = n.set.zoom;
  }
  function goRun(r: RunKey) {
    goNote(firstNoteOf(r));
  }

  // ------------------------------------------------------------ chart geometry
  const ch = 296, cl = 44, cr = 34, ct = 22, cb = 46;
  const sh = 76, sb = 8; // the learning-rate strip
  const Wp = $derived(Math.min(W > 60 ? W : 360, 600));
  const cw = $derived(Wp - cl - cr);
  let zoom = $state(false);
  const zoomed = $derived(run === 'spike' && zoom);
  const x0 = $derived(zoomed ? 500 : view.x[0]);
  const x1 = $derived(zoomed ? 900 : view.x[1]);
  const xOf = (s: number) => {
    if (xlog) {
      const a = Math.log10(Math.max(x0, 1)), b = Math.log10(x1);
      return cl + ((Math.log10(Math.max(s, 1)) - a) / (b - a)) * cw;
    }
    return cl + ((s - x0) / (x1 - x0)) * cw;
  };
  const yr = $derived(zoomed ? [k(1.9), k(2.4)] : [k(view.y[0]), k(view.y[1])]);
  const yOf = (nats: number) => ct + (1 - (k(nats) - yr[0]) / (yr[1] - yr[0])) * (ch - ct - cb);
  const yTicks = $derived(niceTicks(yr[0], yr[1], 5));
  const xTicks = $derived.by(() => {
    if (!xlog) return niceTicks(x0, x1, Math.max(3, Math.round(cw / 80)));
    const out: number[] = [];
    const wide = Math.log10(x1 / Math.max(x0, 1)) > 1.7;
    for (let e = 0; e <= 5; e++) for (const m of wide ? [1] : [1, 2, 5]) {
      const v = m * 10 ** e;
      if (v >= Math.max(x0, 1) && v <= x1) out.push(v);
    }
    return out;
  });
  const xTickTxt = (v: number) => (v >= 1000 && v % 1000 === 0 ? `${v / 1000}k` : String(v));

  const pts = (xs: number[], ys: number[]) => xs.map((s, i) => `${xOf(s).toFixed(1)},${yOf(ys[i]).toFixed(1)}`).join(' ');
  const rawPath = (r: RunData) => {
    const raw = r.raw!;
    const ys = smooth ? trailingMean(raw, 50) : raw;
    // draw every step: 6000 points are fine for an SVG polyline
    const xs = ys.map((_, i) => i + 1);
    return pts(xs, ys);
  };
  const evPath = (r: RunData, col: 1 | 2) => pts(r.eval.map((e) => e[0]), r.eval.map((e) => e[col]));

  type Line = { id: string; label: string; cls: string; dash: string; width: number; points: string; faint?: boolean };
  const lines = $derived.by<Line[]>(() => {
    const out: Line[] = [];
    if (run === 'main') {
      const r = R('main');
      out.push({ id: 'batch', label: smooth ? 'loss on each step’s batch, 50-step average' : 'loss on each step’s own batch (dropout on)', cls: 'c-batch', dash: '', width: smooth ? 1.8 : 0.9, points: rawPath(r), faint: !smooth });
      out.push({ id: 'train', label: 'training loss (measured, dropout off)', cls: 'c-train', dash: '', width: 2.6, points: evPath(r, 1) });
      out.push({ id: 'val', label: 'validation loss', cls: 'c-val', dash: '7 3', width: 2.6, points: evPath(r, 2) });
    } else if (run === 'lr') {
      out.push({ id: 'cos', label: 'validation, cosine decay', cls: 'c-train', dash: '', width: 2.6, points: evPath(R('main'), 2) });
      out.push({ id: 'const', label: 'validation, constant rate', cls: 'c-val', dash: '7 3', width: 2.6, points: evPath(R('const'), 2) });
    } else if (run === 'batch') {
      for (const B of BATCH_SIZES) {
        if (!batchOn[B]) continue;
        out.push({ id: `B${B}`, label: `batch ${B}`, cls: `c-b${B}`, dash: BDASH[B], width: smooth ? 2.2 : 1.2, points: rawPath(R(`B${B}`)) });
      }
    } else if (run === 'repeat') {
      const r = R(repeatP);
      out.push({ id: 'train', label: 'training loss', cls: 'c-train', dash: '', width: 2.6, points: evPath(r, 1) });
      out.push({ id: 'val', label: 'validation loss', cls: 'c-val', dash: '7 3', width: 2.6, points: evPath(r, 2) });
    } else {
      const r = R(spikeKey);
      out.push({ id: 'batch', label: smooth ? 'loss on each step’s batch, 50-step average' : 'loss on each step’s own batch', cls: 'c-batch', dash: '', width: smooth ? 1.8 : 1, points: rawPath(r), faint: !smooth });
      out.push({ id: 'val', label: 'validation loss', cls: 'c-val', dash: '7 3', width: 2.6, points: evPath(r, 2) });
      out.push({ id: 'ctl', label: 'validation loss of the run without bad batches', cls: 'c-ctl', dash: '2 3', width: 2.2, points: evPath(R('B64'), 2) });
    }
    return out;
  });
  const BDASH: Record<number, string> = { 4: '', 16: '2 3', 64: '8 3', 256: '10 3 2 3' };

  const refLines = $derived(
    run === 'main'
      ? [
          { v: D.meta.baselines.uniform, t: 'a uniform guess' },
          { v: D.meta.baselines.unigram, t: 'letter frequencies' },
          { v: D.meta.baselines.bigram, t: 'one letter of context' },
          { v: D.meta.baselines.trigram, t: 'two letters of context' },
        ]
      : [],
  );

  // the learning-rate strip: the schedule of every run drawn above
  const stripRuns = $derived.by<{ r: RunData; cls: string; dash: string }[]>(() => {
    if (run === 'main') return [{ r: R('main'), cls: 'c-eta', dash: '' }];
    if (run === 'lr') return [{ r: R('main'), cls: 'c-eta', dash: '' }, { r: R('const'), cls: 'c-eta', dash: '5 3' }];
    if (run === 'batch') return [{ r: R('B64'), cls: 'c-eta', dash: '' }];
    if (run === 'repeat') return [{ r: R(repeatP), cls: 'c-eta', dash: '' }];
    return [{ r: R(spikeKey), cls: 'c-eta', dash: '' }];
  });
  const stripMax = $derived(Math.max(...stripRuns.map((s) => s.r.peak)));
  const sy = (lr: number) => sh - sb - (lr / stripMax) * (sh - sb - 26);
  const stripPath = (r: RunData) => {
    const n = r.steps;
    const xs: number[] = [];
    const ys: number[] = [];
    const stride = Math.max(1, Math.round(n / 300));
    for (let s = 0; s <= n; s += stride) { xs.push(s); ys.push(lrAt(r, Math.min(s, n - 1))); }
    return xs.map((s, i) => `${xOf(s).toFixed(1)},${sy(ys[i]).toFixed(1)}`).join(' ');
  };

  // ------------------------------------------------------------ readout
  const curSt = $derived(clamp(cursor, 0, maxStep));
  const lrFmt = (v: number) => {
    const e = Math.floor(Math.log10(v));
    return `${fmt(v / 10 ** e, 2)}×10${e < 0 ? '⁻' : ''}${String(Math.abs(e)).replace(/\d/g, (c) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[+c])}`;
  };
  const n2 = (v: number) => fmt(k(v), 3);
  const readout = $derived.by<[string, string][]>(() => {
    const out: [string, string][] = [['Step', String(curSt)]];
    if (run === 'main' || run === 'lr') {
      const a = nearestEval(R('main'), curSt);
      out.push(['Logged at step', String(a[0])]);
      out.push(['Training loss', n2(a[1])]);
      out.push(['Validation loss', n2(a[2])]);
      if (run === 'lr') {
        const b = nearestEval(R('const'), curSt);
        out.push(['Val., constant rate', n2(b[2])]);
      }
      out.push(['Validation perplexity', fmt(perplexity(a[2]), 2)]);
      out.push(['Learning rate', lrFmt(lrAt(R('main'), Math.min(curSt, 5999)))]);
    } else if (run === 'batch') {
      for (const B of BATCH_SIZES) {
        if (!batchOn[B]) continue;
        const r = R(`B${B}`);
        const m = trailingMean(r.raw!, 50);
        const i = Math.min(Math.max(curSt, 1), r.raw!.length) - 1;
        out.push([`B = ${B}: batch loss`, n2(r.raw![i])]);
        out.push([`B = ${B}: 50-step avg`, n2(m[i])]);
        out.push([`B = ${B}: noise (SD)`, fmt(k(noiseSd(r.raw!, 1000, 1500)), 3)]);
      }
    } else if (run === 'repeat') {
      const r = R(repeatP);
      const a = nearestEval(r, curSt);
      const ep = (a[0] * D.meta.repeat.positionsPerStep) / D.meta.repeat.ntrain;
      out.push(['Logged at step', String(a[0])]);
      out.push(['Passes over the text', fmt(ep, 1)]);
      out.push(['Training loss', n2(a[1])]);
      out.push(['Validation loss', n2(a[2])]);
      out.push(['Val. minus train', fmt(k(a[2] - a[1]), 3)]);
    } else {
      const r = R(spikeKey);
      const i = Math.min(Math.max(curSt, 1), r.raw!.length) - 1;
      const a = nearestEval(r, curSt);
      out.push([`Batch loss, step ${i + 1}`, n2(r.raw![i])]);
      out.push([`Validation, step ${a[0]}`, n2(a[2])]);
      out.push(['Learning rate', lrFmt(lrAt(r, Math.min(curSt, r.steps - 1)))]);
    }
    return out;
  });

  const best = $derived(run === 'repeat' ? bestVal(R(repeatP)) : null);

  const ariaChart = $derived(`Chart of the loss in ${unitName} against training step${xlog ? ' on a log scale' : ''} for the ${RUN_LABEL[run].toLowerCase()} tab. ${lines.map((l) => l.label).join('; ')}. The cursor is at step ${curSt}.`);

  onMount(() => {
    const readLite = () => { lite = document.documentElement.dataset.lite === 'true'; };
    readLite();
    window.addEventListener('lml-lite-change', readLite);
    return () => window.removeEventListener('lml-lite-change', readLite);
  });
  $effect(() => {
    // keep the cursor inside the run when the tab changes
    if (cursor > maxStep) cursor = maxStep;
  });

  const cursorX = $derived(xOf(Math.max(curSt, xlog ? 1 : 0)));
  const bandA = $derived(cur.run === run && cur.band ? xOf(cur.band[0]) : 0);
  const bandB = $derived(cur.run === run && cur.band ? xOf(cur.band[1]) : 0);
</script>

<div class="widget lc-widget" data-testid="lc-root" data-lite={lite} data-run={run}>
  <div class="widget-row steps" role="group" aria-label="Notes">
    <button type="button" class="btn btn-small" data-testid="lc-prev" onclick={() => goNote(note - 1)}>← Back</button>
    <span class="count" data-testid="lc-count">Note {note + 1} of {NOTES.length}</span>
    <button type="button" class="btn btn-small btn-primary" data-testid="lc-next" onclick={() => goNote(note + 1)}>Next →</button>
  </div>
  <div class="note" aria-live="polite" data-testid="lc-note">
    <h4>{cur.title}</h4>
    <p>{cur.text()}</p>
  </div>

  <div class="widget-row tabs" role="group" aria-label="Which run">
    {#each RUN_KEYS as r (r)}
      <button type="button" class="btn btn-small" class:active={run === r} aria-pressed={run === r} data-testid={`lc-tab-${r}`} onclick={() => goRun(r)}>{RUN_LABEL[r]}</button>
    {/each}
  </div>

  {#if run === 'batch'}
    <div class="widget-row" role="group" aria-label="Batch sizes shown">
      <span class="lab">Show batch size:</span>
      {#each BATCH_SIZES as B (B)}
        <button type="button" class="btn btn-small" class:active={batchOn[B]} aria-pressed={batchOn[B]} data-testid={`lc-b${B}`} onclick={() => (batchOn[B] = !batchOn[B])}>{B}</button>
      {/each}
    </div>
  {:else if run === 'repeat'}
    <div class="widget-row" role="group" aria-label="Dropout">
      <span class="lab">Dropout:</span>
      <button type="button" class="btn btn-small" class:active={repeatP === 'repeat0'} aria-pressed={repeatP === 'repeat0'} data-testid="lc-drop0" onclick={() => (repeatP = 'repeat0')}>0</button>
      <button type="button" class="btn btn-small" class:active={repeatP === 'repeat2'} aria-pressed={repeatP === 'repeat2'} data-testid="lc-drop2" onclick={() => (repeatP = 'repeat2')}>0.2</button>
    </div>
  {:else if run === 'spike'}
    <div class="widget-row" role="group" aria-label="Bad batches">
      <span class="lab">Bad batches from step 600 (induced on purpose):</span>
      {#each SPIKE_KEYS as sk (sk)}
        <button type="button" class="btn btn-small" class:active={spikeKey === sk} aria-pressed={spikeKey === sk} data-testid={`lc-spike-${sk}`} onclick={() => (spikeKey = sk)}>{SPIKE_LABEL[sk]}</button>
      {/each}
      <button type="button" class="btn btn-small" class:active={zoom} aria-pressed={zoom} data-testid="lc-zoom" onclick={() => (zoom = !zoom)}>Zoom on steps 500 to 900</button>
    </div>
  {/if}

  <div class="chart-box" bind:clientWidth={W}>
    <svg viewBox={`0 0 ${Wp} ${ch}`} width={Wp} height={ch} role="img" aria-label={ariaChart} data-testid="lc-chart">
      <defs><clipPath id="lc-clip"><rect x={cl} y={ct} width={cw} height={ch - ct - cb} /></clipPath></defs>
      <rect class="frame" x={cl} y={ct} width={cw} height={ch - ct - cb} />
      <g class="axes">
        {#each yTicks as v (v)}
          <line class="grid" x1={cl} x2={cl + cw} y1={ct + (1 - (v - yr[0]) / (yr[1] - yr[0])) * (ch - ct - cb)} y2={ct + (1 - (v - yr[0]) / (yr[1] - yr[0])) * (ch - ct - cb)} />
          <text x={cl - 6} y={ct + (1 - (v - yr[0]) / (yr[1] - yr[0])) * (ch - ct - cb) + 4} text-anchor="end">{fmt(v, 2)}</text>
        {/each}
        {#each xTicks as v (v)}
          <line class="grid v" x1={xOf(v)} x2={xOf(v)} y1={ct} y2={ch - cb} />
          <text x={xOf(v)} y={ch - cb + 15} text-anchor="middle">{xTickTxt(v)}</text>
        {/each}
        <text class="axis-label" x={cl + cw} y={ch - 4} text-anchor="end">step{xlog ? ', log' : ''}</text>
        <text class="axis-label" x={cl} y={ct - 8}>loss, {unit === 'bits' ? 'bits' : 'nats'} per character</text>
      </g>
      <g clip-path="url(#lc-clip)">
        {#if cur.run === run && cur.band}
          <rect class="band" x={Math.min(bandA, bandB)} y={ct} width={Math.abs(bandB - bandA)} height={ch - ct - cb} data-testid="lc-band" />
        {/if}
        {#each refLines as rl (rl.t)}
          <line class="ref" x1={cl} x2={cl + cw} y1={yOf(rl.v)} y2={yOf(rl.v)} />
        {/each}
        {#each lines as l (l.id)}
          <polyline class={`ln ${l.cls}`} class:faint={l.faint} fill="none" stroke-width={l.width} stroke-dasharray={l.dash} points={l.points} data-testid={`lc-line-${l.id}`} />
        {/each}
        <line class="cursor" x1={cursorX} x2={cursorX} y1={ct} y2={ch - cb} />
      </g>
      {#each refLines as rl (rl.t)}
        <text class="reft" x={cl + cw + 3} y={yOf(rl.v) + 4} text-anchor="start">{k(rl.v).toFixed(2)}</text>
      {/each}
    </svg>
    <svg class="strip" viewBox={`0 0 ${Wp} ${sh}`} width={Wp} height={sh} role="img" aria-label={`The learning rate against the step, up to ${fmt(stripMax * 1000, 2)} thousandths.`} data-testid="lc-strip">
      <defs><clipPath id="lc-clip2"><rect x={cl} y="2" width={cw} height={sh - sb - 2} /></clipPath></defs>
      <rect class="frame" x={cl} y="2" width={cw} height={sh - sb - 2} />
      <g clip-path="url(#lc-clip2)">
      {#each stripRuns as s, i (i)}
        <polyline class={`ln ${s.cls}`} fill="none" stroke-width="2" stroke-dasharray={s.dash} points={stripPath(s.r)} />
      {/each}
      </g>
      <line class="cursor" x1={cursorX} x2={cursorX} y1="2" y2={sh - sb} />
      <text class="axis-label" x={cl + cw - 4} y="15" text-anchor="end">learning rate</text>
    </svg>
  </div>

  <ul class="legend" aria-label="Chart key">
    {#each lines as l (l.id)}
      <li><svg width="34" height="12" aria-hidden="true"><line x1="1" y1="6" x2="33" y2="6" class={`ln ${l.cls}`} stroke-width="2.4" stroke-dasharray={l.dash} /></svg> {l.label}</li>
    {/each}
    {#if refLines.length}
      <li data-testid="lc-reflegend"><svg width="34" height="12" aria-hidden="true"><line x1="1" y1="6" x2="33" y2="6" class="ref" /></svg> dotted lines, top to bottom (numbers at the right edge): {refLines.map((r) => r.t).join(', ')}</li>
    {/if}
  </ul>

  <div class="widget-row" role="group" aria-label="Axes">
    <span class="lab">Step axis:</span>
    <button type="button" class="btn btn-small" class:active={!xlog} aria-pressed={!xlog} data-testid="lc-lin" onclick={() => (xlog = false)}>Linear</button>
    <button type="button" class="btn btn-small" class:active={xlog} aria-pressed={xlog} data-testid="lc-log" onclick={() => (xlog = true)}>Log</button>
    <span class="lab sp">Unit:</span>
    <button type="button" class="btn btn-small" class:active={unit === 'nats'} aria-pressed={unit === 'nats'} data-testid="lc-nats" onclick={() => (unit = 'nats')}>nats</button>
    <button type="button" class="btn btn-small" class:active={unit === 'bits'} aria-pressed={unit === 'bits'} data-testid="lc-bits" onclick={() => (unit = 'bits')}>bits</button>
  </div>
  {#if run !== 'lr' && run !== 'repeat'}
    <div class="widget-row" role="group" aria-label="Batch-loss line">
      <span class="lab">Batch-loss line:</span>
      <button type="button" class="btn btn-small" class:active={!smooth} aria-pressed={!smooth} data-testid="lc-raw" onclick={() => (smooth = false)}>Raw</button>
      <button type="button" class="btn btn-small" class:active={smooth} aria-pressed={smooth} data-testid="lc-smooth" onclick={() => (smooth = true)}>Average of 50 steps</button>
    </div>
  {/if}
  <div class="widget-controls">
    <Slider label="Cursor: step" bind:value={cursor} min={0} max={maxStep} step={1} digits={0} format={(v) => String(v)} />
  </div>
  <dl class="read" data-testid="lc-readout">
    {#each readout as [a, b] (a)}
      <div><dt>{a}</dt><dd>{b}</dd></div>
    {/each}
  </dl>
  {#if best}
    <p class="widget-hint" data-testid="lc-best">Lowest validation loss: {n2(best.loss)} at step {best.step}.</p>
  {/if}
  <p class="widget-hint">Real runs of small character-level GPTs on Shakespeare, not of a large model. Training loss is measured with dropout off, the faint batch loss with dropout on (where a run uses it).</p>
</div>

<style>
  .lab { font-size: 0.9rem; font-weight: 600; }
  .lab.sp { margin-left: 0.4rem; }
  svg { font-family: var(--font-sans); }
  .steps { align-items: center; justify-content: space-between; }
  .count { font-weight: 600; font-variant-numeric: tabular-nums; }
  .note { background: var(--bg-sunken); border: 1px solid var(--border); border-radius: 10px; padding: 0.6rem 0.8rem; margin: 0.4rem 0; min-height: 9.5rem; }
  .note h4 { margin: 0 0 0.3rem; font-size: 1rem; }
  .note p { margin: 0; font-size: 0.93rem; line-height: 1.5; }
  .chart-box { max-width: 600px; margin: 0.5rem auto 0; }
  .chart-box svg { display: block; margin: 0 auto; max-width: 100%; }
  .frame { fill: var(--bg-sunken); stroke: var(--border); }
  .axes text { fill: var(--text-muted); font-size: 11.5px; }
  .axes .axis-label, .strip .axis-label { font-style: italic; font-size: 12px; fill: var(--text-muted); }
  .axes .grid { stroke: var(--border); stroke-width: 1; }
  .axes .grid.v { opacity: 0.6; }
  .ln { fill: none; stroke-linejoin: round; stroke-linecap: round; }
  .c-train { stroke: var(--c-value); }
  .c-val { stroke: var(--c-second); }
  .c-batch { stroke: var(--c-value); }
  .c-eta { stroke: #7b4fbf; }
  :global([data-theme='dark']) .c-eta { stroke: #b79cf2; }
  .c-ctl { stroke: var(--text-muted); }
  .c-b4 { stroke: var(--c-second); }
  .c-b16 { stroke: var(--c-neutral); }
  .c-b64 { stroke: var(--c-value); }
  .c-b256 { stroke: var(--text); }
  .faint { opacity: 0.3; }
  :global([data-theme='dark']) .faint { opacity: 0.4; }
  .band { fill: var(--accent-soft); opacity: 0.7; }
  .ref { stroke: var(--text-muted); stroke-width: 1.2; stroke-dasharray: 2 4; }
  .reft { fill: var(--text-muted); font-size: 11px; }
  .cursor { stroke: var(--text); stroke-width: 1.2; stroke-dasharray: 4 3; opacity: 0.7; }
  .strip { margin-top: 4px; }
  .read { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.3rem 0.8rem; margin: 0.5rem 0.25rem; }
  .read div { display: flex; justify-content: space-between; gap: 0.5rem; font-size: 0.86rem; }
  .read dt { color: var(--text-muted); }
  .read dd { margin: 0; font-family: var(--font-mono); font-weight: 600; font-variant-numeric: tabular-nums; }
  .legend { list-style: none; margin: 0.4rem 0.25rem; padding: 0; display: grid; gap: 0.15rem; font-size: 0.82rem; }
  .legend li { display: flex; align-items: center; gap: 0.5rem; }
  .legend svg { flex: none; }
  .active { border-color: var(--accent); background: var(--accent-soft); }
</style>
