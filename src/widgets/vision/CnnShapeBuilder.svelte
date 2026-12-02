<script lang="ts">
  // P5.7 signature widget: a small CNN for 3 x 32 x 32 inputs, built from blocks of convolutions and a 2 x 2 max pool.
  // The reader changes the number of blocks, the convolutions per block, the channels of each block, the kernel size, the
  // padding, BatchNorm and the head; the table shows the shape (C, H, W) and the parameters after each layer, computed with
  // the output-size formula of P5.4, and the total is compared with the MLP of the lesson.
  import Slider from '../kit/Slider.svelte';
  import { WIDTHS, summarize, shapeText, fmtInt, type NetCfg } from './cnnBuildFns';

  let nBlocks = $state(3);
  let convs = $state(2);
  let wIdx = $state([2, 3, 4, 4]); // index into WIDTHS for each possible block
  let k = $state(3);
  let pad = $state<'same' | 'valid'>('same');
  let bn = $state(true);
  let head = $state<'gap' | 'flatten'>('gap');

  const cfg = $derived<NetCfg>({
    widths: wIdx.slice(0, nBlocks).map((i) => WIDTHS[i]),
    convs, k, pad, bn, head,
  });
  const S = $derived(summarize(cfg));
  const maxP = $derived(Math.max(1, ...S.rows.map((r) => r.params)));
  const ratio = $derived(S.total > 0 ? S.mlp / S.total : 0);
  const fmt1 = (v: number) => v.toLocaleString('en-US', { maximumFractionDigits: 1 });

  const presets: { name: string; apply: () => void }[] = [
    { name: 'Lesson model', apply: () => { nBlocks = 3; convs = 2; wIdx = [2, 3, 4, 4]; k = 3; pad = 'same'; bn = true; head = 'gap'; } },
    { name: 'Wider', apply: () => { nBlocks = 3; convs = 2; wIdx = [3, 4, 5, 4]; k = 3; pad = 'same'; bn = true; head = 'gap'; } },
    { name: 'Flatten head', apply: () => { nBlocks = 3; convs = 2; wIdx = [2, 3, 4, 4]; k = 3; pad = 'same'; bn = true; head = 'flatten'; } },
    { name: 'No padding', apply: () => { nBlocks = 3; convs = 2; wIdx = [2, 3, 4, 4]; k = 3; pad = 'valid'; bn = true; head = 'gap'; } },
    { name: 'One block', apply: () => { nBlocks = 1; convs = 2; wIdx = [2, 3, 4, 4]; k = 3; pad = 'same'; bn = true; head = 'flatten'; } },
  ];

  // Diagram: one box per stage (input, the output of each block, the head); height grows with H, width with log of C.
  const stages = $derived.by(() => {
    const out: { label: string; c: number; h: number }[] = [{ label: 'input', c: 3, h: 32 }];
    let last = '';
    for (const r of S.rows) {
      if (r.name.startsWith('MaxPool')) { out.push({ label: shapeText(r.shape), c: r.shape[0], h: r.shape[1] }); last = r.name; }
    }
    return out;
  });
  const boxH = (h: number) => Math.max(6, Math.round(h * 1.5));
  const boxW = (c: number) => Math.round(6 + 5 * Math.log2(c));
  const label = $derived(S.error ? `Invalid network: ${S.error}` : `Network with ${nBlocks} block${nBlocks === 1 ? '' : 's'}: ${fmtInt(S.total)} parameters; the map before the head is ${shapeText(S.final)}.`);
</script>

<div class="widget cb" data-testid="cb-root" data-total={S.total} data-macs={S.macs} data-error={S.error ? 'yes' : 'no'} data-mlp={S.mlp}
  data-final={S.final.join(',')} data-rows={S.rows.length}>
  <div class="widget-row" role="group" aria-label="Presets">
    {#each presets as pr (pr.name)}
      <button type="button" class="btn btn-small" data-testid="cb-preset" onclick={pr.apply}>{pr.name}</button>
    {/each}
  </div>

  <div class="sliders">
    <Slider label="Blocks" bind:value={nBlocks} min={1} max={4} step={1} digits={0} />
    <Slider label="Convolutions per block" bind:value={convs} min={1} max={3} step={1} digits={0} />
    {#each [0, 1, 2, 3] as b (b)}
      {#if b < nBlocks}
        <Slider label={`Channels, block ${b + 1}`} bind:value={wIdx[b]} min={0} max={WIDTHS.length - 1} step={1} digits={0} format={(v) => String(WIDTHS[v])} />
      {/if}
    {/each}
  </div>

  <div class="widget-row opts" role="group" aria-label="Kernel, padding, BatchNorm and head">
    <span class="optlabel">Kernel</span>
    {#each [3, 5] as kk (kk)}
      <button type="button" class="btn btn-small" class:active={k === kk} aria-pressed={k === kk} data-testid={`cb-k${kk}`} onclick={() => (k = kk)}>{kk}×{kk}</button>
    {/each}
    <span class="optlabel">Padding</span>
    <button type="button" class="btn btn-small" class:active={pad === 'same'} aria-pressed={pad === 'same'} data-testid="cb-same" onclick={() => (pad = 'same')}>same</button>
    <button type="button" class="btn btn-small" class:active={pad === 'valid'} aria-pressed={pad === 'valid'} data-testid="cb-valid" onclick={() => (pad = 'valid')}>none</button>
    <button type="button" class="btn btn-small" class:active={bn} aria-pressed={bn} data-testid="cb-bn" onclick={() => (bn = !bn)}>BatchNorm</button>
    <span class="optlabel">Head</span>
    <button type="button" class="btn btn-small" class:active={head === 'gap'} aria-pressed={head === 'gap'} data-testid="cb-gap" onclick={() => (head = 'gap')}>global avg</button>
    <button type="button" class="btn btn-small" class:active={head === 'flatten'} aria-pressed={head === 'flatten'} data-testid="cb-flat" onclick={() => (head = 'flatten')}>flatten</button>
  </div>

  {#if S.error}
    <p class="flag bad" role="alert" data-testid="cb-error"><b>Error.</b> {S.error}</p>
  {/if}

  <svg class="diagram" viewBox={`0 0 ${Math.max(300, stages.length * 70)} 80`} role="img" aria-label={label} data-testid="cb-diagram">
    {#each stages as st, i (i)}
      {@const x = 6 + i * 70}
      {@const bh = boxH(st.h)}
      <rect x={x + (64 - boxW(st.c)) / 2} y={4 + (48 - bh) / 2} width={boxW(st.c)} height={bh} class="box" />
      <text x={x + 32} y={64} class="dlab">{i === 0 ? 'input' : `block ${i}`}</text>
      <text x={x + 32} y={77} class="dlab2">{i === 0 ? '3×32×32' : `${st.c}×${st.h}×${st.h}`}</text>
    {/each}
  </svg>
  <p class="widget-hint">Each box is the output of a block: its height follows the height of the map, its width follows the number of channels (on a log scale).</p>

  <ul class="layers" data-testid="cb-table" aria-label="Layers, output shapes and parameters">
    <li class="lhead"><span>Layer</span><span>Output (C,H,W)</span><span>Params</span></li>
    {#each S.rows as r, i (i)}
      <li class="lrow" data-testid="cb-row" data-shape={r.shape.join(',')} data-params={r.params}>
        <span class="lname">{r.name}<small>{r.detail}</small></span>
        <span class="lshape">{shapeText(r.shape)}</span>
        <span class="lpar">{r.params ? fmtInt(r.params) : '0'}
          {#if r.params}<i class="pbar" style={`width:${Math.max(2, (100 * r.params) / maxP)}%`}></i>{/if}
        </span>
      </li>
    {/each}
  </ul>

  {#if !S.error}
    <p class="readout" data-testid="cb-readout">Total: <b>{fmtInt(S.total)}</b> parameters and <b>{fmtInt(S.macs)}</b> multiply-adds per image. The MLP of the lesson (3072→512→256→10) has <b>{fmtInt(S.mlp)}</b> parameters: <b>{fmt1(ratio)}</b> times {ratio >= 1 ? 'as many' : 'the count here'}.</p>
  {/if}
</div>

<style>
  .widget-row .active { border-color: var(--accent); background: var(--accent-soft); }
  .sliders { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 0.2rem 0.9rem; margin: 0.5rem 0 0.3rem; }
  .opts { align-items: center; }
  .optlabel { font-size: 0.8rem; color: var(--text-muted); font-weight: 600; }
  .flag { margin: 0.3rem 0; font-size: 0.9rem; padding: 0.35rem 0.6rem; border-radius: 6px; border-left: 4px solid; }
  .flag.bad { border-color: var(--c-bad); background: color-mix(in srgb, var(--c-bad) 10%, var(--bg-elev)); }
  .diagram { display: block; width: 100%; max-width: 420px; height: auto; margin: 0.4rem 0 0; }
  .box { fill: color-mix(in srgb, var(--c-value) 30%, var(--bg-elev)); stroke: var(--c-value); stroke-width: 1.5; }
  .dlab { font-size: 9.5px; text-anchor: middle; fill: var(--text); font-weight: 700; }
  .dlab2 { font-size: 8.5px; text-anchor: middle; fill: var(--text-muted); font-variant-numeric: tabular-nums; }
  .layers { list-style: none; margin: 0.5rem 0; padding: 0; border: 1px solid var(--c-grid); border-radius: 6px; overflow: hidden; }
  .layers li { display: grid; grid-template-columns: minmax(0, 1.1fr) minmax(0, 1.1fr) minmax(0, 0.8fr); gap: 0.4rem; padding: 0.3rem 0.5rem; font-size: 0.8rem; align-items: center; border-top: 1px solid var(--c-grid); }
  .layers li:first-child { border-top: 0; }
  .lhead { background: var(--bg-elev); font-weight: 700; color: var(--text-muted); font-size: 0.75rem; }
  .lname { display: flex; flex-direction: column; min-width: 0; overflow-wrap: anywhere; font-weight: 600; }
  .lname small { font-weight: 400; color: var(--text-muted); font-size: 0.72rem; }
  .lshape { font-family: var(--font-mono); font-variant-numeric: tabular-nums; color: var(--c-value); overflow-wrap: anywhere; }
  .lpar { font-family: var(--font-mono); font-variant-numeric: tabular-nums; position: relative; text-align: right; min-width: 0; overflow-wrap: anywhere; }
  .pbar { display: block; height: 3px; margin: 2px 0 0 auto; background: var(--c-second); border-radius: 2px; }
  .readout { margin: 0.3rem 0; font-size: 0.95rem; }
</style>
