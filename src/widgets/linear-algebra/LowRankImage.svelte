<script lang="ts">
  // P1.B13: image compression with a "rank k" slider. A 64 x 64 grey picture (made in code, no image file) is
  // decomposed in the browser by a one-sided Jacobi SVD. The slider keeps only the k largest terms
  // s_i u_i v_i^T. Shown: the picture, the rank-k picture, the storage count, the error (predicted from the
  // singular values and measured on the pictures) and a bar chart of the singular values.
  import Slider from '../kit/Slider.svelte';
  import { fmt } from '../kit/math';
  import { jacobiSvd, makePicture, PIC_N } from './svd';

  const N = PIC_N;
  const pic = makePicture();
  const dec = jacobiSvd(pic);
  const sv = dec.s;
  const total2 = sv.reduce((acc, x) => acc + x * x, 0); // squared Frobenius norm of the picture
  // tail2[k] = sum of s_i^2 over i > k (i counts from 1), so tail2[k] = squared error of the best rank-k picture
  const tail2: number[] = Array.from({ length: N + 1 }, () => 0);
  for (let k = N - 1; k >= 0; k--) tail2[k] = tail2[k + 1] + sv[k] * sv[k];

  let k = $state(10);
  let logScale = $state(false);
  let origCanvas: HTMLCanvasElement | undefined = $state();
  let lowCanvas: HTMLCanvasElement | undefined = $state();

  /** the rank-k picture A_k = sum over i <= k of (s_i u_i) v_i^T, as a flat array (not clipped) */
  function rankK(kk: number): Float64Array {
    const out = new Float64Array(N * N);
    for (let j = 0; j < kk; j++) {
      for (let r = 0; r < N; r++) {
        const w = dec.W[r][j];
        if (w === 0) continue;
        for (let c = 0; c < N; c++) out[r * N + c] += w * dec.V[c][j];
      }
    }
    return out;
  }
  const approx = $derived(rankK(k));
  // measured relative error of the pictures (Frobenius norm of A - A_k over that of A), before any clipping
  const measured = $derived.by(() => {
    let e2 = 0;
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) e2 += (pic[r][c] - approx[r * N + c]) ** 2;
    return Math.sqrt(e2 / total2);
  });
  const predicted = $derived(Math.sqrt(tail2[k] / total2));
  const next = $derived(k < N ? sv[k] : 0); // s_{k+1}: the error in the 2-norm
  const kept = $derived(1 - tail2[k] / total2); // share of the squared size kept

  const full = N * N;
  const store = $derived(k * (2 * N + 1));
  const saves = $derived(store < full);
  const breakEven = Math.floor(full / (2 * N + 1)); // largest k that still saves space (store < full)

  const pct = (x: number, digits = 1) => `${fmt(100 * x, digits)}%`;
  const status = $derived.by(() => {
    if (k === 0) return 'k = 0: no terms are kept, so the picture is all zeros (black). The error is the whole picture: 100%.';
    if (k === N) return `k = ${N}: all terms are kept. The picture is rebuilt exactly (up to tiny rounding errors) but nothing is saved: ${store.toLocaleString('en-US')} numbers is more than the ${full.toLocaleString('en-US')} in the original.`;
    if (!saves) return `k = ${k}: the picture is close to the original, but the ${store.toLocaleString('en-US')} numbers of the factors are more than the ${full.toLocaleString('en-US')} pixels: no space is saved above k = ${breakEven}.`;
    return `k = ${k}: ${store.toLocaleString('en-US')} numbers instead of ${full.toLocaleString('en-US')} (${pct(store / full)} of the original) with a relative error of ${pct(predicted)}.`;
  });

  function paint(cv: HTMLCanvasElement | undefined, get: (i: number) => number) {
    const ctx = cv?.getContext('2d');
    if (!cv || !ctx) return;
    const img = ctx.createImageData(N, N);
    for (let i = 0; i < N * N; i++) {
      const v = Math.max(0, Math.min(255, Math.round(get(i))));
      img.data[4 * i] = img.data[4 * i + 1] = img.data[4 * i + 2] = v;
      img.data[4 * i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
  }
  $effect(() => paint(origCanvas, (i) => pic[Math.floor(i / N)][i % N]));
  $effect(() => paint(lowCanvas, (i) => approx[i]));

  // bar chart of the singular values
  const W = 640, H = 200, padL = 6, padR = 6, padT = 8, padB = 6;
  const bw = (W - padL - padR) / N;
  const top = Math.log10(sv[0]);
  const barH = (x: number) => {
    const full = H - padT - padB;
    if (!logScale) return (x / sv[0]) * full;
    if (x <= 1e-3) return 0;
    return Math.max(0, ((Math.log10(x) - (-1)) / (top - -1)) * full); // log scale from 0.1 up to the largest
  };
  function chartPick(e: PointerEvent) {
    const r = (e.currentTarget as SVGSVGElement).getBoundingClientRect();
    const i = (((e.clientX - r.left) / r.width) * W - padL) / bw;
    k = Math.max(0, Math.min(N, Math.floor(i) + 1));
  }
</script>

<div class="widget lr-widget" data-k={k}>
  <p class="widget-title">Keep only the k biggest terms of a picture</p>
  <div class="pics">
    <figure>
      <canvas bind:this={origCanvas} width={N} height={N} role="img" aria-label="The original 64 by 64 grey picture: a house with a dark roof, a sun and a tree" data-testid="lr-orig"></canvas>
      <figcaption>Original: {full.toLocaleString('en-US')} numbers</figcaption>
    </figure>
    <figure>
      <canvas bind:this={lowCanvas} width={N} height={N} role="img" aria-label={`The picture rebuilt from its ${k} largest singular terms`} data-testid="lr-low"></canvas>
      <figcaption>Rank {k}: {store.toLocaleString('en-US')} numbers</figcaption>
    </figure>
  </div>

  <div class="sliders">
    <Slider label="Rank k (terms kept)" bind:value={k} min={0} max={N} step={1} digits={0} />
  </div>
  <div class="widget-row">
    {#each [0, 1, 5, 10, 20, 64] as kk (kk)}
      <button class="btn btn-small" type="button" data-testid={`lr-k${kk}`} onclick={() => (k = kk)}>k = {kk}</button>
    {/each}
  </div>

  <svg class="bars" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Bar chart of the 64 singular values, largest first. The first is ${fmt(sv[0], 0)} and they fall quickly. The first ${k} bars are blue (kept).`} onpointerdown={chartPick} data-testid="lr-bars">
    {#each sv as x, i (i)}
      {@const h = barH(x)}
      <rect x={padL + i * bw + 0.6} y={H - padB - h} width={Math.max(1, bw - 1.2)} height={Math.max(h, 0)} class={i < k ? 'kept' : 'dropped'} />
    {/each}
    <line x1={padL} x2={W - padR} y1={H - padB} y2={H - padB} class="base" />
  </svg>
  <p class="cap">The 64 singular values, largest first, left to right ({logScale ? 'log scale' : 'linear scale'}). Tap a bar to set k.</p>
  <div class="widget-row">
    <label class="chk"><input type="checkbox" bind:checked={logScale} data-testid="lr-log" /> Log scale (shows the small ones)</label>
  </div>

  <div class="readouts two">
    <div data-testid="lr-store">Storage: k(m + n + 1) = {k} × {2 * N + 1} = <strong>{store.toLocaleString('en-US')}</strong> numbers, against m·n = {full.toLocaleString('en-US')} ({pct(store / full)})</div>
    <div data-testid="lr-saves">Saves space only while k ≤ {breakEven}</div>
    <div class="full" data-testid="lr-err-pred">Relative error from the singular values, √(σ(k+1)² + … + σ(64)²) / √(σ(1)² + … + σ(64)²) = <strong>{pct(predicted, 3)}</strong></div>
    <div class="full" data-testid="lr-err-meas">Relative error measured on the pictures, ‖A − A(k)‖ / ‖A‖ = <strong>{pct(measured, 3)}</strong> (the same number, as the theory predicts; the Eckart–Young theorem adds that no other rank-k picture has a smaller error)</div>
    <div class="full" data-testid="lr-err2">The next singular value σ(k+1) (the error in the 2-norm) = <strong>{k < N ? fmt(next, 1) : '0 (no next one)'}</strong>, against σ(1) = {fmt(sv[0], 1)}. Share of the squared size kept: {pct(kept, 2)}.</div>
  </div>
  <p class="status" data-testid="lr-status" aria-live="polite">{status}</p>
  <p class="widget-hint">The picture is made by code (a house, a sun and a tree), and its SVD is computed in your browser. Grey levels run from 0 (black) to 255 (white); the rank-k picture is clipped to that range when drawn, but the error numbers use the unclipped values. The bars are blue for the k terms kept and grey for the rest.</p>
</div>

<style>
  .pics { display: grid; grid-template-columns: 1fr 1fr; gap: 0.75rem; max-width: 520px; margin: 0 auto; }
  figure { margin: 0; text-align: center; min-width: 0; }
  canvas { width: 100%; aspect-ratio: 1; image-rendering: pixelated; border: 1px solid var(--border); border-radius: 6px; background: #000; display: block; }
  figcaption { font-size: 0.85rem; font-weight: 600; margin-top: 0.3rem; }
  .sliders { margin-top: 0.7rem; }
  .bars { width: 100%; height: auto; max-height: 190px; margin-top: 0.6rem; touch-action: manipulation; cursor: pointer; }
  .bars .kept { fill: var(--c-value); }
  .bars .dropped { fill: var(--c-neutral); opacity: 0.55; }
  .bars .base { stroke: var(--text-muted); stroke-width: 1; }
  .cap { font-size: 0.82rem; color: var(--text-muted); margin: 0.2rem 0.25rem 0; }
  .chk { display: inline-flex; align-items: center; gap: 0.4rem; font-size: 0.9rem; min-height: 36px; cursor: pointer; }
  .chk input { width: 1.1rem; height: 1.1rem; accent-color: var(--accent); }
</style>
