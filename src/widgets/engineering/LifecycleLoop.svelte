<script lang="ts">
  // P12.1: the project lifecycle as a loop of seven stages, drawn as an inline SVG ring.
  // Stages are tabs: tap one, or use Left/Right/Up/Down/Home/End. The panel under the ring shows the questions,
  // outputs, typical failure, the lessons that teach the stage and what the made-up late-delivery case found there.
  import { tick } from 'svelte';
  import { STAGES } from './lifecycleStages';

  let active = $state(0);
  const s = $derived(STAGES[active]);
  let root: HTMLDivElement;

  const N = STAGES.length;
  const CX = 160, CY = 160, R = 112, NR = 31;
  const ang = (i: number) => (-90 + (i * 360) / N) * (Math.PI / 180);
  const px = (i: number) => CX + R * Math.cos(ang(i));
  const py = (i: number) => CY + R * Math.sin(ang(i));
  // an arrow along the ring from the edge of node i to the edge of node i + 1
  const gap = 2 * Math.asin((NR + 4) / (2 * R));
  function arc(i: number) {
    const a1 = ang(i) + gap, a2 = ang(i + 1) - gap;
    return `M${(CX + R * Math.cos(a1)).toFixed(1)} ${(CY + R * Math.sin(a1)).toFixed(1)} A${R} ${R} 0 0 1 ${(CX + R * Math.cos(a2)).toFixed(1)} ${(CY + R * Math.sin(a2)).toFixed(1)}`;
  }

  async function pick(i: number, focus = false) {
    active = i;
    if (focus) {
      await tick();
      root.querySelector<SVGGElement>(`[data-stage="${i}"]`)?.focus();
    }
  }
  function onKey(e: KeyboardEvent) {
    let n = active;
    const last = N - 1;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') n = active === last ? 0 : active + 1;
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') n = active === 0 ? last : active - 1;
    else if (e.key === 'Home') n = 0;
    else if (e.key === 'End') n = last;
    else return;
    e.preventDefault();
    pick(n, true);
  }
</script>

<div class="widget ll" bind:this={root} data-testid="ll-root" data-active={active}>
  <p class="widget-title">The ML project loop</p>
  <p class="hint">Tap a stage. The last paragraph of the panel follows one made-up project through it.</p>

  <div class="ring" role="tablist" aria-label="Project stages" tabindex="-1" onkeydown={onKey}>
    <svg viewBox="0 0 320 320" role="presentation">
      <defs>
        <marker id="ll-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0 L10 5 L0 10 z" class="head" /></marker>
      </defs>
      {#each STAGES as _, i (i)}
        <path d={arc(i)} class="link" marker-end="url(#ll-arrow)" />
      {/each}
      <text x={CX} y={CY - 18} text-anchor="middle" class="mid">Evaluation and</text>
      <text x={CX} y={CY - 2} text-anchor="middle" class="mid">monitoring send</text>
      <text x={CX} y={CY + 14} text-anchor="middle" class="mid">you back to any</text>
      <text x={CX} y={CY + 30} text-anchor="middle" class="mid">earlier stage</text>
      {#each STAGES as st, i (st.name)}
        <g role="tab" tabindex={active === i ? 0 : -1} aria-selected={active === i} aria-label={`Stage ${i + 1} of ${N}: ${st.name}`}
          data-stage={i} data-testid={`ll-stage-${i}`} class="stage" class:on={active === i}
          onclick={() => pick(i)}>
          <circle cx={px(i)} cy={py(i)} r={NR} />
          <text x={px(i)} y={py(i) - 6} text-anchor="middle" class="num">{i + 1}</text>
          <text x={px(i)} y={py(i) + 11} text-anchor="middle" class="nm">{st.short}</text>
        </g>
      {/each}
    </svg>
  </div>

  <div class="widget-row nav">
    <button type="button" class="btn" data-testid="ll-prev" onclick={() => pick((active + N - 1) % N)}>Previous</button>
    <button type="button" class="btn btn-primary" data-testid="ll-next" onclick={() => pick((active + 1) % N)}>Next stage</button>
  </div>

  <div class="panel" role="tabpanel" aria-live="polite" data-testid="ll-panel">
    <h3 class="sname" data-testid="ll-name">{active + 1}. {s.name}</h3>
    <p class="lbl">Key questions</p>
    <ul data-testid="ll-questions">
      {#each s.questions as q (q)}<li>{q}</li>{/each}
    </ul>
    <dl class="facts">
      <dt>Output</dt><dd data-testid="ll-out">{s.outputs}</dd>
      <dt>Typical failure</dt><dd data-testid="ll-fail">{s.failure}</dd>
      <dt>Where this course teaches it</dt><dd data-testid="ll-taught">{s.taught}</dd>
      <dt>Loops</dt><dd data-testid="ll-back">{s.back}</dd>
    </dl>
    <p class="case" data-testid="ll-case"><strong>The case (made up).</strong> {s.caseNote}</p>
  </div>
</div>

<style>
  .hint { margin: 0 0 0.4rem; color: var(--text-muted); font-size: 0.9rem; }
  .ring { outline: none; }
  svg { display: block; width: 100%; max-width: 340px; height: auto; margin: 0 auto; background: var(--bg-sunken); border-radius: var(--radius-sm); }
  .stage { cursor: pointer; outline: none; }
  .stage circle { fill: var(--bg-elev); stroke: var(--border-strong); stroke-width: 1.5; }
  .stage.on circle { fill: color-mix(in srgb, var(--c-value) 16%, var(--bg-elev)); stroke: var(--c-value); stroke-width: 3.5; }
  .stage:focus-visible circle { stroke: var(--text); stroke-width: 3.5; stroke-dasharray: 5 3; }
  .num { font-size: 11px; font-weight: 800; fill: var(--text-muted); }
  .nm { font-size: 11.5px; font-weight: 800; fill: var(--text); }
  .mid { font-size: 11.5px; fill: var(--text-muted); }
  .link { fill: none; stroke: var(--text-muted); stroke-width: 2; }
  .head { fill: var(--text-muted); }
  .nav { margin-top: 0.5rem; }
  .panel { margin-top: 0.7rem; }
  .sname { margin: 0 0 0.3rem; font-size: 1.05rem; }
  .lbl, .facts dt { font-size: 0.78rem; font-weight: 800; text-transform: uppercase; letter-spacing: 0.03em; color: var(--text-muted); margin: 0.55rem 0 0.1rem; }
  ul { margin: 0 0 0.2rem; padding-left: 1.2rem; font-size: 0.93rem; }
  li { margin: 0.15rem 0; }
  .facts { margin: 0; }
  .facts dd { margin: 0.1rem 0 0; font-size: 0.93rem; }
  .case { margin: 0.7rem 0 0; padding: 0.55rem 0.7rem; font-size: 0.93rem; background: var(--bg-sunken); border-left: 4px solid var(--c-value); border-radius: var(--radius-sm); }
</style>
