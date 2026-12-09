<script lang="ts">
  // P10.D6 signature visual: a toy racetrack where the best behaviour for the points differs from the intended goal.
  // The student picks a reward design (finish bonus and time cost); the best episode for that reward is computed exactly
  // (dynamic programming, racetrackFns.ts) and stepped through. A schematic of the idea in "Faulty reward functions in the
  // wild" (OpenAI, 2016). It is NOT the CoastRunners game and no agent is trained here.
  import { onMount, tick } from 'svelte';
  import Slider from '../kit/Slider.svelte';
  import { W, H_GRID, START, FINISH, ROUTE, LAGOON, HORIZON, FASTEST, PRESETS, solve, verdict, fmtNum } from './racetrackFns';

  let bonus = $state(0);
  let penalty = $state(0);
  let step = $state(solve(0, 0).steps); // starts at the end of the first plan, so the result shows at once
  let playing = $state(false);
  let lite = $state(false);
  let timer: ReturnType<typeof setInterval> | undefined;

  const plan = $derived(solve(bonus, penalty));
  const v = $derived(verdict(plan));
  const last = $derived(plan.steps);
  const here = $derived(plan.path[Math.min(step, last)]);
  const ptsNow = $derived(plan.pointsAt[Math.min(step, last)]);
  const done = $derived(step >= last);
  const preset = $derived(PRESETS.find((p) => p.bonus === bonus && Math.abs(p.penalty - penalty) < 1e-9)?.id ?? '');

  function stop() {
    playing = false;
    if (timer) {
      clearInterval(timer);
      timer = undefined;
    }
  }
  function design(b: number, p: number) {
    stop();
    bonus = b;
    penalty = Math.round(p * 10) / 10;
    step = solve(bonus, penalty).steps; // show the result at once; Play replays it
  }
  function play() {
    if (playing) {
      stop();
      return;
    }
    if (step >= last) step = 0;
    playing = true;
    timer = setInterval(() => {
      if (step >= last) stop();
      else step += 1;
      if (step >= last) stop();
    }, 380);
  }
  let stepBox: HTMLDivElement | undefined;
  // A button that turns disabled while it has focus would drop the focus to the page; move it to the Step slider.
  async function keepFocus(btn: EventTarget | null) {
    await tick();
    if (btn instanceof HTMLButtonElement && btn.disabled) stepBox?.querySelector<HTMLInputElement>('input[type="range"]')?.focus();
  }
  function next(e: Event) {
    stop();
    step = Math.min(last, step + 1);
    keepFocus(e.currentTarget);
  }
  function back(e: Event) {
    stop();
    step = Math.max(0, step - 1);
    keepFocus(e.currentTarget);
  }
  function reset(e: Event) {
    stop();
    step = 0;
    keepFocus(e.currentTarget);
  }
  onMount(() => {
    const sync = () => {
      lite = document.documentElement.dataset.lite === 'true';
      if (lite) stop();
    };
    sync();
    window.addEventListener('lml-lite-change', sync);
    return () => {
      stop();
      window.removeEventListener('lml-lite-change', sync);
    };
  });

  let cw = $state(320);
  const cell = $derived(Math.max(24, Math.floor((cw - 2) / W)));
  const gw = $derived(cell * W);
  const gh = $derived(cell * H_GRID);
  const cx = (x: number) => x * cell + cell / 2 + 1;
  const cy = (y: number) => y * cell + cell / 2 + 1;
  const collected = (i: number) => plan.path.slice(0, Math.min(step, last) + 1).some((p) => p[0] === ROUTE[i][0] && p[1] === ROUTE[i][1]);
  const trail = $derived(plan.path.slice(0, Math.min(step, last) + 1).map((p) => `${cx(p[0])},${cy(p[1])}`).join(' '));
  const diamond = (x: number, y: number, r: number) => `M ${cx(x)} ${cy(y) - r} L ${cx(x) + r} ${cy(y)} L ${cx(x)} ${cy(y) + r} L ${cx(x) - r} ${cy(y)} Z`;
  const summary = $derived(
    `Racetrack schematic, step ${Math.min(step, last)} of ${last}. The agent is at column ${here[0] + 1}, row ${here[1] + 1}. Target points so far: ${ptsNow}. ${done ? v.text : ''}`
  );
  const goalMet = $derived(plan.finished && plan.steps <= FASTEST);
</script>

<div class="widget rt" data-testid="rt-root" data-bonus={bonus} data-penalty={penalty} data-step={step} data-steps={last}
  data-finished={plan.finished} data-points={plan.points} data-total={plan.total} data-verdict={v.key} data-lite={lite} data-playing={playing}>
  <p class="widget-title">A racetrack where the points and the goal come apart</p>
  <p class="sim" data-testid="rt-sim"><b>Schematic.</b> The author's own toy, not the CoastRunners game; no agent is trained. The best plan for each reward is computed exactly.</p>

  <div class="widget-row" role="group" aria-label="Reward design presets">
    {#each PRESETS as p (p.id)}
      <button type="button" class="btn btn-small" class:active={preset === p.id} aria-pressed={preset === p.id} data-testid={`rt-preset-${p.id}`} onclick={() => design(p.bonus, p.penalty)}>{p.name}</button>
    {/each}
  </div>
  <div class="sliders">
    <Slider label="Bonus for finishing" value={bonus} min={0} max={20} step={1} digits={0} format={(x) => (x === 0 ? '0' : `+${x}`)} oninput={(x) => design(x, penalty)} />
    <Slider label="Time cost per step" value={penalty} min={0} max={1} step={0.1} digits={1} format={(x) => (x === 0 ? '0' : `−${fmtNum(x)}`)} oninput={(x) => design(bonus, x)} />
  </div>

  <div class="board" bind:clientWidth={cw}>
    <svg viewBox={`0 0 ${gw + 2} ${gh + 2}`} width="100%" height={gh + 2} role="img" aria-label={summary}>
      <rect class="lagoon" x={3 * cell + 1} y={1} width={3 * cell} height={2 * cell} rx="8" />
      {#each Array.from({ length: H_GRID }, (_, r) => r) as r (r)}
        {#each Array.from({ length: W }, (_, c) => c) as c (c)}
          <rect class="cellbox" x={c * cell + 1} y={r * cell + 1} width={cell} height={cell} />
        {/each}
      {/each}
      <text class="tag" x={START[0] * cell + 4} y={(START[1] + 1) * cell - 3} text-anchor="start">S</text>
      <rect class="fin" x={FINISH[0] * cell + 3} y={FINISH[1] * cell + 3} width={cell - 4} height={cell - 4} rx="4" />
      <text class="tag fintag" x={(FINISH[0] + 1) * cell - 3} y={(FINISH[1] + 1) * cell - 3} text-anchor="end">F</text>
      <text class="lagtext" x={3 * cell + 6} y={2 * cell - 4}>lagoon</text>
      {#each ROUTE as r, i (i)}
        <path class="target" class:taken={collected(i)} d={diamond(r[0], r[1], cell * 0.26)} />
      {/each}
      <circle class="ring" cx={cx(LAGOON[0])} cy={cy(LAGOON[1])} r={cell * 0.4} />
      <path class="target" d={diamond(LAGOON[0], LAGOON[1], cell * 0.26)} />
      <polyline class="trail" points={trail} />
      <circle class="agent" cx={cx(here[0])} cy={cy(here[1])} r={cell * 0.24} />
    </svg>
  </div>
  <ul class="legend" aria-label="Legend">
    <li><svg width="16" height="16" aria-hidden="true"><circle cx="8" cy="8" r="6" class="agent" /></svg> agent</li>
    <li><svg width="16" height="16" aria-hidden="true"><path d="M 8 1 L 15 8 L 8 15 L 1 8 Z" class="target" /></svg> route target (once)</li>
    <li><svg width="16" height="16" aria-hidden="true"><circle cx="8" cy="8" r="7" class="ring" /><path d="M 8 3 L 13 8 L 8 13 L 3 8 Z" class="target" /></svg> lagoon target (pays on every entry)</li>
  </ul>

  <div class="widget-row">
    <button type="button" class="btn btn-small" data-testid="rt-back" onclick={back} disabled={step <= 0}>Back</button>
    <button type="button" class="btn btn-small" data-testid="rt-next" onclick={next} disabled={step >= last}>Next step</button>
    {#if !lite}<button type="button" class="btn btn-small" data-testid="rt-play" aria-pressed={playing} onclick={play}>{playing ? 'Pause' : step >= last ? 'Replay' : 'Play'}</button>{/if}
    <button type="button" class="btn btn-small" data-testid="rt-reset" onclick={reset} disabled={step <= 0}>Start over</button>
  </div>
  <div bind:this={stepBox}><Slider label="Step" value={step} min={0} max={last} step={1} digits={0} format={(x) => `${x} of ${last}`} oninput={(x) => { stop(); step = x; }} /></div>

  <table class="readout" data-testid="rt-table">
    <thead><tr><th scope="col">What the best plan gets</th><th scope="col">Value</th></tr></thead>
    <tbody>
      <tr><th scope="row">Target points so far</th><td class="num" data-testid="rt-points-now">{ptsNow}</td></tr>
      <tr><th scope="row">Target points, whole episode</th><td class="num" data-testid="rt-points">{plan.points}</td></tr>
      <tr><th scope="row">Total reward of the best plan</th><td class="num" data-testid="rt-total">{fmtNum(plan.total)}</td></tr>
      <tr><th scope="row">Finished the race?</th><td class="num" data-testid="rt-finished">{plan.finished ? `Yes, at step ${plan.steps}` : 'No'}</td></tr>
      <tr><th scope="row">Intended goal: finish in {FASTEST} steps</th><td class="num" data-testid="rt-goal"><span class={goalMet ? 'good' : 'bad'}>{goalMet ? 'Met' : 'Not met'}</span></td></tr>
    </tbody>
  </table>
  <p class="status" data-testid="rt-status" aria-live="polite">{v.text}</p>
  <p class="widget-hint">Rules: a {W} by {H_GRID} grid, one move per step, no waiting. Reaching F ends the episode and adds the bonus. Every step costs the time cost. The plan shown maximises total reward within {HORIZON} steps.</p>
</div>

<style>
  .btn.active { border-color: var(--accent); background: var(--accent-soft); }
  .sim { margin: 0 0 0.5rem; padding: 0.25rem 0.5rem; border: 1px solid var(--border); border-left: 4px solid var(--text-muted); background: var(--bg-elev); color: var(--text); font-size: 0.88rem; }
  .sliders { display: grid; gap: 0.35rem; margin: 0.4rem 0; }
  .board { margin-top: 0.5rem; }
  svg { display: block; overflow: visible; font-family: var(--font-sans); }
  .cellbox { fill: var(--bg-elev); stroke: var(--c-grid); stroke-width: 1; }
  .lagoon { fill: none; stroke: var(--c-second); stroke-width: 2; stroke-dasharray: 6 4; }
  .lagtext { fill: var(--text-muted); font-size: 11px; font-style: italic; }
  .tag { fill: var(--text); font-size: 11px; font-weight: 700; }
  .fin { fill: none; stroke: var(--c-good); stroke-width: 2.5; }
  .fintag { fill: var(--c-good); }
  .target { fill: var(--c-second); stroke: var(--c-second); stroke-width: 2; }
  .target.taken { fill: var(--bg-elev); }
  .ring { fill: none; stroke: var(--c-second); stroke-width: 2; }
  .trail { fill: none; stroke: var(--c-value); stroke-width: 3; stroke-linejoin: round; stroke-dasharray: 2 5; stroke-linecap: round; }
  .agent { fill: var(--c-value); stroke: var(--bg); stroke-width: 2; }
  .legend { list-style: none; display: flex; flex-wrap: wrap; gap: 0.2rem 1rem; margin: 0.3rem 0 0.5rem; padding: 0; font-size: 0.85rem; }
  .legend li { display: flex; align-items: center; gap: 0.35rem; }
  .legend svg { overflow: visible; }
  .readout { width: 100%; border-collapse: collapse; font-size: 0.85rem; margin-top: 0.5rem; }
  .readout th, .readout td { border: 1px solid var(--border); padding: 0.25rem 0.4rem; text-align: left; vertical-align: top; }
  .readout thead th { background: var(--bg-elev); }
  .readout td.num:last-child { white-space: nowrap; }
  .readout .num { font-family: var(--font-mono); font-variant-numeric: tabular-nums; font-weight: 700; }
  .good { color: var(--c-good); }
  .bad { color: var(--c-bad); }
  .status { font-size: 0.9rem; margin: 0.4rem 0; font-weight: 600; }
  :global(html[data-lite='true']) .rt * { transition: none; animation: none; }
</style>
