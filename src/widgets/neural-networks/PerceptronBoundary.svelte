<script lang="ts">
  // P4.1 widget 2: the decision boundary w·x + b = 0 of one step neuron on the four corners of the unit square.
  // Presets AND, OR, NOT x1 and an XOR attempt that no setting can satisfy (the best possible is 3 of 4).
  import Plot from '../kit/Plot.svelte';
  import Slider from '../kit/Slider.svelte';
  import { fmt, arrowGeometry } from '../kit/math';
  import { CORNERS, TASKS, step, score, norm, distance, countCorrect, clipRect, lineInRect, foot } from './perceptronFns';

  const RECT: [number, number, number, number] = [-1, 2, -1, 2];
  let taskId = $state<'and' | 'or' | 'not' | 'xor'>('and');
  let w = $state<[number, number]>([1, 1]);
  let b = $state(-1.5);
  let sel = $state(3); // selected corner (0..3)

  const task = $derived(TASKS.find((t) => t.id === taskId) ?? TASKS[0]);
  const zs = $derived(CORNERS.map((p) => score(w, p, b)));
  const outs = $derived(zs.map(step));
  const correct = $derived(countCorrect(w, b, task.targets));
  const n = $derived(norm(w));
  const hasLine = $derived(n >= 1e-9);
  const fireP = $derived(clipRect(RECT, w, b, 'fire'));
  const silentP = $derived(clipRect(RECT, w, b, 'silent'));
  const seg = $derived(lineInRect(RECT, w, b));
  const anchor = $derived(foot(w, b, [0.5, 0.5]));
  const selDist = $derived(distance(w, CORNERS[sel], b));
  const selFoot = $derived(foot(w, b, CORNERS[sel]));

  function choose(id: typeof taskId) {
    const t = TASKS.find((q) => q.id === id)!;
    taskId = id;
    w = [...t.w] as [number, number];
    b = t.b;
  }
  const f1 = (v: number) => fmt(v, 2);
  const status = $derived.by(() => {
    if (correct === 4) return `All four corners get the target output: a straight line does this task. The line sits between the corners that should fire and the ones that should not.`;
    if (taskId === 'xor') return `${correct} of 4 correct. No setting of w and b gets all four for XOR, because no straight line puts (0, 1) and (1, 0) on one side and (0, 0) and (1, 1) on the other. The best possible is 3 of 4.`;
    return `${correct} of 4 correct. Move the sliders until the line has the right corners on its fire side.`;
  });
  const pid = 'pb-hatch';
</script>

<div class="widget pb" data-testid="pb-root" data-task={taskId} data-w={JSON.stringify(w)} data-b={b} data-correct={correct} data-outputs={outs.join('')} data-dist={selDist === null ? '' : selDist.toFixed(4)}>
  <div class="widget-row" aria-label="Task">
    {#each TASKS as t (t.id)}
      <button type="button" class="btn btn-small" class:active={taskId === t.id} aria-pressed={taskId === t.id} data-testid={`pb-task-${t.id}`} onclick={() => choose(t.id)}>{t.name}</button>
    {/each}
  </div>
  <p class="note"><b>{task.name.replace(' (impossible)', '')}:</b> {task.note}</p>

  <Plot x={[-1, 2]} y={[-1, 2]} aspect={1} minHeight={240} maxHeight={360} xLabel="x₁" yLabel="x₂" label={`The unit square corners on the plane, the line w·x + b = 0 for w = (${f1(w[0])}, ${f1(w[1])}) and b = ${f1(b)}, and the weight vector perpendicular to it. ${correct} of 4 corners get the target output.`}>
    {#snippet children(s)}
      <defs>
        <pattern id={pid} width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2="8" class="hatch" />
        </pattern>
      </defs>
      {#if fireP.length > 2}
        <polygon class="fire" points={fireP.map((p) => `${s.sx(p[0])},${s.sy(p[1])}`).join(' ')} />
        <polygon fill={`url(#${pid})`} points={fireP.map((p) => `${s.sx(p[0])},${s.sy(p[1])}`).join(' ')} />
      {/if}
      {#if silentP.length > 2 && hasLine}
        <polygon class="silent" points={silentP.map((p) => `${s.sx(p[0])},${s.sy(p[1])}`).join(' ')} />
      {/if}
      {#if seg}
        <line class="bline" x1={s.sx(seg[0][0])} y1={s.sy(seg[0][1])} x2={s.sx(seg[1][0])} y2={s.sy(seg[1][1])} />
      {/if}
      {#if selFoot && selDist !== null}
        <line class="dist" x1={s.sx(CORNERS[sel][0])} y1={s.sy(CORNERS[sel][1])} x2={s.sx(selFoot[0])} y2={s.sy(selFoot[1])} />
      {/if}
      {#if anchor && hasLine}
        {@const tip = [anchor[0] + (0.6 * w[0]) / n, anchor[1] + (0.6 * w[1]) / n]}
        {@const a = arrowGeometry(s.sx(anchor[0]), s.sy(anchor[1]), s.sx(tip[0]), s.sy(tip[1]), 11)}
        <line class="warrow" x1={a.shaft.x1} y1={a.shaft.y1} x2={a.shaft.x2} y2={a.shaft.y2} />
        <polygon class="warrowhead" points={a.head} />
      {/if}
      {#each CORNERS as p, i (i)}
        {#if task.targets[i] === 1}
          <circle class="t1" cx={s.sx(p[0])} cy={s.sy(p[1])} r="8" />
        {:else}
          <rect class="t0" x={s.sx(p[0]) - 7.5} y={s.sy(p[1]) - 7.5} width="15" height="15" />
        {/if}
        {#if outs[i] !== task.targets[i]}
          <circle class="wrong" cx={s.sx(p[0])} cy={s.sy(p[1])} r="13.5" />
        {/if}
      {/each}
    {/snippet}
  </Plot>

  <div class="key" aria-hidden="true">
    <span><svg width="22" height="14"><rect x="1" y="1" width="20" height="12" class="fire" /><rect x="1" y="1" width="20" height="12" fill={`url(#${pid}k)`} /><defs><pattern id={`${pid}k`} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="6" class="hatch" /></pattern></defs></svg> output 1 side</span>
    <span><svg width="22" height="14"><rect x="1" y="1" width="20" height="12" class="silent" /></svg> output 0 side</span>
    <span><svg width="22" height="16"><line x1="1" y1="8" x2="14" y2="8" class="warrow" /><polygon points="21,8 13,4 13,12" class="warrowhead" /></svg> direction of w</span>
    <span><svg width="16" height="16"><circle cx="8" cy="8" r="6" class="t1" /></svg> target 1</span>
    <span><svg width="16" height="16"><rect x="2" y="2" width="12" height="12" class="t0" /></svg> target 0</span>
    <span><svg width="16" height="16"><circle cx="8" cy="8" r="6.5" class="wrong" /></svg> wrong output</span>
  </div>

  <div class="grid">
    <Slider label="w₁" value={w[0]} min={-3} max={3} step={0.1} digits={1} oninput={(v) => (w = [v, w[1]])} />
    <Slider label="w₂" value={w[1]} min={-3} max={3} step={0.1} digits={1} oninput={(v) => (w = [w[0], v])} />
    <Slider label="bias b" value={b} min={-3} max={3} step={0.1} digits={1} oninput={(v) => (b = v)} />
  </div>

  <div class="readouts two">
    <div>Correct: <b data-testid="pb-correct">{correct}</b> of 4</div>
    <div>‖w‖ = <b data-testid="pb-norm">{f1(n)}</b></div>
  </div>
  <p class="status" data-testid="pb-status" aria-live="polite">{status}</p>
  {#if !hasLine}<p class="status">With w = (0, 0) there is no line: z equals b for every input.</p>{:else if !seg}<p class="status">The line is outside this view, so every corner is on the same side.</p>{/if}

  <ul class="pts" aria-label="The four inputs. Choose one to see its distance from the line.">
    {#each CORNERS as p, i (i)}
      <li>
        <button type="button" class="ptbtn" class:active={sel === i} aria-pressed={sel === i} data-testid={`pb-pt-${i}`} onclick={() => (sel = i)}>
          ({p[0]}, {p[1]}): z = {f1(zs[i])}, output {outs[i]}, target {task.targets[i]} {outs[i] === task.targets[i] ? '✓' : '✗'}
        </button>
      </li>
    {/each}
  </ul>
  <p class="readout" data-testid="pb-dist">
    {#if selDist === null}Distance from the line: not defined when w = (0, 0).{:else}Distance of ({CORNERS[sel][0]}, {CORNERS[sel][1]}) from the line: |z| / ‖w‖ = {f1(Math.abs(zs[sel]))} / {f1(n)} = <b>{f1(selDist)}</b>{/if}
  </p>
  <p class="widget-hint">The pink arrow shows the direction of w, which is perpendicular to the line and points to the output-1 side. Its length is fixed and does not show ‖w‖. The dashed segment is the shortest way from the chosen input to the line.</p>
</div>

<style>
  .pb { --fireC: var(--c-value); }
  .note { margin: 0.4rem 0; font-size: 0.9rem; }
  .active { border-color: var(--accent); background: var(--accent-soft); }
  .fire { fill: var(--c-value); fill-opacity: 0.14; stroke: none; }
  .silent { fill: var(--c-neutral); fill-opacity: 0.14; stroke: none; }
  .hatch { stroke: var(--c-value); stroke-width: 1.5; stroke-opacity: 0.55; }
  .bline { stroke: var(--text); stroke-width: 2.5; }
  .dist { stroke: var(--text); stroke-width: 1.6; stroke-dasharray: 4 3; }
  .warrow { stroke: var(--c-second); stroke-width: 3; }
  .warrowhead { fill: var(--c-second); }
  .t1 { fill: var(--c-value); stroke: var(--bg-elev); stroke-width: 1.5; }
  .t0 { fill: var(--c-second); stroke: var(--bg-elev); stroke-width: 1.5; }
  .wrong { fill: none; stroke: var(--c-bad); stroke-width: 3; }
  .key { display: flex; flex-wrap: wrap; gap: 0.25rem 0.9rem; font-size: 0.8rem; color: var(--text-muted); margin: 0.3rem 0 0.5rem; }
  .key span { display: inline-flex; align-items: center; gap: 0.3rem; }
  .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: 0.2rem 1rem; }
  .pts { list-style: none; margin: 0.4rem 0; padding: 0; display: grid; gap: 0.25rem; }
  .ptbtn { width: 100%; text-align: left; font: inherit; font-size: 0.85rem; font-variant-numeric: tabular-nums; padding: 0.5rem 0.6rem; min-height: 44px; border: 1px solid var(--border); border-radius: 6px; background: var(--bg-elev); color: var(--text); cursor: pointer; }
  .ptbtn.active { border-color: var(--accent); background: var(--accent-soft); }
  .readout { font-size: 0.9rem; margin: 0.3rem 0; }
</style>
