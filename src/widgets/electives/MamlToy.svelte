<script lang="ts">
  // P11.6: MAML on a toy family of four one-parameter regression tasks, all in closed form (see mamlToy.ts).
  // The reader picks the shared starting value theta and the inner step size alpha, and sees what one inner step does on every
  // task, and where the starting value should sit if one step is all you get.
  import Plot from '../kit/Plot.svelte';
  import Slider from '../kit/Slider.svelte';
  import { fmt } from '../kit/math';
  import {
    TASK_A, TASK_H, TASK_NAMES, ALPHA_MAX, adapt, lossBefore, lossAfter, metaLossBefore, metaLossAfter, thetaPretrained, thetaMaml,
  } from './mamlToy';

  const XR: [number, number] = [-4, 4];
  const YR: [number, number] = [0, 3];
  let theta = $state(thetaPretrained());
  let alpha = $state(1);

  const adapted = $derived(adapt(theta, alpha));
  const before = $derived(lossBefore(theta));
  const after = $derived(lossAfter(theta, alpha));
  const mBefore = $derived(metaLossBefore(theta));
  const mAfter = $derived(metaLossAfter(theta, alpha));
  const pre = thetaPretrained();
  const mam = $derived(thetaMaml(alpha));
  const fo = $derived(thetaMaml(alpha, true));

  const xs = Array.from({ length: 161 }, (_, i) => XR[0] + (i * (XR[1] - XR[0])) / 160);
  const path = (sc: { sx: (v: number) => number; sy: (v: number) => number }, f: (t: number) => number) =>
    xs.map((t, i) => `${i ? 'L' : 'M'}${sc.sx(t).toFixed(1)},${sc.sy(Math.min(f(t), YR[1])).toFixed(1)}`).join(' ');
  const setT = (v: number) => { theta = v; };
</script>

<div class="widget mt" data-testid="mt-root" data-theta={theta} data-alpha={alpha} data-meta-after={mAfter} data-meta-before={mBefore}
  data-maml={mam} data-fo={fo} data-pre={pre}>
  <div class="sliders">
    <div class="slider">
      <label for="mt-theta"><span>Starting value θ</span><output for="mt-theta" data-testid="mt-theta-out">{fmt(theta, 3)}</output></label>
      <input id="mt-theta" type="range" min="-4" max="4" step="0.05" value={theta} aria-valuetext={fmt(theta, 3)}
        oninput={(ev) => { theta = Number((ev.currentTarget as HTMLInputElement).value); }} />
    </div>
    <Slider label="Inner step size α" bind:value={alpha} min={0} max={ALPHA_MAX} step={0.05} digits={2} />
  </div>
  <div class="widget-row" role="group" aria-label="Jump to a starting value">
    <button type="button" class="btn btn-small" data-testid="mt-pre" onclick={() => setT(pre)}>Pretrained value</button>
    <button type="button" class="btn btn-small" data-testid="mt-maml" onclick={() => setT(mam)}>MAML value</button>
    <button type="button" class="btn btn-small" data-testid="mt-fo" onclick={() => setT(fo)}>First-order value</button>
  </div>

  <Plot x={XR} y={YR} aspect={0.72} minHeight={220} maxHeight={380} pad={{ top: 10, right: 10, bottom: 34, left: 34 }}
    label={`Average loss over four tasks (vertical axis) against the shared starting value theta. The grey curve is the loss before any step, the blue curve is the loss after one inner step of size ${fmt(alpha)}. Theta is now ${fmt(theta)}.`}>
    {#snippet children(s)}
      <path d={path(s, (t) => metaLossBefore(t))} fill="none" stroke="var(--c-neutral)" stroke-width="2.2" stroke-dasharray="5 4" data-testid="mt-curve-before" />
      <path d={path(s, (t) => metaLossAfter(t, alpha))} fill="none" stroke="var(--c-value)" stroke-width="2.6" data-testid="mt-curve-after" />
      <line x1={s.sx(theta)} x2={s.sx(theta)} y1={s.box.top} y2={s.box.bottom} stroke="var(--text)" stroke-width="2" data-testid="mt-theta-line" />
      {#each TASK_A as a, i (i)}
        {#if TASK_H[i] >= 0.5}
          <circle cx={s.sx(a)} cy={s.sy(0)} r="5" fill="var(--c-second)" stroke="var(--bg-elev)" stroke-width="1.5" />
        {:else}
          <rect x={s.sx(a) - 4.5} y={s.sy(0) - 4.5} width="9" height="9" transform={`rotate(45 ${s.sx(a)} ${s.sy(0)})`} fill="var(--c-second)" stroke="var(--bg-elev)" stroke-width="1.5" />
        {/if}
        {@const dx = s.sx(a) - s.sx(theta)}
        {@const near = Math.abs(dx) < 18}
        <text x={s.sx(a) + (near ? (dx >= 0 ? 7 : -7) : 0)} y={s.sy(0) - 10} text-anchor={near ? (dx >= 0 ? 'start' : 'end') : 'middle'} class="tl" data-testid={`mt-label-${i}`}>{TASK_NAMES[i]}</text>
      {/each}
      <line x1={s.sx(mam)} x2={s.sx(mam)} y1={s.box.top} y2={s.box.bottom} stroke="var(--c-value)" stroke-width="1.2" stroke-dasharray="2 3" />
      <line x1={s.sx(pre)} x2={s.sx(pre)} y1={s.box.top} y2={s.box.bottom} stroke="var(--c-neutral)" stroke-width="1.2" stroke-dasharray="2 3" />
    {/snippet}
  </Plot>
  <ul class="legend" aria-label="Legend">
    <li><span class="sw dash"></span> before any step</li>
    <li><span class="sw solid"></span> after one step of size α</li>
    <li><svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><circle cx="7" cy="7" r="5" fill="var(--c-second)" /></svg> T1, T2 (easy, h = 1)</li>
    <li><svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><rect x="3" y="3" width="8" height="8" transform="rotate(45 7 7)" fill="var(--c-second)" /></svg> T3, T4 (hard, h = 0.1)</li>
    <li class="note">Vertical axis: average loss; horizontal axis: θ. Axis marks: each task’s best θ. Black line: current θ. Dotted: pretrained (grey) and MAML (blue) values.</li>
  </ul>

  <table class="tbl" aria-label="What one step does on each task">
    <thead><tr><th>Task</th><th>best θ</th><th>θ′ after 1 step</th><th>loss before</th><th>loss after</th></tr></thead>
    <tbody>
      {#each TASK_A as a, i (i)}
        <tr><th scope="row">{TASK_NAMES[i]}</th><td>{fmt(a, 1)}</td>
          <td class="step" data-testid={`mt-adapted-${i}`}>{fmt(adapted[i], 3)}</td><td data-testid={`mt-before-${i}`}>{fmt(before[i], 3)}</td><td data-testid={`mt-after-${i}`}>{fmt(after[i], 3)}</td></tr>
      {/each}
      <tr class="avg"><th scope="row">Average</th><td></td><td></td><td data-testid="mt-mbefore">{fmt(mBefore, 3)}</td><td data-testid="mt-mafter">{fmt(mAfter, 3)}</td></tr>
    </tbody>
  </table>
  <p class="out" data-testid="mt-values">Best starting values for this α: pretrained <strong>{fmt(pre, 3)}</strong> (ignores α), full MAML <strong>{fmt(mam, 3)}</strong>, where first-order MAML stops <strong>{fmt(fo, 3)}</strong>.</p>
</div>

<style>
  .mt .btn-small { min-height: 44px; }
  .mt :global(input[type='range']) { height: 44px !important; }
  .sliders { display: grid; gap: 0.4rem; grid-template-columns: 1fr; }
  .slider { display: grid; gap: 0.15rem; min-width: 0; }
  .slider label { display: flex; justify-content: space-between; gap: 0.75rem; font-size: 0.9rem; font-weight: 600; }
  .slider output { font-variant-numeric: tabular-nums; font-family: var(--font-mono); font-weight: 600; color: var(--accent); }
  .slider input[type='range'] { width: 100%; height: 36px; margin: 0; accent-color: var(--accent); cursor: pointer; touch-action: pan-y; }
  .tl { font-size: 11px; font-weight: 700; fill: var(--text); paint-order: stroke; stroke: var(--bg-elev); stroke-width: 3px; }
  .legend { list-style: none; margin: 0.3rem 0.1rem; padding: 0; display: flex; flex-wrap: wrap; gap: 0.2rem 0.9rem; font-size: 0.85rem; }
  .legend li { display: inline-flex; align-items: center; gap: 0.3rem; }
  .legend .note { flex-basis: 100%; color: var(--text-muted); }
  .sw { display: inline-block; width: 22px; height: 0; border-top: 3px solid var(--c-value); }
  .sw.dash { border-top: 3px dashed var(--c-neutral); }
  .tbl { border-collapse: collapse; font-size: 0.8rem; width: 100%; margin: 0.4rem 0; font-variant-numeric: tabular-nums; }
  .tbl th, .tbl td { border: 1px solid var(--border); padding: 0.25rem 0.3rem; text-align: left; }
  .tbl thead th { background: var(--bg-elev); font-size: 0.76rem; }
  .tbl .step { color: var(--c-value); font-weight: 700; }
  .tbl .avg th, .tbl .avg td { background: var(--accent-soft); font-weight: 700; }
  .out { margin: 0.2rem 0.1rem; font-size: 0.88rem; }
  :global(html[data-lite='true']) .mt * { transition: none; animation: none; }
</style>
