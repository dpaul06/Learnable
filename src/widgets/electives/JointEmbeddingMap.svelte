<script lang="ts">
  // P11.5 signature diagram: the joint-embedding family on one picture. Pick a family; the boxes and the three lines of text change.
  import { FAMILIES, byId, type FamilyId } from './jointEmbedding';

  let id = $state<FamilyId>('contrastive');
  let announce = $state('');
  const f = $derived(byId(id));
  const pick = (v: FamilyId) => { id = v; announce = `${byId(v).name}: ${byId(v).lossText}`; };

  // box geometry (viewBox 320 x 330): left column centre 82, right column centre 238, width 136
  const LX = 14, RX = 170, BW = 136;
  const rows = { input: 8, enc: 78, pred: 148, emb: 218, loss: 276 };
  const H = 40;
  const mid = (x: number) => x + BW / 2;
  const descr = $derived(`Diagram of the ${f.name} family. Left branch: ${f.inL}, ${f.encL}${f.predL ? ', ' + f.predL : ''}, ${f.outL}. Right branch: ${f.inR}, ${f.encR}, ${f.outR}. Loss: ${f.loss.join(', ')}.`);
</script>

<div class="widget jem" data-testid="jem-root" data-family={id} role="group" aria-label="Joint-embedding families">
  <div class="fams" role="group" aria-label="Family">
    {#each FAMILIES as x (x.id)}
      <button type="button" class="btn btn-small fam" class:active={id === x.id} aria-pressed={id === x.id} data-testid={`jem-fam-${x.id}`} onclick={() => pick(x.id)}>{x.short}</button>
    {/each}
  </div>

  <svg viewBox="0 0 320 330" class="dia" role="img" aria-label={descr} data-testid="jem-svg">
    <defs>
      <marker id="jem-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L8 4L0 8Z" fill="var(--c-value)" /></marker>
    </defs>
    <!-- inputs -->
    <rect x={LX} y={rows.input} width={BW} height={H} rx="8" class="box in" /><text x={mid(LX)} y={rows.input + 25} class="t">{f.inL}</text>
    <rect x={RX} y={rows.input} width={BW} height={H} rx="8" class="box in" /><text x={mid(RX)} y={rows.input + 25} class="t">{f.inR}</text>
    <!-- arrows input to encoder -->
    <line x1={mid(LX)} y1={rows.input + H} x2={mid(LX)} y2={rows.enc} class="arr" marker-end="url(#jem-arrow)" />
    {#if f.encR !== 'no encoder'}
      <line x1={mid(RX)} y1={rows.input + H} x2={mid(RX)} y2={rows.enc} class="arr" marker-end="url(#jem-arrow)" />
    {/if}
    <!-- encoders -->
    <rect x={LX} y={rows.enc} width={BW} height={H} rx="8" class="box enc" /><text x={mid(LX)} y={rows.enc + 25} class="t">{f.encL}</text>
    {#if f.encR !== 'no encoder'}
      <rect x={RX} y={rows.enc} width={BW} height={H} rx="8" class={`box enc ${f.link === 'ema' || f.link === 'stopgrad' ? 'tgt' : ''}`} /><text x={mid(RX)} y={rows.enc + 25} class="t">{f.encR}</text>
      {#if f.link !== 'none'}
        <line x1={LX + BW} y1={rows.enc + H / 2} x2={RX} y2={rows.enc + H / 2} class="tie" />
        <text x="160" y={rows.enc - 6} text-anchor="middle" class="tl">{f.link === 'shared' ? 'same weights' : (f.linkLabel ?? (f.link === 'ema' ? 'EMA copy' : 'copy'))}</text>
      {/if}
    {:else}
      <rect x={RX} y={rows.enc} width={BW} height={H} rx="8" class="box ghost" /><text x={mid(RX)} y={rows.enc + 25} class="t mute">{f.encR}</text>
    {/if}
    <!-- left: predictor/decoder, then embedding -->
    {#if f.predL}
      <line x1={mid(LX)} y1={rows.enc + H} x2={mid(LX)} y2={rows.pred} class="arr" marker-end="url(#jem-arrow)" />
      <rect x={LX} y={rows.pred} width={BW} height={H} rx="8" class="box pred" /><text x={mid(LX)} y={rows.pred + 25} class="t">{f.predL}</text>
      <line x1={mid(LX)} y1={rows.pred + H} x2={mid(LX)} y2={rows.emb} class="arr" marker-end="url(#jem-arrow)" />
    {:else}
      <line x1={mid(LX)} y1={rows.enc + H} x2={mid(LX)} y2={rows.emb} class="arr" marker-end="url(#jem-arrow)" />
    {/if}
    <line x1={mid(RX)} y1={f.encR !== 'no encoder' ? rows.enc + H : rows.input + H} x2={mid(RX)} y2={rows.emb} class="arr" marker-end="url(#jem-arrow)" />
    <rect x={LX} y={rows.emb} width={BW} height={H} rx="8" class="box emb" /><text x={mid(LX)} y={rows.emb + 25} class="t">{f.outL}</text>
    <rect x={RX} y={rows.emb} width={BW} height={H} rx="8" class={`box emb ${f.link === 'ema' || f.link === 'stopgrad' ? 'tgt' : ''}`} /><text x={mid(RX)} y={rows.emb + 25} class="t">{f.outR}</text>
    <!-- loss -->
    <line x1={mid(LX)} y1={rows.emb + H} x2={mid(LX)} y2={rows.loss} class="arr" marker-end="url(#jem-arrow)" />
    <line x1={mid(RX)} y1={rows.emb + H} x2={mid(RX)} y2={rows.loss} class="arr" marker-end="url(#jem-arrow)" />
    <rect x={LX} y={rows.loss} width={RX + BW - LX} height="48" rx="8" class="box loss" />
    <text x="160" y={rows.loss + 20} class="t strong">{f.loss[0]}</text>
    <text x="160" y={rows.loss + 38} class="t small">{f.loss[1]}</text>
    {#if f.link === 'ema' || f.link === 'stopgrad'}
      <text x={mid(RX)} y={rows.emb - 6} text-anchor="middle" class="tl grad">no gradient this way</text>
    {/if}
  </svg>
  <p class="cap">Solid boxes train by gradient descent{#if f.link === 'ema'}; dashed boxes are a copy of the left branch (moving average or stop-gradient) and get no gradient{/if}.</p>

  <p class="sr" aria-live="polite" data-testid="jem-live">{announce}</p>
  <dl class="info" data-testid="jem-info">
    <dt>What the loss does</dt><dd data-testid="jem-loss">{f.lossText}</dd>
    <dt>What keeps the embedding from collapsing</dt><dd data-testid="jem-stops">{f.stops}</dd>
    <dt>Examples</dt><dd data-testid="jem-examples">{f.examples}</dd>
  </dl>
</div>

<style>
  .fams { display: flex; flex-wrap: wrap; gap: 0.4rem; }
  .fam { min-height: 44px; }
  .fams .active { border-color: var(--accent); background: var(--accent-soft); }
  .dia { width: 100%; max-width: 380px; height: auto; display: block; margin: 0.5rem auto 0; }
  .box { fill: var(--bg-elev); stroke: var(--c-value); stroke-width: 1.8; }
  .box.in { stroke: var(--c-neutral); }
  .box.pred { stroke: var(--c-second); }
  .box.loss { stroke: var(--c-neutral); stroke-width: 2; fill: color-mix(in srgb, var(--c-neutral) 12%, var(--bg-elev)); }
  .box.tgt { stroke-dasharray: 5 3; }
  .box.ghost { stroke: var(--c-neutral); stroke-dasharray: 2 4; fill: none; }
  .t { font-size: 12.5px; fill: var(--text); text-anchor: middle; }
  .t.strong { font-weight: 700; }
  .t.small { font-size: 11px; }
  .t.mute { fill: var(--text-muted); }
  .arr { stroke: var(--c-value); stroke-width: 1.8; }
  .tie { stroke: var(--c-neutral); stroke-width: 1.4; stroke-dasharray: 3 3; }
  .tl { font-size: 10.5px; fill: var(--text-muted); font-style: italic; }
  .grad { fill: var(--text-muted); }
  .cap { margin: 0.2rem 0.2rem 0.4rem; font-size: 0.82rem; color: var(--text-muted); }
  .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
  .info { margin: 0; display: grid; gap: 0.15rem; }
  .info dt { font-weight: 700; font-size: 0.85rem; margin-top: 0.35rem; }
  .info dd { margin: 0; font-size: 0.9rem; }
  :global(html[data-lite='true']) .jem * { transition: none; animation: none; }
</style>
