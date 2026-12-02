<script lang="ts">
  // P4.22: gallery of eight real training runs (lossCurves.json, made by tests/data/P4.22-reference.py).
  // Explore mode: tap a chart to read what it says. Quiz mode: pick the diagnosis of a shuffled curve.
  import { tick } from 'svelte';
  import { mulberry32 } from '../probability/dice';
  import { withBase } from '../../lib/base';
  import { CURVES, INFO, BY_KEY, CHANCE, EVERY, STEPS, YMAX, type CurveKey } from './lossCurveInfo';

  const W = 240, H = 150, L = 30, R = 8, T = 8, B = 30;
  const sx = (s: number) => L + ((W - L - R) * s) / STEPS;
  const sy = (v: number) => T + (H - T - B) * (1 - Math.min(v, YMAX) / YMAX);
  const path = (v: number[]) => v.map((y, i) => `${i ? 'L' : 'M'}${sx(i * EVERY).toFixed(1)} ${sy(y).toFixed(1)}`).join('');
  const clipped = (k: CurveKey) => Math.max(...CURVES[k].train, ...CURVES[k].val) > YMAX;
  const last = (v: number[]) => v[v.length - 1];
  const TICKS = [0, 0.5, 1, 1.5];
  const XT = [0, 200, 400];

  let mode = $state<'explore' | 'quiz'>('explore');
  let open = $state<Record<string, boolean>>({});
  const openKeys = $derived(INFO.filter((i) => open[i.key]).map((i) => i.key));
  const allOpen = $derived(openKeys.length === INFO.length);

  // quiz
  let seed = $state(1);
  let qi = $state(0);
  let picked = $state<CurveKey | null>(null);
  let score = $state(0);
  let answered = $state(0);
  let nextBtn = $state<HTMLButtonElement | null>(null);
  let qHead = $state<HTMLElement | null>(null);
  let finalEl = $state<HTMLElement | null>(null);
  let live = $state('');

  function shuffle<T>(a: T[], rnd: () => number): T[] {
    const b = a.slice();
    for (let i = b.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [b[i], b[j]] = [b[j], b[i]];
    }
    return b;
  }
  const order = $derived(shuffle(INFO.map((i) => i.key), mulberry32(seed)));
  const cur = $derived(order[qi % order.length]);
  const options = $derived.by(() => {
    const rnd = mulberry32(seed * 100 + qi + 7);
    const others = shuffle(INFO.map((i) => i.key).filter((k) => k !== cur), rnd).slice(0, 3);
    return shuffle<CurveKey>([cur, ...others], rnd);
  });
  const done = $derived(qi >= order.length);

  function pick(k: CurveKey) {
    if (picked) return;
    picked = k;
    answered += 1;
    if (k === cur) score += 1;
    live = `${k === cur ? 'Correct' : 'Not correct'}. The diagnosis is ${BY_KEY[cur].title}. Score ${score} of ${answered}.`;
    queueMicrotask(() => nextBtn?.focus());
  }
  async function next() {
    picked = null;
    qi += 1;
    live = qi >= order.length ? `All curves done. You answered ${score} of ${order.length} correctly.` : `Curve ${qi + 1} of ${order.length}.`;
    await tick();
    (qi >= order.length ? finalEl : qHead)?.focus();
  }
  function reshuffle() {
    seed += 1;
    qi = 0;
    picked = null;
    score = 0;
    answered = 0;
    live = 'Shuffled. Curve 1 of 8.';
    tick().then(() => qHead?.focus());
  }
</script>

{#snippet chart(k: CurveKey, big: boolean)}
  <svg viewBox={`0 0 ${W} ${H}`} class="chart" class:big role="img" aria-label={`Loss curve: training loss solid line ends at ${last(CURVES[k].train)}, validation loss dashed line ends at ${last(CURVES[k].val)}, over ${STEPS} training steps.`}>
    {#each TICKS as t}
      <line x1={L} x2={W - R} y1={sy(t)} y2={sy(t)} class="grid" />
      <text x={L - 4} y={sy(t) + 3} class="tick" text-anchor="end">{t}</text>
    {/each}
    <line x1={L} x2={W - R} y1={sy(CHANCE)} y2={sy(CHANCE)} class="chance" />
    {#each XT as t}
      <text x={sx(t)} y={H - B + 12} class="tick" text-anchor={t === 0 ? 'start' : t === STEPS ? 'end' : 'middle'}>{t}</text>
    {/each}
    <text x={(L + W - R) / 2} y={H - 3} class="tick" text-anchor="middle">training step</text>
    <path d={path(CURVES[k].val)} class="val" />
    <path d={path(CURVES[k].train)} class="train" />
    <circle cx={sx(STEPS)} cy={sy(last(CURVES[k].train))} r="3.5" class="dot-train" />
    <rect x={sx(STEPS) - 3.5} y={sy(last(CURVES[k].val)) - 3.5} width="7" height="7" class="dot-val" />
  </svg>
{/snippet}

<div class="widget lg" data-testid="lg-root" data-mode={mode} data-open={openKeys.join(',')} data-quiz-key={mode === 'quiz' ? cur : ''} data-score={score} data-answered={answered}>
  <p class="sr-only" aria-live="polite" data-testid="lg-live">{live}</p>
  <div class="row" role="group" aria-label="Mode">
    <button type="button" class="btn btn-small tog" aria-pressed={mode === 'explore'} data-testid="lg-mode-explore" onclick={() => (mode = 'explore')}>Explore</button>
    <button type="button" class="btn btn-small tog" aria-pressed={mode === 'quiz'} data-testid="lg-mode-quiz" onclick={() => (mode = 'quiz')}>Quiz me</button>
    {#if mode === 'explore'}
      <button type="button" class="btn btn-small tog" aria-pressed={allOpen} data-testid="lg-all" onclick={() => { const v = !allOpen; open = Object.fromEntries(INFO.map((i) => [i.key, v])); }}>Show every diagnosis</button>
    {/if}
  </div>
  <p class="legend">
    <span class="k"><svg width="30" height="10" aria-hidden="true"><line x1="0" y1="5" x2="30" y2="5" class="train" /></svg> training loss</span>
    <span class="k"><svg width="30" height="10" aria-hidden="true"><line x1="0" y1="5" x2="30" y2="5" class="val" /></svg> validation loss</span>
    <span class="k"><svg width="30" height="10" aria-hidden="true"><line x1="0" y1="5" x2="30" y2="5" class="chance" /></svg> {CHANCE.toFixed(2)} = ln 2, a model that says 50/50</span>
  </p>

  {#if mode === 'explore'}
    <p class="hint">Look at each curve first, then tap it: <b>What does this curve say?</b></p>
    <div class="grid-cards">
      {#each INFO as info, n (info.key)}
        <div class="card" class:on={open[info.key]}>
          <button type="button" class="chartbtn" aria-pressed={!!open[info.key]} aria-controls={open[info.key] ? `lg-d-${info.key}` : undefined} data-testid={`lg-card-${info.key}`} onclick={() => (open[info.key] = !open[info.key])}>
            <span class="head"><b>Curve {String.fromCharCode(65 + n)}</b>{#if open[info.key]}: {info.title}{:else}<span class="q"> What does this curve say?</span>{/if}</span>
            {@render chart(info.key, false)}
            {#if clipped(info.key)}<span class="note">Loss above {YMAX} is cut off at the top.</span>{/if}
          </button>
          {#if open[info.key]}
            <div class="detail" id={`lg-d-${info.key}`} data-testid={`lg-detail-${info.key}`}>
              <p>{info.says}</p>
              <p><b>The fix.</b> {info.fix}</p>
              <p class="links">Read more: {#each info.lessons as l, i}{#if i}{', '}{/if}<a href={withBase(l.href)}>{l.id} {l.name}</a>{/each}</p>
            </div>
          {/if}
        </div>
      {/each}
    </div>
  {:else}
    <div class="quiz" data-testid="lg-quiz">
      {#if done}
        <p class="read" tabindex="-1" bind:this={finalEl} data-testid="lg-final">You answered {score} of {order.length} correctly.</p>
        <button type="button" class="btn btn-small" data-testid="lg-reshuffle" onclick={reshuffle}>Shuffle and start again</button>
      {:else}
        <p class="hint" tabindex="-1" bind:this={qHead} data-testid="lg-qhead">Curve {qi + 1} of {order.length}. What is the diagnosis?</p>
        {@render chart(cur, true)}
        {#if clipped(cur)}<p class="note">Loss above {YMAX} is cut off at the top.</p>{/if}
        <div class="opts" role="group" aria-label="Diagnosis options">
          {#each options as k}
            <button type="button" class="btn opt" class:right={picked && k === cur} class:wrong={picked === k && k !== cur} aria-pressed={picked === k} disabled={!!picked && picked !== k && k !== cur} data-testid={`lg-opt-${k}`} onclick={() => pick(k)}>{BY_KEY[k].title}{#if picked && k === cur}{' (correct)'}{/if}{#if picked === k && k !== cur}{' (not this one)'}{/if}</button>
          {/each}
        </div>
        {#if picked}
          <div class="detail" data-testid="lg-feedback">
            <p><b>{BY_KEY[cur].title}.</b> {BY_KEY[cur].says}</p>
            <p><b>The fix.</b> {BY_KEY[cur].fix}</p>
            <p class="links">Read more: {#each BY_KEY[cur].lessons as l, i}{#if i}{', '}{/if}<a href={withBase(l.href)}>{l.id} {l.name}</a>{/each}</p>
          </div>
          <button type="button" class="btn btn-small" bind:this={nextBtn} data-testid="lg-next" onclick={next}>{qi + 1 >= order.length ? 'See the score' : 'Next curve'}</button>
        {/if}
      {/if}
      <p class="read" data-testid="lg-score">Score: {score} of {answered} answered.</p>
      {#if !done}<button type="button" class="btn btn-small" data-testid="lg-reshuffle" onclick={reshuffle}>Reshuffle</button>{/if}
    </div>
  {/if}
</div>

<style>
  .lg { font-size: 0.9rem; }
  .row { display: flex; flex-wrap: wrap; gap: 0.4rem; margin: 0 0 0.4rem; }
  .tog[aria-pressed='true'] { background: var(--accent-soft); border-color: var(--accent); font-weight: 700; }
  .legend { display: flex; flex-wrap: wrap; gap: 0.2rem 1rem; margin: 0.3rem 0 0.5rem; font-size: 0.8rem; color: var(--text-muted); }
  .k { display: inline-flex; align-items: center; gap: 0.4rem; }
  .hint { margin: 0.2rem 0 0.5rem; }
  .grid-cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 250px), 1fr)); gap: 0.7rem; align-items: start; }
  .card { border: 1px solid var(--border); border-radius: var(--radius); background: var(--bg-elev); }
  .card.on { border-color: var(--accent); }
  .chartbtn { display: block; width: 100%; text-align: left; background: none; border: 0; padding: 0.5rem; cursor: pointer; font: inherit; color: inherit; }
  .chartbtn:focus-visible { outline: 3px solid var(--accent); outline-offset: -3px; border-radius: var(--radius); }
  .head { display: block; margin-bottom: 0.2rem; }
  .q { display: block; color: var(--text-muted); font-size: 0.85rem; }
  .note { display: block; font-size: 0.75rem; color: var(--text-muted); margin: 0.2rem 0 0; }
  .detail { padding: 0 0.6rem 0.6rem; font-size: 0.85rem; }
  .detail p { margin: 0.4rem 0 0; }
  .quiz .detail { padding: 0; margin: 0.6rem 0; }
  .chart { display: block; width: 100%; height: auto; }
  .chart.big { max-width: 420px; }
  .grid { stroke: var(--border); stroke-width: 1; }
  .tick { fill: var(--text-muted); font-size: 9px; }
  path { fill: none; stroke-linejoin: round; }
  path.train, line.train { stroke: var(--c-value); stroke-width: 2.2; fill: none; }
  path.val, line.val { stroke: var(--c-second); stroke-dasharray: 6 3; stroke-width: 2.2; fill: none; }
  line.chance { stroke: var(--c-neutral); stroke-dasharray: 1.5 3; stroke-width: 1.5; }
  .dot-train { fill: var(--c-value); }
  .dot-val { fill: var(--c-second); }
  .opts { display: flex; flex-direction: column; gap: 0.4rem; margin: 0.6rem 0; }
  .opt { text-align: left; }
  .opt.right { border-color: var(--c-good); background: var(--accent-soft); font-weight: 700; }
  .opt.wrong { border-color: var(--c-bad); }
  .read { margin: 0.5rem 0; }
  .quiz [tabindex='-1']:focus { outline: none; }
  .sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
</style>
