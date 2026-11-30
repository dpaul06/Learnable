<script lang="ts">
  // P1.D1: a coin and dice simulator. Roll many times and watch the relative frequencies settle near the true probabilities.
  // Two charts: bars (observed relative frequency of every outcome vs its true probability) and a line (running relative
  // frequency of one chosen event, on a log scale for n). The random numbers come from the browser's pseudo-random generator
  // (a seeded mulberry32, with a new random seed at every reset).
  import { onMount } from 'svelte';
  import Slider from '../kit/Slider.svelte';
  import { fmt, niceTicks } from '../kit/math';
  import { EXPERIMENTS, MAX_ROLLS, type ExpKey, type Experiment, mulberry32, runningSeries, tickLabel } from './dice';

  let { initial = 'fair-coin' }: { initial?: ExpKey } = $props();

  const uid = Math.random().toString(36).slice(2, 8);
  let expKey = $state<ExpKey>(initial);
  let pHeads = $state(0.3);
  let eventId = $state(EXPERIMENTS[initial].events[0].id);
  let zoom = $state(false);
  let autoOn = $state(false);
  let lite = $state(false);
  let n = $state(0); // number of rolls so far; also tells Svelte that the history changed
  let codeCounts = $state<number[]>(new Array(EXPERIMENTS[initial].codeCount).fill(0));
  let hist: number[] = []; // outcome codes in order (not reactive; `n` is)
  let rng = mulberry32(Math.floor(Math.random() * 2 ** 32));
  let timer: ReturnType<typeof setInterval> | undefined;

  const X = $derived<Experiment>(EXPERIMENTS[expKey]);
  const probs = $derived(X.codeProbs(pHeads)); // probability of every outcome code
  const EV = $derived(X.events.find((e) => e.id === eventId) ?? X.events[0]);
  const trueP = $derived(probs.reduce((s, p, c) => s + (EV.test(c) ? p : 0), 0));
  const eventCount = $derived(codeCounts.reduce((s, k, c) => s + (EV.test(c) ? k : 0), 0));
  const freq = $derived(n > 0 ? eventCount / n : 0);
  // fair experiments: every outcome code is equally likely, so P = (favourable codes) / (all codes)
  const favourable = $derived(probs.reduce((s, _, c) => s + (EV.test(c) ? 1 : 0), 0));
  const trueText = $derived(X.biased ? fmt(trueP, 3) : `${favourable}/${X.codeCount} = ${fmt(trueP, 3)}`);

  // bars
  const barCount = $derived(X.barLabels.length);
  const barTrue = $derived(Array.from({ length: barCount }, (_, b) => probs.reduce((s, p, c) => s + (X.barOf(c) === b ? p : 0), 0)));
  const barObs = $derived(
    Array.from({ length: barCount }, (_, b) => codeCounts.reduce((s, k, c) => s + (X.barOf(c) === b ? k : 0), 0)),
  );
  const barFreq = $derived(barObs.map((k) => (n > 0 ? k / n : 0)));
  // a bar belongs to the event when all outcomes in it are in the event; mixed bars mean the event is not a set of bars
  const barState = $derived(
    Array.from({ length: barCount }, (_, b) => {
      const codes = probs.map((_, c) => c).filter((c) => X.barOf(c) === b);
      const k = codes.filter((c) => EV.test(c)).length;
      return k === 0 ? 'out' : k === codes.length ? 'in' : 'mixed';
    }),
  );
  const barsHighlightable = $derived(!barState.includes('mixed'));
  const ymax = $derived.by(() => {
    const v = Math.max(...barTrue, ...barFreq) * 1.06;
    return [0.1, 0.2, 0.25, 0.3, 0.4, 0.5, 0.6, 0.8, 1].find((c) => c >= v) ?? 1;
  });

  // running frequency
  const series = $derived.by(() => {
    void n;
    return runningSeries(hist, EV.test);
  });
  const nmax = $derived(Math.max(10, 10 ** Math.ceil(Math.log10(Math.max(n, 10)))));
  const yRange = $derived.by<[number, number]>(() => {
    if (!zoom) return [0, 1];
    const lo = Math.min(0.7, Math.max(0, trueP - 0.15));
    return [lo, lo + 0.3];
  });

  // sizes of the two SVGs
  let wBar = $state(320);
  let wLine = $state(320);
  const HB = 210;
  const HL = 230;
  const padB = { top: 10, right: 8, bottom: 44, left: 40 };
  const padL = { top: 10, right: 12, bottom: 44, left: 40 };

  const bx = (b: number) => padB.left + ((b + 0.5) * (wBar - padB.left - padB.right)) / barCount;
  const bandW = $derived((wBar - padB.left - padB.right) / barCount);
  const by = (v: number) => HB - padB.bottom - (v / ymax) * (HB - padB.top - padB.bottom);
  const barTicks = $derived(niceTicks(0, ymax, 4));

  const lx = (k: number) => padL.left + (Math.log10(k) / Math.log10(nmax)) * (wLine - padL.left - padL.right);
  const ly = (v: number) => HL - padL.bottom - ((v - yRange[0]) / (yRange[1] - yRange[0])) * (HL - padL.top - padL.bottom);
  const lineTicks = $derived(niceTicks(yRange[0], yRange[1], 4));
  const xTicks = $derived(Array.from({ length: Math.round(Math.log10(nmax)) + 1 }, (_, i) => 10 ** i));
  const path = $derived(series.map(([k, f], i) => `${i ? 'L' : 'M'}${lx(k).toFixed(1)},${ly(f).toFixed(1)}`).join(' '));
  const last = $derived(series.length ? series[series.length - 1] : null);

  const full = $derived(n >= MAX_ROLLS);
  const word = $derived(X.verb.toLowerCase());
  const summary = $derived(
    n === 0
      ? `No ${word}s yet. Press one of the ${X.verb.toLowerCase()} buttons.`
      : `After ${n.toLocaleString('en-US')} ${word}${n === 1 ? '' : 's'}, “${EV.label}” happened ${eventCount.toLocaleString('en-US')} time${eventCount === 1 ? '' : 's'}: relative frequency ${eventCount.toLocaleString('en-US')}/${n.toLocaleString('en-US')} = ${fmt(freq, 3)}. The true probability is ${trueText}, so the gap is ${fmt(Math.abs(freq - trueP), 3)}.`,
  );
  const diffCount = $derived(eventCount - n * trueP);

  function roll(k: number) {
    const m = Math.min(k, MAX_ROLLS - n);
    if (m <= 0) return;
    const cum = X.cumulative(pHeads);
    const counts = codeCounts.slice();
    for (let i = 0; i < m; i++) {
      const u = rng();
      let c = 0;
      while (c < cum.length - 1 && u >= cum[c]) c++;
      hist.push(c);
      counts[c]++;
    }
    codeCounts = counts;
    n = hist.length;
    if (n >= MAX_ROLLS) stopAuto();
  }
  function reset() {
    stopAuto();
    hist = [];
    codeCounts = new Array(X.codeCount).fill(0);
    n = 0;
    rng = mulberry32(Math.floor(Math.random() * 2 ** 32));
  }
  function chooseExp(k: ExpKey) {
    expKey = k;
    eventId = EXPERIMENTS[k].events[0].id;
    reset();
  }
  function stopAuto() {
    autoOn = false;
    clearInterval(timer);
  }
  function toggleAuto() {
    if (autoOn) return stopAuto();
    if (full) reset();
    autoOn = true;
    timer = setInterval(() => roll(10), 200);
  }

  onMount(() => {
    const sync = () => {
      lite = document.documentElement.dataset.lite === 'true' || matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (lite) stopAuto();
    };
    sync();
    window.addEventListener('lml-lite-change', sync);
    return () => {
      window.removeEventListener('lml-lite-change', sync);
      clearInterval(timer);
    };
  });

  const chartLabel = $derived(
    `Bar chart of the relative frequency of each outcome after ${n} ${word}s, next to the true probability of each outcome.`,
  );
  const lineLabel = $derived(`Line chart of the running relative frequency of “${EV.label}” as the number of ${word}s grows, next to its true probability ${fmt(trueP, 3)}.`);
</script>

<div class="widget dice">
  <p class="widget-title">Coin and dice simulator</p>

  <div class="chips" role="group" aria-label="Choose the experiment">
    {#each Object.values(EXPERIMENTS) as e}
      <button type="button" class="btn btn-small" aria-pressed={expKey === e.key} onclick={() => chooseExp(e.key)}>{e.name}</button>
    {/each}
  </div>

  {#if X.biased}
    <div class="widget-controls">
      <Slider label="Probability of heads, p" bind:value={pHeads} min={0.05} max={0.95} step={0.05} digits={2} oninput={() => reset()} />
    </div>
  {/if}

  <div class="evrow">
    <label for={`ev-${uid}`}>Event to follow</label>
    <select id={`ev-${uid}`} bind:value={eventId}>
      {#each X.events as e}<option value={e.id}>{e.label}</option>{/each}
    </select>
  </div>

  <div class="chips" role="group" aria-label={`${X.verb} this many times`}>
    {#each [1, 10, 100, 1000] as k}
      <button type="button" class="btn btn-small" disabled={full} aria-label={`${X.verb} ${k} time${k === 1 ? '' : 's'}`} onclick={() => roll(k)}>{X.verb} {k}</button>
    {/each}
    {#if !lite}
      <button type="button" class="btn btn-small" aria-pressed={autoOn} onclick={toggleAuto}>{autoOn ? 'Stop auto' : 'Auto'}</button>
    {/if}
    <button type="button" class="btn btn-small" onclick={reset}>Reset</button>
  </div>
  {#if lite}<p class="widget-hint">Auto-rolling is off in Lite Mode and with reduced motion. Use the buttons.</p>{/if}

  <div class="status" aria-live="polite" data-testid="status">{summary}{#if full}{' '}The limit of {MAX_ROLLS.toLocaleString('en-US')} {word}s is reached. Press Reset to start again.{/if}</div>

  <p class="chart-title">Relative frequency of every outcome</p>
  <div class="chart" bind:clientWidth={wBar}>
    <svg viewBox={`0 0 ${wBar} ${HB}`} width="100%" height={HB} role="img" aria-label={chartLabel}>
      <g class="grid">
        {#each barTicks as t (t)}<line x1={padB.left} x2={wBar - padB.right} y1={by(t)} y2={by(t)} />{/each}
      </g>
      <g class="axis">
        <line x1={padB.left} x2={wBar - padB.right} y1={by(0)} y2={by(0)} />
        <line x1={padB.left} x2={padB.left} y1={padB.top} y2={by(0)} />
        {#each barTicks as t (t)}<text x={padB.left - 6} y={by(t) + 4} text-anchor="end">{fmt(t)}</text>{/each}
        {#each X.barLabels as lab, b}<text x={bx(b)} y={HB - padB.bottom + 15} text-anchor="middle">{lab}</text>{/each}
        <text class="title" x={(padB.left + wBar - padB.right) / 2} y={HB - 6} text-anchor="middle">{X.axisTitle}</text>
      </g>
      {#each barFreq as f, b}
        <rect
          x={bx(b) - (bandW * 0.62) / 2}
          y={by(f)}
          width={bandW * 0.62}
          height={Math.max(0, by(0) - by(f))}
          class="bar"
          class:in={barsHighlightable && barState[b] === 'in'}
          class:dim={barsHighlightable && barState[b] === 'out'}
        />
      {/each}
      {#each barTrue as p, b}
        <line class="truth" x1={bx(b) - bandW * 0.44} x2={bx(b) + bandW * 0.44} y1={by(p)} y2={by(p)} />
      {/each}
    </svg>
  </div>
  <p class="legend">
    <span class="lg"><span class="sw bar-sw"></span>observed relative frequency{#if barsHighlightable}, darker for the outcomes inside the event{/if}</span>
    <span class="lg"><span class="sw truth-sw"></span>true probability</span>
  </p>
  {#if !barsHighlightable}<p class="widget-hint">This event is not a set of whole bars (it depends on more than the sum), so no bars are darkened.</p>{/if}

  <p class="chart-title">Running relative frequency of “{EV.label}”</p>
  <div class="chart" bind:clientWidth={wLine}>
    <svg viewBox={`0 0 ${wLine} ${HL}`} width="100%" height={HL} role="img" aria-label={lineLabel}>
      <defs>
        <clipPath id={`clip-${uid}`}><rect x={padL.left} y={padL.top} width={Math.max(0, wLine - padL.left - padL.right)} height={HL - padL.top - padL.bottom} /></clipPath>
      </defs>
      <g class="grid">
        {#each lineTicks as t (t)}<line x1={padL.left} x2={wLine - padL.right} y1={ly(t)} y2={ly(t)} />{/each}
        {#each xTicks as t (t)}<line x1={lx(t)} x2={lx(t)} y1={padL.top} y2={HL - padL.bottom} />{/each}
      </g>
      <g class="axis">
        <line x1={padL.left} x2={wLine - padL.right} y1={HL - padL.bottom} y2={HL - padL.bottom} />
        <line x1={padL.left} x2={padL.left} y1={padL.top} y2={HL - padL.bottom} />
        {#each lineTicks as t (t)}<text x={padL.left - 6} y={ly(t) + 4} text-anchor="end">{fmt(t)}</text>{/each}
        {#each xTicks as t}
          <text x={Math.min(Math.max(lx(t), padL.left + 8), wLine - padL.right - 12)} y={HL - padL.bottom + 15} text-anchor="middle">{tickLabel(t)}</text>
        {/each}
        <text class="title" x={(padL.left + wLine - padL.right) / 2} y={HL - 6} text-anchor="middle">number of {word}s n (log scale)</text>
      </g>
      <g clip-path={`url(#clip-${uid})`}>
        <line class="truth dashed" x1={padL.left} x2={wLine - padL.right} y1={ly(trueP)} y2={ly(trueP)} />
        {#if series.length > 1}<path d={path} class="run" />{/if}
        {#if last}<circle cx={lx(last[0])} cy={ly(last[1])} r="3.5" class="dot" />{/if}
      </g>
    </svg>
  </div>
  <p class="legend">
    <span class="lg"><span class="sw run-sw"></span>running relative frequency</span>
    <span class="lg"><span class="sw truth-sw dashed-sw"></span>true probability {fmt(trueP, 3)}</span>
  </p>
  <div class="chips">
    <button type="button" class="btn btn-small" aria-pressed={zoom} onclick={() => (zoom = !zoom)}>{zoom ? 'Show the full range 0 to 1' : 'Zoom in on the true value'}</button>
  </div>
  {#if zoom}<p class="widget-hint">Zoomed: the vertical range is {fmt(yRange[0], 2)} to {fmt(yRange[1], 2)}. The line is cut off wherever it leaves this range.</p>{/if}

  <div class="readouts two" data-testid="readouts">
    <span>number of {word}s n = <b data-testid="n">{n}</b></span>
    <span>count of “{EV.label}” = <b data-testid="count">{eventCount}</b></span>
    <span>relative frequency = <b data-testid="freq">{n ? fmt(freq, 3) : '—'}</b></span>
    <span>true probability = <b data-testid="truep">{fmt(trueP, 3)}</b></span>
    <span class="full">count minus n × P = <b data-testid="diff">{n ? (diffCount >= 0 ? '+' : '') + fmt(diffCount, 1) : '—'}</b></span>
  </div>

  <details class="tbl">
    <summary>Counts for every outcome</summary>
    <table aria-label="Counts, relative frequencies and true probabilities of every outcome">
      <thead><tr><th scope="col">{X.axisTitle}</th><th scope="col">count</th><th scope="col">freq.</th><th scope="col">true P</th></tr></thead>
      <tbody>
        {#each X.barLabels as lab, b}
          <tr><th scope="row">{lab}</th><td data-testid="cnt">{barObs[b]}</td><td>{n ? fmt(barFreq[b], 3) : '—'}</td><td>{fmt(barTrue[b], 3)}</td></tr>
        {/each}
      </tbody>
    </table>
  </details>
</div>

<style>
  .chips { display: flex; flex-wrap: wrap; gap: 0.4rem; margin: 0.5rem 0.25rem 0; }
  .chips button[aria-pressed='true'] { background: var(--accent); border-color: var(--accent); color: var(--bg); }
  .evrow { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; margin: 0.7rem 0.25rem 0; }
  .evrow label { font-size: 0.9rem; font-weight: 600; }
  select {
    min-height: 40px; max-width: 100%; padding: 0.3rem 0.5rem; font: inherit; font-size: 0.9rem;
    color: var(--text); background: var(--bg); border: 1px solid var(--border); border-radius: var(--radius-sm);
  }
  .chart-title { margin: 1rem 0.25rem 0.1rem; font-weight: 600; font-size: 0.9rem; }
  .chart { width: 100%; }
  svg { display: block; overflow: visible; font-family: var(--font-sans); }
  .grid line { stroke: var(--c-grid); stroke-width: 1; }
  .axis line { stroke: var(--c-axis); stroke-width: 1.25; }
  .axis text { fill: var(--text-muted); font-size: 11.5px; font-variant-numeric: tabular-nums; }
  .axis text.title { font-style: italic; font-weight: 600; font-size: 12px; }
  .bar { fill: var(--c-value); opacity: 0.55; }
  .bar.in { opacity: 1; }
  .bar.dim { opacity: 0.3; }
  .truth { stroke: var(--c-second); stroke-width: 2.5; }
  .truth.dashed { stroke-dasharray: 6 4; stroke-width: 2; }
  .run { fill: none; stroke: var(--c-value); stroke-width: 2; stroke-linejoin: round; }
  .dot { fill: var(--c-value); stroke: var(--bg-elev); stroke-width: 1.5; }
  .legend { margin: 0.2rem 0.25rem 0; font-size: 0.82rem; color: var(--text-muted); display: flex; flex-wrap: wrap; gap: 0.15rem 0.9rem; align-items: center; }
  .lg { display: inline-block; }
  .sw { display: inline-block; width: 14px; height: 10px; margin-right: 0.3rem; vertical-align: middle; }
  .bar-sw { background: var(--c-value); opacity: 0.8; }
  .truth-sw { height: 3px; background: var(--c-second); }
  .run-sw { height: 3px; background: var(--c-value); }
  .dashed-sw { background: repeating-linear-gradient(90deg, var(--c-second) 0 4px, transparent 4px 7px); }
  .readouts b { color: var(--c-value); }
  .tbl { margin: 0.7rem 0.25rem 0; font-size: 0.85rem; }
  .tbl summary { cursor: pointer; font-weight: 600; min-height: 32px; }
  .tbl table { border-collapse: collapse; width: 100%; font-family: var(--font-mono); font-size: 0.8rem; margin-top: 0.4rem; }
  .tbl th, .tbl td { border: 1px solid var(--border); padding: 0.2rem 0.35rem; text-align: right; }
  .tbl thead th { text-align: center; font-family: var(--font-sans); font-size: 0.78rem; }
  .tbl tbody th { text-align: center; color: var(--c-value); }
</style>
