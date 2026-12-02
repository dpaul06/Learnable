<script lang="ts">
  // P5.6 signature widget: a stack of three windowed layers (convolution, max pooling or average pooling) on a 15x15 input,
  // drawn as grids. Pick a neuron in any layer (click, arrow keys, or the sliders) and every earlier layer shows which cells
  // can influence it: its receptive field. The recursion r_l = r_{l-1} + (k_eff - 1) j_{l-1}, j_l = j_{l-1} s_l is shown with
  // the numbers put in. No padding, so every field lies fully inside the input.
  import Slider from '../kit/Slider.svelte';
  import { INPUT, dOf, keff, sizes, chain, axisSets, span, kindName, type Layer, type Kind } from './poolingRfFns';

  const mk = (kind: Kind, k: number, s: number, d = 1): Layer => ({ kind, k, s, d });
  let layers = $state<Layer[]>([mk('conv', 3, 1), mk('max', 2, 2), mk('conv', 3, 1)]);
  let selL = $state(3);
  let selR = $state(1);
  let selC = $state(1);

  const sz = $derived(sizes(layers));
  const m = $derived(sz.length - 1); // number of layers that fit
  const ch = $derived(chain(layers));
  const l = $derived(Math.max(1, Math.min(selL, m)));
  const R = $derived(m >= 1 ? Math.min(selR, sz[l] - 1) : 0);
  const C = $derived(m >= 1 ? Math.min(selC, sz[l] - 1) : 0);
  const rows = $derived(m >= 1 ? axisSets(layers, l, R) : []);
  const cols = $derived(m >= 1 ? axisSets(layers, l, C) : []);
  const rf = $derived(m >= 1 ? ch.r[l] : 1);

  const presets: { name: string; v: Layer[] }[] = [
    { name: 'Conv, pool, conv', v: [mk('conv', 3, 1), mk('max', 2, 2), mk('conv', 3, 1)] },
    { name: 'Three 3×3 convs', v: [mk('conv', 3, 1), mk('conv', 3, 1), mk('conv', 3, 1)] },
    { name: 'Stride 2 each time', v: [mk('conv', 3, 2), mk('conv', 3, 2), mk('conv', 3, 2)] },
    { name: 'Dilations 1, 2, 4', v: [mk('conv', 3, 1, 1), mk('conv', 3, 1, 2), mk('conv', 3, 1, 4)] },
    { name: 'Pool first', v: [mk('max', 2, 2), mk('conv', 3, 1), mk('conv', 3, 1)] },
  ];
  function apply(v: Layer[]) {
    layers = v.map((x) => ({ ...x }));
    selL = 3; selR = 1; selC = 1;
  }

  type Field = 'k' | 's' | 'd';
  const lim: Record<Field, [number, number]> = { k: [1, 5], s: [1, 3], d: [1, 4] };
  function bump(i: number, f: Field, dv: number) {
    const [lo, hi] = lim[f];
    layers[i][f] = Math.max(lo, Math.min(hi, layers[i][f] + dv));
  }
  function setKind(i: number, kind: Kind) { layers[i].kind = kind; }

  const cellOf = (n: number) => Math.max(8, Math.min(20, Math.floor(300 / n)));
  const levels = $derived(Array.from({ length: m + 1 }, (_, i) => i));
  const seen = (i: number, a: number, b: number) => i < l && rows[i]?.has(a) && cols[i]?.has(b);
  const isSel = (i: number, a: number, b: number) => i === l && a === R && b === C;

  function pick(i: number, a: number, b: number) {
    if (i < 1) return;
    selL = i; selR = a; selC = b;
  }
  function keydown(e: KeyboardEvent, i: number) {
    if (i < 1) return;
    const n = sz[i];
    let a = i === l ? R : Math.min(R, n - 1), b = i === l ? C : Math.min(C, n - 1);
    if (e.key === 'ArrowUp') a--;
    else if (e.key === 'ArrowDown') a++;
    else if (e.key === 'ArrowLeft') b--;
    else if (e.key === 'ArrowRight') b++;
    else return;
    e.preventDefault();
    pick(i, Math.max(0, Math.min(n - 1, a)), Math.max(0, Math.min(n - 1, b)));
  }

  const layerText = (L: Layer) => `${kindName(L.kind)} ${L.k}×${L.k}, stride ${L.s}${L.kind === 'conv' && L.d > 1 ? `, dilation ${L.d}` : ''}`;
  const sub = ['₀', '₁', '₂', '₃'];
  const box = (i: number) => {
    if (i >= l || !rows[i]) return null;
    const r0 = Math.min(...rows[i]), r1 = Math.max(...rows[i]), c0 = Math.min(...cols[i]), c1 = Math.max(...cols[i]);
    return { r0, c0, h: r1 - r0 + 1, w: c1 - c0 + 1 };
  };
  const seenCount = $derived(m >= 1 ? rows[0].size * cols[0].size : 0);
  const spanR = $derived(m >= 1 ? span(rows[0]) : 1);
  const label = $derived(m >= 1
    ? `Stack of ${m} layers on a ${INPUT} by ${INPUT} input. Selected: layer ${l}, row ${R + 1}, column ${C + 1}. Its receptive field is ${rf} by ${rf} input pixels.`
    : 'The first layer does not fit on the input.');
</script>

<div class="widget rfs" data-testid="rf-root" data-sizes={JSON.stringify(sz)} data-r={JSON.stringify(ch.r)} data-j={JSON.stringify(ch.j)}
  data-sel={JSON.stringify([l, R, C])} data-rows={JSON.stringify(rows.map((s) => [...s].sort((a, b) => a - b)))}
  data-cols={JSON.stringify(cols.map((s) => [...s].sort((a, b) => a - b)))} data-rf={rf} data-seen={seenCount} role="group" aria-label={label}>
  <div class="widget-row" role="group" aria-label="Presets">
    {#each presets as pr (pr.name)}
      <button type="button" class="btn btn-small" data-testid="rf-preset" onclick={() => apply(pr.v)}>{pr.name}</button>
    {/each}
  </div>

  <div class="cards">
    {#each layers as L, i (i)}
      <div class="card" data-testid={`rf-card-${i + 1}`}>
        <div class="ctitle">Layer {i + 1}</div>
        <div class="kinds" role="group" aria-label={`Layer ${i + 1} type`}>
          {#each [['conv', 'Conv'], ['max', 'Max pool'], ['avg', 'Avg pool']] as [kd, nm] (kd)}
            <button type="button" class="btn btn-small kb" class:active={L.kind === kd} aria-pressed={L.kind === kd}
              data-testid={`rf-L${i + 1}-${kd}`} onclick={() => setKind(i, kd as Kind)}>{nm}</button>
          {/each}
        </div>
        <div class="steps">
          {#each [['k', 'size k'], ['s', 'stride s'], ['d', 'dilation d']] as [f, nm] (f)}
            {@const off = f === 'd' && L.kind !== 'conv'}
            <div class="step" class:off>
              <span class="slab" id={`rf-lab-${i}-${f}`}>{nm}</span>
              <button type="button" class="sb" aria-label={`Decrease ${nm} of layer ${i + 1}`} aria-disabled={off || L[f as Field] <= lim[f as Field][0]}
                data-testid={`rf-L${i + 1}-${f}-minus`} onclick={() => { if (!off) bump(i, f as Field, -1); }}>−</button>
              <output class="sv" aria-labelledby={`rf-lab-${i}-${f}`} data-testid={`rf-L${i + 1}-${f}-val`}>{off ? 1 : L[f as Field]}</output>
              <button type="button" class="sb" aria-label={`Increase ${nm} of layer ${i + 1}`} aria-disabled={off || L[f as Field] >= lim[f as Field][1]}
                data-testid={`rf-L${i + 1}-${f}-plus`} onclick={() => { if (!off) bump(i, f as Field, 1); }}>+</button>
            </div>
          {/each}
        </div>
      </div>
    {/each}
  </div>

  {#if m < layers.length}
    <p class="flag bad" role="alert" data-testid="rf-error"><b>Does not fit.</b> Layer {m + 1} ({layerText(layers[m])}) would need a window of {keff(layers[m])} on a map that is only {sz[m]} wide, so its size would be 0 or less and PyTorch would raise an error (P5.4). Change the settings.</p>
  {/if}

  {#if m >= 1}
    <div class="pick" role="group" aria-label="Choose the neuron">
      <div class="widget-row" role="group" aria-label="Layer of the selected neuron">
        {#each levels.slice(1) as i (i)}
          <button type="button" class="btn btn-small" class:active={l === i} aria-pressed={l === i} data-testid={`rf-look-${i}`}
            onclick={() => { selL = i; }}>Neuron in layer {i}</button>
        {/each}
      </div>
      <div class="sliders">
        <Slider label="Row" value={R} oninput={(v) => (selR = v)} min={0} max={sz[l] - 1} step={1} digits={0} format={(v) => String(v + 1)} />
        <Slider label="Column" value={C} oninput={(v) => (selC = v)} min={0} max={sz[l] - 1} step={1} digits={0} format={(v) => String(v + 1)} />
      </div>
    </div>

    <p class="readout" role="status" data-testid="rf-readout">Neuron <b>row {R + 1}, column {C + 1}</b> of layer {l} sees <b>{spanR}×{spanR}</b> of the {INPUT}×{INPUT} input{#if seenCount < spanR * spanR}, but only <b>{seenCount}</b> of those {spanR * spanR} pixels count: the dilation leaves holes{:else if spanR === INPUT}: the whole input{:else}, {seenCount} of {INPUT * INPUT} pixels{/if}.</p>

    <div class="panel formula" data-testid="rf-formula">
      <div class="ftitle">r<sub>ℓ</sub> = r<sub>ℓ−1</sub> + (k<sub>eff</sub> − 1) · j<sub>ℓ−1</sub>, and j<sub>ℓ</sub> = j<sub>ℓ−1</sub> · s<sub>ℓ</sub>; k<sub>eff</sub> = d(k − 1) + 1</div>
      <div class="fnum" data-testid="rf-line-0">Input: r₀ = 1, j₀ = 1</div>
      {#each Array.from({ length: l }, (_, i) => i + 1) as i (i)}
        {@const L = layers[i - 1]}
        <div class="fnum" data-testid={`rf-line-${i}`}>Layer {i} ({layerText(L)}): r{sub[i]} = {ch.r[i - 1]} + ({keff(L)} − 1)·{ch.j[i - 1]} = <b>{ch.r[i]}</b>, j{sub[i]} = {ch.j[i - 1]}·{L.s} = <b>{ch.j[i]}</b></div>
      {/each}
    </div>
  {/if}

  <div class="stack">
    {#each levels as i (i)}
      {@const n = sz[i]}
      {@const cell = cellOf(n)}
      {@const bx = box(i)}
      <div class="gcol" data-testid={`rf-level-${i}`}>
        <div class="cap">{#if i === 0}Input, {n}×{n}{:else}Layer {i}: {layerText(layers[i - 1])} → {n}×{n}{/if}{#if i < l}. <b>Sees {span(rows[i])}×{span(cols[i])}</b> (jump {ch.j[i]}){/if}</div>
        <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
        <svg viewBox={`0 0 ${n * cell} ${n * cell}`} class="grid" style={`max-width:${n * cell}px`} role="group" tabindex={i >= 1 ? 0 : -1}
          aria-label={i === 0 ? `Input, ${n} by ${n}. ${l >= 1 ? `${seenCount} pixels are in the receptive field.` : ''}` : `Layer ${i}, ${n} by ${n}. Arrow keys select a neuron.`}
          onkeydown={(e) => keydown(e, i)}>
          {#each Array.from({ length: n }, (_, a) => a) as a (a)}
            {#each Array.from({ length: n }, (_, b) => b) as b (b)}
              <rect x={b * cell} y={a * cell} width={cell} height={cell} role="presentation" data-l={i} data-r={a} data-c={b}
                class="cellr" class:seen={seen(i, a, b)} class:sel={isSel(i, a, b)} class:later={i > l} class:clickable={i >= 1}
                onclick={() => pick(i, a, b)} />
              {#if seen(i, a, b) && cell >= 12}
                <circle cx={b * cell + cell / 2} cy={a * cell + cell / 2} r={Math.max(1.5, cell / 8)} class="sdot" />
              {/if}
            {/each}
          {/each}
          {#if bx}
            <rect x={bx.c0 * cell} y={bx.r0 * cell} width={bx.w * cell} height={bx.h * cell} class="bbox" />
          {/if}
          {#if i === l}
            <rect x={C * cell + 1} y={R * cell + 1} width={cell - 2} height={cell - 2} class="ring" />
          {/if}
        </svg>
      </div>
    {/each}
  </div>

  <ul class="legend">
    <li><span class="sw selsw"></span> selected neuron</li>
    <li><span class="sw seensw">•</span> in its receptive field</li>
    <li><span class="sw boxsw"></span> dashed frame: the {rf}×{rf} extent</li>
  </ul>
  <p class="widget-hint">Click a cell of layer 1, 2 or 3, tap a grid and use the arrow keys, or use the buttons and sliders. Convolutions and pooling layers give the same field: only the window size, the stride and the dilation count. Padding is 0 here; with padding, a border neuron has the same field size, clipped at the edge of the image.</p>
</div>

<style>
  .widget-row .active, .kb.active { border-color: var(--accent); background: var(--accent-soft); }
  .cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(230px, 1fr)); gap: 0.5rem; margin: 0.5rem 0; }
  .card { border: 1px solid var(--c-grid); border-radius: 8px; padding: 0.4rem 0.5rem; background: var(--bg-elev); min-width: 0; }
  .ctitle { font-weight: 700; font-size: 0.9rem; margin-bottom: 0.25rem; }
  .kinds { display: flex; flex-wrap: wrap; gap: 0.25rem; margin-bottom: 0.3rem; }
  .steps { display: grid; gap: 0.15rem; }
  .step { display: flex; align-items: center; gap: 0.35rem; }
  .step.off { opacity: 0.45; }
  .slab { flex: 1 1 auto; font-size: 0.85rem; }
  .sb { min-width: 44px; min-height: 44px; border: 1px solid var(--c-grid); border-radius: 6px; background: var(--bg); color: var(--text); font-size: 1.2rem; cursor: pointer; }
  .sb[aria-disabled="true"] { opacity: 0.35; cursor: default; }
  .sv { min-width: 1.4rem; text-align: center; font-family: var(--font-mono); font-weight: 700; color: var(--accent); }
  .sliders { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 0.2rem 0.9rem; margin: 0.4rem 0 0.2rem; }
  .pick { margin-top: 0.4rem; }
  .readout { margin: 0.3rem 0; font-size: 0.95rem; }
  .flag { margin: 0.3rem 0; font-size: 0.9rem; padding: 0.35rem 0.6rem; border-radius: 6px; border-left: 4px solid; }
  .flag.bad { border-color: var(--c-bad); background: color-mix(in srgb, var(--c-bad) 10%, var(--bg-elev)); }
  .formula { border: 1px solid var(--c-grid); border-radius: 6px; padding: 0.4rem 0.6rem; background: var(--bg-elev); margin: 0.4rem 0; }
  .ftitle { font-size: 0.85rem; color: var(--text-muted); overflow-wrap: anywhere; }
  .fnum { font-family: var(--font-mono); font-size: 0.85rem; color: var(--c-value); overflow-wrap: anywhere; margin-top: 0.2rem; }
  .stack { display: flex; flex-wrap: wrap; gap: 0.7rem 1.4rem; margin: 0.6rem 0; align-items: flex-start; }
  .gcol { min-width: 0; max-width: 100%; }
  .cap { font-size: 0.8rem; color: var(--text-muted); margin-bottom: 3px; max-width: 300px; }
  .grid { display: block; width: 100%; height: auto; outline-offset: 3px; }
  .cellr { fill: var(--bg-elev); stroke: color-mix(in srgb, var(--text-muted) 45%, transparent); stroke-width: 0.8; }
  .cellr.later { fill: color-mix(in srgb, var(--c-neutral) 8%, var(--bg-elev)); }
  .cellr.clickable { cursor: pointer; }
  .cellr.seen { fill: color-mix(in srgb, var(--c-value) 38%, var(--bg-elev)); stroke: var(--c-value); }
  .cellr.sel { fill: var(--c-value); stroke: var(--c-value); }
  .sdot { fill: var(--c-value); pointer-events: none; }
  .bbox { fill: none; stroke: var(--text); stroke-width: 1.6; stroke-dasharray: 5 3; pointer-events: none; }
  .ring { fill: none; stroke: var(--text); stroke-width: 2.4; pointer-events: none; }
  .legend { list-style: none; display: flex; flex-wrap: wrap; gap: 0.3rem 1rem; padding: 0; margin: 0.3rem 0; font-size: 0.82rem; color: var(--text-muted); }
  .legend li { display: flex; align-items: center; gap: 0.35rem; }
  .sw { display: inline-flex; align-items: center; justify-content: center; width: 16px; height: 16px; border: 1px solid var(--c-grid); border-radius: 3px; font-size: 11px; line-height: 1; }
  .selsw { background: var(--c-value); outline: 2px solid var(--text); outline-offset: -3px; }
  .seensw { background: color-mix(in srgb, var(--c-value) 38%, var(--bg-elev)); border-color: var(--c-value); color: var(--c-value); }
  .boxsw { border: 2px dashed var(--text); }
  :global(html[data-lite='true']) .rfs * { transition: none; animation: none; }
</style>
