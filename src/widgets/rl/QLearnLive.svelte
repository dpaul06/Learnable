<script lang="ts">
  // P9.4 signature widget: watch a tabular Q-learning (or Sarsa) agent learn on the shared gridworld of Part 9, live.
  // The agent, its seeded random numbers and the optimal values q* (value iteration, the answer key) are in qlearnFns.ts, which is
  // checked against a NumPy reference. This file only draws: the board with max_a Q(s,a) and the greedy arrows, the current transition
  // with its update written out in numbers, the last episode as a table, the learning curve and the settings.
  import { onMount } from 'svelte';
  import Slider from '../kit/Slider.svelte';
  import {
    ROWS, COLS, N_STATES, ACTION_ARROWS, ACTION_NAMES, SLIP, label, rowOf, colOf, stateOf, isTerminal,
  } from './gridworld';
  import {
    QAgent, optimalQ, stateValues, greedyActions, qIndex, DEFAULT_LIMIT, START, GOAL, PIT, WALL, type Algo, type Params, type Transition,
  } from './qlearnFns';

  type Speed = 'slow' | 'fast' | 'turbo';
  const MAX_EPISODES = 20000;
  const WINDOW = 50;
  const SHORT_LIMIT = 10;

  let algo = $state<Algo>('q');
  let slipOn = $state(false);
  let shortLimit = $state(false);
  let alpha = $state(0.5);
  let eps = $state(0.1);
  let gamma = $state(0.9);
  let seed = $state(1);
  let speed = $state<Speed>('fast');
  let playing = $state(false);
  let lite = $state(false);
  let reduced = $state(false);
  let sel = $state(START);
  const calm = $derived(lite || reduced);

  const params = (): Params => ({ alpha, eps, gamma, slip: slipOn ? SLIP : 0, algo, limit: shortLimit ? SHORT_LIMIT : DEFAULT_LIMIT });
  let agent = new QAgent(1, params());
  let ver = $state(0); // bumped after every change of the agent, so the views below are recomputed
  let timer = 0;

  const qstar = $derived(optimalQ(slipOn ? SLIP : 0, gamma));
  const vstar = $derived(stateValues(qstar));
  const vStart = $derived(vstar[START]);

  function stop() { if (timer) { clearInterval(timer); timer = 0; } playing = false; }
  function refresh() { ver++; }
  function reset() { stop(); agent = new QAgent(seed, params()); sel = START; refresh(); }
  function settingsChanged() { agent.params = params(); refresh(); }
  function newSeed() { seed++; reset(); }

  function doStep() { stop(); agent.step(); refresh(); }
  function doEpisode() { stop(); if (agent.episodes < MAX_EPISODES) agent.runEpisode(); refresh(); }
  function doMany(n: number) {
    stop();
    for (let i = 0; i < n && agent.episodes < MAX_EPISODES; i++) agent.runEpisode();
    refresh();
  }
  const PACE: Record<Speed, [number, number]> = { slow: [320, 0], fast: [100, 1], turbo: [50, 50] }; // [ms per tick, episodes per tick]
  function tick() {
    const [, n] = PACE[speed];
    if (agent.episodes >= MAX_EPISODES) { stop(); return; }
    if (n === 0) agent.step();
    else for (let i = 0; i < n; i++) agent.runEpisode();
    refresh();
  }
  function startTimer() { if (timer) clearInterval(timer); timer = setInterval(tick, PACE[speed][0]) as unknown as number; }
  function togglePlay() {
    if (playing) { stop(); return; }
    if (calm) return;
    playing = true;
    startTimer();
  }
  function setSpeed(s: Speed) { speed = s; if (playing) startTimer(); }
  function setAlgo(a: Algo) { if (a === algo) return; algo = a; reset(); }

  onMount(() => {
    const read = () => { lite = document.documentElement.dataset.lite === 'true'; if (lite) stop(); };
    const mq = matchMedia('(prefers-reduced-motion: reduce)');
    const readMq = () => { reduced = mq.matches; if (reduced) stop(); };
    read(); readMq();
    window.addEventListener('lml-lite-change', read);
    mq.addEventListener('change', readMq);
    return () => { stop(); window.removeEventListener('lml-lite-change', read); mq.removeEventListener('change', readMq); };
  });

  // ---- numbers ----
  function num(v: number, d = 4): string {
    const r = Math.round(v * 10 ** d) / 10 ** d;
    const t = Object.is(r, -0) ? '0' : String(parseFloat(r.toFixed(d)));
    return t.replace('-', '−');
  }
  const f2 = (v: number) => num(v, 2);
  const fix2 = (v: number) => (Math.abs(v) < 0.005 ? 0 : v).toFixed(2).replace('-', '−');

  // ---- board ----
  const kindOf = (s: number) => (s === GOAL ? 'goal' : s === PIT ? 'pit' : s === WALL ? 'wall' : 'free');
  const tagOf = (s: number) => (s === GOAL ? 'GOAL +1' : s === PIT ? 'PIT −1' : s === WALL ? 'WALL' : s === START ? 'START' : '');
  const cells = Array.from({ length: N_STATES }, (_, i) => i);
  const rowIdx = Array.from({ length: ROWS }, (_, i) => i);
  const maxQ = (s: number) => Math.max(...[0, 1, 2, 3].map((a) => agent.Q[qIndex(s, a)]));
  const view = $derived.by(() => {
    void ver;
    return cells.map((s) => {
      const free = !isTerminal(s) && s !== WALL;
      const m = free ? maxQ(s) : 0;
      const g = free ? greedyActions(agent.Q, s) : [];
      return { s, free, m, arrows: g.length === 4 ? '·' : g.map((a) => ACTION_ARROWS[a]).join('') };
    });
  });
  const tint = (v: number, free: boolean) => {
    if (!free) return '';
    const k = Math.round(45 * Math.min(1, Math.abs(v)));
    return k === 0 ? '' : `background: color-mix(in srgb, var(${v > 0 ? '--c-value' : '--c-bad'}) ${k}%, var(--bg-elev));`;
  };
  const cur = $derived((void ver, agent.s));
  const last = $derived((void ver, agent.last));
  const n = $derived((void ver, agent.episodes));
  const steps = $derived((void ver, agent.steps));
  const err = $derived.by(() => {
    void ver;
    let tot = 0, cnt = 0;
    for (let s = 0; s < N_STATES; s++) {
      if (isTerminal(s) || s === WALL) continue;
      tot += Math.abs(maxQ(s) - vstar[s]);
      cnt++;
    }
    return tot / cnt;
  });

  function onCellKey(e: KeyboardEvent) {
    const a = ({ ArrowUp: 0, ArrowRight: 1, ArrowDown: 2, ArrowLeft: 3 } as Record<string, number>)[e.key];
    if (a === undefined || e.altKey || e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    const r = Math.min(ROWS - 1, Math.max(0, rowOf(sel) + (a === 0 ? -1 : a === 2 ? 1 : 0)));
    const c = Math.min(COLS - 1, Math.max(0, colOf(sel) + (a === 3 ? -1 : a === 1 ? 1 : 0)));
    sel = stateOf(r, c);
    queueMicrotask(() => (document.querySelector(`[data-testid="ql-cell-${sel}"]`) as HTMLElement | null)?.focus());
  }

  // ---- the current transition written out ----
  const how = (t: Transition) => (t.how === 'explore' ? 'at random (an ε roll came up)' : t.how === 'tie' ? 'greedily (the best actions tied, one picked at random)' : 'greedily');
  const lines = $derived.by(() => {
    void ver;
    const t = last;
    if (!t) return null;
    const sa = `Q(${label(t.s)}, ${ACTION_NAMES[t.a]})`;
    const move = `Episode ${t.episode}, step ${t.t}: in ${label(t.s)} the agent chose ${ACTION_ARROWS[t.a]} ${ACTION_NAMES[t.a]} ${how(t)}${t.slid ? '; the move slipped sideways' : ''}. It reached ${label(t.s2)} and got R = ${num(t.r)}.`;
    let target: string;
    if (t.end === 'goal' || t.end === 'pit') {
      target = `${label(t.s2)} is terminal, so its value is 0 and nothing is added: target = R = ${num(t.r)}.`;
    } else if (t.algo === 'q') {
      target = `Target = R + γ · max Q(S′, ·) = ${num(t.r)} + ${num(t.gamma, 2)} × ${num(t.qNext)} = ${num(t.target)}.`;
    } else {
      target = `Sarsa picked A′ = ${ACTION_ARROWS[t.a2 as number]} ${ACTION_NAMES[t.a2 as number]} in ${label(t.s2)}: target = R + γ · Q(S′, A′) = ${num(t.r)} + ${num(t.gamma, 2)} × ${num(t.qNext)} = ${num(t.target)}.`;
    }
    const limit = t.end === 'limit' ? `The ${shortLimit ? SHORT_LIMIT : DEFAULT_LIMIT}-step time limit stops the episode here, but ${label(t.s2)} is not terminal, so the target above still uses its value.` : '';
    const delta = `TD error δ = target − ${sa} = ${num(t.target)} − ${num(t.qOld)} = ${num(t.delta)}.`;
    const upd = `New ${sa} = ${num(t.qOld)} + α · δ = ${num(t.qOld)} + ${num(t.alpha, 2)} × ${num(t.delta)} = ${num(t.qNew)}.`;
    return { move, target, limit, delta, upd };
  });

  // ---- log of the last episode ----
  const log = $derived((void ver, agent.epLog.length ? agent.epLog : agent.prevLog));
  const logEpisode = $derived(log.length ? log[0].episode : 0);
  let tableBox = $state<HTMLDivElement | null>(null);
  $effect(() => { void log.length; if (tableBox) tableBox.scrollTop = tableBox.scrollHeight; });

  // ---- statistics ----
  const counts = $derived.by(() => {
    void ver;
    let goal = 0, pit = 0, limit = 0;
    for (const e of agent.ends) { if (e === 'goal') goal++; else if (e === 'pit') pit++; else limit++; }
    return { goal, pit, limit };
  });
  const avg = $derived((void ver, n > 0 ? agent.movingAverage(n, WINDOW) : null));

  // ---- learning curve ----
  const W = 320, H = 142, L = 30, R = 10, T = 8, B = 34;
  const YMIN = -0.5, YMAX = 1;
  const xmax = $derived(Math.max(100, n));
  const px = (i: number) => L + ((W - L - R) * i) / xmax;
  const py = (v: number) => T + ((H - T - B) * (YMAX - Math.max(YMIN, Math.min(YMAX, v)))) / (YMAX - YMIN);
  const curve = $derived.by(() => {
    void ver;
    if (n < 2) return '';
    const k = Math.min(n, 150);
    const pts: string[] = [];
    for (let j = 0; j < k; j++) {
      const i = Math.max(1, Math.round(1 + (j * (n - 1)) / Math.max(1, k - 1)));
      pts.push(`${px(i).toFixed(1)},${py(agent.movingAverage(i, WINDOW)).toFixed(1)}`);
    }
    return pts.join(' ');
  });
  const xticks = $derived([0, 0.5, 1].map((f) => Math.round((f * xmax) / 10) * 10 || (f === 0 ? 0 : Math.round(f * xmax))));

  // ---- detail of the selected cell ----
  const selFree = $derived(!isTerminal(sel) && sel !== WALL);
  const selBest = $derived((void ver, selFree ? greedyActions(agent.Q, sel) : []));
  const qJson = $derived((void ver, JSON.stringify(Array.from(agent.Q, (v) => +v.toFixed(12)))));
  const qNow = (s: number, a: number) => (void ver, agent.Q[qIndex(s, a)]);
</script>

<div class="widget ql" data-testid="ql-root" data-ep={n} data-steps={steps} data-algo={algo} data-slip={slipOn} data-limit={shortLimit ? SHORT_LIMIT : DEFAULT_LIMIT}
  data-playing={playing} data-lite={calm} data-seed={seed} data-state={cur} data-q={qJson} data-vstar={vStart.toFixed(6)} data-err={err.toFixed(6)}
  data-avg={avg === null ? '' : avg.toFixed(6)} data-goals={counts.goal} data-pits={counts.pit} data-limits={counts.limit} data-t={agent.t}>
  <div class="widget-row" role="group" aria-label="Learning method">
    <button type="button" class="btn btn-small" class:active={algo === 'q'} aria-pressed={algo === 'q'} data-testid="ql-algo-q" onclick={() => setAlgo('q')}>Q-learning</button>
    <button type="button" class="btn btn-small" class:active={algo === 'sarsa'} aria-pressed={algo === 'sarsa'} data-testid="ql-algo-sarsa" onclick={() => setAlgo('sarsa')}>Sarsa</button>
  </div>
  <div class="widget-row" role="group" aria-label="World">
    <button type="button" class="btn btn-small" class:active={slipOn} aria-pressed={slipOn} data-testid="ql-slip" onclick={() => { slipOn = !slipOn; reset(); }}>Slip: {slipOn ? 'on (20%)' : 'off'}</button>
    <button type="button" class="btn btn-small" class:active={shortLimit} aria-pressed={shortLimit} data-testid="ql-limit" onclick={() => { shortLimit = !shortLimit; reset(); }}>Time limit: {shortLimit ? `${SHORT_LIMIT} steps` : `${DEFAULT_LIMIT} steps`}</button>
  </div>

  <div class="board" role="group" aria-label="Gridworld with the learned values. Each cell shows its best action and the largest Q value. Row 0 is the top.">
    {#each rowIdx as r (r)}
      {#each cells.slice(r * COLS, r * COLS + COLS) as s (s)}
        {@const v = view[s]}
        {@const k = kindOf(s)}
        <button type="button" class="cell k-{k}" class:sel={s === sel} class:upd={last !== null && last.s === s} data-testid={`ql-cell-${s}`} data-agent={s === cur}
          data-max={v.free ? v.m.toFixed(6) : ''} data-arrows={v.free ? v.arrows : ''} tabindex={s === sel ? 0 : -1} aria-pressed={s === sel}
          style={tint(v.m, v.free)} onclick={() => (sel = s)} onkeydown={onCellKey}
          aria-label={`Row ${rowOf(s)}, column ${colOf(s)}${tagOf(s) ? ', ' + tagOf(s) : ''}${v.free ? `, largest Q ${f2(v.m)}, best action ${v.arrows === '·' ? 'none yet' : v.arrows.split('').map((c) => ACTION_NAMES[ACTION_ARROWS.indexOf(c as never)]).join(' or ')}` : ''}${s === cur ? ', agent here' : ''}`}>
          <span class="tag">{tagOf(s)}</span>
          {#if s === cur}<i class="disc" aria-hidden="true"></i>{/if}
          <span class="mid" aria-hidden="true">{#if k === 'goal'}&#9733;{:else if k === 'pit'}&#10005;{:else if v.free}{v.arrows}{/if}</span>
          <span class="val" aria-hidden="true">{v.free ? fix2(v.m) : ''}</span>
        </button>
      {/each}
    {/each}
  </div>
  <ul class="legend" aria-label="Legend">
    <li>Number: largest Q. Arrow: best action (· = none yet)</li>
    <li><i class="disc small"></i> agent</li>
    <li><span class="sw upd"></span> just updated</li>
    <li><span class="sw posi"></span> + <span class="sw nega"></span> −</li>
  </ul>

  <div class="widget-row" role="group" aria-label="Run the agent">
    <button type="button" class="btn btn-small btn-primary" data-testid="ql-play" disabled={calm} onclick={togglePlay}>{playing ? 'Pause' : 'Play'}</button>
    <button type="button" class="btn btn-small" data-testid="ql-step" onclick={doStep}>Step</button>
    <button type="button" class="btn btn-small" data-testid="ql-episode" onclick={doEpisode}>Episode</button>
    <button type="button" class="btn btn-small" data-testid="ql-run100" onclick={() => doMany(100)}>+100 episodes</button>
    <button type="button" class="btn btn-small" data-testid="ql-reset" onclick={reset}>Reset</button>
    <button type="button" class="btn btn-small" data-testid="ql-newseed" onclick={newSeed}>New seed ({seed})</button>
  </div>
  <div class="widget-row" role="group" aria-label="Play speed">
    <span class="lab">Play speed</span>
    {#each ['slow', 'fast', 'turbo'] as sp (sp)}
      <button type="button" class="btn btn-small" class:active={speed === sp} aria-pressed={speed === sp} data-testid={`ql-speed-${sp}`}
        onclick={() => setSpeed(sp as Speed)}>{sp === 'slow' ? 'Slow: steps' : sp === 'fast' ? 'Fast: episodes' : 'Turbo'}</button>
    {/each}
  </div>
  {#if calm}<p class="widget-hint">Lite Mode or reduced motion is on, so there is no autoplay: use Step, Episode and +100 episodes.</p>{/if}

  <div class="eq" data-testid="ql-eq" aria-live={playing ? 'off' : 'polite'}>
    {#if lines}
      <p data-testid="ql-line-move">{lines.move}</p>
      <p data-testid="ql-line-target"><b>{lines.target}</b></p>
      {#if lines.limit}<p data-testid="ql-line-limit">{lines.limit}</p>{/if}
      <p data-testid="ql-line-delta">{lines.delta}</p>
      <p data-testid="ql-line-new">{lines.upd}</p>
    {:else}
      <p data-testid="ql-line-move">No step yet. Press <b>Step</b> to take one action: this box then shows the transition and the update, with numbers. Every Q value starts at 0.</p>
    {/if}
  </div>

  <details class="log" data-testid="ql-log">
  <summary>Updates of {log.length ? `episode ${logEpisode}${agent.epLog.length ? ' so far' : ''}` : 'the current episode'} ({log.length} {log.length === 1 ? 'step' : 'steps'})</summary>
  <div class="tbl-wrap" bind:this={tableBox} tabindex="0" role="region" aria-label="Updates of the current or last episode (scrolls)">
    <table data-testid="ql-table">
      <thead><tr><th><i>t</i></th><th><i>S</i></th><th><i>A</i></th><th><i>R</i></th><th><i>S</i>′</th><th>δ</th><th>new <i>Q</i></th></tr></thead>
      <tbody>
        {#each log as t (t.t)}
          <tr data-testid="ql-row"><td>{t.t}</td><td>{label(t.s)}</td><td>{ACTION_ARROWS[t.a]}{t.how === 'explore' ? '*' : ''}</td><td>{num(t.r)}</td><td>{label(t.s2)}</td><td>{num(t.delta, 3)}</td><td>{num(t.qNew, 3)}</td></tr>
        {/each}
      </tbody>
    </table>
  </div>
  <p class="widget-hint">* = an exploratory (random) action.</p>
  </details>

  <div class="sliders">
    <Slider label="Step size α" bind:value={alpha} min={0.05} max={1} step={0.05} digits={2} oninput={settingsChanged} />
    <Slider label="Exploration ε" bind:value={eps} min={0} max={1} step={0.05} digits={2} oninput={settingsChanged} />
    <Slider label="Discount γ" bind:value={gamma} min={0} max={0.99} step={0.01} digits={2} oninput={settingsChanged} />
  </div>
  <p class="widget-hint">The sliders act on the next step. The method, slip and time limit start over.</p>

  <div class="curve" data-testid="ql-curve">
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Learning curve: the average discounted return of the last ${WINDOW} episodes, after ${n} episodes${avg === null ? '' : `, now ${num(avg, 2)}`}. The dashed line is v-star of the start, ${num(vStart, 3)}.`}>
      {#each [-0.5, 0, 0.5, 1] as y (y)}
        <line x1={L} x2={W - R} y1={py(y)} y2={py(y)} class="grid" />
        <text x={L - 4} y={py(y) + 3} text-anchor="end" class="tick">{y === 0 ? '0' : num(y, 1)}</text>
      {/each}
      <line x1={L} x2={L} y1={T} y2={H - B} class="axis" />
      <line x1={L} x2={W - R} y1={py(vStart)} y2={py(vStart)} class="vstar" data-testid="ql-vstar-line" />
      {#if curve}<polyline points={curve} class="line" data-testid="ql-line" />{/if}
      {#each xticks as x, k (k)}<text x={px(x)} y={H - 19} text-anchor={k === 2 ? 'end' : 'middle'} class="tick">{x}</text>{/each}
      <text x={L + (W - L - R) / 2} y={H - 4} text-anchor="middle" class="tick">episodes</text>
    </svg>
    <p class="cap"><span class="key line"></span> average return of the last {WINDOW} episodes (discounted) &nbsp; <span class="key dash"></span> <i>v</i><sub>*</sub>(start) = <b data-testid="ql-vstar">{num(vStart, 4)}</b></p>
  </div>

  <table class="stats" data-testid="ql-stats">
    <tbody>
      <tr><th scope="row">Episodes, steps</th><td data-testid="ql-n">{n}, {steps}</td></tr>
      <tr><th scope="row">Average of last {WINDOW}</th><td data-testid="ql-avg">{avg === null ? '–' : num(avg, 3)}</td></tr>
      <tr><th scope="row">Goal / pit / limit</th><td data-testid="ql-ends">{counts.goal} / {counts.pit} / {counts.limit}</td></tr>
      <tr><th scope="row">Mean |max Q − <i>v</i><sub>*</sub>|</th><td data-testid="ql-err">{num(err, 3)}</td></tr>
    </tbody>
  </table>

  <div class="detail" data-testid="ql-detail">
    <p class="dtitle">Cell {label(sel)}{tagOf(sel) ? `, ${tagOf(sel)}` : ''}: <i>Q</i> against <i>q</i><sub>*</sub></p>
    {#if selFree}
      <table class="qt">
        <thead><tr><th></th>{#each [0, 1, 2, 3] as a (a)}<th aria-label={ACTION_NAMES[a]}>{ACTION_ARROWS[a]}</th>{/each}</tr></thead>
        <tbody>
          <tr data-testid="ql-detail-q"><th scope="row"><i>Q</i></th>{#each [0, 1, 2, 3] as a (a)}<td class:best={selBest.length < 4 && selBest.includes(a)}>{num(qNow(sel, a), 3)}</td>{/each}</tr>
          <tr><th scope="row"><i>q</i><sub>*</sub></th>{#each [0, 1, 2, 3] as a (a)}<td>{num(qstar[qIndex(sel, a)], 3)}</td>{/each}</tr>
        </tbody>
      </table>
      <p class="widget-hint">Bold: best by <i>Q</i>. Tap a cell, or use the arrow keys, to inspect it.</p>
    {:else}
      <p class="widget-hint">{sel === WALL ? 'The wall can never be entered.' : 'A terminal cell has no actions: its value is 0 by definition.'}</p>
    {/if}
  </div>
</div>

<style>
  .widget-row .active { border-color: var(--accent); background: var(--accent-soft); }
  .lab { font-size: 0.88rem; font-weight: 600; align-self: center; }
  .board { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 3px; margin: 0.5rem auto 0.2rem; max-width: 24rem; }
  .cell { position: relative; display: flex; flex-direction: column; align-items: center; justify-content: space-between; aspect-ratio: 1; min-width: 0; padding: 0.15rem 0.1rem 0.2rem;
    border: 2px solid var(--border); border-radius: 8px; background: var(--bg-elev); color: var(--text); font: inherit; cursor: pointer; }
  .cell:focus-visible { outline: 3px solid var(--accent); outline-offset: 1px; }
  .cell.k-goal { background: color-mix(in srgb, var(--c-good) 22%, var(--bg-elev)); border-color: var(--c-good); }
  .cell.k-pit { background: color-mix(in srgb, var(--c-bad) 20%, var(--bg-elev)); border-color: var(--c-bad); }
  .cell.k-wall { background: repeating-linear-gradient(45deg, var(--c-neutral) 0 3px, var(--bg-sunken) 3px 8px); border-color: var(--c-neutral); }
  .cell.upd { outline: 2px dotted var(--text); outline-offset: -5px; }
  .cell.sel { border-style: dashed; border-color: var(--accent); box-shadow: 0 0 0 2px var(--accent); }
  .cell[data-agent='true'] { border-color: var(--c-value); border-width: 3px; padding: 0.1rem 0.05rem 0.15rem; }
  .tag { font-size: 0.6rem; font-weight: 700; letter-spacing: 0.02em; line-height: 1.1; min-height: 0.7rem; white-space: nowrap; align-self: flex-start; }
  .k-wall .tag { background: var(--bg-elev); padding: 0 0.2rem; border-radius: 3px; align-self: center; }
  .k-goal .tag, .k-pit .tag { align-self: center; }
  .mid { font-size: 1.35rem; line-height: 1; display: flex; align-items: center; justify-content: center; flex: 1; letter-spacing: -0.05em; }
  .k-goal .mid { color: var(--c-good); }
  .k-pit .mid { color: var(--c-bad); }
  .val { font-size: 0.8rem; font-weight: 700; min-height: 1rem; font-variant-numeric: tabular-nums; }
  .disc { position: absolute; top: 3px; right: 3px; width: 0.8rem; height: 0.8rem; border-radius: 50%; background: var(--c-value); border: 2px solid var(--bg-elev); box-shadow: 0 0 0 1px var(--c-value); }
  .disc.small { position: static; display: inline-block; vertical-align: middle; }
  .legend { list-style: none; margin: 0.3rem 0 0.4rem; padding: 0; display: flex; flex-wrap: wrap; gap: 0.1rem 0.9rem; font-size: 0.8rem; }
  .sw { display: inline-block; width: 1rem; height: 1rem; border-radius: 3px; border: 2px solid var(--border); vertical-align: middle; }
  .sw.upd { outline: 2px dotted var(--text); outline-offset: -4px; }
  .sw.posi { background: color-mix(in srgb, var(--c-value) 45%, var(--bg-elev)); }
  .sw.nega { background: color-mix(in srgb, var(--c-bad) 45%, var(--bg-elev)); }
  .eq { border: 2px solid var(--accent); border-radius: 8px; padding: 0.2rem 0.7rem 0.3rem; margin: 0.5rem 0; background: var(--accent-soft); font-size: 0.9rem; font-variant-numeric: tabular-nums; }
  .eq p { margin: 0.35rem 0; overflow-wrap: anywhere; }
  .log summary { cursor: pointer; font-size: 0.88rem; font-weight: 600; padding: 0.3rem 0; }
  .tbl-wrap { max-height: 10rem; overflow: auto; border: 1px solid var(--border); border-radius: 6px; margin: 0.4rem 0 0.1rem; }
  .tbl-wrap table { width: 100%; border-collapse: collapse; font-size: 0.82rem; font-variant-numeric: tabular-nums; }
  .tbl-wrap caption { text-align: left; font-weight: 700; padding: 0.2rem 0.4rem; background: var(--bg-sunken); }
  .tbl-wrap th { background: var(--bg-sunken); text-align: left; padding: 0.15rem 0.3rem; position: sticky; top: 0; }
  .tbl-wrap td { padding: 0.12rem 0.3rem; border-top: 1px solid var(--c-grid); white-space: nowrap; }
  .sliders { display: grid; gap: 0.3rem; margin: 0.5rem 0 0.2rem; }
  .curve { margin: 0.6rem 0 0.2rem; }
  svg { width: 100%; max-width: 30rem; height: auto; display: block; }
  .grid { stroke: var(--c-grid); stroke-width: 1; }
  .axis { stroke: var(--c-axis); stroke-width: 1; }
  .tick { fill: var(--text-muted); font-size: 10px; }
  .line { fill: none; stroke: var(--c-value); stroke-width: 2.5; stroke-linejoin: round; }
  .vstar { stroke: var(--c-good); stroke-width: 2; stroke-dasharray: 6 4; }
  .cap { font-size: 0.82rem; margin: 0.2rem 0; }
  .key { display: inline-block; width: 1.4rem; height: 0; border-top: 3px solid var(--c-value); vertical-align: middle; }
  .key.dash { border-top: 3px dashed var(--c-good); }
  .stats { width: 100%; border-collapse: collapse; font-size: 0.85rem; margin: 0.4rem 0; font-variant-numeric: tabular-nums; }
  .stats th, .stats td { padding: 0.1rem 0.4rem; border-bottom: 1px solid var(--c-grid); }
  .stats th { text-align: left; font-weight: 400; }
  .stats td { text-align: right; font-weight: 700; white-space: nowrap; }
  .detail { border-top: 1px dashed var(--border); margin-top: 0.4rem; padding-top: 0.3rem; font-size: 0.9rem; }
  .dtitle { margin: 0.2rem 0; font-weight: 600; }
  .qt { width: 100%; border-collapse: collapse; font-variant-numeric: tabular-nums; }
  .qt th, .qt td { padding: 0.2rem 0.3rem; border-bottom: 1px solid var(--c-grid); text-align: right; }
  .qt thead th { font-size: 1.1rem; }
  .qt th:first-child { text-align: left; }
  .qt td.best { font-weight: 800; text-decoration: underline; }
</style>
