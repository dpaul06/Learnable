<script lang="ts">
  // P5.13 signature widget: step through a small U-Net (input 3x32x32, three encoder levels, a bottleneck, three decoder levels).
  // The tensor shape is shown at every stage, each skip connection can be switched off, and the picture beside it shows what the
  // decoder knows about a scene mask at that stage. Idealised: a skip hands the decoder the exact average of the mask at its
  // resolution; the up-sampling is bilinear. A trained network learns this only approximately.
  import { N, STAGES, sceneMask, flow } from './segmentationFns';

  let stage = $state(0);
  // skips[0] joins the 32x32 level, skips[1] the 16x16 level, skips[2] the 8x8 level
  let skips = $state<[boolean, boolean, boolean]>([true, true, true]);

  const mask = sceneMask();
  const F = $derived(flow(mask, skips));
  const nObj = mask.flat().reduce((a, b) => a + b, 0);
  const st = $derived(STAGES[stage]);
  const shapeStr = (s: [number, number, number]) => `(${s[0]}, ${s[1]}, ${s[2]})`;

  // what the decoder knows at each stage: a matrix at the stage's resolution
  const known = $derived.by(() => {
    switch (stage) {
      case 0: return F.L32;
      case 1: return F.L32;
      case 2: return F.L16;
      case 3: return F.L8;
      case 4: return F.L4;
      case 5: return F.d8;
      case 6: return F.d16;
      case 7: return F.d32;
      default: return F.pred;
    }
  });
  const res = $derived(known.length);
  const cellU = $derived(128 / res);
  const showNums = $derived(res <= 8);
  const fmtN = (v: number) => (v === 0 ? '0' : v === 1 ? '1' : v.toFixed(2).replace(/^0/, ''));
  const idxN = Array.from({ length: N }, (_, i) => i);
  // Only the cells that differ from the empty background are drawn (at most a few hundred rects at 32 by 32), so a stage change stays fast.
  type Cell = { r: number; c: number; v: number; kind: 'soft' | 'tp' | 'fp' | 'fn' };
  const drawn = $derived.by(() => {
    const out: Cell[] = [];
    for (let r = 0; r < res; r++) for (let c = 0; c < res; c++) {
      const v = known[r][c];
      if (stage === 8) {
        const p = v >= 0.5, t = mask[r][c] === 1;
        if (p && t) out.push({ r, c, v, kind: 'tp' }); else if (p) out.push({ r, c, v, kind: 'fp' }); else if (t) out.push({ r, c, v, kind: 'fn' });
      } else if (v > 0 || showNums) out.push({ r, c, v, kind: 'soft' });
    }
    return out;
  });

  // decoder levels: level 3 (8x8) uses skips[2], level 2 (16x16) uses skips[1], level 1 (32x32) uses skips[0]
  const decSkip = $derived(stage === 5 ? skips[2] : stage === 6 ? skips[1] : stage === 7 ? skips[0] : true);
  const decCfg = [
    { up: [64, 8, 8], skipCh: 64, cat: [128, 8, 8], out: [64, 8, 8], pOn: 110720, pOff: 73856, lvl: 3, res: 8 },
    { up: [32, 16, 16], skipCh: 32, cat: [64, 16, 16], out: [32, 16, 16], pOn: 27712, pOff: 18496, lvl: 2, res: 16 },
    { up: [16, 32, 32], skipCh: 16, cat: [32, 32, 32], out: [16, 32, 32], pOn: 6944, pOff: 4640, lvl: 1, res: 32 },
  ] as const;
  const dc = $derived(stage >= 5 && stage <= 7 ? decCfg[stage - 5] : null);

  const sizeText = $derived.by(() => {
    if (stage === 0) return 'The input is a colour image, 3 channels of 32 by 32 pixels. The net will output one label per pixel.';
    if (stage === 1) return 'Two 3×3 convolutions with padding 1 and ReLU: 3 → 16 channels, the size stays 32 by 32. This map is saved for skip 1.';
    if (stage === 2) return '2×2 max pooling halves the size to 16 by 16, then two 3×3 convolutions double the channels to 32. Saved for skip 2.';
    if (stage === 3) return 'Pool again (8 by 8), channels double to 64. Saved for skip 3.';
    if (stage === 4) return 'Pool again (4 by 4), channels double to 128. Every pixel of this map summarises a 8 by 8 patch of the input. This is the narrowest part of the U.';
    if (stage === 8) return 'A 1×1 convolution turns the 16 channels at each pixel into 2 class scores (object and background). The argmax over the channel axis gives the label of each pixel.';
    return '';
  });

  const labelAll = $derived(`U-Net explorer. Stage ${stage + 1} of 9: ${st.name}, output shape ${shapeStr(st.shape)}. Skips at 32, 16 and 8 pixels: ${skips.map((s) => (s ? 'on' : 'off')).join(', ')}.`);
  const nSkips = $derived(skips.filter(Boolean).length);

  // diagram geometry: column centres and level centres
  const cx = [30, 76, 122, 168, 214, 260, 306];
  const lvY = [52, 105, 155, 200];
  const lvH = [60, 44, 32, 22];
  const chW = [12, 16, 22, 30]; // box width for 16, 32, 64, 128 channels
  const boxes = [
    { id: 1, col: 0, lv: 0, w: chW[0] }, { id: 2, col: 1, lv: 1, w: chW[1] }, { id: 3, col: 2, lv: 2, w: chW[2] },
    { id: 4, col: 3, lv: 3, w: chW[3] },
    { id: 5, col: 4, lv: 2, w: chW[2] }, { id: 6, col: 5, lv: 1, w: chW[1] }, { id: 7, col: 6, lv: 0, w: chW[0] },
  ];
  const skipLines = [
    { k: 2, enc: 2, dec: 4, lv: 2, stg: 5 }, { k: 1, enc: 1, dec: 5, lv: 1, stg: 6 }, { k: 0, enc: 0, dec: 6, lv: 0, stg: 7 },
  ];
  const lvText = ['32²', '16²', '8²', '4²'];
  function pick(i: number) { stage = i; }
  function setAll(v: boolean) { skips = [v, v, v]; }
  function toggle(i: number) { const s = [...skips] as [boolean, boolean, boolean]; s[i] = !s[i]; skips = s; }
  const decIdx = [2, 1, 0]; // decoder column 4, 5, 6 -> skips index
  const hasSk = (col: number) => col >= 4 && skips[decIdx[col - 4]];
  const boxW = (col: number) => (col <= 3 ? boxes[col].w : boxes[col].w * (hasSk(col) ? 2 : 1));
  const leftX = (col: number) => cx[col] - boxW(col) / 2;
  const rightX = (col: number) => cx[col] + boxW(col) / 2;
  const activeBox = $derived(stage >= 1 && stage <= 7 ? stage : 0);
</script>

<div class="widget unx" data-testid="un-root" data-stage={stage} data-skips={skips.map((s) => (s ? 1 : 0)).join('')} data-iou={F.iou.toFixed(4)}
  data-tp={F.tp} data-fp={F.fp} data-fn={F.fn} data-shape={shapeStr(st.shape)} data-res={res} role="group" aria-label={labelAll}>
  <div class="widget-row" role="group" aria-label="Step through the network">
    <button type="button" class="btn btn-small" aria-label="Previous stage" aria-disabled={stage === 0} data-testid="un-prev" onclick={() => (stage = Math.max(0, stage - 1))}>◀ Back</button>
    <output class="stg" data-testid="un-name">{stage + 1}/9 · {st.name}</output>
    <button type="button" class="btn btn-small" aria-label="Next stage" aria-disabled={stage === 8} data-testid="un-next" onclick={() => (stage = Math.min(8, stage + 1))}>Next ▶</button>
  </div>
  <div class="widget-row chips" role="group" aria-label="Jump to a stage">
    {#each STAGES as s, i (i)}
      <button type="button" class="btn btn-small chip" class:active={stage === i} aria-pressed={stage === i} aria-label={`Stage ${i + 1}: ${s.name}`} data-testid={`un-stage-${i}`} onclick={() => pick(i)}>{s.short}</button>
    {/each}
  </div>
  <div class="widget-row" role="group" aria-label="Skip connections">
    <span class="lab">Skips</span>
    <button type="button" class="btn btn-small" class:active={skips[2]} aria-pressed={skips[2]} data-testid="un-skip-8" onclick={() => toggle(2)}>8×8 {skips[2] ? 'on' : 'off'}</button>
    <button type="button" class="btn btn-small" class:active={skips[1]} aria-pressed={skips[1]} data-testid="un-skip-16" onclick={() => toggle(1)}>16×16 {skips[1] ? 'on' : 'off'}</button>
    <button type="button" class="btn btn-small" class:active={skips[0]} aria-pressed={skips[0]} data-testid="un-skip-32" onclick={() => toggle(0)}>32×32 {skips[0] ? 'on' : 'off'}</button>
  </div>
  <div class="widget-row" role="group" aria-label="All skips">
    <button type="button" class="btn btn-small" data-testid="un-all-on" aria-disabled={nSkips === 3} onclick={() => setAll(true)}>All skips on (U-Net)</button>
    <button type="button" class="btn btn-small" data-testid="un-all-off" aria-disabled={nSkips === 0} onclick={() => setAll(false)}>All skips off</button>
  </div>

  <svg viewBox="0 0 336 232" class="dia" role="img" aria-label={`Diagram of the U: three encoder boxes going down, the bottleneck, three decoder boxes going up, and a skip line between each encoder level and its decoder level. Current stage: ${st.name}.`} data-testid="un-diagram">
    <!-- skip lines -->
    {#each skipLines as sl (sl.k)}
      {@const on = skips[sl.k]}
      <line x1={rightX(sl.enc) + 2} y1={lvY[sl.lv]} x2={leftX(sl.dec) - 2} y2={lvY[sl.lv]} class="skip" class:off={!on} class:cur={stage === sl.stg} />
      {#if !on}
        {@const mx = (cx[sl.enc] + cx[sl.dec]) / 2}
        <line x1={mx - 5} y1={lvY[sl.lv] - 5} x2={mx + 5} y2={lvY[sl.lv] + 5} class="xmark" /><line x1={mx + 5} y1={lvY[sl.lv] - 5} x2={mx - 5} y2={lvY[sl.lv] + 5} class="xmark" />
      {/if}
      <text x={(cx[sl.enc] + cx[sl.dec]) / 2} y={lvY[sl.lv] - 7} class="tag">{on ? `skip ${lvText[sl.lv]}` : 'no skip'}</text>
    {/each}
    <!-- connections between neighbouring boxes -->
    {#each [0, 1, 2, 3, 4, 5] as i (i)}
      <line x1={rightX(i) + 1} y1={lvY[boxes[i].lv]} x2={leftX(i + 1) - 1} y2={lvY[boxes[i + 1].lv]} class="conn" />
    {/each}
    <!-- boxes -->
    {#each boxes as b (b.id)}
      {@const h = lvH[b.lv]}
      {@const y0 = lvY[b.lv] - h / 2}
      {#if b.col <= 3}
        <rect x={cx[b.col] - b.w / 2} y={y0} width={b.w} height={h} class="bx" class:cur={activeBox === b.id} class:done={stage > b.id} data-testid={`un-box-${b.id}`} />
      {:else}
        {@const sk = skips[[2, 1, 0][b.col - 4]]}
        {@const tw = sk ? b.w * 2 : b.w}
        {#if sk}<rect x={cx[b.col] - tw / 2} y={y0} width={b.w} height={h} class="bx sk" class:cur={activeBox === b.id} data-testid={`un-boxskip-${b.id}`} />{/if}
        <rect x={cx[b.col] - tw / 2 + (sk ? b.w : 0)} y={y0} width={b.w} height={h} class="bx" class:cur={activeBox === b.id} class:done={stage > b.id} data-testid={`un-box-${b.id}`} />
      {/if}
      <text x={cx[b.col]} y={y0 + h + 12} class="tag">{lvText[b.lv]}</text>
    {/each}
    <!-- input and output arrows -->
    <line x1="3" y1={lvY[0]} x2="20" y2={lvY[0]} class="io" class:cur={stage === 0} marker-end="url(#unarrow)" />
    <text x="12" y={lvY[0] - 8} class="tag">in</text>
    <line x1="318" y1={lvY[0]} x2="333" y2={lvY[0]} class="io" class:cur={stage === 8} marker-end="url(#unarrow)" />
    <text x="322" y={lvY[0] - 8} class="tag">out</text>
    <defs><marker id="unarrow" viewBox="0 0 6 6" refX="5" refY="3" markerWidth="6" markerHeight="6" orient="auto"><path d="M0,0 L6,3 L0,6 z" class="arrowhead" /></marker></defs>
    <text x="2" y="228" class="cap2">pool ↘ (encoder)</text>
    <text x="334" y="228" class="cap2 endt">up-convolution ↗ (decoder)</text>
  </svg>

  <div class="info" role="status" data-testid="un-info">
    <p class="shape">Output of this stage: <b data-testid="un-shape">{shapeStr(st.shape)}</b> <span class="lab">(C, H, W) for one image</span></p>
    {#if dc}
      <p>Up-convolution (2×2, stride 2): <b>{shapeStr([...dc.up] as [number, number, number])}</b>.
        {#if decSkip}Concatenate skip {dc.lvl}: {dc.up[0]} + {dc.skipCh} channels = <b>{shapeStr([...dc.cat] as [number, number, number])}</b>.{:else}<span class="bad">No skip: nothing to concatenate, the tensor stays {shapeStr([...dc.up] as [number, number, number])}.</span>{/if}
        Two 3×3 convolutions: <b>{shapeStr([...dc.out] as [number, number, number])}</b>.</p>
      <p class="lab">The two convolutions of this level have {decSkip ? dc.pOn.toLocaleString('en-US') : dc.pOff.toLocaleString('en-US')} parameters{decSkip ? '' : ` (${dc.pOn.toLocaleString('en-US')} with the skip)`}.</p>
    {:else}
      <p>{sizeText}</p>
    {/if}
  </div>

  <div class="grids">
    <div class="gcol">
      <div class="cap">True mask (object = blue, {nObj} of 1024 pixels)</div>
      <svg viewBox="0 0 128 128" class="grid" role="img" aria-label="True mask: a disc, a rectangle, a thin one-pixel line and a small two by two dot." data-testid="un-truth">
        {#each idxN as r (r)}{#each idxN as c (c)}{#if mask[r][c]}<rect x={c * 4} y={r * 4} width="4" height="4" class="obj" />{/if}{/each}{/each}
        <rect x="0" y="0" width="128" height="128" class="frame" />
      </svg>
    </div>
    <div class="gcol">
      <div class="cap" data-testid="un-cap">{#if stage === 8}Prediction: argmax of the scores ({res}×{res}){:else if stage === 0}The image has the full {res}×{res} detail{:else}What this stage knows at {res}×{res} (share of each cell that is object){/if}</div>
      <svg viewBox="0 0 128 128" class="grid" role="img" aria-label={`The mask information available at this stage, drawn at ${res} by ${res} cells.${stage === 8 ? ` Correct object pixels ${F.tp}, false object pixels ${F.fp}, missed object pixels ${F.fn}.` : ''}`} data-testid="un-known">
        <rect x="0" y="0" width="128" height="128" class="bgr" />
        {#each drawn as d, k (k)}
          <rect x={d.c * cellU} y={d.r * cellU} width={cellU} height={cellU} class={d.kind === 'soft' ? 'soft' : `cell ${d.kind === 'tp' ? 'tp' : d.kind === 'fp' ? 'fpc' : 'fnc'}`} style={d.kind === 'soft' ? `--a:${d.v}` : ''} />
          {#if showNums && d.kind === 'soft'}<text x={d.c * cellU + cellU / 2} y={d.r * cellU + cellU / 2 + (res <= 4 ? 4 : 3)} class="num" style={res <= 4 ? 'font-size:11px' : 'font-size:7.5px'}>{fmtN(d.v)}</text>{/if}
        {/each}
        <rect x="0" y="0" width="128" height="128" class="frame" />
      </svg>
    </div>
  </div>

  {#if stage >= 7}
    <p class="readout" data-testid="un-readout">
      If this were the final map: the intersection over union with the true mask is <b>{F.iou.toFixed(2)}</b>
      ({F.tp} object pixels found, {F.fp} wrongly marked, {F.fn} missed of {nObj}).
    </p>
  {/if}
  {#if stage === 8}
    <ul class="legend">
      <li><span class="sw tpsw"></span> found (true positive)</li>
      <li><span class="sw fpsw"></span> wrongly marked (false positive)</li>
      <li><span class="sw fnsw">✕</span> missed (false negative, red outline)</li>
    </ul>
  {/if}
  <p class="widget-hint">Idealised picture: a skip hands the decoder the exact share of object pixels in each cell at its resolution, and up-sampling is bilinear. A trained network is not this perfect, but the information it can use is limited in the same way. The mask was drawn by code.</p>
</div>

<style>
  .widget-row .active { border-color: var(--accent); background: var(--accent-soft); }
  .btn[aria-disabled="true"] { opacity: 0.45; cursor: default; }
  .lab { font-size: 0.85rem; color: var(--text-muted); }
  .stg { font-weight: 700; min-width: 0; flex: 1 1 8rem; text-align: center; font-size: 0.92rem; }
  .chips { gap: 0.25rem; }
  .chip { padding-inline: 0.45rem; min-width: 2.6rem; }
  .dia { display: block; width: 100%; max-width: 520px; height: auto; margin: 0.4rem auto; }
  .bx { fill: color-mix(in srgb, var(--c-value) 22%, var(--bg-elev)); stroke: var(--c-value); stroke-width: 1.2; }
  .bx.done { fill: color-mix(in srgb, var(--c-value) 40%, var(--bg-elev)); }
  .bx.sk { fill: color-mix(in srgb, var(--c-second) 30%, var(--bg-elev)); stroke: var(--c-second); }
  .bx.cur { stroke: var(--text); stroke-width: 3; }
  .skip { stroke: var(--c-second); stroke-width: 2; }
  .skip.off { stroke: var(--text-muted); stroke-dasharray: 4 4; stroke-width: 1.4; opacity: 0.7; }
  .skip.cur { stroke-width: 3.4; }
  .xmark { stroke: var(--c-bad); stroke-width: 2.2; stroke-linecap: round; }
  .conn { stroke: var(--c-value); stroke-width: 1.4; opacity: 0.8; }
  .io { stroke: var(--text-muted); stroke-width: 1.6; }
  .io.cur { stroke: var(--text); stroke-width: 3; }
  .arrowhead { fill: var(--text-muted); }
  .tag { font-size: 10px; text-anchor: middle; fill: var(--text-muted); }
  .cap2 { font-size: 10px; fill: var(--text-muted); }
  .endt { text-anchor: end; }
  .info { margin: 0.3rem 0; font-size: 0.93rem; }
  .info p { margin: 0.25rem 0; }
  .bad { color: var(--c-bad); font-weight: 600; }
  .grids { display: flex; flex-wrap: wrap; gap: 0.6rem 0.8rem; margin: 0.5rem 0; align-items: flex-start; }
  .gcol { min-width: 0; flex: 0 1 130px; }
  .cap { font-size: 0.8rem; color: var(--text-muted); margin-bottom: 3px; min-height: 4.2em; }
  .grid { display: block; width: 100%; max-width: 130px; height: auto; }
  .bgr { fill: var(--bg-elev); }
  .frame { fill: none; stroke: var(--text-muted); stroke-width: 1; }
  .obj { fill: var(--c-value); }
  .soft { fill: color-mix(in srgb, var(--c-value) calc(var(--a) * 100%), var(--bg-elev)); }
  .cell { fill: var(--bg-elev); stroke: none; }
  .cell.tp { fill: var(--c-value); }
  .cell.fpc { fill: var(--c-second); }
  .cell.fnc { fill: var(--bg-elev); stroke: var(--c-bad); stroke-width: 1; }
  .num { text-anchor: middle; fill: var(--text); font-weight: 600; paint-order: stroke; stroke: var(--bg); stroke-width: 2.4px; stroke-linejoin: round; font-variant-numeric: tabular-nums; }
  .readout { margin: 0.4rem 0; font-size: 0.95rem; }
  .legend { list-style: none; display: flex; flex-wrap: wrap; gap: 0.3rem 1rem; padding: 0; margin: 0.3rem 0; font-size: 0.82rem; color: var(--text-muted); }
  .legend li { display: flex; align-items: center; gap: 0.35rem; }
  .sw { display: inline-flex; align-items: center; justify-content: center; width: 16px; height: 16px; border: 1px solid var(--c-grid); border-radius: 3px; font-size: 11px; line-height: 1; }
  .tpsw { background: var(--c-value); }
  .fpsw { background: var(--c-second); }
  .fnsw { border: 2px solid var(--c-bad); color: var(--c-bad); font-weight: 700; }
  :global(html[data-lite='true']) .unx * { transition: none; animation: none; }
</style>
