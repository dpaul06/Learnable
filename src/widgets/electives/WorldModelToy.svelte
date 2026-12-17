<script lang="ts">
  // P11.11: a point mass in a square arena. Imagine tab: roll a linear world model forward "in imagination" for H steps
  // next to the true world and watch the gap grow. Plan tab: a random-shooting planner (and its replanning version,
  // MPC) picks pushes using the model or the true simulator; with a rock in the arena the model-based plan walks
  // straight through the rock. The maths is in worldToy.ts; the model was fitted by scripts/p11-11-make-data.py.
  import Slider from '../kit/Slider.svelte';
  import {
    START, GOAL, GOAL_R, ROCK, PROGRAMS, T_EP, H_MAX, N_A, N_B, ONE_STEP_RMSE_A, N_CAND, H_PLAN,
    stepper, rollout, episode, dist, type Kind, type Mode, type State,
  } from './worldToy';

  let tab = $state<'imagine' | 'plan'>('imagine');
  let rock = $state(true);
  let data = $state<'A' | 'B'>('A');
  let prog = $state(0);
  let H = $state(15);
  let planner = $state<'model' | 'true'>('model');
  let mode = $state<Mode>('mpc');
  let seed = $state(0);
  let t = $state(0);
  let resetBtn: HTMLButtonElement | null = $state(null);

  const f2 = (v: number) => { const s = (Math.round(v * 100) / 100).toFixed(2); return s === '-0.00' ? '0.00' : s; };

  // ---- imagine ----
  const acts = $derived(PROGRAMS[prog].acts);
  const trueRoll = $derived(rollout(stepper('true', rock), START, acts));
  const modelRoll = $derived(rollout(stepper(data, rock), START, acts));
  const gaps = $derived(trueRoll.map((s, i) => Math.hypot(s[0] - modelRoll[i][0], s[1] - modelRoll[i][1])));
  const gapNow = $derived(gaps[H]);

  // ---- plan ----
  const kind = $derived<Kind>(planner === 'true' ? 'true' : data);
  const ep = $derived(episode(kind, rock, mode, seed));
  const pathNow = $derived(ep.path[t]);
  const planNow = $derived(mode === 'open' ? ep.plans[0] : ep.plans[Math.min(t, T_EP - 1)]);
  const planStart = $derived(mode === 'open' ? 0 : Math.min(t, T_EP - 1));
  const dNow = $derived(dist(pathNow));
  const dMin = $derived(Math.min(...ep.path.slice(0, t + 1).map(dist)));
  const planEndDist = $derived(dist(planNow[planNow.length - 1]));
  const done = $derived(t >= T_EP);

  function setT(n: number) { t = Math.max(0, Math.min(T_EP, n)); }
  function pick(fn: () => void) { fn(); t = 0; }
  function runAll() { setT(T_EP); queueMicrotask(() => resetBtn?.focus()); }

  // ---- drawing ----
  const PW = 336, S = 28;
  const px = (x: number) => (Math.max(-0.9, Math.min(10.9, x)) + 1) * S;
  const py = (y: number) => (11 - Math.max(-0.9, Math.min(10.9, y))) * S;
  const pts = (p: (State | number[])[], from = 0, to = p.length - 1) => p.slice(from, to + 1).map((s) => `${px(s[0]).toFixed(1)},${py(s[1]).toFixed(1)}`).join(' ');

  // chart
  const CW = 326, CH = 120, CL = 34, CR = 10, CT = 8, CB = 28;
  const cx = (i: number, n: number) => CL + ((CW - CL - CR) * i) / n;
  const cyG = (v: number) => CH - CB - ((CH - CT - CB) * Math.min(v, 8)) / 8;
  const cyD = (v: number) => CH - CB - ((CH - CT - CB) * Math.min(v, 7)) / 7;
  const lin = (vals: number[], n: number, f: (v: number) => number, from = 0, to = vals.length - 1, shift = 0) =>
    vals.slice(from, to + 1).map((v, i) => `${cx(i + from + shift, n).toFixed(1)},${f(v).toFixed(1)}`).join(' ');

  const planDists = $derived(planNow.map(dist));
  const planPts = $derived(planDists.map((v, i) => [planStart + i, v]).filter(([i]) => i <= T_EP).map(([i, v]) => `${cx(i, T_EP).toFixed(1)},${cyD(v).toFixed(1)}`).join(' '));
  const trueDists = $derived(ep.path.map(dist));
  const imagLabel = $derived(`${data === 'A' ? 'model A' : 'model B'}`);
  const statusImagine = $derived(
    `After ${H} step${H === 1 ? '' : 's'}: true position (${f2(trueRoll[H][0])}, ${f2(trueRoll[H][1])}), imagined (${f2(modelRoll[H][0])}, ${f2(modelRoll[H][1])}). Gap ${f2(gapNow)}. One-step error of model A on fresh random play: ${ONE_STEP_RMSE_A.toFixed(3)}.`,
  );
  const statusPlan = $derived(
    `Step ${t} of ${T_EP}. Distance to the goal ${f2(dNow)}; closest so far ${f2(dMin)}. The current plan ${t === 0 || mode === 'mpc' ? 'imagines' : 'imagined'} ending ${f2(planEndDist)} from the goal${mode === 'mpc' ? ` in ${H_PLAN} steps` : ` in ${T_EP} steps`}.${done ? (dMin <= GOAL_R ? ' It came within the goal circle.' : ' It never came within the goal circle.') : ''}`,
  );
  const ariaImagine = $derived(
    `Arena with ${rock ? 'a rock' : 'no rock'}. Push program ${PROGRAMS[prog].label}. After ${H} steps the true point is at (${f2(trueRoll[H][0])}, ${f2(trueRoll[H][1])}) and the imagined point at (${f2(modelRoll[H][0])}, ${f2(modelRoll[H][1])}), a gap of ${f2(gapNow)}.`,
  );
  const ariaPlan = $derived(
    `Arena with ${rock ? 'a rock' : 'no rock'}. After ${t} steps the true point is at (${f2(pathNow[0])}, ${f2(pathNow[1])}), ${f2(dNow)} from the goal at (8, 5). The current imagined plan ends ${f2(planEndDist)} from the goal.`,
  );
</script>

<div class="widget wm" data-testid="wm-root" data-tab={tab} data-rock={rock} data-data={data} data-prog={prog} data-h={H}
  data-gap={gapNow} data-planner={planner} data-mode={mode} data-seed={seed} data-t={t} data-dist={dNow} data-min={dMin}
  data-pred={planEndDist}>
  <div class="widget-row" role="group" aria-label="View">
    <button type="button" class="btn" class:active={tab === 'imagine'} aria-pressed={tab === 'imagine'} data-testid="wm-tab-imagine" onclick={() => (tab = 'imagine')}>Imagine</button>
    <button type="button" class="btn" class:active={tab === 'plan'} aria-pressed={tab === 'plan'} data-testid="wm-tab-plan" onclick={() => (tab = 'plan')}>Plan</button>
  </div>
  <div class="widget-row" role="group" aria-label="The true world">
    <span class="lbl">World</span>
    <button type="button" class="btn" class:active={!rock} aria-pressed={!rock} data-testid="wm-free" onclick={() => pick(() => (rock = false))}>Open arena</button>
    <button type="button" class="btn" class:active={rock} aria-pressed={rock} data-testid="wm-rock" onclick={() => pick(() => (rock = true))}>With a rock</button>
  </div>
  <div class="widget-row" role="group" aria-label="Data the model was fitted on">
    <span class="lbl">Model data</span>
    <button type="button" class="btn" class:active={data === 'A'} aria-pressed={data === 'A'} data-testid="wm-data-a" onclick={() => pick(() => (data = 'A'))}>A: near the start</button>
    <button type="button" class="btn" class:active={data === 'B'} aria-pressed={data === 'B'} data-testid="wm-data-b" onclick={() => pick(() => (data = 'B'))}>B: whole arena</button>
  </div>

  <p class="cap" data-testid="wm-data-note">Data B is random play from everywhere in the world chosen above (the rock included, if present). Both models are linear, with one average drag.</p>

  {#if tab === 'imagine'}
    <div class="widget-row" role="group" aria-label="Push program">
      <span class="lbl">Pushes</span>
      {#each PROGRAMS as p, i (p.key)}
        <button type="button" class="btn" class:active={prog === i} aria-pressed={prog === i} data-testid={`wm-prog-${p.key}`} onclick={() => (prog = i)}>{p.label}</button>
      {/each}
    </div>
    <div class="sl"><Slider label="Imagine for H steps" bind:value={H} min={1} max={H_MAX} step={1} digits={0} /></div>
  {:else}
    <div class="widget-row" role="group" aria-label="What the planner thinks in">
      <span class="lbl">Planner uses</span>
      <button type="button" class="btn" class:active={planner === 'model'} aria-pressed={planner === 'model'} data-testid="wm-planner-model" onclick={() => pick(() => (planner = 'model'))}>The linear model</button>
      <button type="button" class="btn" class:active={planner === 'true'} aria-pressed={planner === 'true'} data-testid="wm-planner-true" onclick={() => pick(() => (planner = 'true'))}>The true simulator</button>
    </div>
    <div class="widget-row" role="group" aria-label="When the planner plans">
      <span class="lbl">Plans</span>
      <button type="button" class="btn" class:active={mode === 'mpc'} aria-pressed={mode === 'mpc'} data-testid="wm-mpc" onclick={() => pick(() => (mode = 'mpc'))}>Again every step</button>
      <button type="button" class="btn" class:active={mode === 'open'} aria-pressed={mode === 'open'} data-testid="wm-open" onclick={() => pick(() => (mode = 'open'))}>Once, then act</button>
    </div>
    <div class="widget-row">
      <button type="button" class="btn btn-primary" data-testid="wm-step" disabled={done} onclick={() => setT(t + 1)}>Step ▶</button>
      <button type="button" class="btn" data-testid="wm-ten" disabled={done} onclick={() => setT(t + 10)}>+10 steps</button>
      <button type="button" class="btn" data-testid="wm-run" disabled={done} onclick={runAll}>Run to end</button>
      <button type="button" class="btn" data-testid="wm-reset" bind:this={resetBtn} onclick={() => setT(0)}>Reset</button>
      <button type="button" class="btn" data-testid="wm-seed" onclick={() => pick(() => (seed = (seed + 1) % 100))}>New random draw</button>
      <span class="lbl" data-testid="wm-seed-label">draw {seed + 1} of 100</span>
    </div>
  {/if}

  <svg class="arena" viewBox={`0 0 ${PW} ${PW}`} role="img" data-testid="wm-arena" aria-label={tab === 'imagine' ? ariaImagine : ariaPlan}>
    <defs>
      <pattern id="wm-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <line x1="0" y1="0" x2="0" y2="6" class="hatch" />
      </pattern>
    </defs>
    <rect class="outside" x="0" y="0" width={PW} height={PW} />
    <rect class="arena-box" x={px(0)} y={py(10)} width={10 * S} height={10 * S} />
    {#if rock}
      <rect class="rock" x={px(ROCK.x0)} y={py(ROCK.y1)} width={(ROCK.x1 - ROCK.x0) * S} height={(ROCK.y1 - ROCK.y0) * S} />
      <rect class="rock-fill" x={px(ROCK.x0)} y={py(ROCK.y1)} width={(ROCK.x1 - ROCK.x0) * S} height={(ROCK.y1 - ROCK.y0) * S} fill="url(#wm-hatch)" />
    {/if}
    <circle class="goal" cx={px(GOAL[0])} cy={py(GOAL[1])} r={GOAL_R * S} />
    <line class="goal-x" x1={px(GOAL[0]) - 5} y1={py(GOAL[1]) - 5} x2={px(GOAL[0]) + 5} y2={py(GOAL[1]) + 5} />
    <line class="goal-x" x1={px(GOAL[0]) - 5} y1={py(GOAL[1]) + 5} x2={px(GOAL[0]) + 5} y2={py(GOAL[1]) - 5} />
    <rect class="start" x={px(START[0]) - 4} y={py(START[1]) - 4} width="8" height="8" />

    {#if tab === 'imagine'}
      <line class="gapline" x1={px(trueRoll[H][0])} y1={py(trueRoll[H][1])} x2={px(modelRoll[H][0])} y2={py(modelRoll[H][1])} />
      <polyline class="imag" points={pts(modelRoll, 0, H)} />
      {#each modelRoll.slice(0, H + 1) as s, i (i)}
        {#if i % 5 === 0 && i > 0}<rect class="imag-dot" x={px(s[0]) - 3.5} y={py(s[1]) - 3.5} width="7" height="7" transform={`rotate(45 ${px(s[0])} ${py(s[1])})`} />{/if}
      {/each}
      <polyline class="tru" points={pts(trueRoll, 0, H)} />
      {#each trueRoll.slice(0, H + 1) as s, i (i)}
        {#if i % 5 === 0 && i > 0}<circle class="tru-dot" cx={px(s[0])} cy={py(s[1])} r="3.4" />{/if}
      {/each}
      <circle class="tru-end" cx={px(trueRoll[H][0])} cy={py(trueRoll[H][1])} r="5.5" />
      <rect class="imag-end" x={px(modelRoll[H][0]) - 5} y={py(modelRoll[H][1]) - 5} width="10" height="10" transform={`rotate(45 ${px(modelRoll[H][0])} ${py(modelRoll[H][1])})`} />
    {:else}
      <polyline class="imag" points={pts(planNow)} />
      {#each planNow as s, i (i)}
        {#if i % 5 === 0 && i > 0}<rect class="imag-dot" x={px(s[0]) - 3.5} y={py(s[1]) - 3.5} width="7" height="7" transform={`rotate(45 ${px(s[0])} ${py(s[1])})`} />{/if}
      {/each}
      <polyline class="tru" points={pts(ep.path, 0, t)} />
      <circle class="tru-end" cx={px(pathNow[0])} cy={py(pathNow[1])} r="5.5" />
    {/if}
  </svg>
  <ul class="legend" aria-label="Legend">
    <li><span class="sw tru"></span><span class="sw-dot"></span>true world{tab === 'imagine' ? '' : ': what happened'}</li>
    <li><span class="sw imag"></span><span class="sw-dia"></span>{tab === 'imagine' ? `imagined by ${imagLabel}` : `imagined plan (${planner === 'true' ? 'true simulator' : `model ${data}`})`}</li>
    <li><span class="sw-goal"></span>goal (circle of radius {GOAL_R}) and <span class="sw-start"></span>start</li>
    <li>Markers every 5 steps. Outside the square is outside the arena.</li>
  </ul>

  {#if tab === 'imagine'}
    <p class="status" data-testid="wm-status" aria-live="polite">{statusImagine}</p>
    <svg class="chart" viewBox={`0 0 ${CW} ${CH}`} role="img" data-testid="wm-chart"
      aria-label={`Gap between imagined and true position by step. Gap ${f2(gaps[Math.min(1, H_MAX)])} after 1 step, ${f2(gaps[10])} after 10, ${f2(gaps[20])} after 20, ${f2(gaps[30])} after 30.`}>
      <line class="ax" x1={CL} y1={CH - CB} x2={CW - CR} y2={CH - CB} />
      <line class="ax" x1={CL} y1={CT} x2={CL} y2={CH - CB} />
      {#each [0, 4, 8] as v (v)}
        <line class="grid" x1={CL} y1={cyG(v)} x2={CW - CR} y2={cyG(v)} />
        <text class="tk" x={CL - 4} y={cyG(v) + 3} text-anchor="end">{v}</text>
      {/each}
      {#each [0, 10, 20, 30] as r (r)}<text class="tk" x={cx(r, H_MAX)} y={CH - CB + 12} text-anchor="middle">{r}</text>{/each}
      <text class="tk" x={(CL + CW - CR) / 2} y={CH - 2} text-anchor="middle">steps imagined</text>
      <polyline class="gap-faint" points={lin(gaps, H_MAX, cyG)} />
      <polyline class="gap" points={lin(gaps, H_MAX, cyG, 0, H)} />
      <circle class="gap-dot" cx={cx(H, H_MAX)} cy={cyG(gapNow)} r="4.5" />
    </svg>
    <p class="cap">Gap between the imagined and the true position (a distance in arena units; scale 0 to 8), by step.</p>
  {:else}
    <p class="status" data-testid="wm-status" aria-live="polite">{statusPlan}</p>
    <svg class="chart" viewBox={`0 0 ${CW} ${CH}`} role="img" data-testid="wm-chart"
      aria-label={`Distance to the goal by step: true ${f2(dNow)} after ${t} steps; the current plan expects ${f2(planEndDist)} at its end.`}>
      <line class="ax" x1={CL} y1={CH - CB} x2={CW - CR} y2={CH - CB} />
      <line class="ax" x1={CL} y1={CT} x2={CL} y2={CH - CB} />
      {#each [0, 3.5, 7] as v (v)}
        <line class="grid" x1={CL} y1={cyD(v)} x2={CW - CR} y2={cyD(v)} />
        <text class="tk" x={CL - 4} y={cyD(v) + 3} text-anchor="end">{v}</text>
      {/each}
      {#each [0, 10, 20, 30, 40] as r (r)}<text class="tk" x={cx(r, T_EP)} y={CH - CB + 12} text-anchor="middle">{r}</text>{/each}
      <text class="tk" x={(CL + CW - CR) / 2} y={CH - 2} text-anchor="middle">step</text>
      <line class="goalband" x1={CL} y1={cyD(GOAL_R)} x2={CW - CR} y2={cyD(GOAL_R)} />
      <polyline class="gap-faint" points={lin(trueDists, T_EP, cyD)} />
      <polyline class="imag-line" points={planPts} />
      <polyline class="tru-line" points={lin(trueDists, T_EP, cyD, 0, t)} />
      <circle class="tru-end" cx={cx(t, T_EP)} cy={cyD(dNow)} r="4.5" />
    </svg>
    <p class="cap">Distance to the goal by step (scale 0 to 7). Blue: what happened. Pink dashed: what the current plan expects, from the current step on. The thin line marks the goal circle.</p>
    <p class="cap" data-testid="wm-note">{planner === 'true' ? 'The planner rolls the true simulator forward.' : `The planner rolls model ${data} (${data === 'A' ? N_A : N_B} transitions) forward.`} {N_CAND} candidate plans, each holding one random push for 5 steps; the cheapest by summed squared distance to the goal wins.</p>
  {/if}
</div>

<style>
  .wm .btn { min-height: 44px; min-width: 44px; padding: 0.3rem 0.7rem; font-size: 0.9rem; }
  .wm .active { border-color: var(--accent); background: var(--accent-soft); }
  .wm .btn-primary { background: var(--accent); color: var(--bg); }
  .lbl { font-size: 0.88rem; font-weight: 600; }
  .sl { max-width: 30rem; margin-top: 0.5rem; }
  .cap { margin: 0.15rem 0.1rem 0.3rem; font-size: 0.8rem; color: var(--text-muted); }
  .arena, .chart { display: block; width: 100%; max-width: 26rem; height: auto; margin: 0.5rem auto 0; }
  .outside { fill: var(--bg-elev); stroke: var(--border); }
  .arena-box { fill: var(--bg); stroke: var(--c-axis); stroke-width: 1.5; }
  .rock { fill: var(--bg-elev); stroke: var(--text-muted); stroke-width: 1.5; }
  .hatch { stroke: var(--text-muted); stroke-width: 1.2; }
  .goal { fill: none; stroke: var(--text); stroke-width: 2; }
  .goal-x { stroke: var(--text); stroke-width: 2; }
  .start { fill: var(--c-neutral); }
  .tru { fill: none; stroke: var(--c-value); stroke-width: 2.6; stroke-linejoin: round; stroke-linecap: round; }
  .tru-dot { fill: var(--c-value); }
  .tru-end { fill: var(--c-value); stroke: var(--bg-elev); stroke-width: 2; }
  .imag { fill: none; stroke: var(--c-second); stroke-width: 2.2; stroke-dasharray: 6 4; stroke-linejoin: round; }
  .imag-dot { fill: var(--c-second); }
  .imag-end { fill: var(--c-second); stroke: var(--bg-elev); stroke-width: 2; }
  .gapline { stroke: var(--text-muted); stroke-width: 1.8; stroke-dasharray: 2 3; }
  .legend { list-style: none; margin: 0.3rem 0.1rem; padding: 0; display: grid; grid-template-columns: 1fr; gap: 0.1rem; font-size: 0.78rem; }
  .sw { display: inline-block; width: 1.2rem; height: 0; border-top: 3px solid; margin-right: 0.3rem; vertical-align: middle; }
  .sw.tru { border-color: var(--c-value); }
  .sw.imag { border-color: var(--c-second); border-top-style: dashed; }
  .sw-dot { display: inline-block; width: 0.5rem; height: 0.5rem; border-radius: 50%; background: var(--c-value); margin-right: 0.35rem; vertical-align: middle; }
  .sw-dia { display: inline-block; width: 0.45rem; height: 0.45rem; background: var(--c-second); transform: rotate(45deg); margin: 0 0.4rem 0 0.1rem; vertical-align: middle; }
  .sw-goal { display: inline-block; width: 0.7rem; height: 0.7rem; border-radius: 50%; border: 2px solid var(--text); margin-right: 0.3rem; vertical-align: middle; box-sizing: border-box; }
  .sw-start { display: inline-block; width: 0.5rem; height: 0.5rem; background: var(--c-neutral); margin: 0 0.3rem; vertical-align: middle; }
  .status { margin: 0.5rem 0.1rem 0.2rem; font-size: 0.88rem; font-weight: 600; }
  .ax { stroke: var(--border); stroke-width: 1.2; }
  .grid { stroke: var(--border); stroke-width: 1; stroke-dasharray: 2 3; }
  .tk { font-size: 10.5px; fill: var(--text-muted); }
  .gap-faint { fill: none; stroke: var(--text-muted); stroke-width: 1.4; stroke-dasharray: 3 3; opacity: 0.7; }
  .gap { fill: none; stroke: var(--text); stroke-width: 2.6; stroke-linejoin: round; }
  .gap-dot { fill: var(--text); stroke: var(--bg-elev); stroke-width: 2; }
  .tru-line { fill: none; stroke: var(--c-value); stroke-width: 2.6; stroke-linejoin: round; }
  .imag-line { fill: none; stroke: var(--c-second); stroke-width: 2.2; stroke-dasharray: 6 4; stroke-linejoin: round; }
  .goalband { stroke: var(--text); stroke-width: 1.2; }
  :global(html[data-lite='true']) .wm * { transition: none; animation: none; }
</style>
