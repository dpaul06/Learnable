<script lang="ts">
  // P9.10 signature widget: a cloned policy drifting off the expert's path, and DAgger pulling it back.
  // The expert, the table-learner, behaviour cloning, DAgger and the evaluation are in imitationFns.ts (checked against NumPy,
  // tests/data/P9.10-reference.py). This file only draws the board, the paths and the numbers. Nothing animates, so Lite Mode needs no change.
  import { onMount } from 'svelte';
  import { ROWS, COLS, N_STATES, ACTION_ARROWS, START, GOAL, PIT, WALL, SLIP, rowOf, colOf, isTerminal, isWall, mulberry32 } from './gridworld';
  import {
    ImitationRun, rollout, learnerAction, hasData, total, evaluate, compareInSteps, emptyCounts, A, DAGGER_EPISODES,
    type Roll, type EvalStats, type CompareRow,
  } from './imitationFns';

  const CELL = 80;
  const GAP = 3;
  const SIDE = COLS * (CELL + GAP) - GAP;
  const ROLLS = 5;
  const SEEDS = 20;
  const ITERS = 5;
  const START_SEED = 5; // a typical run: after behaviour cloning on one clean episode its numbers are close to the 100-seed averages

  let slipOn = $state(true);
  let demoSlipOn = $state(false); // demonstrations recorded without slip (a clean route) unless switched on
  let n0 = $state(1);
  let seed = $state(START_SEED);
  let run = new ImitationRun(START_SEED, SLIP, 1, 0);
  let ver = $state(0);
  const view = $derived.by(() => {
    void ver;
    return { iteration: run.iteration, labelled: run.labelled, seen: run.seenStates, counts: Array.from(run.counts), episodes: run.episodes, demos: run.demos };
  });
  const intro = (r: ImitationRun, k: number) => `${k} expert ${k === 1 ? 'episode' : 'episodes'} recorded${demoSlipOn ? ' with slip' : ' without slip'}: ${r.labelled} labelled steps in ${r.seenStates} of 13 states. Press Roll out to see where the clone goes.`;
  let shown = $state<{ kind: 'demos' | 'clone' | 'dagger'; rolls: Roll[] }>({ kind: 'demos', rolls: run.demos });
  let clicks = 0;
  let table = $state<null | CompareRow[]>(null);
  let averaging = $state(0); // seeds done while an average is running (0 = idle)
  let job = 0; // bumped to cancel a running average when the settings change
  let tableFor = $state('');
  let message = $state(intro(run, 1));

  const slip = () => (slipOn ? SLIP : 0);
  const demoSlip = () => (demoSlipOn ? SLIP : 0);
  function rebuild() {
    run = new ImitationRun(seed, slip(), n0, demoSlip());
    clicks = 0;
    job++;
    averaging = 0;
    table = null;
    shown = { kind: 'demos', rolls: run.demos };
    message = intro(run, n0);
    ver++;
  }
  function setSlip(v: boolean) { slipOn = v; rebuild(); }
  function setDemoSlip(v: boolean) { demoSlipOn = v; rebuild(); }
  function setN0(v: number) { n0 = v; rebuild(); }
  function newSeed() { seed++; rebuild(); }

  function rollOut() {
    clicks++;
    const rng = mulberry32(seed * 65537 + 131 * clicks + run.iteration);
    const rolls = Array.from({ length: ROLLS }, () => rollout((s, u) => learnerAction(run.counts, s, u), slip(), rng, run.counts));
    shown = { kind: 'clone', rolls };
    const nu = rolls.reduce((a, r) => a + r.unseen.filter(Boolean).length, 0);
    const steps = rolls.reduce((a, r) => a + r.actions.length, 0);
    const goals = rolls.filter((r) => r.end === 'goal').length;
    message = `The clone ran ${ROLLS} episodes: ${goals} reached the goal, ${rolls.filter((r) => r.end === 'pit').length} fell in the pit, ${steps} steps in all, ${nu} of them in states with no data (red rings).`;
    ver++;
  }
  function daggerStep() {
    if (run.iteration >= 10) return;
    const before = run.labelled;
    const rolls = run.dagger(DAGGER_EPISODES);
    shown = { kind: 'dagger', rolls };
    const nu = rolls.reduce((a, r) => a + r.unseen.filter(Boolean).length, 0);
    message = `DAgger iteration ${run.iteration}: the clone ran ${DAGGER_EPISODES} episodes (${nu} steps in states with no data, red rings), the expert labelled all ${run.labelled - before} visited steps, and the table was refitted. It now has data in ${run.seenStates} of 13 states.`;
    ver++;
  }
  function reset() { rebuild(); }
  // One seed per task (identical numbers to compare()), so the page stays responsive on a slow phone.
  async function runCompare() {
    if (averaging) return;
    const mine = ++job;
    const label = `${n0} expert ${n0 === 1 ? 'episode' : 'episodes'} recorded ${demoSlipOn ? 'with' : 'without'} slip, test slip ${slipOn ? 'on' : 'off'}`;
    table = null;
    averaging = 0.5;
    const res = await compareInSteps(n0, slip(), SEEDS, ITERS, demoSlip(), () => new Promise((r) => setTimeout(r, 0)), (d) => { if (mine === job) averaging = d; }, () => mine !== job);
    if (res === null || mine !== job) return;
    averaging = 0;
    table = res;
    tableFor = label;
  }

  const stats = $derived.by((): EvalStats => { void ver; return run.stats(); });
  const ideal = $derived.by((): EvalStats => {
    void ver;
    const c = emptyCounts();
    for (let s = 0; s < N_STATES; s++) if (!isTerminal(s) && !isWall(s)) c[s * A + run.expert[s]] = 1;
    return evaluate(c, seed, slip());
  });
  const kind = (s: number) => (s === GOAL ? 'goal' : s === PIT ? 'pit' : s === WALL ? 'wall' : 'free');
  const cx = (s: number) => colOf(s) * (CELL + GAP) + CELL / 2;
  const cy = (s: number) => rowOf(s) * (CELL + GAP) + CELL / 2;
  const pct = (p: number) => `${(Math.round(p * 1000 + 1e-7) / 10).toFixed(1)}%`;
  const num = (v: number, d = 3) => (Math.round(v * 10 ** d + 1e-7 * Math.sign(v)) / 10 ** d).toFixed(d).replace("-", "−");
  const offset = (i: number, n: number) => (i - (n - 1) / 2) * 5;
  function points(r: Roll, i: number, n: number, dx0 = 0): string {
    const d = offset(i, n) + dx0;
    return r.states.map((s) => `${cx(s) + d},${cy(s) - d}`).join(' ');
  }
  const cells = Array.from({ length: N_STATES }, (_, i) => i);
  const rowsK = (t: NonNullable<typeof table>) => t.map((r, k) => ({ k, ...r }));

  let lite = $state(false);
  onMount(() => {
    const read = () => { lite = document.documentElement.dataset.lite === 'true'; };
    read();
    window.addEventListener('lml-lite-change', read);
    return () => window.removeEventListener('lml-lite-change', read);
  });
</script>

<div class="widget imd" data-testid="imd-root" data-iteration={view.iteration} data-labelled={view.labelled} data-seen={view.seen} data-n0={n0} data-seed={seed}
  data-slip={slipOn} data-demoslip={demoSlipOn} data-goal={stats.goal} data-pit={stats.pit} data-ret={stats.ret.toFixed(6)} data-unseen={stats.unseen.toFixed(6)} data-shown={shown.kind} data-lite={lite}>
  <div class="widget-row" role="group" aria-label="World and demonstrations">
    <button type="button" class="btn btn-small" class:active={slipOn} aria-pressed={slipOn} data-testid="imd-slip" onclick={() => setSlip(!slipOn)}>Test slip: {slipOn ? 'on (20%)' : 'off'}</button>
    <button type="button" class="btn btn-small" class:active={demoSlipOn} aria-pressed={demoSlipOn} data-testid="imd-demoslip" onclick={() => setDemoSlip(!demoSlipOn)}>Demonstrations recorded with slip: {demoSlipOn ? 'on' : 'off'}</button>
    <span class="lab">Expert episodes</span>
    {#each [1, 3, 10] as v (v)}
      <button type="button" class="btn btn-small" class:active={n0 === v} aria-pressed={n0 === v} data-testid={`imd-n0-${v}`} onclick={() => setN0(v)}>{v}</button>
    {/each}
    <button type="button" class="btn btn-small" data-testid="imd-newseed" onclick={newSeed}>Another run (seed {seed + 1})</button>
  </div>

  <svg class="board" viewBox={`0 0 ${SIDE} ${SIDE}`} role="img" data-testid="imd-board"
    aria-label={`Gridworld with ${view.seen} of 13 free cells covered by expert labels. ${message}`}>
    <defs>
      <pattern id="imd-hatch" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <rect width="8" height="8" fill="var(--bg-sunken)" /><line x1="0" y1="0" x2="0" y2="8" stroke="var(--c-neutral)" stroke-width="2" />
      </pattern>
    </defs>
    {#each cells as s (s)}
      {@const k = kind(s)}
      {@const has = k === 'free' && hasData(view.counts, s)}
      <g data-testid={`imd-cell-${s}`} data-data={k === 'free' ? (has ? 1 : 0) : null} data-count={k === 'free' ? total(view.counts, s) : null}>
        <rect x={colOf(s) * (CELL + GAP)} y={rowOf(s) * (CELL + GAP)} width={CELL} height={CELL} rx="8"
          class="c c-{k}" class:has class:none={k === 'free' && !has} />
        {#if k === 'goal'}<text x={cx(s)} y={cy(s) + 8} class="big good" text-anchor="middle">&#9733; +1</text>{/if}
        {#if k === 'pit'}<text x={cx(s)} y={cy(s) + 8} class="big bad" text-anchor="middle">&#10005; &minus;1</text>{/if}
        {#if k === 'wall'}<text x={cx(s)} y={cy(s) + 5} class="small" text-anchor="middle">wall</text>{/if}
        {#if k === 'free'}
          {#if has}
            <text x={colOf(s) * (CELL + GAP) + CELL - 6} y={rowOf(s) * (CELL + GAP) + 15} class="small" text-anchor="end">{total(view.counts, s)}</text>
            <text x={cx(s)} y={cy(s) + 26} class="arrow" text-anchor="middle">{ACTION_ARROWS[learnerAction(view.counts, s, 0)]}</text>
          {:else}
            <text x={colOf(s) * (CELL + GAP) + 6} y={rowOf(s) * (CELL + GAP) + CELL - 7} class="small box" text-anchor="start">no data</text>
          {/if}
        {/if}
        {#if s === START}<text x={colOf(s) * (CELL + GAP) + 6} y={rowOf(s) * (CELL + GAP) + 15} class="small">start</text>{/if}
      </g>
    {/each}
    {#if shown.kind !== 'demos'}
      {#each view.demos as r, i (i)}
        <polyline points={points(r, i, view.demos.length, 0)} class="path demo" />
      {/each}
    {/if}
    {#each shown.rolls as r, i (i)}
      <polyline points={points(r, i, shown.rolls.length)} class="path {shown.kind === 'demos' ? 'demo thick' : 'clone'}" data-testid="imd-path" data-end={r.end} data-len={r.actions.length} />
      {#if shown.kind !== 'demos'}
        {#each r.states.slice(0, -1) as s, t (t)}
          {#if r.unseen[t]}<circle cx={cx(s) + offset(i, shown.rolls.length)} cy={cy(s) - offset(i, shown.rolls.length)} r="6" class="ring" data-testid="imd-ring" />{/if}
        {/each}
        <circle cx={cx(r.states[r.states.length - 1]) + offset(i, shown.rolls.length)} cy={cy(r.states[r.states.length - 1]) - offset(i, shown.rolls.length)} r="4" class="endp {r.end}" />
      {/if}
    {/each}
  </svg>
  <ul class="legend" aria-label="Legend">
    <li><i class="line demo"></i> expert path</li>
    <li><i class="line clone"></i> the clone's path</li>
    <li><i class="ringsw"></i> the clone had no data here</li>
    <li><i class="sw hatch"></i> state with no data; a number is the count of labels</li>
  </ul>

  <div class="widget-row" role="group" aria-label="Run the clone">
    <button type="button" class="btn btn-small btn-primary" data-testid="imd-roll" onclick={rollOut}>Roll out the clone ({ROLLS} episodes)</button>
    <button type="button" class="btn btn-small btn-primary" data-testid="imd-dagger" disabled={view.iteration >= 10} onclick={daggerStep}>DAgger iteration {view.iteration + 1}</button>
    <button type="button" class="btn btn-small" data-testid="imd-reset" onclick={reset}>Reset</button>
  </div>
  <p class="status" data-testid="imd-status" aria-live="polite">{message}</p>

  <table class="stats" data-testid="imd-stats">
    <caption>The clone after {view.iteration === 0 ? 'behaviour cloning only' : `${view.iteration} DAgger ${view.iteration === 1 ? 'iteration' : 'iterations'}`}: {view.labelled} labelled steps from {view.episodes} {view.episodes === 1 ? 'episode' : 'episodes'}, {stats.n} test episodes</caption>
    <thead><tr><th scope="col"><span class="vh">Measure</span></th><th scope="col">Clone</th><th scope="col">Expert action in every state</th></tr></thead>
    <tbody>
      <tr><th scope="row">Reaches the goal</th><td data-testid="imd-goal">{pct(stats.goal)}</td><td>{pct(ideal.goal)}</td></tr>
      <tr><th scope="row">Falls in the pit</th><td data-testid="imd-pit">{pct(stats.pit)}</td><td>{pct(ideal.pit)}</td></tr>
      <tr><th scope="row">Average discounted return</th><td data-testid="imd-ret">{num(stats.ret)}</td><td>{num(ideal.ret)}</td></tr>
      <tr><th scope="row">Steps in states with no data</th><td data-testid="imd-unseen">{pct(stats.unseen)}</td><td>0.0%</td></tr>
    </tbody>
  </table>

  <div class="widget-row" role="group" aria-label="Average over seeds">
    <button type="button" class="btn btn-small" data-testid="imd-compare" onclick={runCompare} aria-disabled={averaging > 0} class:busy={averaging > 0}>Average over {SEEDS} seeds: behaviour cloning, then {ITERS} DAgger iterations</button>
  </div>
  {#if averaging > 0}<p class="widget-hint" data-testid="imd-progress" aria-live="polite">Averaging: seed {Math.max(1, Math.ceil(averaging))} of {SEEDS}…</p>{/if}
  {#if table}
    <table class="stats" data-testid="imd-table">
      <caption>Mean over seeds 1 to {SEEDS} ({tableFor}). &plusmn; is the standard error of the mean.</caption>
      <thead><tr><th scope="col">After</th><th scope="col">Goal</th><th scope="col">Pit</th><th scope="col">Return</th></tr></thead>
      <tbody>
        {#each rowsK(table) as r (r.k)}
          <tr data-testid="imd-trow"><th scope="row">{r.k === 0 ? 'cloning' : `DAgger ${r.k}`}</th><td>{pct(r.goal.mean)}</td><td>{pct(r.pit.mean)}</td><td>{num(r.ret.mean)} &plusmn; {num(r.ret.se)}</td></tr>
        {/each}
      </tbody>
    </table>
  {/if}
  <p class="widget-hint">Runs are seeded: the same settings give the same numbers. Each column is 200 test episodes, so a point or two is noise. {#if lite}Lite Mode: nothing here animates.{/if}</p>
</div>

<style>
  .busy { opacity: 0.6; cursor: progress; }
  .widget-row .active { border-color: var(--accent); background: var(--accent-soft); }
  .btn-primary.active { color: var(--bg); }
  .lab { font-size: 0.88rem; font-weight: 600; align-self: center; }
  .board { display: block; width: 100%; max-width: 27rem; height: auto; margin: 0.4rem auto 0.2rem; }
  .c { stroke: var(--border); stroke-width: 2; fill: var(--bg-elev); }
  .c-goal { fill: color-mix(in srgb, var(--c-good) 22%, var(--bg-elev)); stroke: var(--c-good); }
  .c-pit { fill: color-mix(in srgb, var(--c-bad) 20%, var(--bg-elev)); stroke: var(--c-bad); }
  .c-wall { fill: var(--bg-sunken); stroke: var(--c-neutral); }
  .c.has { fill: color-mix(in srgb, var(--c-value) 22%, var(--bg-elev)); stroke: var(--c-value); }
  .c.none { fill: url(#imd-hatch); stroke: var(--c-neutral); stroke-dasharray: 5 4; }
  text { fill: var(--text); font-family: inherit; }
  .big { font-size: 18px; font-weight: 700; }
  .big.good { fill: var(--c-good); }
  .big.bad { fill: var(--c-bad); }
  .small { font-size: 12px; font-weight: 600; }
  .small.box { paint-order: stroke; stroke: var(--bg-elev); stroke-width: 4px; }
  .arrow { font-size: 22px; font-weight: 700; fill: var(--c-value); }
  .path { fill: none; stroke-linejoin: round; stroke-linecap: round; }
  .path.demo { stroke: var(--c-value); stroke-width: 2; opacity: 0.85; stroke-dasharray: 6 3; }
  .path.demo.thick { stroke-width: 3; stroke-dasharray: none; opacity: 0.8; }
  .path.clone { stroke: var(--c-second); stroke-width: 3; opacity: 0.9; }
  .ring { fill: none; stroke: var(--c-bad); stroke-width: 2.5; }
  .endp { stroke: var(--bg-elev); stroke-width: 1.5; fill: var(--c-second); }
  .endp.goal { fill: var(--c-good); }
  .endp.pit { fill: var(--c-bad); }
  .legend { list-style: none; margin: 0.3rem 0 0.4rem; padding: 0; display: flex; flex-wrap: wrap; gap: 0.1rem 0.9rem; font-size: 0.8rem; }
  .line { display: inline-block; width: 1.4rem; height: 0; border-top: 3px solid var(--c-second); vertical-align: middle; }
  .line.demo { border-top: 3px dashed var(--c-value); }
  .ringsw { display: inline-block; width: 0.8rem; height: 0.8rem; border-radius: 50%; border: 2.5px solid var(--c-bad); vertical-align: middle; }
  .sw.hatch { display: inline-block; width: 1rem; height: 1rem; border-radius: 3px; border: 2px dashed var(--c-neutral); vertical-align: middle;
    background: repeating-linear-gradient(45deg, var(--c-neutral) 0 2px, var(--bg-sunken) 2px 5px); }
  .status { margin: 0.4rem 0.1rem; font-size: 0.92rem; font-weight: 600; }
  .stats { width: 100%; border-collapse: collapse; font-size: 0.85rem; margin: 0.4rem 0; font-variant-numeric: tabular-nums; }
  .stats caption { text-align: left; font-size: 0.8rem; color: var(--text-muted); padding-bottom: 0.2rem; }
  .stats th, .stats td { padding: 0.15rem 0.4rem; border-bottom: 1px solid var(--c-grid); text-align: right; }
  .stats th:first-child { text-align: left; font-weight: 400; }
  .stats thead th { font-weight: 700; }
  .vh { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); }
</style>
