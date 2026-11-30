<script lang="ts">
  // P1.B5: a small dataset as a matrix. Rows are examples, columns are features.
  // Pick an example (one row) or a feature (one column), and flip to the transpose to see the other layout.
  import { fmt } from '../kit/math';

  const features = ['area (m²)', 'bedrooms', 'age (years)'];
  const X = [
    [120, 3, 15],
    [85, 2, 40],
    [150, 4, 5],
    [60, 1, 30],
    [95, 3, 10],
  ];
  const N = X.length;
  const D = features.length;

  type Sel = { kind: 'example'; i: number } | { kind: 'feature'; j: number };
  let sel = $state<Sel>({ kind: 'example', i: 0 });
  let flipped = $state(false);

  const inSel = (i: number, j: number) => (sel.kind === 'example' ? sel.i === i : sel.j === j);
  const shapeText = $derived(flipped ? `(${D}, ${N})` : `(${N}, ${D})`);
  const code = $derived.by(() => {
    if (!flipped) return sel.kind === 'example' ? `X[${sel.i}]` : `X[:, ${sel.j}]`;
    return sel.kind === 'example' ? `X.T[:, ${sel.i}]` : `X.T[${sel.j}]`;
  });
  const values = $derived(sel.kind === 'example' ? X[sel.i] : X.map((r) => r[sel.j]));
  const meaning = $derived.by(() => {
    if (sel.kind === 'example') return `House ${sel.i + 1} as one vector: ${values.length} numbers, a point in ℝ${['', '', '²', '³'][values.length]}. One example.`;
    const mean = values.reduce((s, v) => s + v, 0) / values.length;
    return `The feature "${features[sel.j]}" for all ${values.length} houses. Its mean is ${fmt(mean)}. One feature across every example.`;
  });
</script>

<div class="widget dm-widget">
  <p class="widget-title">A dataset is a matrix: rows are examples, columns are features</p>

  <div class="tablewrap">
    <table class="mat" data-testid="dm-table" aria-label={`The data matrix, shape ${shapeText}`}>
      <thead>
        <tr>
          <th></th>
          {#if !flipped}
            {#each features as f, j (j)}
              <th scope="col"><button type="button" class="hd" class:on={sel.kind === 'feature' && sel.j === j} data-testid={`dm-feature-${j}`}
                aria-pressed={sel.kind === 'feature' && sel.j === j} onclick={() => (sel = { kind: 'feature', j })}>{f}</button></th>
            {/each}
          {:else}
            {#each X as _, i (i)}
              <th scope="col"><button type="button" class="hd" class:on={sel.kind === 'example' && sel.i === i} data-testid={`dm-example-${i}`}
                aria-pressed={sel.kind === 'example' && sel.i === i} onclick={() => (sel = { kind: 'example', i })}>house {i + 1}</button></th>
            {/each}
          {/if}
        </tr>
      </thead>
      <tbody>
        {#if !flipped}
          {#each X as row, i (i)}
            <tr>
              <th scope="row"><button type="button" class="hd" class:on={sel.kind === 'example' && sel.i === i} data-testid={`dm-example-${i}`}
                aria-pressed={sel.kind === 'example' && sel.i === i} onclick={() => (sel = { kind: 'example', i })}>house {i + 1}</button></th>
              {#each row as v, j (j)}<td class:hl={inSel(i, j)}>{v}</td>{/each}
            </tr>
          {/each}
        {:else}
          {#each features as f, j (j)}
            <tr>
              <th scope="row"><button type="button" class="hd" class:on={sel.kind === 'feature' && sel.j === j} data-testid={`dm-feature-${j}`}
                aria-pressed={sel.kind === 'feature' && sel.j === j} onclick={() => (sel = { kind: 'feature', j })}>{f}</button></th>
              {#each X as row, i (i)}<td class:hl={inSel(i, j)}>{row[j]}</td>{/each}
            </tr>
          {/each}
        {/if}
      </tbody>
    </table>
  </div>

  <div class="readouts">
    <div data-testid="dm-shape">{flipped ? 'X.T' : 'X'}.shape = {shapeText}: {flipped ? `${D} rows (features) and ${N} columns (examples)` : `${N} rows (examples) and ${D} columns (features)`}</div>
    <div data-testid="dm-code">{code} → ({values.join(', ')})</div>
    <div data-testid="dm-meaning">{meaning}</div>
  </div>

  <div class="widget-row">
    <label class="chk"><input type="checkbox" bind:checked={flipped} data-testid="dm-flip" /> Show the transpose X.T (swap rows and columns)</label>
  </div>
  <p class="widget-hint">Click a row label to pick one example, or a column label to pick one feature. The numbers are invented. NumPy counts from 0, so house 1 is row 0.</p>
</div>

<style>
  .tablewrap { overflow-x: auto; }
  table.mat { border-collapse: collapse; margin: 0 auto; font-variant-numeric: tabular-nums; font-size: 0.92rem; }
  td, th { padding: 0.15rem; text-align: center; }
  td { min-width: 3.3rem; height: 2.4rem; border: 1px solid var(--border); font-family: var(--font-mono); font-weight: 600; }
  td.hl { background: color-mix(in srgb, var(--c-value) 22%, var(--bg-elev)); border-color: var(--c-value); color: var(--text); }
  .hd { min-height: 44px; min-width: 44px; padding: 0.2rem 0.4rem; border: 1px solid transparent; border-radius: 6px; background: transparent; color: var(--text); font: inherit; font-size: 0.82rem; font-weight: 700; cursor: pointer; }
  .hd.on { border-color: var(--c-value); background: color-mix(in srgb, var(--c-value) 14%, var(--bg-elev)); color: var(--c-value); }
  .hd:focus-visible { outline: 3px solid var(--focus, var(--accent)); outline-offset: 1px; }
  .readouts div { overflow-wrap: anywhere; }
  .chk { display: inline-flex; align-items: center; gap: 0.4rem; font-size: 0.9rem; min-height: 36px; cursor: pointer; }
  .chk input { width: 1.1rem; height: 1.1rem; accent-color: var(--accent); }
</style>
