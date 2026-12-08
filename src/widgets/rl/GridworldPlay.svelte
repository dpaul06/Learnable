<script lang="ts">
  // P9.1 signature widget: the shared gridworld of Part 9 (rules and numbers live in gridworld.ts) that you can play yourself.
  // Two modes: "You play" (arrow buttons or arrow keys) and "Random policy" (Step, Play, or 100 episodes at once). Every step is logged
  // as S_t, A_t, R_{t+1}, S_{t+1}. When an episode ends the return G_0 is shown plainly and discounted. Statistics are kept per mode.
  // Optional: slip, a step cost, and a view of the dynamics p(s', r | s, a) of a selected cell. Randomness is seeded (mulberry32).
  import { onMount, tick } from 'svelte';
  import {
    ROWS, COLS, N_STATES, ACTION_NAMES, ACTION_ARROWS, START, GOAL, PIT, WALL, GAMMA, SLIP, STEP_COST, MAX_STEPS,
    stateOf, rowOf, colOf, label, isTerminal, dynamics, newEpisode, takeAction, randomPolicy, runEpisode,
    emptyStats, addToStats, plainReturn, discountedReturn, mulberry32, type Episode, type Stats,
  } from './gridworld';

  type Mode = 'you' | 'random';
  let mode = $state<Mode>('you');
  let slipOn = $state(false);
  let costOn = $state(false);
  let showDyn = $state(false);
  let sel = $state(stateOf(2, 2));
  let dynAction = $state(0);
  let ep = $state<Episode>(newEpisode());
  let stats = $state<Record<Mode, Stats>>({ you: emptyStats(), random: emptyStats() });
  let playing = $state(false);
  let lite = $state(false);
  let reduced = $state(false);
  const calm = $derived(lite || reduced);
  const cfg = $derived({ slip: slipOn ? SLIP : 0, stepReward: costOn ? STEP_COST : 0 });

  let envRng = mulberry32(1);
  let polRng = mulberry32(2);
  let timer = 0;
  let newBtn = $state<HTMLButtonElement | null>(null);
  let tableBox = $state<HTMLDivElement | null>(null);

  const cur = $derived(ep.states[ep.states.length - 1]);
  const over = $derived(ep.status !== 'running');
  const G0 = $derived(plainReturn(ep.rewards));
  const G0d = $derived(discountedReturn(ep.rewards, GAMMA));

  function num(v: number, d = 4): string {
    const r = Math.round(v * 10 ** d) / 10 ** d;
    return (Object.is(r, -0) ? 0 : r).toString().replace('-', '−');
  }
  const pct = (p: number) => `${Math.round(p * 1000) / 10}%`;

  function stop() { if (timer) { clearInterval(timer); timer = 0; } playing = false; }
  function newEp() { ep = newEpisode(); }
  function finish() { addToStats(stats[mode], ep); }

  async function act(a: number) {
    if (mode !== 'you' || over) return;
    takeAction(ep, a, cfg, envRng);
    if (ep.status !== 'running') { finish(); await tick(); newBtn?.focus(); }
  }
  function randomStep() {
    if (over) newEp();
    takeAction(ep, randomPolicy(cur, polRng), cfg, envRng);
    if (ep.status !== 'running') finish();
  }
  function togglePlay() {
    if (playing) { stop(); return; }
    if (calm) return;
    playing = true;
    timer = setInterval(randomStep, 320) as unknown as number;
  }
  function runMany(n: number) {
    stop();
    let last = ep;
    for (let i = 0; i < n; i++) { last = runEpisode(randomPolicy, cfg, envRng, polRng); addToStats(stats.random, last); }
    ep = last;
  }
  function setMode(m: Mode) { if (m === mode) return; stop(); mode = m; newEp(); }
  function worldChanged() { stop(); stats = { you: emptyStats(), random: emptyStats() }; newEp(); }
  function resetAll() { stop(); envRng = mulberry32(1); polRng = mulberry32(2); stats = { you: emptyStats(), random: emptyStats() }; newEp(); }

  const KEYS: Record<string, number> = { ArrowUp: 0, ArrowRight: 1, ArrowDown: 2, ArrowLeft: 3 };
  async function onKey(e: KeyboardEvent) {
    const a = KEYS[e.key];
    if (a === undefined || e.altKey || e.ctrlKey || e.metaKey) return;
    const t = e.target as HTMLElement;
    if (t.closest('textarea, input, select')) return;
    if (showDyn && t.closest('.cell')) {
      e.preventDefault();
      const r = Math.min(ROWS - 1, Math.max(0, rowOf(sel) + (a === 0 ? -1 : a === 2 ? 1 : 0)));
      const c = Math.min(COLS - 1, Math.max(0, colOf(sel) + (a === 3 ? -1 : a === 1 ? 1 : 0)));
      sel = stateOf(r, c);
      await tick();
      (document.querySelector(`[data-testid="gp-cell-${sel}"]`) as HTMLElement | null)?.focus();
      return;
    }
    if (mode === 'you' && !over) { e.preventDefault(); act(a); }
  }

  onMount(() => {
    const read = () => { lite = document.documentElement.dataset.lite === 'true'; if (lite) stop(); };
    const mq = matchMedia('(prefers-reduced-motion: reduce)');
    const readMq = () => { reduced = mq.matches; if (reduced) stop(); };
    read(); readMq();
    window.addEventListener('lml-lite-change', read);
    mq.addEventListener('change', readMq);
    return () => { stop(); window.removeEventListener('lml-lite-change', read); mq.removeEventListener('change', readMq); };
  });
  $effect(() => { void ep.actions.length; if (tableBox) tableBox.scrollTop = tableBox.scrollHeight; });

  const outcomes = $derived(dynamics(sel, dynAction, cfg));
  const pctOf = $derived.by(() => { const m = new Map<number, number>(); for (const o of outcomes) m.set(o.next, o.prob); return m; });
  const visited = $derived(new Set(ep.states.slice(0, -1)));
  const tag = (s: number) => (s === GOAL ? 'GOAL +1' : s === PIT ? 'PIT −1' : s === WALL ? 'WALL' : s === START ? 'START' : '');
  const kind = (s: number) => (s === GOAL ? 'goal' : s === PIT ? 'pit' : s === WALL ? 'wall' : 'free');
  const cells = Array.from({ length: N_STATES }, (_, i) => i);

  const lastLine = $derived.by(() => {
    const n = ep.actions.length;
    if (n === 0) return `t = 0: the agent is at the start, ${label(START)}. No step yet.`;
    const a = ep.actions[n - 1];
    const slid = ep.dirs[n - 1] !== a ? ` It slipped and moved ${ACTION_NAMES[ep.dirs[n - 1]]}.` : '';
    return `Step ${n}: action ${ACTION_NAMES[a]}.${slid} Reward ${num(ep.rewards[n - 1])}. Now at ${label(cur)}.`;
  });
  const endText = $derived(
    ep.status === 'goal' ? 'reached the goal' : ep.status === 'pit' ? 'fell into the pit' : ep.status === 'timeout' ? `hit the ${MAX_STEPS}-step limit` : '',
  );
  const rows = [
    ['Episodes', (s: Stats) => String(s.n)],
    ['Average return G₀', (s: Stats) => (s.n ? num(s.sumG / s.n, 3) : '–')],
    ['Average discounted G₀', (s: Stats) => (s.n ? num(s.sumGd / s.n, 3) : '–')],
    ['Reached the goal', (s: Stats) => String(s.goals)],
    ['Fell in the pit', (s: Stats) => String(s.pits)],
    ['Hit the step limit', (s: Stats) => String(s.timeouts)],
  ] as const;
</script>

<div class="widget gp" data-testid="gp-root" data-mode={mode} data-state={cur} data-t={ep.actions.length} data-status={ep.status}
  data-g0={G0} data-g0d={G0d.toFixed(6)} data-slip={slipOn} data-cost={costOn} data-n-you={stats.you.n} data-n-random={stats.random.n}
  data-sum-you={stats.you.sumG} data-sum-random={stats.random.sumG} data-playing={playing} data-lite={calm} onkeydown={onKey} role="presentation">
  <div class="widget-row" role="group" aria-label="Who plays">
    <button type="button" class="btn btn-small" class:active={mode === 'you'} aria-pressed={mode === 'you'} data-testid="gp-mode-you" onclick={() => setMode('you')}>You play</button>
    <button type="button" class="btn btn-small" class:active={mode === 'random'} aria-pressed={mode === 'random'} data-testid="gp-mode-random" onclick={() => setMode('random')}>Random policy</button>
  </div>

  <div class="board" role="group" aria-label="Gridworld, 4 rows by 4 columns. Row 0 is the top.">
    <span class="corner" aria-hidden="true"></span>
    {#each Array.from({ length: COLS }, (_, c) => c) as c (c)}<span class="axis" aria-hidden="true">col {c}</span>{/each}
    {#each Array.from({ length: ROWS }, (_, r) => r) as r (r)}
      <span class="axis" aria-hidden="true">row {r}</span>
      {#each cells.slice(r * COLS, r * COLS + COLS) as s (s)}
        {@const k = kind(s)}
        <svelte:element this={showDyn ? 'button' : 'div'} class="cell k-{k}" class:trail={visited.has(s) && s !== cur} class:sel={showDyn && s === sel}
          data-testid={`gp-cell-${s}`} data-agent={s === cur} data-pct={showDyn ? (pctOf.get(s) ?? 0) : null}
          type={showDyn ? 'button' : undefined} tabindex={showDyn ? (s === sel ? 0 : -1) : undefined}
          aria-pressed={showDyn ? s === sel : undefined}
          aria-label={`Row ${rowOf(s)}, column ${colOf(s)}${tag(s) ? ', ' + tag(s) : ''}${s === cur ? ', agent here' : ''}`}
          onclick={showDyn ? () => (sel = s) : undefined}>
          <span class="tag">{tag(s)}</span>
          <span class="mid" aria-hidden="true">{#if s === cur}<i class="disc"></i>{:else if k === 'goal'}&#9733;{:else if k === 'pit'}&#10005;{/if}</span>
          <span class="pct" aria-hidden="true">{#if showDyn && pctOf.has(s)}{pct(pctOf.get(s) ?? 0)}{/if}</span>
        </svelte:element>
      {/each}
    {/each}
  </div>
  <ul class="legend" aria-label="Legend">
    <li><i class="disc small"></i> agent</li>
    <li><span class="sw goal">&#9733;</span> goal, reward +1, episode ends</li>
    <li><span class="sw pit">&#10005;</span> pit, reward &minus;1, episode ends</li>
    <li><span class="sw wall"></span> wall</li>
    <li><span class="sw trail"></span> visited this episode</li>
  </ul>

  {#if mode === 'you'}
    <div class="pad" role="group" aria-label="Move the agent">
      {#each [0, 3, 2, 1] as a (a)}
        <button type="button" class="btn pad-{ACTION_NAMES[a]}" data-testid={`gp-${ACTION_NAMES[a]}`} disabled={over} aria-label={`Move ${ACTION_NAMES[a]}`} onclick={() => act(a)}>{ACTION_ARROWS[a]}</button>
      {/each}
    </div>
    <p class="widget-hint">Press the arrows, or the arrow keys while focus is inside this box.</p>
  {:else}
    <div class="widget-row" role="group" aria-label="Random policy controls">
      <button type="button" class="btn btn-small btn-primary" data-testid="gp-play" disabled={calm} onclick={togglePlay}>{playing ? 'Pause' : 'Play'}</button>
      <button type="button" class="btn btn-small" data-testid="gp-step" onclick={() => { stop(); randomStep(); }}>Step</button>
      <button type="button" class="btn btn-small" data-testid="gp-run100" onclick={() => runMany(100)}>Run 100 episodes</button>
    </div>
    <p class="widget-hint">The random policy picks each of the four actions with probability 1/4, whatever the state.{#if calm} Lite Mode or reduced motion is on, so there is no autoplay: use Step.{/if}</p>
  {/if}

  <p class="status" data-testid="gp-status" aria-live="polite">{lastLine}</p>
  {#if over}
    <div class="result" data-testid="gp-result">
      <p><b>Episode over: the agent {endText} after {ep.actions.length} {ep.actions.length === 1 ? 'step' : 'steps'}.</b></p>
      <p>Return <i>G</i><sub>0</sub> (rewards added): <b data-testid="gp-g0">{num(G0)}</b></p>
      <p>Discounted with &gamma; = {GAMMA}: <i>G</i><sub>0</sub> = <b data-testid="gp-g0d">{num(G0d)}</b></p>
      <button type="button" class="btn btn-small btn-primary" data-testid="gp-new" bind:this={newBtn} onclick={() => newEp()}>New episode</button>
    </div>
  {:else}
    <p class="soft">Reward added so far: <b data-testid="gp-sofar">{num(G0)}</b></p>
  {/if}

  <div class="tbl-wrap" bind:this={tableBox} tabindex="0" role="region" aria-label="Trajectory of this episode (scrolls)">
    <table data-testid="gp-table">
      <thead><tr><th><i>t</i></th><th><i>S<sub>t</sub></i></th><th><i>A<sub>t</sub></i></th><th><i>R</i><sub><i>t</i>+1</sub></th><th><i>S</i><sub><i>t</i>+1</sub></th></tr></thead>
      <tbody>
        {#each ep.actions as a, t (t)}
          <tr data-testid="gp-row">
            <td>{t}</td><td>{label(ep.states[t])}</td>
            <td>{ACTION_ARROWS[a]}{#if ep.dirs[t] !== a}<span class="slid" title="slipped"> slid {ACTION_ARROWS[ep.dirs[t]]}</span>{/if}</td>
            <td>{num(ep.rewards[t])}</td><td>{label(ep.states[t + 1])}</td>
          </tr>
        {:else}
          <tr><td colspan="5" class="empty">No steps yet. The agent starts at S<sub>0</sub> = {label(START)}.</td></tr>
        {/each}
      </tbody>
    </table>
  </div>

  <table class="stats" data-testid="gp-stats">
    <thead><tr><th scope="col"><span class="vh">Statistic</span></th><th scope="col">You</th><th scope="col">Random policy</th></tr></thead>
    <tbody>
      {#each rows as [name, f] (name)}
        <tr><th scope="row">{name}</th><td>{f(stats.you)}</td><td>{f(stats.random)}</td></tr>
      {/each}
    </tbody>
  </table>

  <div class="widget-row" role="group" aria-label="World settings">
    <button type="button" class="btn btn-small" class:active={slipOn} aria-pressed={slipOn} data-testid="gp-slip" onclick={() => { slipOn = !slipOn; worldChanged(); }}>Slip: {slipOn ? 'on (20%)' : 'off'}</button>
    <button type="button" class="btn btn-small" class:active={costOn} aria-pressed={costOn} data-testid="gp-cost" onclick={() => { costOn = !costOn; worldChanged(); }}>Step reward: {costOn ? '−0.04' : '0'}</button>
    <button type="button" class="btn btn-small" data-testid="gp-reset" onclick={resetAll}>Reset all</button>
  </div>
  <p class="widget-hint">Changing slip or the step reward clears the statistics and starts a new episode. At most {MAX_STEPS} steps per episode. Random numbers are seeded, so Reset all repeats the same runs.</p>

  <div class="widget-row" role="group" aria-label="Dynamics view">
    <button type="button" class="btn btn-small" class:active={showDyn} aria-pressed={showDyn} data-testid="gp-dyn" onclick={() => (showDyn = !showDyn)}>Show dynamics p(s&prime; | s, a)</button>
  </div>
  {#if showDyn}
    <div class="dyn" data-testid="gp-dyn-panel">
      <div class="widget-row" role="group" aria-label="Action to inspect">
        <span class="lab">If the agent chooses</span>
        {#each [0, 1, 2, 3] as a (a)}
          <button type="button" class="btn btn-small" class:active={dynAction === a} aria-pressed={dynAction === a} aria-label={`Action ${ACTION_NAMES[a]}`} data-testid={`gp-dynact-${a}`} onclick={() => (dynAction = a)}>{ACTION_ARROWS[a]}</button>
        {/each}
      </div>
      <p class="widget-hint">Tap a cell (or focus one and use the arrow keys) to choose the state. The percentages on the board are the chances of ending up in each cell.</p>
      {#if isTerminal(sel)}
        <p data-testid="gp-dyn-text">Cell {label(sel)} is terminal: the episode is over when the agent arrives, so there is no next step.</p>
      {:else if sel === WALL}
        <p data-testid="gp-dyn-text">Cell {label(sel)} is a wall: the agent can never be here.</p>
      {:else}
        <p data-testid="gp-dyn-title">From <i>s</i> = {label(sel)} with <i>a</i> = {ACTION_NAMES[dynAction]} {ACTION_ARROWS[dynAction]}:</p>
        <ul class="outs" data-testid="gp-dyn-list">
          {#each outcomes as o (o.next)}
            <li><span>to {label(o.next)}, reward {num(o.reward)}</span><b>{pct(o.prob)}</b></li>
          {/each}
          <li class="total"><span>Total</span><b data-testid="gp-dyn-total">{pct(outcomes.reduce((x, o) => x + o.prob, 0))}</b></li>
        </ul>
      {/if}
    </div>
  {/if}
</div>

<style>
  .gp { --cell: 4.4rem; }
  .widget-row .active { border-color: var(--accent); background: var(--accent-soft); }
  .btn-primary.active { color: var(--bg); }
  .board { display: grid; grid-template-columns: 2.3rem repeat(4, minmax(0, 1fr)); gap: 3px; margin: 0.4rem auto 0.2rem; max-width: 27rem; }
  .axis { font-size: 0.7rem; color: var(--text-muted); align-self: center; text-align: center; }
  .cell { position: relative; display: flex; flex-direction: column; align-items: center; justify-content: space-between; aspect-ratio: 1; min-width: 0; padding: 0.15rem 0.1rem 0.2rem;
    border: 2px solid var(--border); border-radius: 8px; background: var(--bg-elev); color: var(--text); font: inherit; cursor: default; }
  button.cell { cursor: pointer; }
  .cell:focus-visible { outline: 3px solid var(--accent); outline-offset: 1px; }
  .cell.k-goal { background: color-mix(in srgb, var(--c-good) 22%, var(--bg-elev)); border-color: var(--c-good); }
  .cell.k-pit { background: color-mix(in srgb, var(--c-bad) 20%, var(--bg-elev)); border-color: var(--c-bad); }
  .cell.k-wall { background: repeating-linear-gradient(45deg, var(--c-neutral) 0 3px, var(--bg-sunken) 3px 8px); border-color: var(--c-neutral); }
  .cell.trail { background: color-mix(in srgb, var(--c-value) 14%, var(--bg-elev)); }
  .cell.sel { border-style: dashed; border-color: var(--accent); box-shadow: 0 0 0 2px var(--accent); }
  .tag { font-size: 0.62rem; font-weight: 700; letter-spacing: 0.02em; line-height: 1.1; min-height: 0.7rem; white-space: nowrap; }
  .k-wall .tag { background: var(--bg-elev); padding: 0 0.2rem; border-radius: 3px; }
  .mid { font-size: 1.25rem; line-height: 1; display: flex; align-items: center; justify-content: center; flex: 1; }
  .k-goal .mid { color: var(--c-good); }
  .k-pit .mid { color: var(--c-bad); }
  .pct { font-size: 0.72rem; font-weight: 700; min-height: 0.9rem; color: var(--text); background: var(--bg-elev); border-radius: 3px; padding: 0 0.15rem; }
  .pct:empty { background: none; }
  .disc { display: inline-block; width: 1.5rem; height: 1.5rem; border-radius: 50%; background: var(--c-value); border: 3px solid var(--bg-elev); box-shadow: 0 0 0 2px var(--c-value); }
  .disc.small { width: 0.8rem; height: 0.8rem; border-width: 2px; box-shadow: 0 0 0 1px var(--c-value); vertical-align: middle; }
  .legend { list-style: none; margin: 0.3rem 0 0.4rem; padding: 0; display: flex; flex-wrap: wrap; gap: 0.1rem 0.9rem; font-size: 0.8rem; }
  .sw { display: inline-block; width: 1rem; height: 1rem; border-radius: 3px; border: 2px solid var(--border); text-align: center; line-height: 0.8rem; font-size: 0.7rem; vertical-align: middle; }
  .sw.goal { border-color: var(--c-good); color: var(--c-good); background: color-mix(in srgb, var(--c-good) 22%, var(--bg-elev)); }
  .sw.pit { border-color: var(--c-bad); color: var(--c-bad); background: color-mix(in srgb, var(--c-bad) 20%, var(--bg-elev)); }
  .sw.wall { border-color: var(--c-neutral); background: repeating-linear-gradient(45deg, var(--c-neutral) 0 2px, var(--bg-sunken) 2px 5px); }
  .sw.trail { background: color-mix(in srgb, var(--c-value) 14%, var(--bg-elev)); }
  .pad { display: grid; grid-template-columns: repeat(3, 3.4rem); grid-template-rows: repeat(2, 3rem); gap: 6px; justify-content: center; margin: 0.4rem 0; }
  .pad .btn { min-width: 3rem; min-height: 2.75rem; font-size: 1.3rem; padding: 0; }
  .pad-up { grid-column: 2; grid-row: 1; }
  .pad-left { grid-column: 1; grid-row: 2; }
  .pad-down { grid-column: 2; grid-row: 2; }
  .pad-right { grid-column: 3; grid-row: 2; }
  .status { margin: 0.5rem 0.1rem 0.2rem; font-size: 0.92rem; font-weight: 600; }
  .soft { margin: 0.1rem 0.1rem 0.4rem; font-size: 0.88rem; color: var(--text-muted); }
  .result { border: 2px solid var(--accent); border-radius: 8px; padding: 0.3rem 0.7rem 0.6rem; margin: 0.4rem 0; background: var(--accent-soft); }
  .result p { margin: 0.3rem 0; }
  .tbl-wrap { max-height: 9.5rem; overflow: auto; border: 1px solid var(--border); border-radius: 6px; margin: 0.4rem 0; }
  .tbl-wrap table { width: 100%; border-collapse: collapse; font-size: 0.85rem; font-variant-numeric: tabular-nums; }
  .tbl-wrap th { position: sticky; top: 0; background: var(--bg-sunken); text-align: left; padding: 0.2rem 0.4rem; }
  .tbl-wrap td { padding: 0.15rem 0.4rem; border-top: 1px solid var(--c-grid); white-space: nowrap; }
  .slid { font-size: 0.75rem; color: var(--text-muted); }
  .empty { white-space: normal !important; color: var(--text-muted); }
  .stats { width: 100%; border-collapse: collapse; font-size: 0.85rem; margin: 0.4rem 0; font-variant-numeric: tabular-nums; }
  .stats th, .stats td { padding: 0.15rem 0.4rem; border-bottom: 1px solid var(--c-grid); text-align: right; }
  .stats th:first-child { text-align: left; font-weight: 400; }
  .stats thead th { font-weight: 700; }
  .vh { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); }
  .lab { font-size: 0.88rem; font-weight: 600; align-self: center; }
  .dyn { border-top: 1px dashed var(--border); margin-top: 0.4rem; padding-top: 0.3rem; font-size: 0.92rem; }
  .dyn p { margin: 0.3rem 0; }
  .outs { list-style: none; margin: 0; padding: 0; }
  .outs li { display: flex; justify-content: space-between; gap: 0.75rem; border-bottom: 1px solid var(--c-grid); padding: 0.15rem 0.25rem; font-variant-numeric: tabular-nums; }
  .outs .total { font-weight: 700; }
</style>
