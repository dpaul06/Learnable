<script lang="ts">
  // P5.2 equivariance widget: a small bright "L" on a 7x7 zero background and a fixed vertical-edge kernel. Move the L
  // with the arrow buttons. The feature map follows it. The map has a solid (N-2)x(N-2) core (valid mode: the windows that fit
  // inside the image) and a faded ring (windows that would hang over the edge: not computed in valid mode). Nonzero
  // responses in the ring are "lost", marked with a red dashed frame and a cross sign.
  import { shapeImage, shiftReport, SHIFT_START, SHIFT_MAX, SHIFT_N } from './convolutionFns';
  import { clamp, fmt } from '../kit/math';

  let r = $state(SHIFT_START[0]);
  let c = $state(SHIFT_START[1]);
  const img = $derived(shapeImage(r, c));
  const rep = $derived(shiftReport(r, c));
  const dr = $derived(r - SHIFT_START[0]);
  const dc = $derived(c - SHIFT_START[1]);
  const cell = 24;
  const maxAbs = 27;

  const move = (a: number, b: number) => { r = clamp(r + a, 0, SHIFT_MAX); c = clamp(c + b, 0, SHIFT_MAX); };
  const reset = () => { r = SHIFT_START[0]; c = SHIFT_START[1]; };
  const outStyle = (v: number) => {
    const pct = Math.min(Math.abs(v) / maxAbs, 1) * 45;
    const col = v >= 0 ? 'var(--c-value)' : 'var(--c-neutral)';
    return `background: color-mix(in srgb, ${col} ${pct.toFixed(0)}%, var(--bg-elev));`;
  };
  const status = $derived(
    rep.lost === 0
      ? `All ${rep.total} nonzero responses of the L are inside the map.`
      : `${rep.lost} of the ${rep.total} nonzero responses of the L fall in the faded ring: those windows would hang over the edge, so the map does not hold them.`,
  );
</script>

<div class="widget cs" data-testid="cs-root" data-r={r} data-c={c} data-lost={rep.lost} data-total={rep.total}
  data-valid={JSON.stringify(rep.valid)} data-full={JSON.stringify(rep.full)}>
  <p class="widget-hint">Move the bright L one pixel at a time. The kernel is the vertical-edge kernel of the lesson and does not change.</p>
  <div class="pad" role="group" aria-label="Move the shape">
    <button type="button" class="btn btn-small up" data-testid="cs-up" aria-label="Move up" onclick={() => move(-1, 0)}>&uarr;</button>
    <button type="button" class="btn btn-small left" data-testid="cs-left" aria-label="Move left" onclick={() => move(0, -1)}>&larr;</button>
    <button type="button" class="btn btn-small down" data-testid="cs-down" aria-label="Move down" onclick={() => move(1, 0)}>&darr;</button>
    <button type="button" class="btn btn-small right" data-testid="cs-right" aria-label="Move right" onclick={() => move(0, 1)}>&rarr;</button>
    <button type="button" class="btn btn-small reset" data-testid="cs-reset" onclick={reset}>Back to start</button>
  </div>

  <div class="two">
    <div>
      <div class="cap">Image, {SHIFT_N}&times;{SHIFT_N}. L at row {r}, column {c}.</div>
      <div class="g" style={`grid-template-columns: repeat(${SHIFT_N}, ${cell}px);`} role="group" aria-label={`Image with a bright L whose top-left corner is at row ${r}, column ${c}.`}>
        {#each img as row, i (i)}
          {#each row as v, j (j)}<span class="px" class:on={v > 0} style={`width:${cell}px;height:${cell}px;`}>{v > 0 ? v : ''}</span>{/each}
        {/each}
      </div>
    </div>
    <div>
      <div class="cap">Feature map: solid {SHIFT_N - 2}&times;{SHIFT_N - 2} core, faded ring around it.</div>
      <div class="g" style={`grid-template-columns: repeat(${SHIFT_N + 2}, ${cell}px);`} role="group" data-testid="cs-map"
        aria-label={`Feature map. ${status}`}>
        {#each rep.full as row, i (i)}
          {#each row as v, j (j)}
            <span class="oc" class:ring={!rep.inside(i, j)} class:lost={rep.lostCell[i][j]} style={`${outStyle(v)} height:${cell}px;`}>{fmt(v)}{#if rep.lostCell[i][j]}<em>&times;</em>{/if}</span>
          {/each}
        {/each}
      </div>
    </div>
  </div>
  <p class="readout" data-testid="cs-status" aria-live="polite">
    Moved by ({dr >= 0 ? '+' : ''}{dr}, {dc >= 0 ? '+' : ''}{dc}) pixels (rows, columns) from the start. {status}
  </p>
</div>

<style>
  .pad { display: grid; grid-template-columns: repeat(3, 3rem) auto; grid-template-areas: '. up . reset' 'left down right .'; gap: 4px; margin: 0.3rem 0 0.5rem; align-items: center; }
  .up { grid-area: up; } .left { grid-area: left; } .down { grid-area: down; } .right { grid-area: right; } .reset { grid-area: reset; margin-left: 0.5rem; }
  .pad .btn { min-width: 44px; min-height: 44px; }
  .btn:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .two { display: flex; flex-wrap: wrap; gap: 0.4rem 1rem; }
  .cap { font-size: 0.78rem; color: var(--text-muted); margin: 0.2rem 0; }
  .g { display: grid; gap: 2px; width: max-content; }
  .px { display: grid; place-items: center; font-size: 0.7rem; border: 1px solid rgba(128, 128, 128, 0.45); box-sizing: border-box; background: #0b0b0b; color: #888; }
  .px.on { background: #f4f4f4; color: #111; font-weight: 700; }
  .oc { display: grid; place-items: center; position: relative; font-size: 0.66rem; font-weight: 600; font-variant-numeric: tabular-nums; border: 1.5px solid var(--c-grid); border-radius: 4px; box-sizing: border-box; color: var(--text); }
  .oc.ring { border-style: dotted; opacity: 0.6; }
  .oc.lost { border: 2px dashed var(--c-bad); opacity: 1; }
  .oc em { position: absolute; top: -2px; right: 1px; font-style: normal; font-size: 0.7rem; color: var(--c-bad); font-weight: 800; line-height: 1; }
  .readout { font-size: 0.9rem; margin: 0.4rem 0; }
  :global(html[data-lite='true']) .cs * { transition: none; animation: none; }
</style>
