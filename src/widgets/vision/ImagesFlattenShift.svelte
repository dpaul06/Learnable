<script lang="ts">
  // P5.1: flattening an 8x8 picture into 64 numbers, and what one pixel of shift does to the vector.
  const rows = ['01111110', '00000110', '00001100', '00011000', '00110000', '00110000', '00110000', '00000000'];
  const base = rows.map((r) => r.split('').map(Number));
  const N = 8;

  let shift = $state(0);
  let sel = $state(19); // flat position of the selected pixel (row 2, column 3)

  const shifted = $derived(
    base.map((row) => row.map((_, c) => (c - shift >= 0 && c - shift < N ? row[c - shift] : 0))),
  );
  const flat = $derived(base.flat());
  const flatS = $derived(shifted.flat());
  const differ = $derived(flat.filter((v, i) => v !== flatS[i]).length);
  const inkBoth = $derived(flat.filter((v, i) => v === 1 && flatS[i] === 1).length);
  const inkTotal = flat.reduce((a, b) => a + b, 0);

  const selR = $derived(Math.floor(sel / N));
  const selC = $derived(sel % N);
  const right = $derived(selC < N - 1 ? sel + 1 : null);
  const below = $derived(selR < N - 1 ? sel + N : null);

  const onKey = (e: KeyboardEvent) => {
    let r = selR, c = selC;
    if (e.key === 'ArrowUp') r--;
    else if (e.key === 'ArrowDown') r++;
    else if (e.key === 'ArrowLeft') c--;
    else if (e.key === 'ArrowRight') c++;
    else return;
    e.preventDefault();
    r = Math.max(0, Math.min(N - 1, r));
    c = Math.max(0, Math.min(N - 1, c));
    sel = r * N + c;
    const el = (e.currentTarget as HTMLElement).querySelector<HTMLElement>(`[data-pos="${sel}"]`);
    el?.focus();
  };
  const role = (i: number) => (i === sel ? 'sel' : i === right ? 'right' : i === below ? 'below' : '');
</script>

<div class="widget fs-widget">
  <p class="widget-title">Flatten an 8 by 8 picture, then shift it</p>
  <div class="row" role="group" aria-label="Shift the picture to the right">
    <button type="button" class="btn btn-small" data-testid="fs-left" onclick={() => (shift = Math.max(-2, shift - 1))} aria-label="Shift one pixel left">◀ left</button>
    <button type="button" class="btn btn-small" data-testid="fs-right" onclick={() => (shift = Math.min(2, shift + 1))} aria-label="Shift one pixel right">right ▶</button>
    <button type="button" class="btn btn-small" data-testid="fs-reset" onclick={() => (shift = 0)}>No shift</button>
    <span class="lbl" data-testid="fs-shift">Shift: {shift > 0 ? '+' : shift < 0 ? '−' : ''}{Math.abs(shift)} column{Math.abs(shift) === 1 ? '' : 's'}</span>
  </div>

  <div class="grids">
    <div>
      <p class="cap">Original</p>
      <!-- svelte-ignore a11y_no_static_element_interactions -->
      <div class="g" role="group" aria-label="The original 8 by 8 picture. Arrow keys move the selected pixel." onkeydown={onKey}>
        {#each flat as v, i (i)}
          <button type="button" class={`c ${role(i)}`} class:ink={v === 1} tabindex={i === sel ? 0 : -1} data-pos={i} data-testid="fs-cell"
            aria-label={`Row ${Math.floor(i / N)}, column ${i % N}, value ${v}, position ${i} in the vector`} onclick={() => (sel = i)}></button>
        {/each}
      </div>
    </div>
    <div>
      <p class="cap">Shifted</p>
      <div class="g" role="img" aria-label={shift === 0 ? 'The picture, not shifted' : `The picture shifted ${Math.abs(shift)} column${Math.abs(shift) === 1 ? '' : 's'} to the ${shift > 0 ? 'right' : 'left'}`}>
        {#each flatS as v, i (i)}
          <span class="c" class:ink={v === 1}></span>
        {/each}
      </div>
    </div>
  </div>

  <p class="cap">The 64 numbers, row by row. Original on top, shifted below. Ink = 1.</p>
  <div class="strips" aria-hidden="true">
    {#each [flat, flatS] as vec, s (s)}
      <div class="strip">
        {#each vec as v, i (i)}
          <span class={`s ${role(i)}`} class:ink={v === 1} class:edge={i % N === 0 && i > 0}></span>
        {/each}
      </div>
    {/each}
  </div>

  <div class="out">
    <p data-testid="fs-pos">Selected pixel: row {selR}, column {selC}, so position <b>{sel}</b> in the vector (8 × {selR} + {selC}).</p>
    <p data-testid="fs-nb">
      {#if right !== null}Its right neighbour is position {right}, 1 place away.{:else}It has no right neighbour.{/if}
      {#if below !== null}Its neighbour below is position {below}, 8 places away.{:else}It has no neighbour below.{/if}
    </p>
    <p data-testid="fs-diff">After the shift, <b>{differ}</b> of the 64 entries differ. Of the {inkTotal} ink pixels, <b>{inkBoth}</b> are still on ink.</p>
  </div>
  <p class="widget-hint">Selected = blue frame, right neighbour = pink frame, neighbour below = green frame, in the original and in the vectors. Pixels past the edge are filled with 0. In the vectors the frame is a bar above and below the cell, so ink (dark) and no ink stay visible.</p>
</div>

<style>
  .row { display: flex; flex-wrap: wrap; gap: 0.4rem; align-items: center; margin: 0.35rem 0; }
  .lbl { font-size: 0.9rem; font-weight: 600; }
  .grids { display: flex; flex-wrap: wrap; gap: 1rem; justify-content: center; margin-top: 0.4rem; }
  .cap { font-size: 0.85rem; color: var(--text-muted); margin: 0.4rem 0 0.2rem; }
  .g { display: grid; grid-template-columns: repeat(8, 26px); gap: 2px; }
  .c { width: 26px; height: 26px; padding: 0; border: 1px solid var(--border); border-radius: 3px; background: var(--bg-elev); }
  .c.ink, .s.ink { background: var(--text); }
  button.c { cursor: pointer; }
  button.c:focus-visible { outline: 3px solid var(--accent); outline-offset: 1px; }
  .sel { box-shadow: inset 0 0 0 3px var(--c-value); }
  .right { box-shadow: inset 0 0 0 3px var(--c-second); }
  .below { box-shadow: inset 0 0 0 3px var(--c-good); }
  .strips { display: grid; gap: 4px; }
  .strip { display: grid; grid-template-columns: repeat(64, 1fr); max-width: 100%; }
  .s { height: 30px; border: 1px solid var(--border); border-left-width: 0; background: var(--bg-elev); min-width: 0; }
  .s.edge { border-left: 2px solid var(--text-muted); }
  .s.sel { box-shadow: inset 0 5px 0 var(--c-value), inset 0 -5px 0 var(--c-value); }
  .s.right { box-shadow: inset 0 5px 0 var(--c-second), inset 0 -5px 0 var(--c-second); }
  .s.below { box-shadow: inset 0 5px 0 var(--c-good), inset 0 -5px 0 var(--c-good); }
  .out p { margin: 0.25rem 0; font-size: 0.9rem; }
</style>
