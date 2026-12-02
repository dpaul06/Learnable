<script lang="ts">
  // P5.12 signature widget: pick one of six detectors and step through its pipeline on one synthetic scene.
  // Each stage is a box with its tensor shape; the scene shows what that stage works on. A second view lists all six pipelines.
  import {
    DETECTORS, SCENE_W, SCENE_H, CAR, PERSON, PROPOSALS, RPN_PROPOSALS, DUP_BOXES, FINAL_BOXES, QUERY_BOXES, anchorBoxes, type Box,
  } from './detectorsPipelineData';

  let di = $state(0);
  let si = $state(0);
  let view = $state<'step' | 'all'>('step');
  const det = $derived(DETECTORS[di]);
  const stage = $derived(det.stages[si]);
  const ov = $derived(stage.overlay);

  const pick = (i: number) => { di = i; si = 0; };
  const rect = (b: Box) => ({ x: b[0], y: b[1], width: b[2] - b[0], height: b[3] - b[1] });
  const gridLines = (n: number, m: number) => ({
    v: Array.from({ length: n - 1 }, (_, i) => ((i + 1) * SCENE_W) / n),
    h: Array.from({ length: m - 1 }, (_, i) => ((i + 1) * SCENE_H) / m),
  });
  const g7 = gridLines(7, 7);
  const g8 = gridLines(8, 6);
  const g4 = gridLines(4, 3);
  const gMap = gridLines(10, 7);
  const cellW = SCENE_W / 7, cellH = SCENE_H / 7;
  // the 7 x 7 cell that holds the centre of the car
  const carCell = { c: Math.floor(((CAR[0] + CAR[2]) / 2) / cellW), r: Math.floor(((CAR[1] + CAR[3]) / 2) / cellH) };
  const anchors = anchorBoxes(97, 152);
</script>

<div class="widget dp" data-testid="dp-root" data-detector={det.id} data-stage={si} data-view={view} data-overlay={ov}>
  <div class="picks" role="group" aria-label="Detector">
    {#each DETECTORS as d, i (d.id)}
      <button type="button" class="btn pk" class:active={i === di} aria-pressed={i === di} data-testid={`dp-pick-${d.id}`} onclick={() => pick(i)}>
        <span class="nm">{d.short}</span><span class="yr">{d.year}</span>
      </button>
    {/each}
  </div>
  <div class="widget-row views" role="group" aria-label="View">
    <button type="button" class="btn btn-small" class:active={view === 'step'} aria-pressed={view === 'step'} data-testid="dp-view-step" onclick={() => (view = 'step')}>Step through</button>
    <button type="button" class="btn btn-small" class:active={view === 'all'} aria-pressed={view === 'all'} data-testid="dp-view-all" onclick={() => (view = 'all')}>All six side by side</button>
  </div>

  {#if view === 'step'}
    <h4 class="ttl" data-testid="dp-title">{det.name}, {det.year}</h4>
    <p class="paper" data-testid="dp-paper">{det.paper}</p>

    <svg class="scene" viewBox={`0 0 ${SCENE_W} ${SCENE_H}`} width="100%" role="img" data-testid="dp-scene"
      aria-label={`Synthetic scene with a car and a person. Stage ${si + 1} of ${det.stages.length}: ${stage.label}.`}>
      <rect x="0" y="0" width={SCENE_W} height={SCENE_H} class="sky" />
      <rect x="0" y="150" width={SCENE_W} height="70" class="ground" />
      <!-- car -->
      <rect x="34" y="136" width="126" height="40" rx="8" class="carb" />
      <rect x="62" y="116" width="70" height="26" rx="6" class="carb" />
      <circle cx="68" cy="178" r="13" class="wheel" /><circle cx="128" cy="178" r="13" class="wheel" />
      <!-- person -->
      <circle cx="247" cy="56" r="14" class="skin" />
      <rect x="230" y="72" width="34" height="62" rx="8" class="shirt" />
      <rect x="232" y="134" width="12" height="54" class="legs" /><rect x="250" y="134" width="12" height="54" class="legs" />

      {#if ov === 'proposals'}
        {#each PROPOSALS as b, i (i)}<rect {...rect(b)} class="bx prop" />{/each}
      {:else if ov === 'warp'}
        {#each PROPOSALS as b, i (i)}<rect {...rect(b)} class="bx prop faint" />{/each}
        <rect {...rect(PROPOSALS[0])} class="bx hi" />
        <text x={PROPOSALS[0][0] + 3} y={PROPOSALS[0][1] - 4} class="tag">one region</text>
      {:else if ov === 'grid'}
        {#each gMap.v as x (x)}<line x1={x} y1="0" x2={x} y2={SCENE_H} class="gl" />{/each}
        {#each gMap.h as y (y)}<line x1="0" y1={y} x2={SCENE_W} y2={y} class="gl" />{/each}
        <rect {...rect(PROPOSALS[0])} class="bx hi" />
      {:else if ov === 'anchors'}
        {#each gMap.v as x (x)}<line x1={x} y1="0" x2={x} y2={SCENE_H} class="gl" />{/each}
        {#each gMap.h as y (y)}<line x1="0" y1={y} x2={SCENE_W} y2={y} class="gl" />{/each}
        {#each anchors as b, i (i)}<rect {...rect(b)} class="bx anc" />{/each}
        <circle cx="97" cy="152" r="3" class="dot" />
      {:else if ov === 'rpn'}
        {#each RPN_PROPOSALS as b, i (i)}<rect {...rect(b)} class="bx prop" />{/each}
      {:else if ov === 'yolo'}
        {#each g7.v as x (x)}<line x1={x} y1="0" x2={x} y2={SCENE_H} class="gl" />{/each}
        {#each g7.h as y (y)}<line x1="0" y1={y} x2={SCENE_W} y2={y} class="gl" />{/each}
        <rect x={carCell.c * cellW} y={carCell.r * cellH} width={cellW} height={cellH} class="cell" />
        <rect {...rect([26, 116, 168, 190])} class="bx hi" /><rect {...rect([60, 120, 140, 176])} class="bx anc" />
        <text x={carCell.c * cellW} y={carCell.r * cellH - 3} class="tag">this cell, 2 boxes</text>
      {:else if ov === 'defaults'}
        {#each g8.v as x (x)}<line x1={x} y1="0" x2={x} y2={SCENE_H} class="gl" />{/each}
        {#each g8.h as y (y)}<line x1="0" y1={y} x2={SCENE_W} y2={y} class="gl" />{/each}
        {#each g4.v as x (x)}<line x1={x} y1="0" x2={x} y2={SCENE_H} class="gl2" />{/each}
        {#each g4.h as y (y)}<line x1="0" y1={y} x2={SCENE_W} y2={y} class="gl2" />{/each}
        <rect {...rect([CAR[0] - 4, CAR[1] - 4, CAR[2] + 4, CAR[3] + 4])} class="bx hi" />
        <rect {...rect([PERSON[0] + 8, PERSON[1] + 20, PERSON[2] - 8, PERSON[1] + 90])} class="bx anc" />
        <text x="4" y="12" class="tag">fine grid: small boxes; coarse grid (thick): large boxes</text>
      {:else if ov === 'dups'}
        {#each DUP_BOXES as d, i (i)}<rect {...rect(d.box)} class="bx dup" />{/each}
      {:else if ov === 'queries'}
        {#each QUERY_BOXES as q, i (i)}
          <rect {...rect(q.box)} class={q.kind === 'obj' ? 'bx qobj' : 'bx qnone'} />
        {/each}
        <text x="4" y="12" class="tag">solid: object; dotted: no object</text>
      {:else if ov === 'final'}
        {#each FINAL_BOXES as f, i (i)}
          <rect {...rect(f.box)} class="bx fin" />
          <text x={f.box[0] + 3} y={f.box[1] - 4} class="tag fintag">{f.label}</text>
        {/each}
      {/if}
    </svg>

    <div class="stages" role="group" aria-label="Pipeline stages of the selected detector">
      {#each det.stages as s, i (i)}
        <button type="button" class="stg" class:cur={i === si} class:past={i < si} aria-pressed={i === si} aria-label={`Stage ${i + 1}: ${s.label}, ${s.shape}`}
          data-testid={`dp-stage-${i}`} onclick={() => (si = i)}>
          <span class="sn">{i + 1}</span>
          <span class="sl">{s.label}</span>
          <span class="ss">{s.shape}</span>
        </button>
      {/each}
    </div>
    <div class="widget-row nav">
      <button type="button" class="btn btn-small" data-testid="dp-prev" aria-disabled={si === 0} onclick={() => (si = Math.max(0, si - 1))}>Previous stage</button>
      <button type="button" class="btn btn-small" data-testid="dp-next" aria-disabled={si === det.stages.length - 1} onclick={() => (si = Math.min(det.stages.length - 1, si + 1))}>Next stage</button>
    </div>
    <p class="txt" aria-live="polite" data-testid="dp-text"><b>Stage {si + 1} of {det.stages.length}, {stage.label}.</b> {stage.text}</p>
    <dl class="facts" data-testid="dp-facts">
      <dt>Where it looks</dt><dd>{det.candidates}</dd>
      <dt>Feature sharing</dt><dd>{det.sharing}</dd>
      <dt>Duplicates</dt><dd>{det.duplicates}</dd>
    </dl>
  {:else}
    <div class="all" data-testid="dp-all">
      {#each DETECTORS as d, i (d.id)}
        <div class="lane" class:sel={i === di}>
          <button type="button" class="lh" aria-label={`Show ${d.name} step by step`} onclick={() => { pick(i); view = 'step'; }}>{d.short} <span class="yr">{d.year}</span></button>
          <ol class="chips">
            {#each d.stages.slice(1, -1) as s, k (k)}<li class="chip">{s.label}</li>{/each}
          </ol>
          <p class="lf">{d.candidates}. {d.duplicates}.</p>
        </div>
      {/each}
    </div>
  {/if}
</div>

<style>
  .picks { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; }
  .pk { display: flex; flex-direction: column; align-items: center; justify-content: center; min-height: 48px; padding: 4px; line-height: 1.15; }
  .pk .nm { font-weight: 600; font-size: 0.82rem; text-align: center; overflow-wrap: anywhere; }
  .yr { font-size: 0.74rem; color: var(--text-muted); font-weight: 400; }
  .dp .active { border-color: var(--accent); background: var(--accent-soft); }
  .views { margin: 0.6rem 0 0.2rem; }
  .ttl { margin: 0.5rem 0 0.2rem; font-size: 1.05rem; }
  .paper { font-size: 0.82rem; color: var(--text-muted); margin: 0.2rem 0 0.5rem; overflow-wrap: anywhere; }
  .scene { display: block; width: 100%; max-width: 480px; margin: 0 auto; border-radius: 8px; border: 1px solid var(--c-axis); }
  .sky { fill: #cfe3f7; } .ground { fill: #b9c7a4; }
  .carb { fill: #8d2f3a; } .wheel { fill: #2b2d33; } .skin { fill: #e8b98e; } .shirt { fill: #3d6f9e; } .legs { fill: #3a3f4d; }
  .bx { fill: none; stroke-width: 2; }
  .prop { stroke: #ffffff; stroke-opacity: 0.95; stroke-dasharray: 4 3; }
  .prop.faint { stroke-opacity: 0.45; }
  .hi { stroke: #1f6fd1; stroke-width: 3; }
  .anc { stroke: #ffffff; stroke-width: 1.5; stroke-dasharray: 5 3; }
  .dup { stroke: var(--c-second); stroke-width: 2.2; stroke-dasharray: 9 3; }
  .qobj { stroke: #1f6fd1; stroke-width: 2.5; }
  .qnone { stroke: #ffffff; stroke-width: 2; stroke-dasharray: 1 3; }
  .fin { stroke: #18864b; stroke-width: 3; }
  .gl { stroke: #ffffff; stroke-opacity: 0.6; stroke-width: 1; }
  .gl2 { stroke: #1c1d21; stroke-opacity: 0.7; stroke-width: 2; }
  .cell { fill: #1f6fd1; fill-opacity: 0.25; stroke: #1f6fd1; stroke-width: 2; }
  .dot { fill: #ffffff; stroke: #1c1d21; }
  .tag { font-size: 10px; font-weight: 700; fill: #ffffff; paint-order: stroke; stroke: #1c1d21; stroke-width: 3px; stroke-linejoin: round; }
  .stages { display: flex; flex-direction: column; gap: 4px; margin: 0.6rem 0 0.4rem; }
  .stg { display: grid; grid-template-columns: 1.6rem 1fr; grid-template-areas: 'n l' 'n s'; column-gap: 8px; text-align: left; min-height: 44px; padding: 4px 8px; border: 1.5px solid var(--c-axis); border-radius: 8px; background: var(--bg-elev); color: inherit; font: inherit; cursor: pointer; opacity: 0.75; }
  .stg.past { opacity: 0.9; }
  .stg.cur { border-color: var(--accent); background: var(--accent-soft); opacity: 1; }
  .sn { grid-area: n; align-self: center; font-weight: 700; color: var(--text-muted); }
  .sl { grid-area: l; font-weight: 600; font-size: 0.88rem; overflow-wrap: anywhere; }
  .ss { grid-area: s; font-size: 0.78rem; color: var(--c-value); overflow-wrap: anywhere; font-variant-numeric: tabular-nums; }
  .nav { margin: 0.2rem 0; }
  .txt { font-size: 0.9rem; margin: 0.5rem 0; overflow-wrap: anywhere; }
  .facts { display: grid; grid-template-columns: 7.2rem 1fr; gap: 2px 8px; font-size: 0.82rem; margin: 0.4rem 0 0; }
  .facts dt { font-weight: 600; color: var(--text-muted); }
  .facts dd { margin: 0; overflow-wrap: anywhere; }
  .lane { border: 1.5px solid var(--c-axis); border-radius: 8px; padding: 6px 8px; margin: 6px 0; }
  .lane.sel { border-color: var(--accent); }
  .lh { border: 0; background: transparent; color: var(--accent); font: inherit; font-weight: 700; padding: 4px 0; min-height: 44px; cursor: pointer; text-decoration: underline; }
  .chips { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: 4px; }
  .chip { font-size: 0.78rem; border: 1px solid var(--c-value); border-radius: 6px; padding: 2px 6px; background: color-mix(in srgb, var(--c-value) 12%, var(--bg-elev)); overflow-wrap: anywhere; }
  .lf { font-size: 0.78rem; color: var(--text-muted); margin: 4px 0 0; }
  button:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  button[aria-disabled='true'] { opacity: 0.45; cursor: default; }
  .nav .btn, .views .btn { min-height: 44px; }
  :global(html[data-lite='true']) .dp * { transition: none; animation: none; }
  @media (min-width: 640px) { .picks { grid-template-columns: repeat(6, 1fr); } }
</style>
