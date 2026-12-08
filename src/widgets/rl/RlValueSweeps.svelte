<script lang="ts">
  // P9.3 signature widget: values spreading across the shared gridworld, one sweep at a time.
  // Three computations (all in valueDp.ts, on top of gridworld.ts): iterative policy evaluation of the random policy, of P9.1's arrow
  // policy, and value iteration. Switches: slip, step reward, discount gamma. Two arrays per sweep, no 100-step limit (infinite horizon).
  // A cell shows its value as a number (colour only adds to it: blue positive, red negative) and, where it applies, its arrow(s).
  import { onMount } from 'svelte';
  import Slider from '../kit/Slider.svelte';
  import { N_STATES, ROWS, COLS, START, GOAL, PIT, WALL, SLIP, STEP_COST, ACTION_ARROWS, ACTION_NAMES, label, rowOf, colOf } from './gridworld';
  import { buildModel, policyTable, sweepEval, sweepOpt, maxChange, greedyActions, isActive, THETA, type PolicyKind } from './valueDp';

  let kind = $state<PolicyKind>('arrows');
  let slipOn = $state(false);
  let costOn = $state(false);
  let gamma = $state(0.9);
  let v = $state<number[]>(new Array(N_STATES).fill(0));
  let sweeps = $state(0);
  let delta = $state<number | null>(null);
  let playing = $state(false);
  let lite = $state(false);
  let reduced = $state(false);
  const calm = $derived(lite || reduced);
  let timer = 0;

  const model = $derived(buildModel({ slip: slipOn ? SLIP : 0, stepReward: costOn ? STEP_COST : 0 }));
  const pi = $derived(kind === 'optimal' ? null : policyTable(kind));
  const converged = $derived(delta !== null && delta < THETA);

  function sweepOnce() {
    const nv = pi ? sweepEval(model, v, pi, gamma) : sweepOpt(model, v, gamma);
    delta = maxChange(nv, v);
    v = nv;
    sweeps += 1;
  }
  function stop() { if (timer) { clearInterval(timer); timer = 0; } playing = false; }
  function reset() { stop(); v = new Array(N_STATES).fill(0); sweeps = 0; delta = null; }
  function toEnd() {
    stop();
    if (converged) reset();
    for (let i = 0; i < 3000; i++) { sweepOnce(); if (converged) break; }
  }
  function stepClick() { stop(); sweepOnce(); }
  function togglePlay() {
    if (playing) { stop(); return; }
    if (calm) return;
    if (converged) reset();
    playing = true;
    timer = setInterval(() => { sweepOnce(); if (converged) stop(); }, 450) as unknown as number;
  }
  function setKind(k: PolicyKind) { if (k !== kind) { kind = k; reset(); } }

  onMount(() => {
    const read = () => { lite = document.documentElement.dataset.lite === 'true'; if (lite) stop(); };
    const mq = matchMedia('(prefers-reduced-motion: reduce)');
    const readMq = () => { reduced = mq.matches; if (reduced) stop(); };
    read(); readMq();
    window.addEventListener('lml-lite-change', read);
    mq.addEventListener('change', readMq);
    return () => { stop(); window.removeEventListener('lml-lite-change', read); mq.removeEventListener('change', readMq); };
  });

  const num = (x: number, d = 3) => {
    const r = Math.round(x * 10 ** d) / 10 ** d;
    return (Object.is(r, -0) || r === 0 ? 0 : r).toFixed(d).replace('-', '−');
  };
  const tag = (s: number) => (s === GOAL ? 'GOAL' : s === PIT ? 'PIT' : s === WALL ? 'WALL' : s === START ? 'START' : '');
  const cells = Array.from({ length: N_STATES }, (_, i) => i);
  const tint = (x: number) => Math.round(8 + 42 * Math.min(1, Math.abs(x)));

  // arrows shown in each cell
  const arrowsOf = $derived.by(() => {
    const out: number[][] = [];
    for (let s = 0; s < N_STATES; s++) {
      if (!isActive(s) || kind === 'random') out.push([]);
      else if (kind === 'arrows') out.push([pi![s].indexOf(1)]);
      else {
        const g = greedyActions(model, v, s, gamma);
        out.push(g.length === 4 ? [] : g);
      }
    }
    return out;
  });
  const arrowText = (s: number) => arrowsOf[s].map((a) => ACTION_ARROWS[a]).join('');
  const arrowWords = (s: number) => (arrowsOf[s].length ? ` ${kind === 'optimal' ? 'greedy action' : 'policy action'} ${arrowsOf[s].map((a) => ACTION_NAMES[a]).join(' or ')}.` : '');
  const cellLabel = (s: number) => {
    const where = `Row ${rowOf(s)}, column ${colOf(s)}${tag(s) ? ', ' + tag(s).toLowerCase() : ''}`;
    if (s === WALL) return where;
    return `${where}, value ${isActive(s) ? num(v[s]) : '0, terminal'}.${arrowWords(s)}`;
  };
  const what = $derived(
    kind === 'random' ? 'Evaluating the random policy: each action has probability 1/4.'
    : kind === 'arrows' ? 'Evaluating the arrow policy of P9.1 (the arrow shows the action taken).'
    : 'Value iteration: arrows show the greedy action; two arrows mean a tie.',
  );
  const lastLine = $derived(
    sweeps === 0
      ? 'Sweep 0: every value starts at 0. Press Step sweep.'
      : `Sweep ${sweeps}: biggest change Δ = ${delta === 0 ? '0' : delta! < 1e-4 ? delta!.toExponential(1).replace('-', '−') : num(delta!, 4)}. v(start) = ${num(v[START])}.${converged ? ` Converged: Δ is below ${THETA}.` : ''}`,
  );
</script>

<div class="widget vs" data-testid="vs-root" data-kind={kind} data-sweeps={sweeps} data-delta={delta === null ? '' : delta} data-v={JSON.stringify(v)}
  data-start={v[START]} data-converged={converged} data-playing={playing} data-lite={calm} data-gamma={gamma} data-slip={slipOn} data-cost={costOn}>
  <div class="widget-row" role="group" aria-label="What to compute">
    <button type="button" class="btn btn-small" class:active={kind === 'random'} aria-pressed={kind === 'random'} data-testid="vs-kind-random" onclick={() => setKind('random')}>Random policy</button>
    <button type="button" class="btn btn-small" class:active={kind === 'arrows'} aria-pressed={kind === 'arrows'} data-testid="vs-kind-arrows" onclick={() => setKind('arrows')}>Arrow policy</button>
    <button type="button" class="btn btn-small" class:active={kind === 'optimal'} aria-pressed={kind === 'optimal'} data-testid="vs-kind-optimal" onclick={() => setKind('optimal')}>Value iteration</button>
  </div>
  <p class="widget-hint" data-testid="vs-what">{what}</p>

  <div class="widget-row" role="group" aria-label="World settings">
    <button type="button" class="btn btn-small" class:active={slipOn} aria-pressed={slipOn} data-testid="vs-slip" onclick={() => { slipOn = !slipOn; reset(); }}>Slip: {slipOn ? 'on (20%)' : 'off'}</button>
    <button type="button" class="btn btn-small" class:active={costOn} aria-pressed={costOn} data-testid="vs-cost" onclick={() => { costOn = !costOn; reset(); }}>Step reward: {costOn ? '−0.04' : '0'}</button>
  </div>
  <div class="gam"><Slider label="Discount γ" bind:value={gamma} min={0.5} max={0.99} step={0.01} digits={2} oninput={() => reset()} /></div>

  <div class="board" role="group" aria-label="Values on the gridworld, 4 rows by 4 columns. Row 0 is the top.">
    {#each cells as s (s)}
      {@const wall = s === WALL}
      {@const active = isActive(s)}
      <div class="cell" class:wall class:term={s === GOAL || s === PIT} class:goal={s === GOAL} class:pit={s === PIT} class:start={s === START}
        class:pos={active && v[s] > 5e-4} class:neg={active && v[s] < -5e-4} style={active ? `--tint:${tint(v[s])}%` : undefined}
        data-testid={`vs-cell-${s}`} data-v={active ? v[s] : 0} data-greedy={arrowsOf[s].join(',')} role="img" aria-label={cellLabel(s)}>
        <span class="tag" aria-hidden="true">{tag(s)}</span>
        <span class="val" aria-hidden="true">{#if active}{num(v[s])}{:else if !wall}v=0{/if}</span>
        <span class="arr" aria-hidden="true">{arrowText(s)}</span>
      </div>
    {/each}
  </div>
  <ul class="legend" aria-label="Legend">
    <li><span class="sw pos"></span> positive value</li>
    <li><span class="sw neg"></span> negative value</li>
  </ul>

  <div class="widget-row" role="group" aria-label="Sweep controls">
    <button type="button" class="btn btn-small btn-primary" data-testid="vs-step" onclick={stepClick}>Step sweep</button>
    <button type="button" class="btn btn-small" data-testid="vs-play" disabled={calm} onclick={togglePlay}>{playing ? 'Pause' : 'Play'}</button>
    <button type="button" class="btn btn-small" data-testid="vs-end" onclick={toEnd}>To convergence</button>
    <button type="button" class="btn btn-small" data-testid="vs-reset" onclick={reset}>Reset</button>
  </div>
  {#if calm}<p class="widget-hint">Lite Mode or reduced motion is on, so there is no autoplay: use Step sweep.</p>{/if}
  <p class="status" data-testid="vs-status" aria-live="polite">{lastLine}</p>
</div>

<style>
  .widget-row .active { border-color: var(--accent); background: var(--accent-soft); }
  .btn-primary.active { color: var(--bg); }
  .gam { margin-top: 0.4rem; max-width: 22rem; }
  .board { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 3px; margin: 0.6rem auto 0.2rem; max-width: 24rem; }
  .cell { position: relative; display: flex; flex-direction: column; align-items: center; justify-content: space-between; aspect-ratio: 1; min-width: 0;
    padding: 0.15rem 0.1rem 0.2rem; border: 2px solid var(--border); border-radius: 8px; background: var(--bg-elev); color: var(--text); }
  .cell.pos { background: color-mix(in srgb, var(--c-value) var(--tint), var(--bg-elev)); }
  .cell.neg { background: color-mix(in srgb, var(--c-bad) var(--tint), var(--bg-elev)); }
  .cell.start { border-color: var(--c-value); border-width: 3px; }
  .cell.goal { border-color: var(--c-good); }
  .cell.pit { border-color: var(--c-bad); }
  .cell.term { background: var(--bg-sunken); }
  .cell.wall { background: repeating-linear-gradient(45deg, var(--c-neutral) 0 3px, var(--bg-sunken) 3px 8px); border-color: var(--c-neutral); }
  .tag { font-size: 0.6rem; font-weight: 700; letter-spacing: 0.02em; line-height: 1.1; min-height: 0.7rem; white-space: nowrap; }
  .val { font-size: 0.92rem; font-weight: 700; line-height: 1; font-variant-numeric: tabular-nums; flex: 1; display: flex; align-items: center; }
  .term .val { font-size: 0.78rem; font-weight: 600; color: var(--text-muted); }
  .arr { font-size: 0.95rem; line-height: 1; min-height: 1rem; letter-spacing: 0.1em; }
  .legend { list-style: none; margin: 0.3rem 0 0.4rem; padding: 0; display: flex; flex-wrap: wrap; gap: 0.1rem 0.9rem; font-size: 0.8rem; }
  .sw { display: inline-block; width: 1rem; height: 1rem; border-radius: 3px; border: 2px solid var(--border); vertical-align: middle; }
  .sw.pos { background: color-mix(in srgb, var(--c-value) 40%, var(--bg-elev)); }
  .sw.neg { background: color-mix(in srgb, var(--c-bad) 40%, var(--bg-elev)); }
  .status { margin: 0.5rem 0.1rem 0.2rem; font-size: 0.92rem; font-weight: 600; font-variant-numeric: tabular-nums; }
</style>
