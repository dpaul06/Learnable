<script lang="ts">
  // P4.14: choose a learning-rate schedule, see eta(t) and the loss curve of a small fixed model trained with it, or run an LR range test.
  import Slider from '../kit/Slider.svelte';
  import { fmt, niceTicks, clamp } from '../kit/math';
  import {
    STEPS, SCHED_ORDER, SCHED_LABEL, DEFAULTS, RANGE_LO, RANGE_HI, RANGE_STEPS, lrAt, lrCurve, train, rangeTest, type SchedKey,
  } from './lrScheduleFns';

  let { initialKind = 'constant' }: { initialKind?: SchedKey } = $props();

  let mode = $state<'train' | 'range'>('train');
  let kind = $state<SchedKey>(initialKind);
  let peakLog = $state(Math.log10(DEFAULTS.peak));
  let finalLog = $state(Math.log10(DEFAULTS.final));
  let warmup = $state(DEFAULTS.warmup);
  let every = $state(DEFAULTS.every);
  let logAxis = $state(false);
  let note = $state('');

  const peak = $derived(Number((10 ** peakLog).toPrecision(2)));
  const params = $derived({ peak, final: 10 ** finalLog, warmup, every });
  const lrs = $derived(lrCurve(kind, params));
  const loss = $derived(train((t) => lrs[t]));
  const refLoss = $derived(kind === 'constant' ? null : train(() => peak));
  const range = $derived(rangeTest());

  const usesFinal = $derived(kind === 'exponential' || kind === 'cosine' || kind === 'warmcos');
  const finalOf = (L: number[]) => L[L.length - 1];
  const lowest = $derived(Math.min(...loss));
  const tail = $derived.by(() => { const s = loss.slice(-50); const m = s.reduce((a, b) => a + b, 0) / s.length; return Math.sqrt(s.reduce((a, b) => a + (b - m) ** 2, 0) / s.length); });
  const topLoss = (v: number) => (v > 2 ? 'above 2' : v.toFixed(3));
  const lrTxt = (v: number) => (v >= 0.1 ? fmt(v, 2) : v >= 0.001 ? fmt(v, 4) : v.toExponential(1).replace('e-', '×10⁻').replace('×10⁻0', '×10⁻'));
  const rangeSet = $derived(Math.abs(Math.log10(peak) - Math.log10(range.suggested)) < 0.015);

  function pickKind(k: SchedKey) { kind = k; note = ''; }
  function useSuggestion() {
    peakLog = clamp(Math.round(Math.log10(range.suggested) * 100) / 100, -2, 0.48);
    note = `Peak η set to ${lrTxt(Number((10 ** peakLog).toPrecision(2)))}. Switch to Train to see a run with it.`;
  }

  const status = $derived.by(() => {
    if (mode === 'range') {
      const blow = range.iBlow === null ? 'The loss never went above 1 in this sweep.' : `The loss went above 1 at η = ${lrTxt(range.eta[range.iBlow])}.`;
      return `Range test: η grows from ${lrTxt(RANGE_LO)} to ${RANGE_HI} over ${RANGE_STEPS} updates. The loss is lowest, ${fmt(range.loss[range.iMin], 3)}, at η = ${lrTxt(range.etaMin)}. ${blow} Suggested η: a tenth of the lowest-loss rate, ${lrTxt(range.suggested)}.`;
    }
    const f = finalOf(loss);
    return `${SCHED_LABEL[kind]}, peak η = ${lrTxt(peak)}: the loss after ${STEPS} updates is ${topLoss(f)} (the lowest along the way was ${topLoss(lowest)}).${refLoss ? ` A constant rate of ${lrTxt(peak)} ends at ${topLoss(finalOf(refLoss))}.` : ''}`;
  });

  // -------------------------------------------------- charts
  let W = $state(360);
  const Wp = $derived(Math.min(W > 60 ? W : 360, 520));
  const cl = 50, cr = 12, ct = 10, cb = 34;
  const cw = $derived(Wp - cl - cr);
  const hLr = 150, hLoss = 190, hRange = 200;
  const xs = (t: number) => cl + (t / STEPS) * cw;
  const xTicks = [0, 100, 200, 300];

  // eta chart
  const lrMax = $derived(Math.max(...lrs, 1e-12));
  const LOG_LO = $derived(Math.floor(Math.log10(Math.max(Math.min(...lrs), 1e-6))));
  const LOG_HI = $derived(Math.ceil(Math.log10(lrMax * 1.0001)));
  const yLr = (v: number) => {
    const h = hLr - ct - cb;
    if (logAxis) return ct + (1 - (clamp(Math.log10(Math.max(v, 1e-12)), LOG_LO, LOG_HI) - LOG_LO) / Math.max(LOG_HI - LOG_LO, 1)) * h;
    return ct + (1 - v / (lrMax * 1.05)) * h;
  };
  const lrTicks = $derived(logAxis ? Array.from({ length: LOG_HI - LOG_LO + 1 }, (_, i) => 10 ** (LOG_LO + i)) : niceTicks(0, lrMax, 4).filter((v) => v <= lrMax * 1.05));
  const lrTickTxt = (v: number) => (logAxis ? `10${sup(Math.round(Math.log10(v)))}` : fmt(v, 2));
  const sup = (n: number) => String(n).replace(/-/g, '⁻').replace(/\d/g, (d) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[+d]);
  const lrPath = $derived(lrs.map((v, t) => `${t === 0 ? 'M' : 'L'}${xs(t).toFixed(1)} ${yLr(v).toFixed(1)}`).join(''));

  // loss chart: 0 to 2, values above 2 sit on the top line
  const YMAX = 2;
  const yLoss = (v: number) => ct + (1 - clamp(v, 0, YMAX) / YMAX) * (hLoss - ct - cb);
  const lossPath = (L: number[]) => L.map((v, t) => `${t === 0 ? 'M' : 'L'}${xs(t).toFixed(1)} ${yLoss(v).toFixed(1)}`).join('');
  const lossTicks = [0, 0.5, 1, 1.5, 2];

  // range chart
  const LX_LO = Math.log10(RANGE_LO), LX_HI = Math.log10(RANGE_HI);
  const xr = (e: number) => cl + ((Math.log10(e) - LX_LO) / (LX_HI - LX_LO)) * cw;
  const yRange = (v: number) => ct + (1 - clamp(v, 0, 2) / 2) * (hRange - ct - cb);
  const rangePath = $derived(range.loss.map((v, i) => `${i === 0 ? 'M' : 'L'}${xr(range.eta[i]).toFixed(1)} ${yRange(v).toFixed(1)}`).join(''));
  const iSug = $derived.by(() => { let b = 0; for (let i = 0; i < range.eta.length; i++) if (Math.abs(Math.log(range.eta[i] / range.suggested)) < Math.abs(Math.log(range.eta[b] / range.suggested))) b = i; return b; });
  const rangeTicks = [1e-4, 1e-3, 1e-2, 1e-1, 1, 10];
  const peakX = $derived(xr(clamp(peak, RANGE_LO, RANGE_HI)));
</script>

<div class="widget lr-widget" data-testid="lr-root" data-mode={mode} data-kind={kind}>
  <div class="widget-row" role="group" aria-label="Mode">
    <button type="button" class="btn btn-small" class:active={mode === 'train'} aria-pressed={mode === 'train'} data-testid="lr-mode-train" onclick={() => { mode = 'train'; }}>Train with a schedule</button>
    <button type="button" class="btn btn-small" class:active={mode === 'range'} aria-pressed={mode === 'range'} data-testid="lr-mode-range" onclick={() => { mode = 'range'; }}>LR range test</button>
  </div>

  {#if mode === 'train'}
    <div class="widget-row" role="group" aria-label="Schedule">
      {#each SCHED_ORDER as k (k)}
        <button type="button" class="btn btn-small" class:active={kind === k} aria-pressed={kind === k} data-testid={`lr-sched-${k}`} onclick={() => pickKind(k)}>{SCHED_LABEL[k]}</button>
      {/each}
    </div>
  {/if}

  <div class="widget-controls two">
    <Slider label="Peak η" bind:value={peakLog} min={-2} max={0.48} step={0.01} digits={2} format={(v) => lrTxt(Number((10 ** v).toPrecision(2)))} oninput={() => { note = ''; }} />
    {#if mode === 'train'}
      {#if usesFinal}
        <Slider label="Final η" bind:value={finalLog} min={-5} max={-1} step={0.01} digits={2} format={(v) => lrTxt(10 ** v)} />
      {/if}
      {#if kind === 'warmcos'}
        <Slider label="Warmup steps" bind:value={warmup} min={5} max={100} step={1} digits={0} />
      {/if}
      {#if kind === 'step'}
        <Slider label="Drop ×0.1 every (steps)" bind:value={every} min={25} max={150} step={5} digits={0} />
      {/if}
    {/if}
  </div>

  <p class="status" aria-live="polite" data-testid="lr-status">{status}</p>

  <div class="charts" bind:clientWidth={W}>
    {#if mode === 'train'}
      <p class="chart-title">Learning rate η at each update{#if logAxis}&nbsp;(log scale){/if}</p>
      <svg viewBox={`0 0 ${Wp} ${hLr}`} width={Wp} height={hLr} role="img" data-testid="lr-eta-chart" aria-label={`Learning rate against update number for the ${SCHED_LABEL[kind]} schedule: ${lrTxt(lrs[0])} at update 0, ${lrTxt(lrs[150])} at update 150, ${lrTxt(lrs[STEPS - 1])} at update ${STEPS - 1}.`}>
        <rect class="frame" x={cl} y={ct} width={cw} height={hLr - ct - cb} />
        <g class="axes">
          {#each lrTicks as v (v)}
            <line class="grid" x1={cl} x2={cl + cw} y1={yLr(v)} y2={yLr(v)} />
            <text x={cl - 5} y={yLr(v) + 4} text-anchor="end">{lrTickTxt(v)}</text>
          {/each}
          {#each xTicks as t (t)}<text x={xs(t)} y={hLr - cb + 16} text-anchor="middle">{t}</text>{/each}
          <text class="axis-label" x={cl + cw} y={hLr - 4} text-anchor="end">update</text>
        </g>
        <path class="eta" d={lrPath} />
      </svg>
      <div class="widget-row"><button type="button" class="btn btn-small" aria-pressed={logAxis} class:active={logAxis} data-testid="lr-log" onclick={() => { logAxis = !logAxis; }}>Log scale for η</button></div>

      <p class="chart-title">Loss on all 200 points (lower is better; values above 2 sit on the top line)</p>
      <svg viewBox={`0 0 ${Wp} ${hLoss}`} width={Wp} height={hLoss} role="img" data-testid="lr-loss-chart" aria-label={`Loss against update number: ${topLoss(loss[0])} at the start and ${topLoss(finalOf(loss))} after ${STEPS} updates.`}>
        <rect class="frame" x={cl} y={ct} width={cw} height={hLoss - ct - cb} />
        <g class="axes">
          {#each lossTicks as v (v)}
            <line class="grid" x1={cl} x2={cl + cw} y1={yLoss(v)} y2={yLoss(v)} />
            <text x={cl - 5} y={yLoss(v) + 4} text-anchor="end">{v}</text>
          {/each}
          {#each xTicks as t (t)}<text x={xs(t)} y={hLoss - cb + 16} text-anchor="middle">{t}</text>{/each}
          <text class="axis-label" x={cl + cw} y={hLoss - 4} text-anchor="end">update</text>
        </g>
        {#if refLoss}<path class="ref" d={lossPath(refLoss)} />{/if}
        <path class="loss" d={lossPath(loss)} />
      </svg>
      <p class="legend"><span class="li"><span class="sw sw-loss" aria-hidden="true"></span> This schedule</span>{#if refLoss}<span class="li"><span class="sw sw-ref" aria-hidden="true"></span> Constant at the same peak η</span>{/if}</p>
      <dl class="readout" data-testid="lr-readout">
        <div><dt>Final loss</dt><dd data-testid="lr-final">{topLoss(finalOf(loss))}</dd></div>
        <div><dt>Lowest loss</dt><dd data-testid="lr-lowest">{topLoss(lowest)}</dd></div>
        <div><dt>Wobble</dt><dd data-testid="lr-wobble">{tail.toFixed(3)}</dd></div>
        <div><dt>η at the start</dt><dd>{lrTxt(lrs[0])}</dd></div>
        <div><dt>η at the end</dt><dd>{lrTxt(lrs[STEPS - 1])}</dd></div>
      </dl>
    {:else}
      <p class="chart-title">Loss against η, η growing ×{fmt((RANGE_HI / RANGE_LO) ** (1 / (RANGE_STEPS - 1)), 3)} per update (log scale)</p>
      <svg viewBox={`0 0 ${Wp} ${hRange}`} width={Wp} height={hRange} role="img" data-testid="lr-range-chart" aria-label={`Range test: the loss falls until η is about ${lrTxt(range.etaMin)}, then rises. Suggested η ${lrTxt(range.suggested)}.`}>
        <rect class="frame" x={cl} y={ct} width={cw} height={hRange - ct - cb} />
        <g class="axes">
          {#each [0, 0.5, 1, 1.5, 2] as v (v)}
            <line class="grid" x1={cl} x2={cl + cw} y1={yRange(v)} y2={yRange(v)} />
            <text x={cl - 5} y={yRange(v) + 4} text-anchor="end">{v}</text>
          {/each}
          {#each rangeTicks as e (e)}<text x={xr(e)} y={hRange - cb + 16} text-anchor="middle">{e >= 1 ? e : `10${sup(Math.round(Math.log10(e)))}`}</text>{/each}
          <text class="axis-label" x={cl + cw} y={hRange - 4} text-anchor="end">η</text>
        </g>
        <path class="loss" d={rangePath} />
        <path class="mk-min" d={`M${xr(range.etaMin) - 5} ${yRange(range.loss[range.iMin])}a5 5 0 1 0 10 0a5 5 0 1 0 -10 0Z`} data-testid="lr-range-min" />
        <path class="mk-sug" d={`M${xr(range.suggested)} ${yRange(range.loss[iSug]) - 7}l6 7l-6 7l-6 -7Z`} data-testid="lr-range-sug" />
        <path class="mk-peak" d={`M${peakX} ${hRange - cb + 1}l-5 -9h10Z`} data-testid="lr-range-peak" />
      </svg>
      <p class="legend"><span class="li"><span class="m-min" aria-hidden="true">●</span> Lowest loss, η = <b data-testid="lr-range-etamin">{lrTxt(range.etaMin)}</b></span><span class="li"><span class="m-sug" aria-hidden="true">◆</span> Suggested, η = <b data-testid="lr-range-suggested">{lrTxt(range.suggested)}</b></span><span class="li"><span class="m-peak" aria-hidden="true">▲</span> Your peak η</span></p>
      <div class="widget-row">
        <button type="button" class="btn btn-small" data-testid="lr-use" onclick={useSuggestion} disabled={rangeSet}>Use the suggestion as peak η</button>
        {#if note}<span class="note" data-testid="lr-note">{note}</span>{/if}
      </div>
    {/if}
  </div>

  <p class="widget-hint">Fixed: a 2-8-1 tanh network on 200 made-up points in an XOR pattern, plain SGD, batches of 8 taken in order, {STEPS} updates. Wobble is the standard deviation of the loss over the last 50 updates. Everything is computed in your browser and is the same every time. One small model shows how the rules behave, not which schedule is best in general.</p>
</div>

<style>
  .charts { max-width: 520px; margin: 0.4rem auto 0; }
  svg { font-family: var(--font-sans); display: block; margin: 0 auto; max-width: 100%; }
  .frame { fill: var(--bg-sunken); stroke: var(--border); }
  .axes text { fill: var(--text-muted); font-size: 11.5px; }
  .axes .axis-label { font-style: italic; font-size: 12.5px; }
  .axes .grid { stroke: var(--border); stroke-width: 1; }
  .lr-widget { --c-loss: #0072b2; --c-eta: #7b4fbf; }
  :global([data-theme='dark']) .lr-widget { --c-loss: #56a8f0; --c-eta: #b79cf2; }
  .eta { fill: none; stroke: var(--c-eta); stroke-width: 2.4; stroke-linejoin: round; }
  .loss { fill: none; stroke: var(--c-loss); stroke-width: 2.2; stroke-linejoin: round; }
  .ref { fill: none; stroke: var(--text-muted); stroke-width: 1.8; stroke-dasharray: 6 4; }
  .mk-min { fill: var(--bg-elev); stroke: var(--text); stroke-width: 2.2; }
  .mk-sug { fill: var(--c-eta); stroke: var(--bg-elev); stroke-width: 1.2; }
  .mk-peak { fill: var(--text); }
  .chart-title { margin: 0.5rem 0.25rem 0.2rem; font-size: 0.85rem; color: var(--text-muted); }
  .legend { margin: 0.2rem 0.25rem; font-size: 0.82rem; color: var(--text-muted); display: flex; flex-wrap: wrap; align-items: center; gap: 0.2rem 0.5rem; }
  .li { white-space: nowrap; }
  .sw { display: inline-block; width: 26px; height: 0; border-top: 3px solid var(--c-loss); vertical-align: middle; }
  .sw-ref { border-top: 3px dashed var(--text-muted); }
  .m-min { color: var(--text); } .m-sug { color: var(--c-eta); } .m-peak { color: var(--text); }
  .readout { display: grid; grid-template-columns: 1fr 1fr; gap: 0.3rem 0.8rem; margin: 0.4rem 0.25rem 0; }
  .readout div { display: flex; justify-content: space-between; gap: 0.5rem; font-size: 0.85rem; }
  .readout dt { color: var(--text-muted); }
  .readout dd { margin: 0; font-family: var(--font-mono); font-variant-numeric: tabular-nums; font-weight: 600; }
  .active { border-color: var(--accent); background: var(--accent-soft); }
  .note { font-size: 0.82rem; color: var(--text-muted); }
</style>
