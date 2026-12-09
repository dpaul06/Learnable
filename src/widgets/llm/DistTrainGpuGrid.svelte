<script lang="ts">
  // P10.B6 signature widget: a small grid of GPUs training a 7-billion-parameter model for one step with six ways of
  // splitting the work. Every number comes from distTrainFns.ts (the byte counts of P10.B4 and the formulas of the
  // ZeRO, Megatron-LM and GPipe papers); nothing is measured on a real cluster.
  import { onMount, onDestroy } from 'svelte';
  import Slider from '../kit/Slider.svelte';
  import {
    STRATEGIES, PSI, GPU_GB, LAYERS, WIDTH, TOKENS, gradBytes, stepsFor, memory, peak, pipelineMemory, simulatePipeline,
    bubbleFraction, totalCommGb, fmtGb, type Strategy, type Sched, type Slot,
  } from './distTrainFns';

  const uid = Math.random().toString(36).slice(2, 7);
  let strat = $state<Strategy>('dp');
  let n = $state(8);
  let step = $state(0);
  let m = $state(8);
  let sched = $state<Sched>('gpipe');
  let t = $state(0); // pipeline: time units elapsed
  let playing = $state(false);
  let calm = $state(false);
  let timer: ReturnType<typeof setInterval> | undefined;

  const isPipe = $derived(strat === 'pp');
  const steps = $derived(isPipe ? [] : stepsFor(strat as Exclude<Strategy, 'pp'>, n));
  const cur = $derived(isPipe ? null : steps[Math.min(step, steps.length - 1)]);
  const pipe = $derived(isPipe ? simulatePipeline(n, m, sched) : null);
  const last = $derived(isPipe ? (pipe ? pipe.total : 0) : steps.length - 1);
  const pos = $derived(isPipe ? t : step);

  const mem = $derived(isPipe ? pipelineMemory(n) : memory(cur!, n));
  const peakGb = $derived(isPipe ? pipelineMemory(n).total : peak(steps, n));
  const total = $derived(totalCommGb(strat, n));
  const fits = $derived(peakGb <= GPU_GB);
  const layerGb = (2 * PSI) / LAYERS / 1e9; // weights of one layer, 16 bit

  function stop() { playing = false; clearInterval(timer); }
  function reset() { stop(); step = 0; t = 0; }
  function go(k: number) { stop(); const v = Math.max(0, Math.min(last, k)); if (isPipe) t = v; else step = v; }
  function play() {
    if (playing) { stop(); return; }
    if (calm) { if (isPipe) t = last; else step = last; return; }
    if (pos >= last) { if (isPipe) t = 0; else step = 0; }
    playing = true;
    timer = setInterval(() => {
      if (isPipe) { if (t >= last) { stop(); return; } t += 1; if (t >= last) stop(); }
      else { if (step >= last) { stop(); return; } step += 1; if (step >= last) stop(); }
    }, isPipe ? 300 : 1500);
  }
  function pick(s: Strategy) { reset(); strat = s; }
  function setN(v: number) { reset(); n = v; }

  onMount(() => {
    const check = () => { calm = matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.lite === 'true'; };
    check();
    const mo = new MutationObserver(check);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-lite'] });
    return () => mo.disconnect();
  });
  onDestroy(() => clearInterval(timer));

  // ---- grid geometry (viewBox 336 wide) ----
  const CW = 78, GAP = 6, COLS = 4, H = { w: 8, g: 8, o: 48 };
  const cardH = 14 + H.w + H.g + H.o + 12;
  const rowsN = $derived(Math.ceil(n / COLS));
  const gridH = $derived(rowsN * (cardH + GAP));
  const slotW = $derived(64 / n);
  const rowsDef = [
    { key: 'w' as const, y: 16, h: H.w, cls: 'w' },
    { key: 'g' as const, y: 16 + H.w + 4, h: H.g, cls: 'g' },
    { key: 'o' as const, y: 16 + H.w + H.g + 8, h: H.o, cls: 'o' },
  ];
  const gpus = $derived(Array.from({ length: n }, (_, r) => r));
  const slotCls = (v: Slot) => `s${v}`;

  // ---- pipeline chart ----
  const X0 = 40, XW = 292, RH = 16;
  const u = $derived(pipe ? XW / pipe.total : 1);
  const doing = $derived.by(() => {
    if (!pipe || t === 0) return [] as string[];
    return Array.from({ length: n }, (_, s) => {
      const b = pipe.blocks.find((x) => x.stage === s && x.start <= t - 1 && t - 1 < x.end);
      return b ? `${b.kind === 'F' ? 'forward' : 'backward'} of micro-batch ${b.mb + 1}` : 'idle';
    });
  });
  const pipeText = $derived.by(() => {
    if (!pipe) return '';
    if (t === 0) return 'Nothing has run yet. A forward pass through all stages takes one time unit per stage, and a backward pass takes two.';
    if (t >= pipe.total) return `The step is done after ${pipe.total} time units. Each GPU was busy for ${3 * m} of them and idle for ${pipe.total - 3 * m}.`;
    return `After ${t} of ${pipe.total} time units.`;
  });
  const actMb = (2048 * WIDTH * 2) / 1e6;
</script>

<div class="dt" data-testid="dt-root" data-step={pos} data-strategy={strat} data-n={n}>
  <p class="dt-title">Way to split the work</p>
  <div class="dt-row" role="group" aria-label="Way to split the work">
    {#each STRATEGIES as s (s.id)}
      <button type="button" class="dt-pill" aria-pressed={strat === s.id} data-testid={`dt-strategy-${s.id}`} onclick={() => pick(s.id)}>{s.label}</button>
    {/each}
  </div>
  <p class="dt-title">Number of GPUs</p>
  <div class="dt-row" role="group" aria-label="Number of GPUs">
    {#each [4, 8] as v (v)}
      <button type="button" class="dt-pill" aria-pressed={n === v} data-testid={`dt-n-${v}`} onclick={() => setN(v)}>{v} GPUs</button>
    {/each}
  </div>
  {#if isPipe}
    <div class="dt-row dt-gap" role="group" aria-label="Pipeline schedule">
      <button type="button" class="dt-pill" aria-pressed={sched === 'gpipe'} data-testid="dt-sched-gpipe" onclick={() => { reset(); sched = 'gpipe'; }}>GPipe: all forwards first</button>
      <button type="button" class="dt-pill" aria-pressed={sched === '1f1b'} data-testid="dt-sched-1f1b" onclick={() => { reset(); sched = '1f1b'; }}>1F1B: alternate</button>
    </div>
    <Slider label="Micro-batches per step" bind:value={m} min={1} max={16} step={1} digits={0} oninput={reset} />
  {/if}

  <p class="dt-title" aria-live="polite">
    {#if isPipe}Time <span class="dt-sub">({t} of {last} units)</span>{:else}Step <span class="dt-sub">({step + 1} of {steps.length}: {cur?.title})</span>{/if}
  </p>
  {#if isPipe}
    <Slider label="Time units elapsed" bind:value={t} min={0} max={last} step={1} digits={0} oninput={stop} />
  {/if}
  <div class="dt-row dt-nav">
    <button type="button" class="btn btn-small" data-testid="dt-back" aria-disabled={pos === 0} onclick={() => { if (pos > 0) go(pos - 1); }}>← Back</button>
    <button type="button" class="btn btn-small" data-testid="dt-next" aria-disabled={pos === last} onclick={() => { if (pos < last) go(pos + 1); }}>Next →</button>
    <button type="button" class="btn btn-small btn-primary" data-testid="dt-play" onclick={play}>{playing ? 'Pause' : calm ? 'Show the last step' : 'Play'}</button>
  </div>

  {#if !isPipe && cur}
    <svg class="dt-grid" viewBox={`0 0 336 ${gridH}`} role="img" aria-label={`${n} GPUs. Each card is one GPU; its top row is the weights, the middle row the gradients and the bottom row the optimizer states, each cut into ${n} parts.`} data-testid="dt-grid">
      <defs>
        {#each ['w', 'g', 'o'] as c (c)}
          <pattern id={`hatch-${c}-${uid}`} width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="4" height="4" class={`hbg ${c}`} />
            <line x1="0" y1="0" x2="0" y2="4" class={`hline ${c}`} />
          </pattern>
        {/each}
      </defs>
      {#each gpus as r (r)}
        {@const cx = (r % COLS) * (CW + GAP)}
        {@const cy = Math.floor(r / COLS) * (cardH + GAP)}
        <g transform={`translate(${cx + 1},${cy})`} class="card" class:comm={cur.comm !== null}>
          <rect x="0" y="0" width={CW - 2} height={cardH} rx="4" class="card-bg" />
          <text x="5" y="10" class="card-t">GPU {r}</text>
          {#each rowsDef as row (row.key)}
            {#each cur[row.key][r] as v, k (k)}
              <rect x={7 + k * slotW} y={row.y} width={slotW} height={row.h} class={`slot ${row.cls} ${slotCls(v)}`} style={v === 3 ? `fill: url(#hatch-${row.cls}-${uid})` : ''} />
            {/each}
          {/each}
        </g>
      {/each}
    </svg>
    <ul class="dt-legend" aria-label="Legend">
      <li><span class="sw w"></span> weights (top row, 2 bytes)</li>
      <li><span class="sw g"></span> gradients (middle, 2 bytes)</li>
      <li><span class="sw o"></span> optimizer states (bottom, 12 bytes)</li>
      <li><span class="sw st s1"></span> held now</li>
      <li><span class="sw st s2"></span> just received</li>
      <li><span class="sw st s3"></span> local gradient, unaveraged</li>
      <li><span class="sw st s4"></span> held, out of date</li>
      <li><span class="sw st s0"></span> not held</li>
    </ul>
    <p class="dt-note" data-testid="dt-text"><b>{cur.title}.</b> {cur.text}</p>
  {:else if pipe}
    <svg class="dt-grid" viewBox={`0 0 336 ${n * (RH + 3) + 16}`} role="img" aria-label={`Time chart of ${n} pipeline stages, one per GPU. Blue blocks are forward passes, orange blocks are backward passes, hatched space is idle time.`} data-testid="dt-gantt">
      <defs>
        <pattern id={`idle-${uid}`} width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="4" height="4" class="ibg" /><line x1="0" y1="0" x2="0" y2="4" class="iline" />
        </pattern>
      </defs>
      {#each gpus as s (s)}
        <text x="2" y={s * (RH + 3) + 12} class="card-t">GPU {s}</text>
        <rect x={X0} y={s * (RH + 3)} width={XW} height={RH} style={`fill: url(#idle-${uid})`} class="idle" />
      {/each}
      {#each pipe.blocks as b (`${b.stage}-${b.kind}-${b.mb}`)}
        {#if b.start < t}
          <rect x={X0 + b.start * u} y={b.stage * (RH + 3)} width={Math.max(0.5, (Math.min(b.end, t) - b.start) * u)} height={RH} class={`blk ${b.kind}`} class:now={b.start <= t - 1 && t - 1 < b.end} />
        {/if}
      {/each}
      <line x1={X0 + t * u} x2={X0 + t * u} y1="0" y2={n * (RH + 3)} class="cursor" />
      <text x={X0} y={n * (RH + 3) + 12} class="card-t">0</text>
      <text x={X0 + XW} y={n * (RH + 3) + 12} text-anchor="end" class="card-t">{pipe.total} time units</text>
    </svg>
    <ul class="dt-legend" aria-label="Legend">
      <li><span class="sw st f"></span> forward pass (1 time unit)</li>
      <li><span class="sw st b"></span> backward pass (2 time units)</li>
      <li><span class="sw st idle"></span> idle: the bubble</li>
    </ul>
    <p class="dt-note" data-testid="dt-text">{pipeText}</p>
    {#if doing.length}
      <ul class="dt-doing" data-testid="dt-doing">
        {#each doing as d, s (s)}<li><b>GPU {s}:</b> {d}</li>{/each}
      </ul>
    {/if}
    <p class="dt-note">Each GPU holds {n === 4 ? 'a quarter' : 'an eighth'} of the layers, with their gradients and optimizer states. Between neighbouring stages one micro-batch of 2,048 tokens sends {actMb.toFixed(1)} MB of activations forward, and the same size of gradient back: {WIDTH} numbers per token at 2 bytes.</p>
    <div class="dt-card" data-testid="dt-pipe-stats">
      <div><span>Idle fraction, (p − 1) / (m + p − 1)</span><b data-testid="dt-bubble">{(bubbleFraction(n, m) * 100).toFixed(1)}%</b></div>
      <div><span>Idle fraction in this chart</span><b data-testid="dt-bubble-sim">{(pipe.idle * 100).toFixed(1)}%</b></div>
      <div><span>Most micro-batches stored at once on one GPU</span><b data-testid="dt-stored">{pipe.maxStored}</b></div>
    </div>
  {/if}

  <div class="dt-card" data-testid="dt-comm">
    {#if isPipe}
      <div><span>Sent in one step</span><b data-testid="dt-comm-kind">point-to-point, small</b></div>
    {:else if cur?.comm}
      <div><span>Now: {cur.comm.kind}</span><b data-testid="dt-comm-gb">{fmtGb(cur.comm.gb)} GB per GPU</b></div>
      <p class="dt-small" data-testid="dt-comm-note">{cur.comm.note}.</p>
    {:else}
      <div><span>Now</span><b data-testid="dt-comm-gb">nothing is sent</b></div>
    {/if}
    {#if !isPipe}
      <div><span>Whole step, per GPU{strat === 'tp' ? ` (${TOKENS.toLocaleString('en-US')} tokens)` : ''}</span><b data-testid="dt-total-comm">{fmtGb(total)} GB</b></div>
      {#if strat !== 'tp'}<p class="dt-small">The gradients are {fmtGb(gradBytes / 1e9)} GB in 16 bits. Totals count 16-bit numbers, and are for ring collectives.</p>{/if}
    {/if}
  </div>

  <div class="dt-card" data-testid="dt-mem">
    <p class="dt-card-title">Memory per GPU for the model states, 7 billion parameters</p>
    <div><span>Weights</span><b data-testid="dt-mem-w">{fmtGb(mem.w)} GB</b></div>
    <div><span>Gradients</span><b data-testid="dt-mem-g">{fmtGb(mem.g)} GB</b></div>
    <div><span>Optimizer states</span><b data-testid="dt-mem-o">{fmtGb(mem.o)} GB</b></div>
    <div class="dt-sum"><span>Total now</span><b data-testid="dt-mem-total">{fmtGb(mem.total)} GB</b></div>
    <div><span>Highest during the step</span><b data-testid="dt-peak">{fmtGb(peakGb)} GB</b></div>
    <p class={`dt-fit ${fits ? 'good' : 'bad'}`} data-testid="dt-fits">{fits ? `Fits on a ${GPU_GB} GB GPU` : `Does not fit on a ${GPU_GB} GB GPU`}: {fmtGb(peakGb)} GB against {GPU_GB} GB.</p>
    {#if cur?.temp}<p class="dt-small" data-testid="dt-temp">Plus one gathered layer at a time, about {layerGb.toFixed(2)} GB of weights, not counted above.</p>{/if}
    <p class="dt-small">One GPU would need {fmtGb(16 * PSI / 1e9)} GB. Activations are not counted (P10.B4).{strat === 'tp' || strat === 'pp' ? ' Small parts that are not split are ignored.' : ''}</p>
  </div>
</div>

<style>
  .dt { max-width: 32rem; margin-inline: auto; }
  .dt button:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .dt-title { margin: 0.7rem 0 0.3rem; font-size: 0.88rem; font-weight: 600; }
  .dt-sub { font-weight: 400; color: var(--text-muted); font-size: 0.8rem; }
  .dt-row { display: flex; flex-wrap: wrap; gap: 0.4rem; }
  .dt-gap { margin-top: 0.5rem; }
  .dt-pill { min-height: 44px; min-width: 0; padding: 0.2rem 0.6rem; font: 600 0.82rem var(--font-body, inherit); color: var(--text); background: var(--bg-elev); border: 1px solid var(--border); border-radius: var(--radius-sm); cursor: pointer; }
  .dt-pill[aria-pressed='true'] { background: var(--c-value); border-color: var(--c-value); color: var(--bg); }
  .dt-nav { margin-top: 0.4rem; }
  .dt :global(.btn[aria-disabled='true']) { opacity: 0.5; cursor: not-allowed; }
  .dt-grid { display: block; width: 100%; height: auto; margin: 0.6rem 0 0; }
  .card-bg { fill: var(--bg-elev); stroke: var(--border); }
  .card-t { font: 10px var(--font-mono, monospace); fill: var(--text); }
  .card.comm .card-bg { stroke: var(--accent); stroke-width: 1.5; stroke-dasharray: 5 3; animation: dt-march 1s linear infinite; }
  @keyframes dt-march { to { stroke-dashoffset: -16; } }
  .slot { --c: var(--c-value); stroke: var(--bg); stroke-width: 0.5; transition: fill 0.35s, opacity 0.35s; }
  .slot.w { --c: var(--c-value); } .slot.g { --c: var(--c-grad); } .slot.o { --c: var(--c-second); }
  .slot.s0 { fill: var(--c-grid); stroke: var(--border); }
  .slot.s1 { fill: var(--c); }
  .slot.s2 { fill: var(--c); opacity: 0.6; stroke: var(--text); stroke-width: 1.2; animation: dt-pop 0.6s ease-out; }
  .slot.s3 { stroke: var(--c); stroke-width: 0.8; }
  .slot.s4 { fill: none; stroke: var(--c); stroke-width: 1.2; stroke-dasharray: 2 2; }
  @keyframes dt-pop { from { opacity: 1; } }
  .hbg { fill: var(--bg-elev); } .hline { stroke-width: 2; }
  .hline.w { stroke: var(--c-value); } .hline.g { stroke: var(--c-grad); } .hline.o { stroke: var(--c-second); }
  .ibg { fill: var(--bg-elev); } .iline { stroke: var(--c-neutral); stroke-width: 1; opacity: 0.5; }
  .idle { stroke: var(--border); }
  .blk { stroke: var(--bg); stroke-width: 0.6; }
  .blk.F { fill: var(--c-value); } .blk.B { fill: var(--c-grad); }
  .blk.now { stroke: var(--text); stroke-width: 1; }
  .cursor { stroke: var(--text); stroke-width: 1.2; }
  .dt-legend { list-style: none; margin: 0.4rem 0 0; padding: 0; display: grid; grid-template-columns: 1fr 1fr; gap: 0.15rem 0.5rem; font-size: 0.74rem; color: var(--text-muted); }
  .sw { display: inline-block; width: 14px; height: 9px; margin-right: 0.4rem; vertical-align: middle; border: 1px solid var(--border); }
  .sw.w { background: var(--c-value); } .sw.g { background: var(--c-grad); } .sw.o { background: var(--c-second); }
  .sw.st { --c: var(--text-muted); }
  .sw.s1 { background: var(--c-neutral); }
  .sw.s2 { background: var(--c-neutral); opacity: 0.6; border: 1.5px solid var(--text); }
  .sw.s3 { background: repeating-linear-gradient(45deg, var(--c-neutral) 0 2px, var(--bg-elev) 2px 4px); }
  .sw.s4 { background: none; border: 1.5px dashed var(--c-neutral); }
  .sw.s0 { background: var(--c-grid); }
  .sw.f { background: var(--c-value); } .sw.b { background: var(--c-grad); }
  .sw.idle { background: repeating-linear-gradient(45deg, var(--c-neutral) 0 1px, var(--bg-elev) 1px 4px); }
  .dt-note { margin: 0.6rem 0 0; font-size: 0.88rem; }
  .dt-doing { list-style: none; margin: 0.4rem 0 0; padding: 0; display: grid; grid-template-columns: 1fr; gap: 0.1rem; font-size: 0.78rem; }
  .dt-card { margin-top: 0.7rem; padding: 0.45rem 0.6rem; border: 1px solid var(--border); border-radius: var(--radius-sm); background: var(--bg-elev); }
  .dt-card > div { display: flex; justify-content: space-between; gap: 0.6rem; font-size: 0.84rem; padding: 0.1rem 0; }
  .dt-card b { font-variant-numeric: tabular-nums; white-space: nowrap; }
  .dt-card-title { margin: 0 0 0.2rem; font-size: 0.84rem; font-weight: 600; }
  .dt-sum { border-top: 1px solid var(--border); margin-top: 0.15rem; }
  .dt-small { margin: 0.25rem 0 0; font-size: 0.76rem; color: var(--text-muted); }
  .dt-fit { margin: 0.35rem 0 0; font-size: 0.82rem; font-weight: 600; }
  .dt-fit.good { color: var(--c-good); } .dt-fit.bad { color: var(--c-bad); }
  .dt-hint { margin: 0.6rem 0 0; font-size: 0.76rem; color: var(--text-muted); }
  :global(html[data-lite='true']) .dt * { transition: none !important; animation: none !important; }
  @media (prefers-reduced-motion: reduce) { .dt * { transition: none !important; animation: none !important; } }
</style>
