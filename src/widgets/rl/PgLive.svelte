<script lang="ts">
  // P9.6 signature widget: watch REINFORCE (with or without a baseline) change a softmax policy, live.
  // Two worlds: the shared gridworld of Part 9 (a table of preferences, bars in every cell) and Sutton and Barto's short corridor
  // (Example 13.1: one pair of preferences shared by all three states). The agent, its seeded random numbers and the exact J(theta)
  // are in pgFns.ts, which is checked against a NumPy reference. This file only draws: the bars (probabilities now, an orange tick for
  // the probabilities before the last update), the update of the biggest step written out in numbers, the learning curve and the
  // 20-seed comparison of "no baseline" against "learned baseline" (mean and a band of one standard deviation).
  import { onMount } from 'svelte';
  import Slider from '../kit/Slider.svelte';
  import { ROWS, COLS, N_STATES, ACTION_ARROWS, ACTION_NAMES, SLIP, label, rowOf, colOf, stateOf } from './gridworld';
  import {
    PgAgent, defaultParams, policyAt, exactJ, bestJ, runSeed, meanSd, thetaIndex, nActions, START, GOAL, PIT, WALL, CORRIDOR_GOAL,
    type World, type Params,
  } from './pgFns';

  type Speed = 'slow' | 'fast' | 'turbo';
  const MAX_EPISODES = 20000;
  const WINDOW = 50;
  const SEEDS = 20;
  const CMP_EPISODES: Record<World, number> = { grid: 300, corridor: 400 };

  let world = $state<World>('grid');
  let baseline = $state(false);
  let slipOn = $state(false);
  let kExp = $state(-1); // step size alpha = 2^k
  let seed = $state(7);
  let speed = $state<Speed>('fast');
  let playing = $state(false);
  let lite = $state(false);
  let reduced = $state(false);
  let sel = $state(START);
  const calm = $derived(lite || reduced);

  const alphaOf = (k: number) => 2 ** k;
  const params = (): Params => {
    const p = defaultParams(world);
    return { ...p, alpha: alphaOf(kExp), baseline, slip: world === 'grid' && slipOn ? SLIP : 0 };
  };
  let agent = new PgAgent('grid', 7, params());
  let ver = $state(0);
  let timer = 0;

  function stop() { if (timer) { clearInterval(timer); timer = 0; } playing = false; }
  function refresh() { ver++; }
  function reset() { stop(); cmp = null; agent = new PgAgent(world, seed, params()); sel = world === 'grid' ? START : 0; refresh(); }
  function settingsChanged() { agent.params = params(); refresh(); }
  function newSeed() { seed++; reset(); }
  function setWorld(w: World) {
    if (w === world) return;
    world = w;
    kExp = w === 'grid' ? -1 : -12;
    reset();
  }
  function setBaseline(b: boolean) { baseline = b; agent.params = params(); refresh(); }

  function doStep() { stop(); agent.step(); refresh(); }
  function doEpisode() { stop(); if (agent.episodes < MAX_EPISODES) { finishCurrent(); } refresh(); }
  function finishCurrent() { agent.runEpisode(); }
  function doMany(n: number) {
    stop();
    for (let i = 0; i < n && agent.episodes < MAX_EPISODES; i++) agent.runEpisode();
    refresh();
  }
  const PACE: Record<Speed, [number, number]> = { slow: [320, 0], fast: [100, 1], turbo: [50, 40] };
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
  function num(v: number, d = 3): string {
    if (v === Infinity) return '∞';
    if (v === -Infinity) return '−∞';
    const r = Math.round(v * 10 ** d) / 10 ** d;
    const t = Object.is(r, -0) ? '0' : String(parseFloat(r.toFixed(d)));
    return t.replace('-', '−');
  }
  const fx = (v: number, d = 3) => (Number.isFinite(v) ? v.toFixed(d).replace('-', '−') : num(v, d));
  const signed = (v: number, d = 2) => (Math.abs(v) < 0.5 * 10 ** -d ? '0' : (v > 0 ? '+' : '') + num(v, d));
  const pct = (p: number) => `${Math.round(p * 100)}%`;
  const alphaText = (k: number) => `2^${String(k).replace('-', '−')} = ${num(2 ** k, k >= -3 ? 3 : 5)}`;

  // ---- board ----
  const nA = $derived(nActions(world));
  const arrows = $derived(world === 'grid' ? ACTION_ARROWS : (['→', '←'] as const));
  const actNames = $derived(world === 'grid' ? ACTION_NAMES : (['right', 'left'] as const));
  const cellIds = $derived(world === 'grid' ? Array.from({ length: N_STATES }, (_, i) => i) : [0, 1, 2, CORRIDOR_GOAL]);
  const rowIdx = Array.from({ length: ROWS }, (_, i) => i);
  const kindOf = (s: number) => (world === 'grid' ? (s === GOAL ? 'goal' : s === PIT ? 'pit' : s === WALL ? 'wall' : 'free') : s === CORRIDOR_GOAL ? 'goal' : 'free');
  const tagOf = (s: number) => {
    if (world === 'corridor') return s === CORRIDOR_GOAL ? 'GOAL' : s === 0 ? 'START' : s === 1 ? 'SWITCHED' : '';
    return s === GOAL ? 'GOAL +1' : s === PIT ? 'PIT −1' : s === WALL ? 'WALL' : s === START ? 'START' : '';
  };
  const cellName = (s: number) => (world === 'grid' ? label(s) : `state ${s + 1}`);
  const isFree = (s: number) => kindOf(s) === 'free';
  const cur = $derived((void ver, agent.s));
  const n = $derived((void ver, agent.episodes));
  const steps = $derived((void ver, agent.steps));
  const last = $derived((void ver, agent.last));
  const inEpisode = $derived((void ver, agent.moves.length));
  const probsNow = $derived.by(() => {
    void ver;
    return cellIds.map((s) => (isFree(s) ? policyAt(world, agent.theta, s) : []));
  });
  const probsBefore = $derived.by(() => {
    void ver;
    return cellIds.map((s) => (isFree(s) ? policyAt(world, agent.thetaBefore, s) : []));
  });
  const idxOf = (s: number) => cellIds.indexOf(s);
  const exactNow = $derived.by(() => { void ver; return exactJ(world, agent.theta, world === 'grid' && slipOn ? SLIP : 0, world === 'grid' ? 0.9 : 1); });
  const jBest = $derived(bestJ(world, world === 'grid' && slipOn ? SLIP : 0, world === 'grid' ? 0.9 : 1));
  const thetaJson = $derived((void ver, JSON.stringify(Array.from(agent.theta, (v) => +v.toFixed(12)))));

  function onCellKey(e: KeyboardEvent) {
    const key = e.key;
    let target = sel;
    if (world === 'grid') {
      const a = ({ ArrowUp: 0, ArrowRight: 1, ArrowDown: 2, ArrowLeft: 3 } as Record<string, number>)[key];
      if (a === undefined) return;
      const r = Math.min(ROWS - 1, Math.max(0, rowOf(sel) + (a === 0 ? -1 : a === 2 ? 1 : 0)));
      const c = Math.min(COLS - 1, Math.max(0, colOf(sel) + (a === 3 ? -1 : a === 1 ? 1 : 0)));
      target = stateOf(r, c);
    } else {
      if (key !== 'ArrowRight' && key !== 'ArrowLeft') return;
      target = Math.min(2, Math.max(0, sel + (key === 'ArrowRight' ? 1 : -1)));
    }
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    sel = target;
    queueMicrotask(() => (document.querySelector(`[data-testid="pg-cell-${sel}"]`) as HTMLElement | null)?.focus());
  }

  // ---- the update of the biggest step of the last episode, in numbers ----
  const bigRow = $derived.by(() => {
    void ver;
    const l = last;
    if (!l || !l.rows.length) return null;
    let best = l.rows[0];
    for (const r of l.rows) if (Math.abs(r.scale) > Math.abs(best.scale) + 1e-15) best = r;
    return best;
  });
  const endText = (e: string) => (e === 'goal' ? 'the goal' : e === 'pit' ? 'the pit' : 'the time limit');
  const lines = $derived.by(() => {
    void ver;
    const l = last;
    if (inEpisode > 0) {
      const m = agent.moves[agent.moves.length - 1];
      const p = policyAt(world, agent.theta, m.s);
      return { head: `Episode ${n + 1}, step ${inEpisode}: in ${cellName(m.s)} the policy gave ${p.map((x, a) => `${arrows[a]} ${pct(x)}`).join(', ')}. It sampled ${arrows[m.a]} ${actNames[m.a]}${m.slid ? ' (the move slipped sideways)' : ''}, reached ${cellName(m.s2)} and got R = ${num(m.r, 2)}. Nothing is learned until the episode ends.`, upd: '', more: '' };
    }
    if (!l || !bigRow) return null;
    const r = bigRow;
    const g = world === 'grid' ? 0.9 : 1;
    const disc = g ** (r.t - 1);
    const dvec = r.pi.map((p, c) => r.scale * ((c === r.a ? 1 : 0) - p));
    const head = `Episode ${l.episode} ended in ${endText(l.end)} after ${l.steps} ${l.steps === 1 ? 'step' : 'steps'}, with return G₀ = ${num(l.G0, 3)}. Then the update ran over all its steps, in order. The biggest change came from step ${r.t}:`;
    const upd = `In ${cellName(r.s)} the policy was ${r.pi.map((x, c) => `${arrows[c]} ${num(x, 2)}`).join(', ')}, and it had taken ${arrows[r.a]}. G_t = ${num(r.G, 3)}${baseline ? `, baseline V = ${num(r.b, 3)}` : ', no baseline'}, so δ = ${num(r.delta, 3)}. Factor γ^t = ${num(disc, 3)}.`;
    const more = `Change of the preferences = α γ^t δ (e_A − π) = ${num(alphaOf(kExp), 5)} × ${num(disc, 3)} × ${num(r.delta, 3)} × (e_A − π) = (${dvec.map((x, c) => `${arrows[c]} ${signed(x, world === 'grid' ? 3 : 4)}`).join(', ')}).`;
    return { head, upd, more };
  });

  // ---- log of the last episode ----
  const log = $derived((void ver, last ? last.rows : []));
  let tableBox = $state<HTMLDivElement | null>(null);
  $effect(() => { void log.length; if (tableBox) tableBox.scrollTop = 0; });

  // ---- statistics ----
  const counts = $derived.by(() => {
    void ver;
    let goal = 0, pit = 0, limit = 0;
    for (const e of agent.ends) { if (e === 'goal') goal++; else if (e === 'pit') pit++; else limit++; }
    return { goal, pit, limit };
  });
  const avg = $derived((void ver, n > 0 ? agent.movingAverage(n, WINDOW) : null));

  // ---- learning curve of this run ----
  const W = 320, H = 128, L = 36, R = 10, T = 6, B = 32;
  const yr = $derived(world === 'grid' ? { min: -0.25, max: 1, ticks: [0, 0.5, 1] } : { min: -80, max: 0, ticks: [-60, -40, -20, 0] });
  const xmax = $derived(Math.max(100, n));
  const px = (i: number, xm: number) => L + ((W - L - R) * i) / xm;
  const py = (v: number) => T + ((H - T - B) * (yr.max - Math.max(yr.min, Math.min(yr.max, v)))) / (yr.max - yr.min);
  const curve = $derived.by(() => {
    void ver;
    if (n < 2) return '';
    const k = Math.min(n, 150);
    const pts: string[] = [];
    for (let j = 0; j < k; j++) {
      const i = Math.max(1, Math.round(1 + (j * (n - 1)) / Math.max(1, k - 1)));
      pts.push(`${px(i, xmax).toFixed(1)},${py(agent.movingAverage(i, WINDOW)).toFixed(1)}`);
    }
    return pts.join(' ');
  });
  const xticks = $derived([0, 0.5, 1].map((f) => Math.round((f * xmax) / 10) * 10));
  const fmtY = (y: number) => (y === 0 ? '0' : num(y, world === 'grid' ? 1 : 0));

  // ---- comparison over seeds ----
  type Cmp = { world: World; slip: number; episodes: number; mean: number[][]; sd: number[][]; last: { mean: number; se: number; sd: number }[]; alphas: number[] };
  let cmp = $state<Cmp | null>(null);
  let cmpBusy = $state(false);
  let cmpDone = $state(0);
  async function runCompare() {
    if (cmpBusy) return;
    stop();
    const w = world;
    const slip = w === 'grid' && slipOn ? SLIP : 0;
    const episodes = CMP_EPISODES[w];
    const base = defaultParams(w);
    const alphas = w === 'grid' ? [alphaOf(kExp), alphaOf(kExp)] : [2 ** -12, 2 ** -10];
    cmpBusy = true;
    cmpDone = 0;
    cmp = null;
    const curves: number[][][] = [[], []];
    const lastv: number[][] = [[], []];
    for (let seedNo = 1; seedNo <= SEEDS; seedNo++) {
      for (let m = 0; m < 2; m++) {
        const r = runSeed(w, seedNo, { ...base, alpha: alphas[m], baseline: m === 1, slip }, episodes, WINDOW);
        curves[m].push(r.curve);
        lastv[m].push(r.curve[episodes - 1]);
      }
      cmpDone = seedNo;
      await new Promise((res) => setTimeout(res, 0));
      if (world !== w) { cmpBusy = false; return; }
    }
    const mean: number[][] = [[], []];
    const sd: number[][] = [[], []];
    for (let m = 0; m < 2; m++) {
      for (let i = 0; i < episodes; i++) {
        const s = meanSd(curves[m].map((c) => c[i]));
        mean[m].push(s.mean);
        sd[m].push(s.sd);
      }
    }
    cmp = { world: w, slip, episodes, mean, sd, last: [0, 1].map((m) => meanSd(lastv[m])), alphas };
    cmpBusy = false;
  }
  const cpx = (i: number) => px(i, cmp ? cmp.episodes : 1);
  const bandPath = (m: number) => {
    if (!cmp) return '';
    const up: string[] = [], dn: string[] = [];
    for (let i = 0; i < cmp.episodes; i += 3) {
      up.push(`${cpx(i + 1).toFixed(1)},${py(cmp.mean[m][i] + cmp.sd[m][i]).toFixed(1)}`);
      dn.push(`${cpx(i + 1).toFixed(1)},${py(cmp.mean[m][i] - cmp.sd[m][i]).toFixed(1)}`);
    }
    return `M${up.join(' L')} L${dn.reverse().join(' L')} Z`;
  };
  const meanPath = (m: number) => (cmp ? cmp.mean[m].filter((_, i) => i % 3 === 0).map((v, j) => `${cpx(j * 3 + 1).toFixed(1)},${py(v).toFixed(1)}`).join(' ') : '');
  const cmpTicks = $derived(cmp ? [0, 0.5, 1].map((f) => Math.round(f * cmp!.episodes)) : []);

  // ---- detail of the selected cell ----
  const selFree = $derived(isFree(sel));
  const selProbs = $derived(selFree ? probsNow[idxOf(sel)] : []);
  const selBefore = $derived(selFree ? probsBefore[idxOf(sel)] : []);
  const selH = $derived((void ver, selFree ? Array.from({ length: nA }, (_, a) => agent.theta[thetaIndex(world, sel, a)]) : []));
  const barH = (p: number) => `${Math.max(3, Math.round(p * 100))}%`;
  const label4 = (s: number) => {
    if (!isFree(s)) return '';
    const p = probsNow[idxOf(s)];
    return `, probabilities ${p.map((x, a) => `${actNames[a]} ${pct(x)}`).join(', ')}`;
  };
</script>

<div class="widget pg" data-testid="pg-root" data-world={world} data-baseline={baseline} data-slip={slipOn} data-ep={n} data-steps={steps} data-playing={playing}
  data-lite={calm} data-seed={seed} data-k={kExp} data-theta={thetaJson} data-j={exactNow.toFixed(6)} data-jbest={jBest.toFixed(6)} data-state={cur}
  data-avg={avg === null ? '' : avg.toFixed(6)} data-goals={counts.goal} data-pits={counts.pit} data-limits={counts.limit} data-inep={inEpisode}
  data-cmp-done={cmp ? 'yes' : cmpBusy ? 'busy' : 'no'} data-cmp-none={cmp ? cmp.last[0].mean.toFixed(6) : ''} data-cmp-base={cmp ? cmp.last[1].mean.toFixed(6) : ''}
  data-cmp-sd-none={cmp ? cmp.last[0].sd.toFixed(6) : ''} data-cmp-sd-base={cmp ? cmp.last[1].sd.toFixed(6) : ''}>
  <div class="widget-row" role="group" aria-label="World">
    <button type="button" class="btn btn-small" class:active={world === 'grid'} aria-pressed={world === 'grid'} data-testid="pg-world-grid" onclick={() => setWorld('grid')}>Gridworld</button>
    <button type="button" class="btn btn-small" class:active={world === 'corridor'} aria-pressed={world === 'corridor'} data-testid="pg-world-corridor" onclick={() => setWorld('corridor')}>Short corridor</button>
  </div>
  <div class="widget-row" role="group" aria-label="Baseline and slip">
    <button type="button" class="btn btn-small" class:active={!baseline} aria-pressed={!baseline} data-testid="pg-base-off" onclick={() => setBaseline(false)}>No baseline</button>
    <button type="button" class="btn btn-small" class:active={baseline} aria-pressed={baseline} data-testid="pg-base-on" onclick={() => setBaseline(true)}>Learned baseline</button>
    {#if world === 'grid'}
      <button type="button" class="btn btn-small" class:active={slipOn} aria-pressed={slipOn} data-testid="pg-slip" onclick={() => { slipOn = !slipOn; reset(); }}>Slip: {slipOn ? 'on (20%)' : 'off'}</button>
    {/if}
  </div>

  <div class="board" class:corr={world === 'corridor'} role="group" aria-label={world === 'grid' ? 'Gridworld with the policy. Each cell shows the probability of each action as a bar. Row 0 is the top.' : 'Short corridor with the policy. The three states share one pair of preferences, so their bars are always equal.'}>
    {#each cellIds as s (s)}
      {@const k = kindOf(s)}
      {@const free = k === 'free'}
      {@const pr = free ? probsNow[idxOf(s)] : []}
      {@const pb = free ? probsBefore[idxOf(s)] : []}
      <button type="button" class="cell k-{k}" class:sel={s === sel} data-testid={`pg-cell-${s}`} data-agent={s === cur} data-p={free ? pr.map((x) => x.toFixed(6)).join(',') : ''}
        tabindex={s === sel || (!isFree(sel) && s === cellIds[0]) ? 0 : -1} aria-pressed={s === sel} onclick={() => (sel = s)} onkeydown={onCellKey}
        aria-label={`${cellName(s)}${tagOf(s) ? ', ' + tagOf(s) : ''}${label4(s)}${s === cur ? ', agent here' : ''}`}>
        <span class="tag">{tagOf(s)}</span>
        {#if s === cur}<i class="disc" aria-hidden="true"></i>{/if}
        {#if free}
          <span class="bars" aria-hidden="true">
            {#each pr as p, a (a)}
              <span class="col"><span class="bar" style={`height:${barH(p)}`}></span><span class="gh" style={`bottom:${Math.round(pb[a] * 100)}%`}></span></span>
            {/each}
          </span>
          <span class="arrs" aria-hidden="true">{#each pr as _, a (a)}<span>{arrows[a]}</span>{/each}</span>
        {:else}
          <span class="mid" aria-hidden="true">{#if k === 'goal'}&#9733;{:else if k === 'pit'}&#10005;{/if}</span>
        {/if}
      </button>
    {/each}
  </div>
  <ul class="legend" aria-label="Legend">
    <li><span class="sw bar"></span> probability now</li>
    <li><span class="sw tickk"></span> before last update</li>
    <li><i class="disc small"></i> agent</li>
  </ul>

  <div class="widget-row" role="group" aria-label="Run the agent">
    <button type="button" class="btn btn-small btn-primary" data-testid="pg-play" disabled={calm} onclick={togglePlay}>{playing ? 'Pause' : 'Play'}</button>
    <button type="button" class="btn btn-small" data-testid="pg-step" onclick={doStep}>Step</button>
    <button type="button" class="btn btn-small" data-testid="pg-episode" onclick={doEpisode}>Episode</button>
    <button type="button" class="btn btn-small" data-testid="pg-run100" onclick={() => doMany(100)}>+100 episodes</button>
    <button type="button" class="btn btn-small" data-testid="pg-reset" onclick={reset}>Reset</button>
    <button type="button" class="btn btn-small" data-testid="pg-newseed" onclick={newSeed}>New seed ({seed})</button>
  </div>
  <div class="widget-row" role="group" aria-label="Play speed">
    <span class="lab">Play speed</span>
    {#each ['slow', 'fast', 'turbo'] as sp (sp)}
      <button type="button" class="btn btn-small" class:active={speed === sp} aria-pressed={speed === sp} data-testid={`pg-speed-${sp}`}
        onclick={() => setSpeed(sp as Speed)}>{sp === 'slow' ? 'Slow: steps' : sp === 'fast' ? 'Fast: episodes' : 'Turbo'}</button>
    {/each}
  </div>
  {#if calm}<p class="widget-hint">Lite Mode or reduced motion is on, so there is no autoplay: use Step, Episode and +100 episodes.</p>{/if}

  <div class="eq" data-testid="pg-eq" aria-live={playing ? 'off' : 'polite'}>
    {#if lines}
      <p data-testid="pg-line-head">{lines.head}</p>
      {#if lines.upd}<p data-testid="pg-line-upd">{lines.upd}</p>{/if}
      {#if lines.more}<p data-testid="pg-line-more"><b>{lines.more}</b></p>{/if}
    {:else}
      <p data-testid="pg-line-head">No episode yet. Press <b>Step</b> for one action or <b>Episode</b> for a whole one: this box then shows the update with numbers. {world === 'corridor' ? 'Right starts unlikely (5%), a bad start.' : 'Every action starts at 25%.'}</p>
    {/if}
  </div>

  <details class="log" data-testid="pg-log">
    <summary>Updates of {last ? `episode ${last.episode}` : 'the last episode'} ({log.length} {log.length === 1 ? 'step' : 'steps'})</summary>
    <div class="tbl-wrap" bind:this={tableBox} tabindex="0" role="region" aria-label="Updates of the last episode (scrolls)">
      <table data-testid="pg-table">
        <thead><tr><th><i>t</i></th><th><i>S</i></th><th><i>A</i></th><th><i>G<sub>t</sub></i></th><th>δ</th><th>π(<i>A</i>)</th></tr></thead>
        <tbody>
          {#each log as r (r.t)}
            <tr data-testid="pg-row"><td>{r.t}</td><td>{cellName(r.s).replace('state ', '')}</td><td>{arrows[r.a]}</td><td>{num(r.G, 2)}</td><td>{num(r.delta, 2)}</td><td>{num(r.pi[r.a], 2)}</td></tr>
          {/each}
        </tbody>
      </table>
    </div>
    
  </details>

  <div class="sliders">
    <Slider label="Step size α = 2^k, k" bind:value={kExp} min={world === 'grid' ? -6 : -14} max={world === 'grid' ? 0 : -7} step={1} digits={0}
      format={(v) => `${String(v).replace('-', '−')}  (α = ${num(2 ** v, v >= -3 ? 3 : 5)})`} oninput={settingsChanged} />
  </div>
  <p class="widget-hint">Step size and baseline act from the next update; world and slip start over.</p>

  <div class="curve" data-testid="pg-curve">
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Learning curve of this run: the average return of the last ${WINDOW} episodes, after ${n} episodes${avg === null ? '' : `, now ${num(avg, 2)}`}. The dashed line is the best possible value of the start, ${num(jBest, 3)}.`}>
      {#each yr.ticks as y (y)}
        <line x1={L} x2={W - R} y1={py(y)} y2={py(y)} class="grid" />
        <text x={L - 4} y={py(y) + 3} text-anchor="end" class="tick">{fmtY(y)}</text>
      {/each}
      <line x1={L} x2={L} y1={T} y2={H - B} class="axis" />
      <line x1={L} x2={W - R} y1={py(jBest)} y2={py(jBest)} class="vstar" data-testid="pg-best-line" />
      {#if curve}<polyline points={curve} class="line" data-testid="pg-line" />{/if}
      {#each xticks as x, k (k)}<text x={px(x, xmax)} y={H - 19} text-anchor={k === 2 ? 'end' : 'middle'} class="tick">{x}</text>{/each}
      <text x={L + (W - L - R) / 2} y={H - 4} text-anchor="middle" class="tick">episodes</text>
    </svg>
    <p class="cap"><span class="key line"></span> average return of the last {WINDOW} episodes{world === 'grid' ? ' (discounted)' : ''} &nbsp; <span class="key dash"></span> best possible <i>J</i> = <b data-testid="pg-best">{num(jBest, world === 'grid' ? 4 : 3)}</b></p>
  </div>

  <table class="stats" data-testid="pg-stats">
    <tbody>
      <tr><th scope="row">Episodes, steps</th><td data-testid="pg-n">{n}, {steps}</td></tr>
      <tr><th scope="row">Average of last {WINDOW}</th><td data-testid="pg-avg">{avg === null ? '–' : num(avg, 3)}</td></tr>
      <tr><th scope="row">Ended: {world === 'grid' ? 'goal / pit / limit' : 'goal / limit'}</th><td data-testid="pg-ends">{world === 'grid' ? `${counts.goal} / ${counts.pit} / ${counts.limit}` : `${counts.goal} / ${counts.limit}`}</td></tr>
      <tr><th scope="row">Exact <i>J</i>(θ) now</th><td data-testid="pg-j">{num(exactNow, 3)}</td></tr>
    </tbody>
  </table>

  <div class="cmpbox">
    <p class="dtitle">Many seeds: {SEEDS} runs, {CMP_EPISODES[world]} episodes</p>
    <button type="button" class="btn btn-small btn-primary" data-testid="pg-compare" disabled={cmpBusy} onclick={runCompare}>{cmpBusy ? `Running seed ${cmpDone} of ${SEEDS}…` : 'Compare no baseline and baseline'}</button>
    <p class="widget-hint">{world === 'grid' ? 'Both use the slider’s step size.' : 'α = 2^−12 without a baseline, 2^−10 with one.'}{cmp ? ` Last result: α = ${cmp.alphas.map((a) => num(a, a >= 0.01 ? 3 : 5)).join(' and ')}.` : ''}</p>
    {#if cmp}
      <div class="curve" data-testid="pg-cmp-chart">
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Average return over ${SEEDS} seeds. Without a baseline the last-${WINDOW}-episode average ends at ${num(cmp.last[0].mean, 3)} with spread ${num(cmp.last[0].sd, 3)}; with a baseline ${num(cmp.last[1].mean, 3)} with spread ${num(cmp.last[1].sd, 3)}.`}>
          {#each yr.ticks as y (y)}
            <line x1={L} x2={W - R} y1={py(y)} y2={py(y)} class="grid" />
            <text x={L - 4} y={py(y) + 3} text-anchor="end" class="tick">{fmtY(y)}</text>
          {/each}
          <line x1={L} x2={L} y1={T} y2={H - B} class="axis" />
          <line x1={L} x2={W - R} y1={py(jBest)} y2={py(jBest)} class="vstar" />
          <path d={bandPath(0)} class="band none" />
          <path d={bandPath(1)} class="band base" />
          <polyline points={meanPath(0)} class="line none" />
          <polyline points={meanPath(1)} class="line base" />
          {#each cmpTicks as x, k (k)}<text x={cpx(x)} y={H - 19} text-anchor={k === 2 ? 'end' : 'middle'} class="tick">{x}</text>{/each}
          <text x={L + (W - L - R) / 2} y={H - 4} text-anchor="middle" class="tick">episodes</text>
        </svg>
        <p class="cap"><span class="key line none"></span> no baseline &nbsp; <span class="key line"></span> learned baseline &nbsp; band: ± 1 standard deviation over {SEEDS} seeds</p>
        <table class="stats">
          <tbody>
            <tr><th scope="row">No baseline, last {WINDOW}: mean ± standard error</th><td data-testid="pg-cmp-t-none">{fx(cmp.last[0].mean)} ± {fx(cmp.last[0].se)}</td></tr>
            <tr><th scope="row">Baseline, last {WINDOW}: mean ± standard error</th><td data-testid="pg-cmp-t-base">{fx(cmp.last[1].mean)} ± {fx(cmp.last[1].se)}</td></tr>
          </tbody>
        </table>
        
      </div>
    {/if}
  </div>

  <div class="detail" data-testid="pg-detail">
    <p class="dtitle">{world === 'grid' ? `Cell ${label(sel)}${tagOf(sel) ? `, ${tagOf(sel)}` : ''}` : `Corridor state ${sel + 1}`}: policy and preferences</p>
    {#if selFree}
      <table class="qt">
        <thead><tr><th></th>{#each selProbs as _, a (a)}<th aria-label={actNames[a]}>{arrows[a]}</th>{/each}</tr></thead>
        <tbody>
          <tr data-testid="pg-detail-p"><th scope="row">π now</th>{#each selProbs as p, a (a)}<td class:best={p === Math.max(...selProbs)}>{num(p, 3)}</td>{/each}</tr>
          <tr><th scope="row">π before</th>{#each selBefore as p, a (a)}<td>{num(p, 3)}</td>{/each}</tr>
          <tr><th scope="row">pref. <i>h</i></th>{#each selH as h, a (a)}<td>{num(h, 3)}</td>{/each}</tr>
        </tbody>
      </table>
      <p class="widget-hint">Tap a cell or use the arrow keys to inspect it.{world === 'corridor' ? ' The three states share their preferences.' : ''}</p>
    {:else}
      <p class="widget-hint">{sel === WALL && world === 'grid' ? 'The wall can never be entered.' : 'A terminal cell has no actions.'}</p>
    {/if}
  </div>
</div>

<style>
  .widget-row .active { border-color: var(--accent); background: var(--accent-soft); }
  .lab { font-size: 0.88rem; font-weight: 600; align-self: center; }
  .board { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 3px; margin: 0.5rem auto 0.2rem; max-width: 24rem; }
  .board.corr .cell { aspect-ratio: 0.75; }
  .cell { position: relative; display: flex; flex-direction: column; align-items: center; justify-content: space-between; aspect-ratio: 0.88; min-width: 0; padding: 0.15rem 0.1rem 0.15rem;
    border: 2px solid var(--border); border-radius: 8px; background: var(--bg-elev); color: var(--text); font: inherit; cursor: pointer; }
  .cell:focus-visible { outline: 3px solid var(--accent); outline-offset: 1px; }
  .cell.k-goal { background: color-mix(in srgb, var(--c-good) 22%, var(--bg-elev)); border-color: var(--c-good); }
  .cell.k-pit { background: color-mix(in srgb, var(--c-bad) 20%, var(--bg-elev)); border-color: var(--c-bad); }
  .cell.k-wall { background: repeating-linear-gradient(45deg, var(--c-neutral) 0 3px, var(--bg-sunken) 3px 8px); border-color: var(--c-neutral); }
  .cell.sel { border-style: dashed; border-color: var(--accent); box-shadow: 0 0 0 2px var(--accent); }
  .cell[data-agent='true'] { border-color: var(--c-value); border-width: 3px; padding: 0.1rem 0.05rem 0.1rem; }
  .tag { font-size: 0.56rem; font-weight: 700; letter-spacing: 0.01em; line-height: 1.1; min-height: 0.7rem; white-space: nowrap; align-self: flex-start; }
  .k-wall .tag { background: var(--bg-elev); padding: 0 0.2rem; border-radius: 3px; align-self: center; }
  .k-goal .tag, .k-pit .tag { align-self: center; }
  .mid { font-size: 1.35rem; line-height: 1; display: flex; align-items: center; justify-content: center; flex: 1; }
  .k-goal .mid { color: var(--c-good); }
  .k-pit .mid { color: var(--c-bad); }
  .bars { display: flex; gap: 2px; align-items: stretch; justify-content: center; width: 100%; flex: 1; min-height: 0; padding: 0 0.1rem; }
  .col { position: relative; flex: 1; display: flex; align-items: flex-end; min-width: 0; border-bottom: 1px solid var(--c-axis); }
  .bar { display: block; width: 100%; background: var(--c-value); border-radius: 2px 2px 0 0; }
  .gh { position: absolute; left: -1px; right: -1px; height: 0; border-top: 2px solid var(--c-grad); pointer-events: none; }
  .arrs { display: flex; width: 100%; padding: 0 0.1rem; font-size: 0.78rem; line-height: 1.1; }
  .arrs span { flex: 1; text-align: center; }
  .disc { position: absolute; top: 3px; right: 3px; width: 0.8rem; height: 0.8rem; border-radius: 50%; background: var(--c-value); border: 2px solid var(--bg-elev); box-shadow: 0 0 0 1px var(--c-value); }
  .disc.small { position: static; display: inline-block; vertical-align: middle; }
  .legend { list-style: none; margin: 0.3rem 0 0.4rem; padding: 0; display: flex; flex-wrap: wrap; gap: 0.1rem 0.9rem; font-size: 0.8rem; }
  .sw { display: inline-block; width: 0.8rem; height: 1rem; border-radius: 2px; vertical-align: middle; }
  .sw.bar { background: var(--c-value); }
  .sw.tickk { width: 1.2rem; height: 0; border-top: 3px solid var(--c-grad); }
  .eq { border: 2px solid var(--accent); border-radius: 8px; padding: 0.2rem 0.7rem 0.3rem; margin: 0.5rem 0; background: var(--accent-soft); font-size: 0.9rem; font-variant-numeric: tabular-nums; }
  .eq p { margin: 0.35rem 0; overflow-wrap: anywhere; }
  .log summary { cursor: pointer; font-size: 0.88rem; font-weight: 600; padding: 0.3rem 0; }
  .tbl-wrap { max-height: 10rem; overflow: auto; border: 1px solid var(--border); border-radius: 6px; margin: 0.4rem 0 0.1rem; }
  .tbl-wrap table { width: 100%; border-collapse: collapse; font-size: 0.82rem; font-variant-numeric: tabular-nums; }
  .tbl-wrap th { background: var(--bg-sunken); text-align: left; padding: 0.15rem 0.3rem; position: sticky; top: 0; }
  .tbl-wrap td { padding: 0.12rem 0.3rem; border-top: 1px solid var(--c-grid); white-space: nowrap; }
  .sliders { display: grid; gap: 0.3rem; margin: 0.5rem 0 0.2rem; }
  .curve { margin: 0.6rem 0 0.2rem; }
  svg { width: 100%; max-width: 30rem; height: auto; display: block; }
  .grid { stroke: var(--c-grid); stroke-width: 1; }
  .axis { stroke: var(--c-axis); stroke-width: 1; }
  text.tick { fill: var(--text-muted); font-size: 10px; }
  .line { fill: none; stroke: var(--c-value); stroke-width: 2.5; stroke-linejoin: round; }
  .line.none { stroke: var(--c-second); stroke-dasharray: 7 3; }
  .band { stroke: none; }
  .band.base { fill: color-mix(in srgb, var(--c-value) 22%, transparent); }
  .band.none { fill: color-mix(in srgb, var(--c-second) 18%, transparent); }
  .vstar { stroke: var(--c-good); stroke-width: 2; stroke-dasharray: 2 4; }
  .cap { font-size: 0.82rem; margin: 0.2rem 0; }
  .key { display: inline-block; width: 1.4rem; height: 0; border-top: 3px solid var(--c-value); vertical-align: middle; }
  .key.none { border-top: 3px dashed var(--c-second); }
  .key.dash { border-top: 3px dotted var(--c-good); }
  .stats { width: 100%; border-collapse: collapse; font-size: 0.85rem; margin: 0.4rem 0; font-variant-numeric: tabular-nums; }
  .stats th, .stats td { padding: 0.1rem 0.4rem; border-bottom: 1px solid var(--c-grid); }
  .stats th { text-align: left; font-weight: 400; }
  .stats td { text-align: right; font-weight: 700; white-space: nowrap; }
  .cmpbox { border-top: 1px dashed var(--border); margin-top: 0.5rem; padding-top: 0.3rem; }
  .detail { border-top: 1px dashed var(--border); margin-top: 0.4rem; padding-top: 0.3rem; font-size: 0.9rem; }
  .dtitle { margin: 0.2rem 0; font-weight: 600; }
  .qt { width: 100%; border-collapse: collapse; font-variant-numeric: tabular-nums; }
  .qt th, .qt td { padding: 0.2rem 0.3rem; border-bottom: 1px solid var(--c-grid); text-align: right; }
  .qt thead th { font-size: 1.1rem; }
  .qt th:first-child { text-align: left; }
  .qt td.best { font-weight: 800; text-decoration: underline; }
</style>
