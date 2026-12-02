<script lang="ts">
  // P5.4 signature widget: output-size calculator for one convolution dimension (square input). Five integer controls
  // (input size H, kernel size k, padding p, stride s, dilation d); the diagram shows the zero-padded input, the taps of the
  // (dilated) kernel at the chosen output position, or how many outputs read each input pixel; the formula is shown with the
  // numbers put in, and combinations PyTorch rejects or that leave input rows unread are flagged.
  import Slider from '../kit/Slider.svelte';
  import { summarize, taps, formulaText, type Cfg } from './paddingStrideFns';

  let H = $state(8);
  let k = $state(3);
  let p = $state(0);
  let s = $state(2);
  let d = $state(1);
  let pos = $state(0);
  let view = $state<'taps' | 'reads'>('taps');

  const cfg = $derived<Cfg>({ H, k, p, s, d });
  const S = $derived(summarize(cfg));
  const G = $derived(H + 2 * p);
  const posC = $derived(S.valid ? Math.min(pos, S.out * S.out - 1) : 0);
  const rowJ = $derived(S.valid ? Math.floor(posC / S.out) : 0);
  const colJ = $derived(S.valid ? posC % S.out : 0);
  const tapR = $derived(S.valid ? taps(cfg, rowJ) : []);
  const tapC = $derived(S.valid ? taps(cfg, colJ) : []);
  const isTapR = $derived(new Set(tapR));
  const isTapC = $derived(new Set(tapC));
  const idxG = $derived(Array.from({ length: G }, (_, i) => i));
  const idxO = $derived(Array.from({ length: S.valid ? S.out : 0 }, (_, i) => i));

  const W = 320;
  const cell = $derived(Math.max(8, Math.min(24, Math.floor(W / G))));
  const ocell = $derived(S.valid ? Math.max(8, Math.min(24, Math.floor(W / S.out))) : 20);
  const showNum = $derived(cell >= 18);

  const presets: { name: string; v: [number, number, number, number, number] }[] = [
    { name: 'Valid: 3×3 on 8', v: [8, 3, 0, 1, 1] },
    { name: 'Same: p = 1', v: [8, 3, 1, 1, 1] },
    { name: 'Halve: s = 2, p = 1', v: [8, 3, 1, 2, 1] },
    { name: 'Floor: 8, s = 2', v: [8, 3, 0, 2, 1] },
    { name: 'Dilated: d = 2', v: [9, 3, 0, 1, 2] },
    { name: 'Too big: k = 5 on 3', v: [3, 5, 0, 1, 1] },
  ];
  function apply(v: [number, number, number, number, number]) { [H, k, p, s, d] = v; pos = 0; }

  const reads2 = (r: number, c: number) => S.reads[r] * S.reads[c];
  const padded = (r: number, c: number) => r < p || r >= H + p || c < p || c >= H + p;
  const unusedCell = (r: number, c: number) => !padded(r, c) && reads2(r - p, c - p) === 0;
  const winLo = (a: number[]) => (a.length ? Math.min(...a) : 0);
  const winHi = (a: number[]) => (a.length ? Math.max(...a) : 0);
  const fmtN = (v: number) => String(v).replace('-', '−');

  const unusedText = $derived.by(() => {
    if (!S.valid || S.unused.length === 0) return '';
    const idx = S.unused;
    const one = idx.length === 1;
    const names = idx.length === 2 ? `${idx[0]} and ${idx[1]}` : `${idx.slice(0, -1).join(', ')} and ${idx[idx.length - 1]}`;
    const list = one ? `row ${idx[0]}` : idx.length <= 4 ? `rows ${names}` : `${idx.length} rows`;
    const tail = S.unused.every((v, i) => v === H - S.unused.length + i);
    const where = tail ? (one ? ', the last one' : ', the last ones') : ', including some inside the image';
    return `${S.unused.length} of the ${H} input rows (and the same columns) are never read: ${list}${where}. Rows are counted from 0.`;
  });
  const errorText = $derived(S.valid ? '' : `PyTorch raises a RuntimeError: the effective kernel (${S.keff} wide) does not fit in the padded input (${G} wide), so the output size would be ${fmtN(S.out)}.`);
  const label = $derived(S.valid
    ? `Input ${H} by ${H} with padding ${p}, kernel ${k}, stride ${s}, dilation ${d}: output ${S.out} by ${S.out}.${S.unused.length ? ' Some input rows are never read.' : ''}`
    : `Input ${H} by ${H} with padding ${p}, kernel ${k}, dilation ${d}: the kernel does not fit, PyTorch raises an error.`);
  const posText = (v: number) => {
    const q = S.valid ? Math.min(v, S.out * S.out - 1) : 0;
    return `row ${Math.floor(q / Math.max(1, S.out))}, column ${q % Math.max(1, S.out)}`;
  };
</script>

<div class="widget ps" data-testid="ps-root" data-out={S.out} data-keff={S.keff} data-valid={S.valid} data-unused={S.unused.length}
  data-reads={JSON.stringify(S.reads)} data-h={H} data-k={k} data-p={p} data-s={s} data-d={d} data-pos={posC} data-view={view}
  data-macs={S.macs} data-params={S.params}>
  <div class="widget-row" role="group" aria-label="Presets">
    {#each presets as pr (pr.name)}
      <button type="button" class="btn btn-small" data-testid="ps-preset" onclick={() => apply(pr.v)}>{pr.name}</button>
    {/each}
  </div>

  <div class="sliders">
    <Slider label="Input size H" bind:value={H} min={3} max={16} step={1} digits={0} />
    <Slider label="Kernel size k" bind:value={k} min={1} max={7} step={1} digits={0} />
    <Slider label="Padding p" bind:value={p} min={0} max={4} step={1} digits={0} />
    <Slider label="Stride s" bind:value={s} min={1} max={4} step={1} digits={0} />
    <Slider label="Dilation d" bind:value={d} min={1} max={4} step={1} digits={0} />
  </div>

  <div class="panel formula" data-testid="ps-formula">
    <div class="ftitle">out = ⌊(H + 2p − d(k − 1) − 1) / s⌋ + 1</div>
    <div class="fnum" data-testid="ps-formula-num">{formulaText(cfg)}</div>
  </div>

  {#if !S.valid}
    <p class="flag bad" role="alert" data-testid="ps-error"><b>Error.</b> {errorText}</p>
  {:else}
    <p class="readout" data-testid="ps-readout">Input <b>{H}×{H}</b> → output <b>{S.out}×{S.out}</b>. Effective kernel size: d(k − 1) + 1 = <b>{S.keff}</b>.{S.same ? ' The output has the same size as the input.' : ''}</p>
    {#if S.unused.length}<p class="flag warn" data-testid="ps-unused"><b>Warning.</b> {unusedText}</p>{/if}
  {/if}

  <div class="widget-row" role="group" aria-label="What to draw">
    <button type="button" class="btn btn-small" class:active={view === 'taps'} aria-pressed={view === 'taps'} data-testid="ps-view-taps" onclick={() => (view = 'taps')}>Kernel at one position</button>
    <button type="button" class="btn btn-small" class:active={view === 'reads'} aria-pressed={view === 'reads'} data-testid="ps-view-reads" onclick={() => (view = 'reads')}>How often each pixel is read</button>
  </div>

  <div class="grids">
    <div class="gcol">
      <div class="cap">Padded input ({G}×{G}){#if p > 0}, hatched = padding zeros{/if}</div>
      <svg viewBox={`0 0 ${G * cell} ${G * cell}`} class="grid" style={`max-width:${G * cell}px`} role="img" aria-label={label} data-testid="ps-input">
        <defs>
          <pattern id="ps-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="6" height="6" class="hbg" /><line x1="0" y1="0" x2="0" y2="6" class="hline" />
          </pattern>
        </defs>
        {#each idxG as r (r)}
          {#each idxG as c (c)}
            {#if padded(r, c)}
              <rect x={c * cell} y={r * cell} width={cell} height={cell} class="pad" />
              {#if showNum}<text x={c * cell + cell / 2} y={r * cell + cell / 2 + 4} class="num mute">0</text>{/if}
            {:else}
              <rect x={c * cell} y={r * cell} width={cell} height={cell} class="real" class:shade={view === 'reads' && S.valid && !unusedCell(r, c)}
                style={view === 'reads' && S.valid && !unusedCell(r, c) ? `--a:${0.12 + 0.78 * (reads2(r - p, c - p) / Math.max(1, S.maxRead))}` : ''} />
              {#if view === 'reads' && S.valid && showNum}
                <text x={c * cell + cell / 2} y={r * cell + cell / 2 + 4} class="num strong">{reads2(r - p, c - p)}</text>
              {/if}
              {#if S.valid && unusedCell(r, c)}
                <line x1={c * cell + 2} y1={r * cell + 2} x2={(c + 1) * cell - 2} y2={(r + 1) * cell - 2} class="xmark" />
                <line x1={(c + 1) * cell - 2} y1={r * cell + 2} x2={c * cell + 2} y2={(r + 1) * cell - 2} class="xmark" />
              {/if}
            {/if}
          {/each}
        {/each}
        {#if view === 'taps' && S.valid}
          {#each tapR as r (r)}{#each tapC as c (c)}
            <rect x={c * cell + 1} y={r * cell + 1} width={cell - 2} height={cell - 2} class="tap" data-testid="ps-tap" />
            <circle cx={c * cell + cell / 2} cy={r * cell + cell / 2} r={Math.max(1.5, cell / 6)} class="tapdot" />
          {/each}{/each}
          <rect x={winLo(tapC) * cell} y={winLo(tapR) * cell} width={(winHi(tapC) - winLo(tapC) + 1) * cell} height={(winHi(tapR) - winLo(tapR) + 1) * cell} class="win" />
        {/if}
        <rect x={p * cell} y={p * cell} width={H * cell} height={H * cell} class="frame" />
      </svg>
    </div>
    {#if S.valid}
      <div class="gcol">
        <div class="cap">Output ({S.out}×{S.out}){#if view === 'taps'}, tap a cell{/if}</div>
        <svg viewBox={`0 0 ${S.out * ocell} ${S.out * ocell}`} class="grid" style={`max-width:${S.out * ocell}px`} role="img" aria-label={`Output grid, ${S.out} by ${S.out}. Selected: output ${posText(posC)}.`} data-testid="ps-output">
          {#each idxO as r (r)}
            {#each idxO as c (c)}
              <rect x={c * ocell} y={r * ocell} width={ocell} height={ocell} class="out" class:sel={view === 'taps' && r === rowJ && c === colJ} role="presentation"
                onclick={() => { pos = r * S.out + c; view = 'taps'; }} />
            {/each}
          {/each}
        </svg>
      </div>
    {/if}
  </div>

  <ul class="legend">
    <li><span class="sw padsw"></span> padding zero</li>
    {#if view === 'taps'}<li><span class="sw tapsw"></span> kernel tap</li>{:else}<li><span class="sw readsw"></span> darker = read more often</li>{/if}
    <li><span class="sw xsw">✕</span> never read</li>
  </ul>

  {#if S.valid && view === 'taps'}
    <Slider label="Output position" bind:value={pos} min={0} max={S.out * S.out - 1} step={1} digits={0} format={posText} />
  {/if}

  {#if S.valid}
    <p class="widget-hint" data-testid="ps-stats">
      {#if view === 'reads'}A pixel in a corner of the input is read <b>{S.reads[0] * S.reads[0]}</b> time{S.reads[0] * S.reads[0] === 1 ? '' : 's'}, the most-read pixel <b>{S.maxRead}</b> times.{:else}This position reads <b>{k * k}</b> cells (the taps; some may be padding zeros), spread over a {S.keff}×{S.keff} window.{/if}
      Weights in the kernel: <b>{S.params}</b>, whatever p, s and d are. Multiply-adds for one input and one output channel: {S.out}×{S.out}×{k}×{k} = <b>{S.macs}</b>.
    </p>
  {/if}
</div>

<style>
  .widget-row .active { border-color: var(--accent); background: var(--accent-soft); }
  .sliders { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 0.2rem 0.9rem; margin: 0.5rem 0 0.3rem; }
  .panel { margin: 0.4rem 0; }
  .formula { border: 1px solid var(--c-grid); border-radius: 6px; padding: 0.4rem 0.6rem; background: var(--bg-elev); }
  .ftitle { font-size: 0.85rem; color: var(--text-muted); overflow-wrap: anywhere; }
  .fnum { font-family: var(--font-mono); font-size: 0.88rem; color: var(--c-value); overflow-wrap: anywhere; margin-top: 0.15rem; }
  .readout { margin: 0.3rem 0; font-size: 0.95rem; }
  .flag { margin: 0.3rem 0; font-size: 0.9rem; padding: 0.35rem 0.6rem; border-radius: 6px; border-left: 4px solid; }
  .flag.bad { border-color: var(--c-bad); background: color-mix(in srgb, var(--c-bad) 10%, var(--bg-elev)); }
  .flag.warn { border-color: var(--c-second); background: color-mix(in srgb, var(--c-second) 10%, var(--bg-elev)); }
  .grids { display: flex; flex-wrap: wrap; gap: 0.8rem 1.4rem; margin: 0.5rem 0; align-items: flex-start; }
  .gcol { min-width: 0; flex: 0 1 auto; }
  .cap { font-size: 0.8rem; color: var(--text-muted); margin-bottom: 3px; }
  .grid { display: block; width: 100%; height: auto; }
  .pad { fill: url(#ps-hatch); stroke: var(--c-grid); stroke-width: 0.6; }
  .hbg { fill: color-mix(in srgb, var(--c-neutral) 14%, var(--bg-elev)); }
  .hline { stroke: color-mix(in srgb, var(--c-neutral) 55%, transparent); stroke-width: 1.2; }
  .real { fill: var(--bg-elev); stroke: color-mix(in srgb, var(--text-muted) 45%, transparent); stroke-width: 0.8; }
  .real.shade { fill: color-mix(in srgb, var(--c-value) calc(var(--a) * 100%), var(--bg-elev)); }
  .frame { fill: none; stroke: var(--text-muted); stroke-width: 1.4; }
  .tap { fill: var(--c-value); opacity: 0.9; }
  .tapdot { fill: var(--bg); }
  .win { fill: none; stroke: var(--c-value); stroke-width: 2; stroke-dasharray: 5 3; }
  .xmark { stroke: var(--c-bad); stroke-width: 2; stroke-linecap: round; }
  .out { fill: var(--bg-elev); stroke: color-mix(in srgb, var(--text-muted) 55%, transparent); stroke-width: 0.8; cursor: pointer; }
  .out.sel { fill: var(--c-value); stroke: var(--c-value); }
  .num { font-size: 11px; text-anchor: middle; font-variant-numeric: tabular-nums; paint-order: stroke; stroke: var(--bg); stroke-width: 3px; stroke-linejoin: round; }
  .num.strong { fill: var(--text); font-weight: 600; }
  .num.mute { fill: var(--text-muted); }
  .legend { list-style: none; display: flex; flex-wrap: wrap; gap: 0.3rem 1rem; padding: 0; margin: 0.3rem 0; font-size: 0.82rem; color: var(--text-muted); }
  .legend li { display: flex; align-items: center; gap: 0.35rem; }
  .sw { display: inline-flex; align-items: center; justify-content: center; width: 16px; height: 16px; border: 1px solid var(--c-grid); border-radius: 3px; font-size: 11px; line-height: 1; }
  .padsw { background: color-mix(in srgb, var(--c-neutral) 25%, var(--bg-elev)); }
  .tapsw { background: var(--c-value); }
  .readsw { background: color-mix(in srgb, var(--c-value) 60%, var(--bg-elev)); }
  .xsw { color: var(--c-bad); font-weight: 700; }
  :global(html[data-lite='true']) .ps * { transition: none; animation: none; }
</style>
