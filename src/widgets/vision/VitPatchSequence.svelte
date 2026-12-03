<script lang="ts">
  // P5.15: a 224 x 224 picture drawn by code is cut into square patches. The widget shows the patch grid, the first tokens of the
  // sequence, and the numbers the lesson uses: patches N, tokens N + 1 with [CLS], numbers per patch and attention scores.
  // "Shuffled" puts the same patches in another order: the set of tokens is the same, only the position changes.
  import { IMG, PATCH_SIZES, patchInfo, shuffled, fmtInt } from './vitPatchFns';

  const SHOWN = 5; // tokens drawn in the strip after [CLS]
  const BASE = patchInfo(16);

  let p = $state<number>(16);
  let order = $state<'ordered' | 'shuffled'>('ordered');

  const info = $derived(patchInfo(p));
  const perm = $derived(order === 'shuffled' ? shuffled(info.n) : Array.from({ length: info.n }, (_, i) => i));
  const stripIdx = $derived(Array.from({ length: Math.min(SHOWN, info.n) }, (_, i) => i));
  const ratio = $derived(info.scores / BASE.scores);
  const ratioText = $derived(
    ratio === 1 ? 'the same as for 16×16 patches' : ratio > 1 ? `${ratio >= 100 ? ratio.toFixed(0) : ratio.toFixed(1)}× the number for 16×16 patches` : `about 1/${Math.round(1 / ratio)} of the number for 16×16 patches`,
  );

  let src: HTMLCanvasElement | null = null;
  let main = $state<HTMLCanvasElement>();
  let tiles = $state<HTMLCanvasElement[]>([]);
  const OUT = 448;

  function makeScene(): HTMLCanvasElement {
    const c = document.createElement('canvas');
    c.width = IMG;
    c.height = IMG;
    const g = c.getContext('2d')!;
    const sky = g.createLinearGradient(0, 0, 0, 150);
    sky.addColorStop(0, '#3c82dc');
    sky.addColorStop(1, '#aad0fa');
    g.fillStyle = sky;
    g.fillRect(0, 0, IMG, 150);
    g.fillStyle = '#3ca046';
    g.fillRect(0, 150, IMG, IMG - 150);
    g.fillStyle = '#2f8a3a';
    for (let y = 162; y < IMG; y += 24) g.fillRect(0, y, IMG, 6);
    g.fillStyle = '#ffdc28'; // sun
    g.beginPath();
    g.arc(185, 40, 22, 0, 2 * Math.PI);
    g.fill();
    g.fillStyle = '#c83c32'; // wall
    g.fillRect(36, 100, 84, 52);
    g.fillStyle = '#5a3228'; // roof
    g.beginPath();
    g.moveTo(28, 100);
    g.lineTo(78, 60);
    g.lineTo(128, 100);
    g.closePath();
    g.fill();
    g.fillStyle = '#3c281e'; // door
    g.fillRect(66, 120, 20, 32);
    g.fillStyle = '#faf0c8'; // window
    g.fillRect(94, 112, 18, 16);
    g.fillStyle = '#6e4a2a'; // trunk
    g.fillRect(168, 112, 10, 40);
    g.fillStyle = '#1f6b2a'; // leaves
    g.beginPath();
    g.arc(173, 98, 26, 0, 2 * Math.PI);
    g.fill();
    g.fillStyle = '#2f7fd0'; // pond
    g.beginPath();
    g.ellipse(112, 200, 46, 14, 0, 0, 2 * Math.PI);
    g.fill();
    return c;
  }

  function drawTile(ctx: CanvasRenderingContext2D, idx: number, dx: number, dy: number, size: number) {
    const side = info.side;
    ctx.drawImage(src!, (idx % side) * p, Math.floor(idx / side) * p, p, p, dx, dy, size, size);
  }

  $effect(() => {
    if (!main) return;
    if (!src) src = makeScene();
    const ctx = main.getContext('2d')!;
    ctx.imageSmoothingEnabled = p > 8;
    const cell = OUT / info.side;
    ctx.clearRect(0, 0, OUT, OUT);
    for (let s = 0; s < info.n; s++) {
      drawTile(ctx, perm[s], (s % info.side) * cell, Math.floor(s / info.side) * cell, cell);
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = p === 8 ? 1 : 2;
    for (let i = 1; i < info.side; i++) {
      ctx.beginPath();
      ctx.moveTo(i * cell, 0);
      ctx.lineTo(i * cell, OUT);
      ctx.moveTo(0, i * cell);
      ctx.lineTo(OUT, i * cell);
      ctx.stroke();
    }
    if (cell >= 56) {
      ctx.font = 'bold 22px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 4;
      for (let s = 0; s < info.n; s++) {
        const x = (s % info.side) * cell + cell / 2;
        const y = Math.floor(s / info.side) * cell + cell / 2;
        ctx.strokeStyle = 'rgba(0,0,0,0.85)';
        ctx.strokeText(String(perm[s]), x, y);
        ctx.fillStyle = '#fff';
        ctx.fillText(String(perm[s]), x, y);
      }
    }
    stripIdx.forEach((s, i) => {
      const c = tiles[i];
      if (!c) return;
      const ctx = c.getContext('2d')!;
      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, c.width, c.height);
      drawTile(ctx, perm[s], 0, 0, c.width);
    });
  });
</script>

<div class="widget vp">
  <p class="widget-title">Cut a picture into patches</p>
  <div class="row" role="group" aria-label="Patch size in pixels">
    <span class="lbl">Patch size</span>
    {#each PATCH_SIZES as s (s)}
      <button type="button" class="btn btn-small" class:active={p === s} aria-pressed={p === s} data-testid={`vp-size-${s}`} onclick={() => (p = s)}>{s}×{s}</button>
    {/each}
  </div>
  <div class="row" role="group" aria-label="Order of the patches">
    <span class="lbl">Order</span>
    <button type="button" class="btn btn-small" class:active={order === 'ordered'} aria-pressed={order === 'ordered'} data-testid="vp-ordered" onclick={() => (order = 'ordered')}>In order</button>
    <button type="button" class="btn btn-small" class:active={order === 'shuffled'} aria-pressed={order === 'shuffled'} data-testid="vp-shuffled" onclick={() => (order = 'shuffled')}>Shuffled</button>
  </div>

  <canvas bind:this={main} class="pic" width={OUT} height={OUT} role="img" data-testid="vp-canvas"
    aria-label={`A 224 by 224 picture of a house, a tree and a pond, cut into ${info.side} by ${info.side} patches of ${p} by ${p} pixels${order === 'shuffled' ? ', with the patches in a shuffled order' : ''}`}></canvas>

  <p class="cap">The sequence the Transformer receives, first tokens only. Each patch becomes one token; the first token, [CLS], is added.</p>
  <div class="strip" aria-hidden="true">
    <div class="tok cls"><span class="box">CLS</span><span class="n">&nbsp;</span></div>
    {#each stripIdx as s, i (s)}
      <div class="tok"><canvas bind:this={tiles[i]} width="36" height="36"></canvas><span class="n">{perm[s]}</span></div>
    {/each}
    <div class="tok"><span class="box dots">…</span><span class="n">&nbsp;</span></div>
  </div>
  <p class="cap">Number under a tile = which patch it is in the original picture. The sequence position is its place in this row.</p>

  <ul class="out" aria-live="polite">
    <li data-testid="vp-grid">Patches: <b>{info.side} × {info.side} = {fmtInt(info.n)}</b>. With [CLS]: <b>{fmtInt(info.tokens)}</b> tokens.</li>
    <li data-testid="vp-numbers">Numbers in one flattened patch: {p} · {p} · 3 = <b>{fmtInt(info.perPatch)}</b>.</li>
    <li data-testid="vp-scores">Attention scores per head and layer: {fmtInt(info.tokens)}² = <b>{fmtInt(info.scores)}</b>, which is {ratioText}.</li>
    <li data-testid="vp-status">
      {#if order === 'ordered'}
        Patches in their original order.
      {:else}
        Same {fmtInt(info.n)} patches, new order. With no position information the encoder cannot tell this input from the ordered one.
      {/if}
    </li>
  </ul>
  <p class="widget-hint">The picture is drawn by code (no photo). Numbers on the grid show the original patch index and appear when the patches are at least 32×32.</p>
</div>

<style>
  .row { display: flex; flex-wrap: wrap; gap: 0.4rem; align-items: center; margin: 0.35rem 0; }
  .lbl { font-size: 0.9rem; font-weight: 600; min-width: 4.6rem; }
  .pic { display: block; width: min(100%, 320px); height: auto; aspect-ratio: 1; margin: 0.5rem auto; border: 1px solid var(--border); border-radius: 4px; image-rendering: auto; }
  .cap { font-size: 0.85rem; color: var(--text-muted); margin: 0.4rem 0 0.2rem; }
  .strip { display: flex; flex-wrap: wrap; gap: 4px; justify-content: center; }
  .tok { display: flex; flex-direction: column; align-items: center; width: 38px; }
  .tok canvas, .tok .box { width: 36px; height: 36px; border: 1px solid var(--border); border-radius: 3px; display: block; }
  .tok .box { display: flex; align-items: center; justify-content: center; font-size: 0.7rem; font-weight: 700; background: var(--bg-elev); }
  .tok.cls .box { border: 2px dashed var(--c-value); color: var(--c-value); }
  .tok .dots { border-style: dotted; font-size: 1rem; }
  .tok .n { font-size: 0.75rem; color: var(--text-muted); line-height: 1.2; }
  .out { margin: 0.4rem 0 0; padding-left: 1.1rem; font-size: 0.9rem; }
  .out li { margin: 0.2rem 0; }
  :global(html[data-lite='true']) .vp * { transition: none; animation: none; }
</style>
