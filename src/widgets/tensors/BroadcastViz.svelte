<script lang="ts">
  // P1.B14: the broadcasting visualiser. Two arrays (0 to 3 axes each, sizes 1 to 6), an operation, and NumPy's rule:
  // align the shapes from the right; sizes must be equal or one of them 1; the smaller array is stretched.
  import { broadcast, fmtShape, npShape, size, pad2, stretched, baseA, baseB, type Cell } from './broadcast';

  type Op = '+' | '−';
  type Preset = { id: string; label: string; a: number[]; b: number[]; op: Op };
  const PRESETS: Preset[] = [
    { id: 'row', label: '(3,4) + (4,)', a: [3, 4], b: [4], op: '+' },
    { id: 'col', label: '(3,4) + (3,1)', a: [3, 4], b: [3, 1], op: '+' },
    { id: 'outer', label: '(3,1) + (1,4)', a: [3, 1], b: [1, 4], op: '+' },
    { id: 'bad23', label: '(2,3) + (2,)', a: [2, 3], b: [2], op: '+' },
    { id: 'bad34', label: '(3,) + (4,)', a: [3], b: [4], op: '+' },
    { id: 'bug', label: 'bug: (4,1) − (4,)', a: [4, 1], b: [4], op: '−' },
    { id: 'scalar', label: '(3,) + scalar', a: [3], b: [], op: '+' },
    { id: 'three', label: '(2,3,4) + (3,1)', a: [2, 3, 4], b: [3, 1], op: '+' },
  ];

  // Each array keeps three sizes for its last three axes; `nd` says how many of them are in use.
  const load = (s: number[]) => ({ dims: [1, 1, 1].map((_, k) => (k >= 3 - s.length ? s[k - (3 - s.length)] : 1)), nd: s.length });
  let A = $state(load(PRESETS[0].a));
  let B = $state(load(PRESETS[0].b));
  let op = $state<Op>('+');
  let current = $state('row');

  function usePreset(p: Preset) {
    A = load(p.a);
    B = load(p.b);
    op = p.op;
    current = p.id;
  }
  type Arr = { dims: number[]; nd: number };
  const shapeOf = (x: Arr) => x.dims.slice(3 - x.nd);
  function setNd(x: Arr, nd: number) { x.nd = nd; current = ''; }
  function bump(x: Arr, axis: number, d: number) {
    const k = 3 - x.nd + axis;
    x.dims[k] = Math.max(1, Math.min(6, x.dims[k] + d));
    current = '';
  }

  const sa = $derived(shapeOf(A));
  const sb = $derived(shapeOf(B));
  const res = $derived(broadcast(sa, sb));
  const n = $derived(res.axes.length);
  const flat = $derived(Math.max(sa.length, sb.length) <= 2);
  const bothStretched = $derived(res.ok && res.axes.some((t) => t.kind === 'stretchA') && res.axes.some((t) => t.kind === 'stretchB'));
  const target = $derived<[number, number]>(res.ok && res.shape ? pad2(res.shape.length <= 2 ? res.shape : [1, 1]) : [1, 1]);

  const cellsA = $derived<Cell[]>(flat ? stretched(sa, res.ok ? target : pad2(sa), baseA(sa)) : []);
  const cellsB = $derived<Cell[]>(flat ? stretched(sb, res.ok ? target : pad2(sb), baseB(sb)) : []);
  const cellsR = $derived<Cell[]>(flat && res.ok ? cellsA.map((c, i) => ({ v: op === '+' ? c.v + cellsB[i].v : c.v - cellsB[i].v, ghost: false })) : []);
  const num = (v: number) => String(v).replace('-', '−');

  const status = $derived.by(() => {
    if (!res.ok) {
      const bad = [...res.axes].reverse().filter((t) => t.kind === 'bad');
      const first = bad[0];
      return `Not compatible. Reading from the right, axis ${first.neg} has sizes ${first.a} and ${first.b}: they are different and neither is 1. NumPy stops with a ValueError. Its message looks like: operands could not be broadcast together with shapes ${npShape(sa)} ${npShape(sb)}`;
    }
    const parts: string[] = [`Compatible. The result has shape ${fmtShape(res.shape!)}.`];
    const sameShape = sa.length === sb.length && res.axes.every((t) => t.kind === 'equal' || t.kind === 'both1');
    if (sameShape) parts.push('The two shapes are equal, so nothing is stretched.');
    if (sa.length < sb.length) parts.push(`A has fewer axes, so a leading 1 is added: ${fmtShape(sa)} is treated as ${fmtShape([...Array(sb.length - sa.length).fill(1), ...sa])}.`);
    if (sb.length < sa.length) parts.push(`B has fewer axes, so a leading 1 is added: ${fmtShape(sb)} is treated as ${fmtShape([...Array(sa.length - sb.length).fill(1), ...sb])}.`);
    for (const t of res.axes) {
      if (t.kind === 'stretchA') parts.push(`A is stretched along axis ${t.neg} from 1 to ${t.size}.`);
      if (t.kind === 'stretchB') parts.push(`B is stretched along axis ${t.neg} from 1 to ${t.size}.`);
    }
    if (bothStretched) parts.push(`Both inputs were stretched, so the result has ${size(res.shape!)} entries, more than A (${size(sa)}) or B (${size(sb)}). That is useful when you want every pairing (an outer combination) and a silent bug when you did not expect it.`);
    return parts.join(' ');
  });
  const cls = $derived(!res.ok ? 'bad' : bothStretched ? 'warn' : 'good');
  const mark = (k: string) => (k === 'equal' ? '✓ equal' : k === 'both1' ? '✓ both 1' : k === 'stretchA' ? '✓ stretch A' : k === 'stretchB' ? '✓ stretch B' : '✗ clash');
  const aria = (name: string, s: number[]) => `${name} has shape ${fmtShape(s)}`;
</script>

{#snippet picker(name: string, x: Arr, id: string)}
  <div class="arr" data-testid={`ba-${id}-box`}>
    <div class="arr-head">
      <strong class={id === 'A' ? 'tagA' : 'tagB'}>{name}</strong>
      <span class="shape" data-testid={`ba-${id}-shape`}>{fmtShape(shapeOf(x))}</span>
    </div>
    <div class="seg" role="group" aria-label={`Number of axes of ${name}`}>
      {#each [0, 1, 2, 3] as k (k)}
        <button type="button" class="segb" aria-pressed={x.nd === k} data-testid={`ba-${id}-nd-${k}`} onclick={() => setNd(x, k)}>{k === 0 ? 'scalar' : k === 1 ? '1 axis' : `${k} axes`}</button>
      {/each}
    </div>
    <div class="steps">
      {#each Array.from({ length: x.nd }, (_, i) => i) as i (i)}
        <div class="step" role="group" aria-label={`${name} axis ${i} size`}>
          <button type="button" class="sb" aria-label={`${name} axis ${i}: smaller`} data-testid={`ba-${id}-dec-${i}`} onclick={() => bump(x, i, -1)} disabled={x.dims[3 - x.nd + i] <= 1}>−</button>
          <span class="sv" data-testid={`ba-${id}-val-${i}`}>{x.dims[3 - x.nd + i]}</span>
          <button type="button" class="sb" aria-label={`${name} axis ${i}: larger`} data-testid={`ba-${id}-inc-${i}`} onclick={() => bump(x, i, 1)} disabled={x.dims[3 - x.nd + i] >= 6}>+</button>
        </div>
      {/each}
    </div>
  </div>
{/snippet}

{#snippet grid(cells: Cell[], cols: number, kind: string, label: string, id: string)}
  <div class="blk" data-testid={`ba-blk-${id}`}>
    <div class="blk-cap">{label}</div>
    <div class={`g ${kind}`} style={`grid-template-columns: repeat(${cols}, 2.2rem)`} data-testid={`ba-grid-${id}`}>
      {#each cells as c, i (i)}
        <span class={`c ${c.ghost ? 'ghost' : ''}`} data-ghost={c.ghost ? '1' : '0'}>{num(c.v)}</span>
      {/each}
    </div>
  </div>
{/snippet}

<div class="widget ba-widget" data-testid="ba-root" data-result={res.ok ? res.shape!.join(',') : 'error'} data-op={op}>
  <p class="widget-title">Broadcasting: can these two shapes be combined?</p>

  <div class="widget-row presets" role="group" aria-label="Examples">
    {#each PRESETS as p (p.id)}
      <button type="button" class="btn btn-small" aria-pressed={current === p.id} data-testid={`ba-preset-${p.id}`} onclick={() => usePreset(p)}>{p.label}</button>
    {/each}
  </div>

  <div class="align" data-testid="ba-align" role="table" aria-label="Shapes aligned from the right">
    <div class="arow head" role="row" style={`grid-template-columns: 4.2rem repeat(${n}, 1fr)`}>
      <span role="columnheader"></span>
      {#each res.axes as t (t.neg)}<span role="columnheader" class="hd">axis {t.neg}</span>{/each}
    </div>
    <div class="arow" role="row" style={`grid-template-columns: 4.2rem repeat(${n}, 1fr)`}>
      <span role="rowheader" class="tagA rh">A</span>
      {#each res.axes as t (t.neg)}<span role="cell" class={`ax ${t.a === null ? 'miss' : ''}`} data-testid={`ba-a-${t.neg}`}>{t.a === null ? '1 (added)' : t.a}</span>{/each}
    </div>
    <div class="arow" role="row" style={`grid-template-columns: 4.2rem repeat(${n}, 1fr)`}>
      <span role="rowheader" class="tagB rh">B</span>
      {#each res.axes as t (t.neg)}<span role="cell" class={`ax ${t.b === null ? 'miss' : ''}`} data-testid={`ba-b-${t.neg}`}>{t.b === null ? '1 (added)' : t.b}</span>{/each}
    </div>
    <div class="arow res" role="row" style={`grid-template-columns: 4.2rem repeat(${n}, 1fr)`}>
      <span role="rowheader" class="rh">Result</span>
      {#each res.axes as t (t.neg)}<span role="cell" class={`ax ${t.kind === 'bad' ? 'badc' : ''}`} data-testid={`ba-r-${t.neg}`}>{t.size === null ? '?' : t.size}</span>{/each}
    </div>
    <div class="arow mk" role="row" style={`grid-template-columns: 4.2rem repeat(${n}, 1fr)`}>
      <span role="rowheader" class="rh"></span>
      {#each res.axes as t (t.neg)}<span role="cell" class={`mkc ${t.kind === 'bad' ? 'badc' : 'okc'}`} data-testid={`ba-m-${t.neg}`}>{mark(t.kind)}</span>{/each}
    </div>
  </div>

  {#if flat}
    <div class="pic" data-testid="ba-pic">
      {@render grid(cellsA, res.ok ? target[1] : pad2(sa)[1], 'a', res.ok ? `A ${fmtShape(sa)}${cellsA.some((c) => c.ghost) ? ' stretched' : ''}` : aria('A', sa), 'A')}
      <span class="opsign" aria-hidden="true">{op}</span>
      {@render grid(cellsB, res.ok ? target[1] : pad2(sb)[1], 'b', res.ok ? `B ${fmtShape(sb)}${cellsB.some((c) => c.ghost) ? ' stretched' : ''}` : aria('B', sb), 'B')}
      <span class="opsign" aria-hidden="true">=</span>
      {#if res.ok}
        {@render grid(cellsR, target[1], 'r', `Result ${fmtShape(res.shape!)}`, 'R')}
      {:else}
        <div class="blk" data-testid="ba-blk-R"><div class="blk-cap">Result</div><div class="nores" data-testid="ba-nores">✗ no result</div></div>
      {/if}
    </div>
    <p class="widget-hint">Solid cells are the real entries (A is 1, 2, 3, … and B is 10, 20, 30, … in reading order). Dashed, faded cells are the copies made by stretching. The stretching copies nothing in memory (only the result is a new array); the picture is how to think of it.</p>
  {:else}
    <p class="widget-hint" data-testid="ba-pic">Grids of numbers are drawn when both arrays have at most 2 axes. This result has 3 axes: {res.ok ? `${res.shape![0]} sheets, each ${res.shape![1]} × ${res.shape![2]}` : 'it is not defined'}. Look at the table above: the same rule applies axis by axis.</p>
  {/if}

  <p class={`status ${cls}`} data-testid="ba-status" aria-live="polite">{status}</p>

  <div class="pickers">
    {@render picker('A', A, 'A')}
    <div class="opbox" role="group" aria-label="Operation">
      <button type="button" class="segb opb" aria-pressed={op === '+'} data-testid="ba-op-plus" onclick={() => { op = '+'; current = ''; }}>A + B</button>
      <button type="button" class="segb opb" aria-pressed={op === '−'} data-testid="ba-op-minus" onclick={() => { op = '−'; current = ''; }}>A − B</button>
    </div>
    {@render picker('B', B, 'B')}
  </div>
</div>

<style>
  .presets { margin-top: 0; }
  .pickers { display: grid; gap: 0.6rem; margin-top: 0.8rem; }
  @media (min-width: 40rem) { .pickers { grid-template-columns: 1fr auto 1fr; align-items: start; } }
  .arr { border: 1px solid var(--border); border-radius: var(--radius-sm); padding: 0.5rem 0.6rem; background: var(--bg-sunken); }
  .arr-head { display: flex; align-items: baseline; gap: 0.6rem; margin-bottom: 0.4rem; }
  .shape { font-family: var(--font-mono, monospace); font-weight: 700; font-size: 0.95rem; }
  .tagA { color: var(--c-value); }
  .tagB { color: var(--c-second); }
  .seg { display: flex; flex-wrap: wrap; gap: 0.3rem; }
  .segb { min-height: 44px; min-width: 44px; padding: 0.2rem 0.6rem; border: 1.5px solid var(--border); border-radius: 8px; background: var(--bg-elev); color: var(--text); font: inherit; font-size: 0.85rem; font-weight: 600; cursor: pointer; }
  .segb[aria-pressed='true'] { border-color: var(--accent); background: color-mix(in srgb, var(--accent) 16%, var(--bg-elev)); }
  .segb:focus-visible, .sb:focus-visible, .btn:focus-visible { outline: 3px solid var(--focus, var(--accent)); outline-offset: 1px; }
  .steps { display: flex; flex-wrap: wrap; gap: 0.5rem; margin-top: 0.45rem; min-height: 44px; }
  .step { display: inline-flex; align-items: center; gap: 0.15rem; }
  .sb { width: 44px; height: 44px; border: 1.5px solid var(--border); border-radius: 8px; background: var(--bg-elev); color: var(--text); font-size: 1.2rem; font-weight: 700; cursor: pointer; }
  .sb:disabled { opacity: 0.4; cursor: not-allowed; }
  .sv { min-width: 1.6rem; text-align: center; font-weight: 800; font-variant-numeric: tabular-nums; font-size: 1.05rem; }
  .opbox { display: flex; gap: 0.3rem; justify-content: center; align-items: center; }
  @media (min-width: 40rem) { .opbox { flex-direction: column; align-self: center; } }
  .opb { min-width: 4.2rem; }

  .align { margin-top: 0.8rem; border: 1px solid var(--border); border-radius: var(--radius-sm); overflow: hidden; font-size: 0.88rem; }
  .arow { display: grid; align-items: center; border-top: 1px solid var(--border); }
  .arow:first-child { border-top: 0; }
  .arow > span { padding: 0.35rem 0.4rem; text-align: center; min-width: 0; }
  .arow .rh { text-align: left; font-weight: 700; }
  .hd { font-size: 0.78rem; color: var(--text-muted); font-weight: 600; }
  .ax { font-weight: 800; font-variant-numeric: tabular-nums; font-size: 1rem; }
  .ax.miss { font-weight: 500; font-style: italic; color: var(--text-muted); font-size: 0.8rem; }
  .res { background: var(--bg-sunken); }
  .mkc { font-size: 0.78rem; font-weight: 700; }
  .okc { color: var(--c-good); }
  .badc { color: var(--c-bad); }
  .ax.badc { font-size: 1.1rem; }

  .pic { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 0.5rem 0.7rem; margin-top: 0.8rem; }
  .blk { display: grid; justify-items: center; gap: 0.25rem; }
  .blk-cap { font-size: 0.8rem; font-weight: 700; text-align: center; max-width: 14rem; }
  .g { display: grid; gap: 2px; padding: 0.25rem; border-left: 2px solid var(--text); border-right: 2px solid var(--text); border-radius: 6px; }
  .c { height: 1.9rem; display: grid; place-items: center; border-radius: 4px; border: 1.5px solid transparent; font-size: 0.8rem; font-weight: 700; font-variant-numeric: tabular-nums; }
  .g.a .c { background: color-mix(in srgb, var(--c-value) 22%, var(--bg-elev)); border-color: var(--c-value); }
  .g.b .c { background: color-mix(in srgb, var(--c-second) 22%, var(--bg-elev)); border-color: var(--c-second); }
  .g.r .c { background: var(--bg-sunken); border-color: var(--text-muted); }
  .g.a .c.ghost, .g.b .c.ghost { background: transparent; border-style: dashed; opacity: 0.6; font-weight: 500; font-style: italic; }
  .opsign { font-weight: 800; font-size: 1.3rem; color: var(--text-muted); }
  @media (max-width: 40rem) { .opsign { flex-basis: 100%; text-align: center; line-height: 1; } }
  .nores { width: 6rem; min-height: 3.4rem; display: grid; place-items: center; border: 2px dashed var(--c-bad); color: var(--c-bad); border-radius: 8px; font-weight: 800; font-size: 0.85rem; text-align: center; }
</style>
