<script lang="ts">
  // P8.12: patchify arithmetic of a Diffusion Transformer (Peebles and Xie, 2023). A 32 x 32 x 4 latent (a 256 x 256 image through
  // the autoencoder of P8.11, factor 8) is cut into p x p patches. The student picks p and sees the grid, the number of tokens
  // T = (I/p)^2, the numbers in one flattened patch (p * p * 4) and the entries of one attention matrix (T^2). The Gflops of
  // DiT-XL at each p are the paper's Table 4 values (118.64, 29.05, 7.39), quoted, not computed here.
  const I = 32;
  const C = 4;
  const GFLOPS: Record<number, string> = { 2: '118.64', 4: '29.05', 8: '7.39' };
  let p = $state(4);
  const g = $derived(I / p);
  const T = $derived(g * g);
  const cell = $derived(288 / g);
  const cells = $derived(Array.from({ length: T }, (_, k) => ({ r: Math.floor(k / g), c: k % g })));
  const shade = (r: number, c: number) => ((r + c) % 2 === 0 ? 0.28 : 0.12);
  const fmtInt = (n: number) => n.toLocaleString('en-US');
</script>

<div class="widget dpf" data-testid="dpf-root" data-p={p} data-tokens={T}>
  <div class="widget-row" role="group" aria-label="Patch size">
    <span class="lab">Patch size <i>p</i></span>
    {#each [2, 4, 8] as v (v)}
      <button type="button" class="btn btn-small" class:active={p === v} aria-pressed={p === v} data-testid={`dpf-p-${v}`} onclick={() => (p = v)}>{v}</button>
    {/each}
  </div>
  <svg viewBox="0 0 288 288" role="img" aria-label={`The ${I} by ${I} latent cut into ${g} by ${g} patches of ${p} by ${p}: ${T} tokens`}>
    {#each cells as q (`${q.r}-${q.c}`)}
      <rect x={q.c * cell} y={q.r * cell} width={cell} height={cell} class="patch" style={`opacity:${shade(q.r, q.c) + 0.35}`} />
    {/each}
    <rect x="0.5" y="0.5" width="287" height="287" class="frame" />
  </svg>
  <ul class="readouts">
    <li><span>latent</span><b>{I} × {I} × {C} = {fmtInt(I * I * C)} numbers</b></li>
    <li><span>patches per side, <i>I</i>/<i>p</i></span><b data-testid="dpf-side">{g}</b></li>
    <li><span>tokens <i>T</i> = (<i>I</i>/<i>p</i>)²</span><b data-testid="dpf-tokens">{fmtInt(T)}</b></li>
    <li><span>numbers in one flattened patch, <i>p</i>·<i>p</i>·4</span><b data-testid="dpf-numbers">{p * p * C}</b></li>
    <li><span>entries in one attention matrix, <i>T</i>²</span><b data-testid="dpf-attn">{fmtInt(T * T)}</b></li>
    <li><span>DiT-XL forward pass (paper, Table 4)</span><b data-testid="dpf-gflops">{GFLOPS[p]} Gflops</b></li>
  </ul>
  <p class="widget-hint">Same model weights up to the patch layer: a smaller <i>p</i> gives more tokens, so more computation per image. Cutting loses nothing: tokens × numbers per patch is always {fmtInt(I * I * C)}.</p>
</div>

<style>
  .widget-row .active { border-color: var(--accent); background: var(--accent-soft); }
  .lab { font-size: 0.88rem; font-weight: 600; align-self: center; }
  svg { display: block; width: 100%; max-width: 288px; margin: 0.4rem auto; }
  .patch { fill: var(--c-value); stroke: var(--bg); stroke-width: 0.8; }
  .frame { fill: none; stroke: var(--c-neutral); stroke-width: 1; }
  .readouts { list-style: none; margin: 0.5rem 0 0; padding: 0; display: grid; gap: 0.2rem; font-size: 0.9rem; }
  .readouts li { display: flex; justify-content: space-between; gap: 0.75rem; border-bottom: 1px solid var(--c-grid); padding: 0.15rem 0.25rem; }
  .readouts span { min-width: 0; }
  .readouts b { font-variant-numeric: tabular-nums; text-align: right; }
</style>
