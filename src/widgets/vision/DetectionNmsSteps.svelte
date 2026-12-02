<script lang="ts">
  // P5.11 widget: greedy non-maximum suppression on a drawn scene (two squares and two circles, twelve scored boxes), step by step.
  // Threshold slider and a per-class / all-classes switch. The numbers match torchvision.ops.nms and batched_nms (see tests/P5.11.spec.ts).
  import { OBJECTS, PREDS, SCENE_W, SCENE_H, LABEL_W, LABEL_H, nmsSteps, placeLabels, type Cls } from './detectionFns';

  let thr = $state(0.5);
  let perClass = $state(true);
  let step = $state(0);

  const steps = $derived(nmsSteps(PREDS, thr, perClass));
  const last = $derived(steps.length - 1);
  const at = $derived(Math.min(step, last));
  const S = $derived(steps[at]);
  const labels = placeLabels(PREDS);
  const order = PREDS.map((_, i) => i);
  const keptNow = $derived(S.status.filter((s) => s === 'kept').length);

  function reset() { step = 0; }
  function setThr(v: number) { thr = v; step = 0; }
  function setMode(v: boolean) { perClass = v; step = 0; }
  const next = () => { step = Math.min(last, at + 1); };
  const back = () => { step = Math.max(0, at - 1); };
  const toEnd = () => { step = last; };

  const f2 = (v: number) => v.toFixed(2);
  const mark = (c: Cls) => (c === 'circle' ? '●' : '■');
  const stText = (i: number) => {
    const s = S.status[i];
    if (s === 'kept') return 'kept';
    if (s === 'removed') return `removed by #${S.removedBy[i] + 1}`;
    return 'waiting';
  };
  // drawing order: removed boxes first, then waiting, then kept, so the kept ones stay readable
  const draw = $derived([...order].sort((a, b) => rank(S.status[a]) - rank(S.status[b]) || a - b));
  const rank = (s: string) => (s === 'removed' ? 0 : s === 'pending' ? 1 : 2);
  const glyph = (i: number) => (S.status[i] === 'kept' ? '✓' : S.status[i] === 'removed' ? '✕' : '');
</script>

<div class="widget nmss" data-testid="nms-root" data-step={at} data-nsteps={steps.length} data-thr={thr} data-perclass={perClass} data-status={JSON.stringify(S.status)} data-kept={JSON.stringify(S.status.map((s, i) => (s === 'kept' ? i : -1)).filter((i) => i >= 0))} data-kind={S.kind} role="group" aria-label="Non-maximum suppression, step by step">
  <div class="widget-row" role="group" aria-label="Which boxes are compared">
    <button type="button" class="btn btn-small" class:active={perClass} aria-pressed={perClass} data-testid="nms-perclass" onclick={() => setMode(true)}>Per class</button>
    <button type="button" class="btn btn-small" class:active={!perClass} aria-pressed={!perClass} data-testid="nms-agnostic" onclick={() => setMode(false)}>All classes together</button>
  </div>
  <label class="thr">
    <span>IoU threshold: <b data-testid="nms-thr">{f2(thr)}</b> (a box is removed when its IoU with a kept box is above this)</span>
    <input type="range" min="0.1" max="0.9" step="0.05" value={thr} data-testid="nms-slider" aria-label="IoU threshold" oninput={(e) => setThr(+(e.currentTarget as HTMLInputElement).value)} />
  </label>

  <svg viewBox={`0 0 ${SCENE_W} ${SCENE_H}`} class="scene" role="img" aria-label={`Scene with two squares and two circles and ${PREDS.length} scored boxes. Step ${at} of ${last}. ${keptNow} boxes kept so far.`} data-testid="nms-svg">
    <rect x="0" y="0" width={SCENE_W} height={SCENE_H} class="bg" />
    {#each OBJECTS as o, k (k)}
      {#if o.cls === 'circle'}
        <ellipse cx={(o.box[0] + o.box[2]) / 2} cy={(o.box[1] + o.box[3]) / 2} rx={(o.box[2] - o.box[0]) / 2} ry={(o.box[3] - o.box[1]) / 2} class="obj" />
      {:else}
        <rect x={o.box[0]} y={o.box[1]} width={o.box[2] - o.box[0]} height={o.box[3] - o.box[1]} class="obj" />
      {/if}
    {/each}
    {#each draw as i (i)}
      {@const p = PREDS[i]}
      {@const st = S.status[i]}
      {#if S.cur === i}
        <rect x={p.box[0] - 1.4} y={p.box[1] - 1.4} width={p.box[2] - p.box[0] + 2.8} height={p.box[3] - p.box[1] + 2.8} class="ring" />
      {/if}
      <rect x={p.box[0]} y={p.box[1]} width={p.box[2] - p.box[0]} height={p.box[3] - p.box[1]} class={`pb ${p.cls}`} class:kept={st === 'kept'} class:gone={st === 'removed'} data-testid={`nms-box-${i}`} data-st={st} />
    {/each}
    {#each draw as i (i)}
      {@const p = PREDS[i]}
      {@const st = S.status[i]}
      <g class:gone={st === 'removed'}>
        <rect x={labels[i].x} y={labels[i].y} width={LABEL_W} height={LABEL_H} rx="1" class={`lb ${p.cls}`} />
        <text x={labels[i].x + LABEL_W / 2} y={labels[i].y + LABEL_H - 1.7} class="lt" class:okt={st === 'kept'} class:badt={st === 'removed'} text-anchor="middle" data-testid={`nms-label-${i}`}>{i + 1}{glyph(i)}</text>
      </g>
    {/each}
  </svg>

  <ul class="legend">
    <li><svg width="22" height="12" aria-hidden="true"><rect x="1" y="2" width="20" height="8" class="pb circle" /></svg> circle class</li>
    <li><svg width="22" height="12" aria-hidden="true"><rect x="1" y="2" width="20" height="8" class="pb square" /></svg> square class</li>
    <li><svg width="22" height="12" aria-hidden="true"><rect x="1" y="2" width="20" height="8" class="pb circle kept" /></svg> ✓ kept</li>
    <li><svg width="22" height="12" aria-hidden="true"><rect x="1" y="2" width="20" height="8" class="pb circle gone" /></svg> ✕ removed</li>
  </ul>

  <div class="widget-row" role="group" aria-label="Steps">
    <button type="button" class="btn btn-small" aria-disabled={at === 0} data-testid="nms-back" onclick={back}>◀ Back</button>
    <button type="button" class="btn btn-small btn-primary" aria-disabled={at === last} data-testid="nms-next" onclick={next}>Next step ▶</button>
    <button type="button" class="btn btn-small" aria-disabled={at === last} data-testid="nms-end" onclick={toEnd}>Run to the end</button>
    <button type="button" class="btn btn-small" aria-disabled={at === 0} data-testid="nms-reset" onclick={reset}>Reset</button>
  </div>
  <p class="msg" role="status" data-testid="nms-msg"><b>Step {at} of {last}.</b> {S.text}</p>

  <ol class="rows" aria-label="Boxes, highest score first">
    {#each order as i (i)}
      <li class={`row ${S.status[i]}`} class:cur={S.cur === i} data-testid={`nms-row-${i}`}>
        <span class="nm">#{i + 1}</span>
        <span class={`cl ${PREDS[i].cls}`} aria-hidden="true">{mark(PREDS[i].cls)}</span>
        <span>{PREDS[i].cls}, score {f2(PREDS[i].score)}</span>
        <span class="stt">{stText(i)}{#if S.kind === 'compare' && S.ious[i] !== undefined}, IoU with #{S.cur + 1} = {f2(S.ious[i])}{/if}</span>
      </li>
    {/each}
  </ol>
</div>

<style>
  .widget-row .active { border-color: var(--accent); background: var(--accent-soft); }
  .btn[aria-disabled="true"] { opacity: 0.45; cursor: default; }
  .thr { display: grid; gap: 0.2rem; margin: 0.4rem 0; font-size: 0.9rem; }
  .thr input { width: 100%; min-height: 32px; accent-color: var(--accent); }
  .scene { display: block; width: 100%; max-width: 560px; height: auto; margin: 0.3rem 0; }
  .bg { fill: var(--bg-elev); stroke: var(--c-axis); stroke-width: 0.4; }
  .obj { fill: color-mix(in srgb, var(--c-neutral) 34%, var(--bg-elev)); stroke: var(--c-neutral); stroke-width: 0.5; }
  .pb { fill: none; stroke-width: 0.8; }
  .pb.circle { stroke: var(--c-value); }
  .pb.square { stroke: var(--c-second); }
  .pb.kept { stroke-width: 1.8; }
  .pb.gone { stroke-dasharray: 2.4 1.6; opacity: 0.5; }
  .ring { fill: none; stroke: var(--text); stroke-width: 0.7; stroke-dasharray: 1.2 1.2; }
  .lb { fill: var(--bg-elev); stroke-width: 0.5; }
  .lb.circle { stroke: var(--c-value); }
  .lb.square { stroke: var(--c-second); }
  .lt { font-size: 5.2px; font-weight: 700; fill: var(--text); }
  .lt.okt { fill: var(--c-good); }
  .lt.badt { fill: var(--c-bad); }
  g.gone { opacity: 0.7; }
  .legend { list-style: none; display: flex; flex-wrap: wrap; gap: 0.2rem 1rem; padding: 0; margin: 0.2rem 0; font-size: 0.82rem; color: var(--text-muted); }
  .legend li { display: flex; align-items: center; gap: 0.35rem; }
  .legend .pb.circle { stroke: var(--c-value); } .legend .pb.square { stroke: var(--c-second); }
  .msg { margin: 0.5rem 0; padding: 0.5rem 0.7rem; background: var(--bg-sunken); border-radius: var(--radius-sm); font-size: 0.92rem; }
  .rows { list-style: none; padding: 0; margin: 0.3rem 0 0; display: grid; gap: 2px; font-size: 0.84rem; }
  .row { display: flex; flex-wrap: wrap; gap: 0 0.5rem; padding: 2px 6px; border-left: 3px solid transparent; border-radius: 3px; }
  .row.kept { border-left-color: var(--c-good); }
  .row.removed { border-left-color: var(--c-bad); color: var(--text-muted); }
  .row.cur { background: var(--accent-soft); }
  .nm { font-weight: 700; min-width: 2.2rem; }
  .cl.circle { color: var(--c-value); } .cl.square { color: var(--c-second); }
  .stt { color: var(--text-muted); }
  .row.kept .stt { color: var(--c-good); font-weight: 600; }
  .row.removed .stt { color: var(--c-bad); }
  :global(html[data-lite='true']) .nmss * { transition: none; animation: none; }
</style>
