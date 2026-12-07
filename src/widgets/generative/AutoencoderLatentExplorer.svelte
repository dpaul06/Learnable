<script lang="ts">
  // P8.2: the 2-D latent plane of a small autoencoder trained on the 8x8 digits. The student moves a probe over the plane
  // (hover, drag, tap or arrow keys); the decoder (in TypeScript, same maths as the PyTorch decoder) draws the image for that code.
  import { onMount } from 'svelte';
  import Plot from '../kit/Plot.svelte';
  import { fmt, clamp } from '../kit/math';
  import { placeLabels, tickRects } from '../linear-algebra/labels';
  import AugmentPix from '../neural-networks/AugmentPix.svelte';
  import { MODEL, DIGIT_COLORS, decode, nearestCode, lineBetween, parseDigits, mseBetween, classAnchor, classMedian, neighbourAgreement, LABEL_INK, VIEW } from './autoencoderDigitsFns';

  const BASE: string = (import.meta as any).env?.BASE_URL ?? '/';
  const DATA_URL = `${BASE.replace(/\/?$/, '/')}data/digits-8x8.txt`;

  const codes = MODEL.codes;
  const labels = MODEL.labels;
  const medians = Array.from({ length: 10 }, (_, c) => classMedian(c));
  const STEP = 0.5;

  let probe = $state<number[]>([0.1, -0.3]);
  let focus = $state<number | null>(null);
  let A = $state<number[] | null>(null);
  let B = $state<number[] | null>(null);
  let images = $state<number[][] | null>(null);
  let loadState = $state<'loading' | 'ok' | 'error'>('loading');

  onMount(() => {
    fetch(DATA_URL)
      .then((r) => { if (!r.ok) throw new Error('download failed'); return r.text(); })
      .then((t) => { images = parseDigits(t); loadState = 'ok'; })
      .catch(() => { loadState = 'error'; });
  });

  const decoded = $derived(decode(probe));
  const near = $derived(nearestCode(probe));
  const nearImg = $derived(images ? images[near.index] : null);
  const nearLabel = $derived(labels[near.index]);
  const empty = $derived(near.dist > MODEL.gapDistance);
  const mixed = $derived(neighbourAgreement(probe) < 5 / 7);
  const diff = $derived(nearImg ? mseBetween(decoded, nearImg) : null);
  const strip = $derived(A && B ? lineBetween(A, B, 7).map((z) => ({ z, px: decode(z) })) : null);
  // For comparison: blend the two real digits whose codes are nearest to A and B, pixel by pixel.
  const fade = $derived.by(() => {
    if (!A || !B || !images) return null;
    const a = images[nearestCode(A).index], b = images[nearestCode(B).index];
    return Array.from({ length: 7 }, (_, k) => a.map((v, i) => (1 - k / 6) * v + (k / 6) * b[i]));
  });

  const move = (x: number, y: number) => { probe = [clamp(x, VIEW.x[0], VIEW.x[1]), clamp(y, VIEW.y[0], VIEW.y[1])]; };
  function onKey(e: KeyboardEvent) {
    const s = e.shiftKey ? STEP * 5 : STEP;
    let dx = 0, dy = 0;
    if (e.key === 'ArrowLeft') dx = -s;
    else if (e.key === 'ArrowRight') dx = s;
    else if (e.key === 'ArrowUp') dy = s;
    else if (e.key === 'ArrowDown') dy = -s;
    else return;
    e.preventDefault();
    move(probe[0] + dx, probe[1] + dy);
  }
  function pickClass(c: number) {
    if (focus === c) { focus = null; return; }
    focus = c;
    const i = classAnchor(c);
    move(codes[i][0], codes[i][1]);
  }
  function preset(a: number, b: number) {
    const ia = classAnchor(a), ib = classAnchor(b);
    A = [codes[ia][0], codes[ia][1]];
    B = [codes[ib][0], codes[ib][1]];
    move(codes[ia][0], codes[ia][1]);
  }
  const zText = (z: number[]) => `(${fmt(z[0])}, ${fmt(z[1])})`;

  const status = $derived(
    empty
      ? `Empty region: no digit has a code within ${MODEL.gapDistance} of this point. The nearest is a ${nearLabel}, ${fmt(near.dist)} away.`
      : near.dist < 0.15
        ? `On top of a real code: the nearest digit is a ${nearLabel} (distance ${fmt(near.dist)}).`
        : `Near real codes: the nearest digit is a ${nearLabel}, ${fmt(near.dist)} away.`,
  );
</script>

<div class="widget ae-widget" data-testid="ae-root">
  <p class="widget-title">Latent space of an autoencoder: move the probe, see what the decoder draws</p>
  <div class="layout">
    <div class="left">
      <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
      <div class="plane" data-testid="ae-plane" role="group" tabindex="0" onkeydown={onKey}
        aria-label="Latent plane. The arrow keys move the probe by half a unit; hold Shift for steps of 2.5.">
        <Plot x={VIEW.x} y={VIEW.y} aspect={(VIEW.y[1] - VIEW.y[0]) / (VIEW.x[1] - VIEW.x[0])} maxHeight={400} grid={false}
          pad={{ top: 8, right: 8, bottom: 22, left: 34 }} xLabel="z₁" yLabel="z₂"
          label={`The code plane with ${codes.length} digits as coloured dots. The probe is at ${zText(probe)}. ${status}`}>
          {#snippet children(s)}
            {@const lab = placeLabels(
              medians.map((m, c) => ({ text: String(c), x: s.sx(m[0]), y: s.sy(m[1]), ang: Math.atan2(s.sy(m[1]) - s.sy(-2), s.sx(m[0]) - s.sx(5)), size: 20 })),
              s, [...tickRects(s, VIEW.x, VIEW.y), ...[A, B].flatMap((p) => (p ? [{ l: s.sx(p[0]) - 11, r: s.sx(p[0]) + 11, t: s.sy(p[1]) - 11, b: s.sy(p[1]) + 11 }] : []))])}
            <g>
              {#each codes as c, i (i)}
                <circle cx={s.sx(c[0])} cy={s.sy(c[1])} r={focus === labels[i] ? 3 : 2.2} fill={DIGIT_COLORS[labels[i]]}
                  opacity={focus === null || focus === labels[i] ? 0.85 : 0.1} />
              {/each}
            </g>
            {#each lab as l, c (c)}
              {@const m = medians[c]}
              <line x1={s.sx(m[0])} y1={s.sy(m[1])} x2={l.x} y2={l.y - 7} class="leader" stroke={DIGIT_COLORS[c]} />
              <circle cx={l.x} cy={l.y - 7} r="10" fill={DIGIT_COLORS[c]} class="disc" />
              <text class="cls" x={l.x} y={l.y - 1.5} text-anchor="middle" fill={LABEL_INK[c]}>{c}</text>
            {/each}
            {#if A && B}
              <line x1={s.sx(A[0])} y1={s.sy(A[1])} x2={s.sx(B[0])} y2={s.sy(B[1])} class="path" />
              {#each lineBetween(A, B, 7) as p, k (k)}
                <circle cx={s.sx(p[0])} cy={s.sy(p[1])} r="3.5" class="pathdot" />
              {/each}
            {/if}
            {#if A}
              <circle cx={s.sx(A[0])} cy={s.sy(A[1])} r="8" class="ab" />
              <text class="abt" x={s.sx(A[0])} y={s.sy(A[1]) + 4.5} text-anchor="middle">A</text>
            {/if}
            {#if B}
              <circle cx={s.sx(B[0])} cy={s.sy(B[1])} r="8" class="ab" />
              <text class="abt" x={s.sx(B[0])} y={s.sy(B[1]) + 4.5} text-anchor="middle">B</text>
            {/if}
            <line x1={s.sx(probe[0])} x2={s.sx(probe[0])} y1={s.box.top} y2={s.box.bottom} class="cross" />
            <line y1={s.sy(probe[1])} y2={s.sy(probe[1])} x1={s.box.left} x2={s.box.right} class="cross" />
            <circle cx={s.sx(probe[0])} cy={s.sy(probe[1])} r="7" class="probe" />
            <!-- svelte-ignore a11y_no_static_element_interactions -->
            <rect x={s.box.left} y={s.box.top} width={s.box.right - s.box.left} height={s.box.bottom - s.box.top} fill="transparent"
              onpointermove={(e) => { const p = s.toData(e); move(p.x, p.y); }}
              onpointerdown={(e) => { const p = s.toData(e); move(p.x, p.y); }} />
          {/snippet}
        </Plot>
      </div>
      <div class="chips" role="group" aria-label="Show one digit and move the probe to the middle of it">
        {#each Array.from({ length: 10 }, (_, c) => c) as c (c)}
          <button type="button" class="chip" data-testid={`ae-chip-${c}`} aria-pressed={focus === c} aria-label={`Digit ${c}`} onclick={() => pickClass(c)}>
            <span class="sw" style:background={DIGIT_COLORS[c]}></span>{c}
          </button>
        {/each}
      </div>
    </div>

    <div class="right">
      <div class="imgs">
        <figure>
          <div class="pix" data-testid="ae-decoded"><AugmentPix data={decoded} w={8} h={8} c={1} label="Image decoded from the probe" testid="ae-decoded-img" /></div>
          <figcaption>Decoded from the probe</figcaption>
        </figure>
        <figure>
          <div class="pix">
            {#if nearImg}<AugmentPix data={nearImg} w={8} h={8} c={1} label={`Real digit ${nearLabel} with the nearest code`} testid="ae-nearest-img" />{:else}<div class="blank">{loadState === 'error' ? 'not loaded' : '…'}</div>{/if}
          </div>
          <figcaption>Real digit with the nearest code (a {nearLabel})</figcaption>
        </figure>
      </div>
      <p class="read" data-testid="ae-z"><b>z</b> = {zText(probe)}</p>
      <p class="status" data-testid="ae-status" aria-live="polite" class:empty>{status}</p>
      {#if mixed}<p class="read small" data-testid="ae-mixed">Several digits overlap here, so the nearest digit says little.</p>{/if}
      {#if diff !== null}<p class="read small" data-testid="ae-diff">The two pictures differ by a mean squared error of {fmt(diff)} per pixel.</p>{/if}
      {#if loadState === 'error'}<p class="read small">The 118 KB digit file could not be loaded, so the real digit is not shown. The decoder still works.</p>{/if}
    </div>
  </div>

  <div class="walk">
    <p class="widget-title small">Walk between two codes</p>
    <div class="widget-row">
      <button class="btn btn-small" type="button" data-testid="ae-setA" onclick={() => (A = [...probe])}>Set A here</button>
      <button class="btn btn-small" type="button" data-testid="ae-setB" onclick={() => (B = [...probe])}>Set B here</button>
      <button class="btn btn-small" type="button" data-testid="ae-p06" onclick={() => preset(0, 6)}>A, B = 0, 6</button>
      <button class="btn btn-small" type="button" data-testid="ae-p38" onclick={() => preset(3, 8)}>3, 8</button>
      <button class="btn btn-small" type="button" data-testid="ae-p49" onclick={() => preset(4, 9)}>4, 9</button>
      <button class="btn btn-small" type="button" data-testid="ae-clear" onclick={() => { A = null; B = null; }}>Clear</button>
    </div>
    {#if strip}
      <p class="rowcap">Decoded from seven equally spaced codes on the line from A to B</p>
      <div class="strip" data-testid="ae-strip" role="group" aria-label="The decoder's pictures at seven equally spaced points from A to B">
        {#each strip as p, k (k)}
          <div class="cell">
            <AugmentPix data={p.px} w={8} h={8} c={1} label={`Step ${k + 1} of 7 from A to B`} testid={`ae-strip-${k}`} />
            <span class="cap">{k === 0 ? 'A' : k === 6 ? 'B' : ''}</span>
          </div>
        {/each}
      </div>
      {#if fade}
        <p class="rowcap">For comparison: the nearest real digits to A and B, blended pixel by pixel</p>
        <div class="strip" data-testid="ae-fade" role="group" aria-label="A pixel-by-pixel blend of the real digits nearest to A and B, in seven steps">
          {#each fade as px, k (k)}
            <div class="cell"><AugmentPix data={px} w={8} h={8} c={1} label={`Blend step ${k + 1} of 7`} testid={`ae-fade-${k}`} /></div>
          {/each}
        </div>
      {/if}
      <p class="widget-hint">The top row follows the dashed line on the plane. The bottom row starts and ends at the real digits nearest to A and B.</p>
    {:else}
      <p class="widget-hint">Move the probe, press Set A, move it again, press Set B. Or use a preset.</p>
    {/if}
  </div>
</div>

<style>
  .layout { display: grid; gap: 0.75rem; }
  @media (min-width: 44rem) { .layout { grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr); align-items: start; } }
  .plane { outline: none; border-radius: 6px; max-width: 520px; margin: 0 auto; }
  .plane:focus-visible { box-shadow: 0 0 0 3px var(--accent); }
  .cls { font-weight: 800; font-size: 14px; }
  .disc { stroke: var(--bg-elev); stroke-width: 1.5; }
  .leader { stroke-width: 1.25; opacity: 0.7; }
  .cross { stroke: var(--text); stroke-width: 1; stroke-dasharray: 3 3; opacity: 0.6; }
  .probe { fill: none; stroke: var(--text); stroke-width: 3; paint-order: stroke; }
  .path { stroke: var(--text); stroke-width: 1.5; stroke-dasharray: 5 4; opacity: 0.8; }
  .pathdot { fill: var(--bg-elev); stroke: var(--text); stroke-width: 1.5; }
  .ab { fill: var(--bg-elev); stroke: var(--text); stroke-width: 2; }
  .abt { font-size: 11px; font-weight: 800; fill: var(--text); }
  .chips { display: flex; flex-wrap: wrap; gap: 0.35rem; margin-top: 0.5rem; justify-content: center; }
  .chip { display: inline-flex; align-items: center; gap: 0.35rem; min-width: 44px; min-height: 40px; justify-content: center; padding: 0 0.6rem; border: 1px solid var(--border); border-radius: 8px; background: var(--bg-elev); color: var(--text); font-weight: 700; cursor: pointer; }
  .chip[aria-pressed='true'] { border-color: var(--accent); box-shadow: 0 0 0 2px var(--accent); }
  .sw { width: 12px; height: 12px; border-radius: 50%; display: inline-block; }
  .imgs { display: grid; grid-template-columns: 1fr 1fr; gap: 0.75rem; }
  figure { margin: 0; text-align: center; }
  .pix { max-width: 130px; margin: 0 auto; }
  .blank { aspect-ratio: 1; display: grid; place-items: center; border: 1px solid var(--border); border-radius: 4px; color: var(--text-muted); font-size: 0.8rem; }
  figcaption { font-size: 0.8rem; color: var(--text-muted); margin-top: 0.3rem; }
  .read { margin: 0.5rem 0.25rem 0; font-variant-numeric: tabular-nums; }
  .read.small { font-size: 0.85rem; color: var(--text-muted); }
  .status { margin: 0.4rem 0.25rem 0; font-size: 0.9rem; }
  .status.empty { color: var(--c-bad); }
  .walk { margin-top: 0.75rem; }
  .widget-title.small { font-size: 0.9rem; margin-bottom: 0.3rem; }
  .strip { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 3px; margin-top: 0.6rem; }
  .cell { display: flex; flex-direction: column; align-items: center; }
  .cap { font-size: 0.8rem; font-weight: 700; min-height: 1.1rem; }
  .rowcap { font-size: 0.82rem; color: var(--text-muted); margin: 0.6rem 0.25rem 0; }
</style>
