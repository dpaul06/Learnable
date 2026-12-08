<script lang="ts">
  // P9.5 signature widget: a small deep Q-network learns the game "Catch". Everything shown is recorded by scripts/p9-5-catch-dqn.py
  // (seed 0, DQN with replay buffer and target network): the greedy score of the network after 0, 100, 150, 200 and 1000 training
  // episodes, five recorded games per stage with the three Q values the network output at every step, and the learning curve.
  import { onMount } from 'svelte';
  import data from './data/catch-dqn.json';

  type Step = { row: number; pad: number; q: number[]; a: number; r: number };
  type Game = { ball: number; pad: number; ret: number; steps: Step[] };
  type Stage = { episode: number; score: number; meanMaxQ: number; epsilon: number; episodes: Game[] };

  const H: number = data.game.H;
  const Wd: number = data.game.W;
  const stages = data.stages as Stage[];
  const NSTEPS = H - 1; // 5 actions per game; frame NSTEPS is the final screen
  const COLS = ['far left', 'left', 'middle', 'right', 'far right'];
  const ACTS = ['left', 'stay', 'right'];
  const ARR = ['←', '•', '→'];

  let stageIdx = $state(stages.length - 1);
  let gameIdx = $state(0);
  let frame = $state(0);
  let playing = $state(false);
  let lite = $state(false);
  let reduced = $state(false);
  const calm = $derived(lite || reduced);
  let timer = 0;

  const stage = $derived(stages[stageIdx]);
  const game = $derived(stage.episodes[gameIdx]);
  const atEnd = $derived(frame >= NSTEPS);
  const cur = $derived(atEnd ? null : game.steps[frame]);
  const lastStep = $derived(game.steps[NSTEPS - 1]);
  const finalPad = $derived(Math.min(Wd - 1, Math.max(0, lastStep.pad + lastStep.a - 1)));
  const ballRow = $derived(atEnd ? H - 1 : cur!.row);
  const padCol = $derived(atEnd ? finalPad : cur!.pad);
  const caught = $derived(game.ret > 0);

  function stop() { if (timer) { clearInterval(timer); timer = 0; } playing = false; }
  function next() { if (frame < NSTEPS) frame += 1; if (frame >= NSTEPS) stop(); }
  function back() { stop(); if (frame > 0) frame -= 1; }
  function restart() { stop(); frame = 0; }
  function togglePlay() {
    if (playing) { stop(); return; }
    if (calm) return;
    if (frame >= NSTEPS) frame = 0;
    playing = true;
    timer = setInterval(next, 750) as unknown as number;
  }
  function pickStage(i: number) { stop(); stageIdx = i; frame = 0; }
  function pickGame(i: number) { stop(); gameIdx = i; frame = 0; }

  onMount(() => {
    const read = () => { lite = document.documentElement.dataset.lite === 'true'; if (lite) stop(); };
    const mq = matchMedia('(prefers-reduced-motion: reduce)');
    const readMq = () => { reduced = mq.matches; if (reduced) stop(); };
    read(); readMq();
    window.addEventListener('lml-lite-change', read);
    mq.addEventListener('change', readMq);
    return () => { stop(); window.removeEventListener('lml-lite-change', read); mq.removeEventListener('change', readMq); };
  });

  const num = (x: number, d = 2) => {
    const r = Math.round(x * 10 ** d) / 10 ** d;
    return (Object.is(r, -0) || r === 0 ? 0 : r).toFixed(d).replace('-', '−');
  };
  const sgn = (x: number) => (x > 0 ? `+${num(x, 0)}` : num(x, 0));

  // ---- board geometry (SVG viewBox 326 wide)
  const CELL = 33;
  const BX = 6, BY = 8;
  const bw = Wd * CELL, bh = H * CELL;
  // ---- Q bars
  const QX = 246, QHALF = 46;
  const barY = (i: number) => 66 + i * 50;
  const barW = (v: number) => Math.min(1, Math.abs(v)) * QHALF;

  const boardLabel = $derived(
    atEnd
      ? `Final screen. The ball landed in column ${game.ball + 1} of ${Wd}, the paddle is in column ${finalPad + 1}: ${caught ? 'caught, reward +1' : 'missed, reward −1'}.`
      : `Step ${frame + 1} of ${NSTEPS}. The ball is in row ${cur!.row + 1}, column ${game.ball + 1} of ${Wd}; the paddle is in column ${cur!.pad + 1}. The network's Q values: left ${num(cur!.q[0])}, stay ${num(cur!.q[1])}, right ${num(cur!.q[2])}. It chooses ${ACTS[cur!.a]}.`,
  );
  const gameWords = $derived(`ball starts ${COLS[game.ball]}, paddle starts ${COLS[game.pad]}`);

  // ---- learning curve
  const CW = 326, CH = 125, CL = 38, CR = 10, CT = 12, CB = 30;
  const cx = (e: number) => CL + ((CW - CL - CR) * e) / data.curve.x[data.curve.x.length - 1];
  const cy = (s: number) => CT + ((CH - CT - CB) * (1 - s)) / 2;
  const curvePts = data.curve.x.map((e, i) => `${cx(e).toFixed(1)},${cy(data.curve.score[i]).toFixed(1)}`).join(' ');
</script>

<div class="widget ct" data-testid="ct-root" data-stage={stage.episode} data-game={gameIdx} data-frame={frame} data-score={stage.score}
  data-return={game.ret} data-playing={playing} data-lite={calm}>
  <div class="lab" id="ct-stage-lab">Training episodes so far</div>
  <div class="widget-row" role="group" aria-labelledby="ct-stage-lab">
    {#each stages as s, i (s.episode)}
      <button type="button" class="btn btn-small" class:active={i === stageIdx} aria-pressed={i === stageIdx} data-testid={`ct-stage-${s.episode}`} onclick={() => pickStage(i)}>{s.episode}</button>
    {/each}
  </div>
  <div class="lab" id="ct-game-lab">Game (where the ball and paddle start)</div>
  <div class="widget-row" role="group" aria-labelledby="ct-game-lab">
    {#each stage.episodes as g, i (i)}
      <button type="button" class="btn btn-small" class:active={i === gameIdx} aria-pressed={i === gameIdx} data-testid={`ct-game-${i}`} onclick={() => pickGame(i)}>{i + 1}</button>
    {/each}
  </div>

  <svg class="scene" viewBox="0 0 326 226" role="img" aria-label={boardLabel} data-testid="ct-scene">
    <rect class="frame" x={BX - 2} y={BY - 2} width={bw + 4} height={bh + 4} rx="6" />
    {#each Array.from({ length: Wd - 1 }, (_, k) => k + 1) as k (k)}
      <line class="grid" x1={BX + k * CELL} y1={BY} x2={BX + k * CELL} y2={BY + bh} />
    {/each}
    {#each Array.from({ length: H - 1 }, (_, k) => k + 1) as k (k)}
      <line class="grid" x1={BX} y1={BY + k * CELL} x2={BX + bw} y2={BY + k * CELL} />
    {/each}
    <rect class="paddle" x={BX + padCol * CELL + 3} y={BY + (H - 1) * CELL + 22} width={CELL - 6} height="8" rx="3" data-testid="ct-paddle" data-col={padCol} />
    <circle class="ball" class:ok={atEnd && caught} class:miss={atEnd && !caught} cx={BX + game.ball * CELL + CELL / 2} cy={BY + ballRow * CELL + CELL / 2 - (ballRow === H - 1 ? 7 : 0)} r="11"
      data-testid="ct-ball" data-row={ballRow} data-col={game.ball} />
    {#if atEnd}
      <text class="res" class:ok={caught} class:miss={!caught} x={BX + bw / 2} y={BY + bh + 15} text-anchor="middle" data-testid="ct-result">{caught ? 'Caught: reward +1' : 'Missed: reward −1'}</text>
    {/if}

    <text class="qt" x={QX} y="14" text-anchor="middle">Network output</text>
    <text class="qt2" x={QX} y="28" text-anchor="middle">Q(s, a) for each action</text>
    {#each ACTS as name, i (name)}
      {@const v = cur ? cur.q[i] : 0}
      <text class="an" x={QX - QHALF} y={barY(i) - 7}>{ARR[i]} {name}</text>
      {#if cur}<text class="qv" class:pick={cur.a === i} x={QX + QHALF} y={barY(i) - 7} text-anchor="end">{num(v)}{cur.a === i ? ' ✓' : ''}</text>{/if}
      <line class="zero" x1={QX} y1={barY(i) - 2} x2={QX} y2={barY(i) + 18} />
      {#if cur}
        <rect class="bar" class:neg={v < 0} class:pick={cur.a === i} x={v >= 0 ? QX : QX - barW(v)} y={barY(i)} width={Math.max(1, barW(v))} height="14" rx="2"
          data-testid={`ct-q-${i}`} data-q={v} />
      {/if}
    {/each}
    {#if cur}
      <text class="pickline" x={QX} y="210" text-anchor="middle" data-testid="ct-pick">picks: {ACTS[cur.a]}</text>
    {:else}
      <text class="pickline" x={QX} y="210" text-anchor="middle">game over</text>
    {/if}
  </svg>

  <div class="widget-row" role="group" aria-label="Playback">
    <button type="button" class="btn btn-small" data-testid="ct-back" disabled={frame === 0} onclick={back}>Back</button>
    <button type="button" class="btn btn-small btn-primary" data-testid="ct-step" disabled={atEnd} onclick={() => { stop(); next(); }}>Step</button>
    <button type="button" class="btn btn-small" data-testid="ct-play" disabled={calm} onclick={togglePlay}>{playing ? 'Pause' : 'Play'}</button>
    <button type="button" class="btn btn-small" data-testid="ct-restart" onclick={restart}>Restart</button>
  </div>
  {#if calm}<p class="widget-hint">Lite Mode or reduced motion is on, so there is no autoplay: use Step.</p>{/if}

  <p class="status" data-testid="ct-status" aria-live="polite">
    After {stage.episode} episodes the greedy score is <strong>{num(stage.score)}</strong> (mean over the 25 possible starts). Game {gameIdx + 1} ({gameWords}):
    {#if atEnd}{caught ? 'caught' : 'missed'}, return {sgn(game.ret)}.{:else}step {frame + 1} of {NSTEPS}.{/if}
  </p>
  <p class="widget-hint" data-testid="ct-note">Training used ε = {num(stage.epsilon)} at this point; these games are played greedily. Mean best value at the 25 first screens: {num(stage.meanMaxQ)}.</p>

  <svg class="curve" viewBox={`0 0 ${CW} ${CH}`} role="img"
    aria-label={`Learning curve of the run. Greedy score against training episodes: ${stages.map((s) => `${num(s.score)} after ${s.episode}`).join(', ')}.`}>
    <line class="ax" x1={CL} y1={CT} x2={CL} y2={CH - CB} />
    <line class="ax" x1={CL} y1={cy(0)} x2={CW - CR} y2={cy(0)} stroke-dasharray="3 3" />
    <line class="ax" x1={CL} y1={CH - CB} x2={CW - CR} y2={CH - CB} />
    <text class="tk" x={CL - 5} y={cy(1) + 4} text-anchor="end">1</text>
    <text class="tk" x={CL - 5} y={cy(0) + 4} text-anchor="end">0</text>
    <text class="tk" x={CL - 5} y={cy(-1) + 4} text-anchor="end">−1</text>
    {#each [0, 500, 1000] as e (e)}
      <text class="tk" x={cx(e)} y={CH - CB + 13} text-anchor={e === 0 ? 'start' : e === 1000 ? 'end' : 'middle'}>{e}</text>
    {/each}
    <text class="tk" x={(CL + CW - CR) / 2} y={CH - 3} text-anchor="middle">training episodes</text>
    <polyline class="cv" points={curvePts} />
    {#each stages as s, i (s.episode)}
      <circle class="mk" class:sel={i === stageIdx} cx={cx(s.episode)} cy={cy(s.score)} r={i === stageIdx ? 6 : 4} />
    {/each}
  </svg>
  <p class="widget-hint">Learning curve: greedy score every 25 episodes. The large dot is the stage you are watching.</p>
</div>

<style>
  .lab { font-size: 0.85rem; font-weight: 600; margin-top: 0.3rem; }
  .widget-row .active { border-color: var(--accent); background: var(--accent-soft); }
  .scene { display: block; width: 100%; max-width: 26rem; height: auto; margin: 0.5rem auto 0.2rem; }
  .frame { fill: var(--bg-sunken); stroke: var(--border); stroke-width: 2; }
  .grid { stroke: var(--border); stroke-width: 1; opacity: 0.7; }
  .paddle { fill: var(--c-value); }
  .ball { fill: var(--c-second); stroke: var(--bg-elev); stroke-width: 2; }
  .ball.ok { fill: var(--c-good); }
  .ball.miss { fill: var(--c-bad); }
  .res { font-size: 13px; font-weight: 700; }
  .res.ok { fill: var(--c-good); }
  .res.miss { fill: var(--c-bad); }
  .qt { font-size: 12.5px; font-weight: 700; fill: var(--text); }
  .qt2 { font-size: 10.5px; fill: var(--text-muted); }
  .an { font-size: 11.5px; fill: var(--text); font-weight: 600; }
  .zero { stroke: var(--c-neutral); stroke-width: 1.5; }
  .bar { fill: var(--c-value); opacity: 0.55; }
  .bar.neg { fill: var(--c-bad); opacity: 0.55; }
  .bar.pick { opacity: 1; stroke: var(--text); stroke-width: 2; }
  .qv { font-size: 11px; fill: var(--text-muted); font-variant-numeric: tabular-nums; }
  .qv.pick { fill: var(--text); font-weight: 700; }
  .pickline { font-size: 12px; font-weight: 700; fill: var(--text); }
  .status { margin: 0.4rem 0.1rem 0.2rem; font-size: 0.92rem; }
  .curve { display: block; width: 100%; max-width: 26rem; height: auto; margin: 0.4rem auto 0; }
  .ax { stroke: var(--border); stroke-width: 1.5; }
  .tk { font-size: 10.5px; fill: var(--text-muted); }
  .cv { fill: none; stroke: var(--c-value); stroke-width: 2.5; stroke-linejoin: round; }
  .mk { fill: var(--bg-elev); stroke: var(--c-value); stroke-width: 2.5; }
  .mk.sel { fill: var(--c-value); }
</style>
