<script lang="ts">
  // P3.B6: drag the points; the soft-margin SVM (solved exactly by SMO) redraws its line, street and support vectors.
  import Plot from '../kit/Plot.svelte';
  import Slider from '../kit/Slider.svelte';
  import { draggable } from '../kit/drag';
  import { clamp, fmt, snap } from '../kit/math';
  import { fitSvm, PRESETS, HARD_C, type SvmPt } from './svmFns';

  const XR: [number, number] = [-0.5, 6.5];
  const YR: [number, number] = [-1, 5.5];
  const STEP = 0.25, MIN_N = 2, MAX_N = 14;
  // slider positions -> C; the last position is the hard margin (a huge C)
  const C_LIST = [0.05, 0.1, 0.25, 0.5, 1, 2, 5, 10, 100, HARD_C];
  const POS_SPOTS: [number, number][] = [[5.5, 3.5], [5.5, 0.5], [4.5, 2.5], [6, 2]];
  const NEG_SPOTS: [number, number][] = [[0.5, 2], [0.5, 4], [1, 0.5], [0, 3]];

  let pts = $state<SvmPt[]>(PRESETS.worked.pts.map((p) => ({ ...p })));
  let cIdx = $state(C_LIST.length - 1);
  let preset = $state('worked');
  let nAdded = $state(0);

  const C = $derived(C_LIST[cIdx]);
  const hard = $derived(cIdx === C_LIST.length - 1);
  const cText = (i: number) => (i === C_LIST.length - 1 ? 'hard margin (C huge)' : `C = ${C_LIST[i]}`);
  const fit = $derived(fitSvm(pts, C));
  const wn = $derived(Math.hypot(fit.w[0], fit.w[1]));
  const nSv = $derived(fit.sv.filter(Boolean).length);
  const nViol = $derived(fit.xi.filter((v) => v > 1e-6).length);
  const nWrong = $derived(pts.filter((p, i) => p.c * fit.f[i] < -1e-9).length);
  const noHard = $derived(fit.ok && hard && !fit.separable);

  const place = (v: number, r: [number, number]) => clamp(snap(v, STEP), r[0], r[1]);
  function keyMove(i: number, ev: KeyboardEvent) {
    const k = ev.shiftKey ? 4 * STEP : STEP;
    const moves: Record<string, [number, number]> = { ArrowLeft: [-k, 0], ArrowRight: [k, 0], ArrowUp: [0, k], ArrowDown: [0, -k] };
    const mv = moves[ev.key];
    if (!mv) return;
    ev.preventDefault();
    pts[i] = { ...pts[i], x: place(pts[i].x + mv[0], XR), y: place(pts[i].y + mv[1], YR) };
  }
  const setPreset = (k: string) => { preset = k; pts = PRESETS[k].pts.map((p) => ({ ...p })); nAdded = 0; };
  function addPt(c: 1 | -1) {
    if (pts.length >= MAX_N) return;
    const spots = c === 1 ? POS_SPOTS : NEG_SPOTS;
    const [x, y] = spots[nAdded % spots.length];
    nAdded += 1;
    pts.push({ x, y, c });
  }
  const removeLast = () => { if (pts.length > MIN_N) pts.pop(); };

  const ptsText = $derived(pts.map((p) => `(${fmt(p.x)}, ${fmt(p.y)}) class ${p.c > 0 ? '+1' : '−1'}`).join('; '));
  const status = $derived.by(() => {
    if (!fit.ok) return 'Both classes are needed: add a point of the other class.';
    if (noHard) return 'These points cannot be separated by a line, so the hard-margin problem has no solution. The line shown is the best a huge C can do. Lower C to allow violations.';
    if (wn < 1e-9) return 'With this small C the best weights are zero, so there is no street.';
    const m = fmt(fit.margin, 3);
    if (nViol === 0) return `Every point is outside the street or on its edge. Street width ${m}, held by ${nSv} support vector${nSv === 1 ? '' : 's'}.`;
    return `Street width ${m}. ${nViol} point${nViol === 1 ? ' is' : 's are'} inside the street or on the wrong side (slack > 0), ${nWrong} of them misclassified.`;
  });
  const plotLabel = $derived(`${pts.length} points: ${ptsText}. ${fit.ok ? `The SVM line has w = (${fmt(fit.w[0], 3)}, ${fmt(fit.w[1], 3)}), b = ${fmt(fit.b, 3)}, street width ${fmt(fit.margin, 3)}, ${nSv} support vectors.` : 'Only one class is present.'}`);

  // a line {p : w.p + b = k} clipped to the plot box, as two end points
  function lineEnds(k: number, x0: number, x1: number, y0: number, y1: number): [number, number, number, number] | null {
    const [w1, w2] = fit.w;
    const c = k - fit.b;
    const out: [number, number][] = [];
    if (Math.abs(w2) > 1e-12) {
      for (const x of [x0, x1]) { const y = (c - w1 * x) / w2; if (y >= y0 - 1e-9 && y <= y1 + 1e-9) out.push([x, y]); }
    }
    if (Math.abs(w1) > 1e-12) {
      for (const y of [y0, y1]) { const x = (c - w2 * y) / w1; if (x > x0 + 1e-9 && x < x1 - 1e-9) out.push([x, y]); }
    }
    return out.length >= 2 ? [out[0][0], out[0][1], out[1][0], out[1][1]] : null;
  }
</script>

<div class="widget svm-widget" data-testid="svm-root">
  <p class="widget-title">Support vector machine: drag the points</p>
  <div class="square">
    <Plot x={XR} y={YR} aspect={0.85} maxHeight={470} pad={{ top: 10, right: 12, bottom: 30, left: 30 }} xLabel="feature 1" yLabel="feature 2" label={plotLabel}>
      {#snippet children(s)}
        {@const x0 = XR[0]}
        {@const x1 = XR[1]}
        {@const y0 = YR[0]}
        {@const y1 = YR[1]}
        {#if fit.ok && wn > 1e-9}
          {@const lo = lineEnds(-1, x0, x1, y0, y1)}
          {@const hi = lineEnds(1, x0, x1, y0, y1)}
          {@const mid = lineEnds(0, x0, x1, y0, y1)}
          {#if lo && hi}
            <!-- the street: the polygon between the two margin lines and the plot edges is approximated by a thick translucent stroke -->
            <polygon class="street" data-testid="svm-street" points={`${s.sx(lo[0])},${s.sy(lo[1])} ${s.sx(lo[2])},${s.sy(lo[3])} ${s.sx(hi[2])},${s.sy(hi[3])} ${s.sx(hi[0])},${s.sy(hi[1])}`} />
          {/if}
          {#if lo}<line class="edge" x1={s.sx(lo[0])} y1={s.sy(lo[1])} x2={s.sx(lo[2])} y2={s.sy(lo[3])} />{/if}
          {#if hi}<line class="edge" x1={s.sx(hi[0])} y1={s.sy(hi[1])} x2={s.sx(hi[2])} y2={s.sy(hi[3])} />{/if}
          {#if mid}<line class="boundary" data-testid="svm-boundary" x1={s.sx(mid[0])} y1={s.sy(mid[1])} x2={s.sx(mid[2])} y2={s.sy(mid[3])} />{/if}
          {#each pts as p, i (i)}
            {#if fit.xi[i] > 1e-6}
              {@const k = (fit.xi[i] / (wn * wn)) * p.c}
              <line class="slack" data-testid="svm-slack" x1={s.sx(p.x)} y1={s.sy(p.y)} x2={s.sx(p.x + k * fit.w[0])} y2={s.sy(p.y + k * fit.w[1])} />
            {/if}
          {/each}
        {/if}
        {#each pts as p, i (i)}
          <g class="handle" tabindex="0" role="button" data-testid={`svm-point-${i}`}
            aria-label={`Point ${i + 1}, class ${p.c > 0 ? 'plus one, blue circle' : 'minus one, pink square'}, at (${fmt(p.x)}, ${fmt(p.y)})${fit.sv[i] ? ', support vector' : ''}. Drag, or use the arrow keys; hold Shift for bigger steps.`}
            onkeydown={(ev) => keyMove(i, ev)}
            {@attach draggable(() => s, (x, y) => { pts[i] = { ...pts[i], x: place(x, XR), y: place(y, YR) }; })}>
            <circle cx={s.sx(p.x)} cy={s.sy(p.y)} r="22" fill="transparent" />
            {#if fit.sv[i]}<circle class="ring" data-testid="svm-sv" cx={s.sx(p.x)} cy={s.sy(p.y)} r="15" />{/if}
            {#if p.c === 1}
              <circle class="mk pos" cx={s.sx(p.x)} cy={s.sy(p.y)} r="8" />
            {:else}
              <rect class="mk neg" x={s.sx(p.x) - 7.5} y={s.sy(p.y) - 7.5} width="15" height="15" rx="1.5" />
            {/if}
          </g>
        {/each}
      {/snippet}
    </Plot>
  </div>

  <div class="legend">
    <span><svg width="18" height="18" aria-hidden="true"><circle class="mk pos" cx="9" cy="9" r="7" /></svg> class +1</span>
    <span><svg width="18" height="18" aria-hidden="true"><rect class="mk neg" x="2" y="2" width="14" height="14" rx="1.5" /></svg> class −1</span>
    <span><svg width="22" height="22" aria-hidden="true"><circle class="ring" cx="11" cy="11" r="9" /></svg> support vector</span>
    <span><svg width="30" height="10" aria-hidden="true"><line x1="1" y1="5" x2="29" y2="5" class="boundary" /></svg> line</span>
    <span><svg width="30" height="10" aria-hidden="true"><line x1="1" y1="5" x2="29" y2="5" class="edge" /></svg> street edges</span>
    <span><svg width="30" height="10" aria-hidden="true"><line x1="1" y1="5" x2="29" y2="5" class="slack" /></svg> slack</span>
  </div>

  <div class="widget-row">
    {#each Object.entries(PRESETS) as [k, v] (k)}
      <button class="btn btn-small" class:on={preset === k} type="button" data-testid={`svm-preset-${k}`} aria-pressed={preset === k} onclick={() => setPreset(k)}>{v.label}</button>
    {/each}
  </div>
  <div class="widget-row">
    <button class="btn btn-small" type="button" data-testid="svm-add-pos" onclick={() => addPt(1)} disabled={pts.length >= MAX_N}>Add +1 point</button>
    <button class="btn btn-small" type="button" data-testid="svm-add-neg" onclick={() => addPt(-1)} disabled={pts.length >= MAX_N}>Add −1 point</button>
    <button class="btn btn-small" type="button" data-testid="svm-remove" onclick={removeLast} disabled={pts.length <= MIN_N}>Remove last</button>
  </div>

  <div class="cbox">
    <Slider label="Penalty C" bind:value={cIdx} min={0} max={C_LIST.length - 1} step={1} format={cText} />
  </div>

  <div class="readouts two">
    <div class="full c-value">w = (<b data-testid="svm-w1">{fit.ok ? fmt(fit.w[0], 3) : '—'}</b>, <b data-testid="svm-w2">{fit.ok ? fmt(fit.w[1], 3) : '—'}</b>), b = <b data-testid="svm-b">{fit.ok ? fmt(fit.b, 3) : '—'}</b></div>
    <div>Street width 2/‖w‖ = <b data-testid="svm-margin">{fit.ok && wn > 1e-9 ? fmt(fit.margin, 3) : '—'}</b></div>
    <div>Support vectors: <b data-testid="svm-nsv">{fit.ok ? nSv : '—'}</b></div>
    <div>Slack above 0: <b data-testid="svm-nviol">{fit.ok ? nViol : '—'}</b> point{nViol === 1 ? '' : 's'}</div>
    <div>Misclassified: <b data-testid="svm-nwrong">{fit.ok ? nWrong : '—'}</b></div>
    <div class="full">Objective ½‖w‖² + C·Σξ = <b data-testid="svm-obj">{fit.ok && !hard ? fmt(fit.objective, 3) : fit.ok ? fmt(0.5 * wn * wn, 3) + ' (½‖w‖²)' : '—'}</b></div>
  </div>
  <p class="status" class:warn={noHard} class:good={fit.ok && !noHard && nViol === 0} data-testid="svm-status" aria-live="polite">{status}</p>
  <p class="widget-hint">Drag a point, or Tab to it and use the arrow keys (Shift for larger steps). The solid line is w·x + b = 0 and the dashed lines are w·x + b = ±1, so the street between them has width 2/‖w‖. A ring marks a support vector (multiplier above 0). A red segment shows the slack: how far a point has to move to reach its own side of the street.</p>
</div>

<style>
  .square { max-width: 560px; margin: 0 auto; }
  .street { fill: var(--c-neutral); fill-opacity: 0.14; stroke: none; pointer-events: none; }
  .boundary { stroke: var(--text); stroke-width: 3; stroke-linecap: round; pointer-events: none; }
  .edge { stroke: var(--text-muted); stroke-width: 2; stroke-dasharray: 7 5; pointer-events: none; }
  .slack { stroke: var(--c-bad); stroke-width: 2.5; stroke-linecap: round; pointer-events: none; }
  .ring { fill: none; stroke: var(--text); stroke-width: 2.5; pointer-events: none; }
  .mk { stroke: var(--text); stroke-width: 2; }
  .mk.pos { fill: var(--c-value); }
  .mk.neg { fill: var(--c-second); }
  .legend { display: flex; flex-wrap: wrap; gap: 0.3rem 0.9rem; justify-content: center; font-size: 0.82rem; color: var(--text-muted); margin-top: 0.3rem; }
  .legend span { display: inline-flex; align-items: center; gap: 0.3rem; }
  .cbox { margin-top: 0.6rem; padding: 0 0.25rem; }
  .btn.on { outline: 2px solid var(--accent); outline-offset: 1px; }
  .readouts div { overflow-wrap: anywhere; }
</style>
