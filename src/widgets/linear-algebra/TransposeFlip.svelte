<script lang="ts">
  // P1.B10: the transpose flips a matrix across its diagonal. Entry (i, j) of A is entry (j, i) of A^T, an m x n
  // matrix becomes n x m, and a symmetric matrix does not change. Tap an entry to follow it; change it with - and +.
  type Preset = { name: string; rows: number[][] };
  const PRESETS: Record<string, Preset> = {
    wide: { name: '2 × 3', rows: [[1, 2, 3], [4, 5, 6]] },
    square: { name: '3 × 3', rows: [[1, 2, 3], [4, 5, 6], [7, 8, 9]] },
    sym: { name: 'Symmetric 3 × 3', rows: [[2, -1, 0], [-1, 2, -1], [0, -1, 2]] },
    col: { name: 'Column 3 × 1', rows: [[1], [2], [3]] },
  };
  let key = $state('wide');
  let A = $state<number[][]>(PRESETS.wide.rows.map((r) => [...r]));
  let sel = $state<[number, number]>([0, 1]);
  let showGram = $state(false);

  const m = $derived(A.length);
  const n = $derived(A[0].length);
  const At = $derived(Array.from({ length: n }, (_, j) => Array.from({ length: m }, (_, i) => A[i][j])));
  const num = (v: number) => String(v).replace('-', '−');

  function pick(k: string) {
    key = k;
    A = PRESETS[k].rows.map((r) => [...r]);
    sel = [0, Math.min(1, PRESETS[k].rows[0].length - 1)];
  }
  function bump(d: number) {
    const [i, j] = sel;
    A[i][j] = Math.max(-9, Math.min(9, A[i][j] + d));
  }

  const symmetric = $derived(m === n && A.every((row, i) => row.every((v, j) => v === A[j][i])));
  const skew = $derived(m === n && A.every((row, i) => row.every((v, j) => v === -A[j][i])));
  const firstMismatch = $derived.by(() => {
    if (m !== n) return null;
    for (let i = 0; i < m; i++) for (let j = i + 1; j < n; j++) if (A[i][j] !== A[j][i]) return [i, j] as [number, number];
    return null;
  });

  // A^T A: entry (i, j) is (column i of A) . (column j of A)
  const G = $derived(Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => A.reduce((s, row) => s + row[i] * row[j], 0))));

  const status = $derived.by(() => {
    if (symmetric) return `Symmetric: Aᵀ = A. Entry (i, j) equals entry (j, i) for every pair, so flipping across the diagonal changes nothing.`;
    if (m !== n) return `Shape ${m} × ${n} becomes ${n} × ${m}. ${n === 1 ? 'A column vector becomes a row vector.' : `Not symmetric, because a matrix must be square to be symmetric.`}`;
    if (skew) return 'Skew-symmetric: Aᵀ = −A. Every entry is the negative of its mirror image, and the diagonal is 0.';
    const [i, j] = firstMismatch!;
    return `Not symmetric: for example A${sub(i + 1)}${sub(j + 1)} = ${num(A[i][j])} but A${sub(j + 1)}${sub(i + 1)} = ${num(A[j][i])}. Shape stays ${n} × ${n}.`;
  });
  const statusClass = $derived(symmetric ? 'good' : '');
  const sub = (k: number) => String(k).replace(/\d/g, (d) => '₀₁₂₃₄₅₆₇₈₉'[+d]);
</script>

<div class="tf-widget widget">
  <p class="widget-title">The transpose flips a matrix across its diagonal</p>
  <div class="widget-row" role="group" aria-label="Choose a matrix">
    {#each Object.entries(PRESETS) as [k, p] (k)}
      <button class="btn btn-small" class:btn-primary={key === k} aria-pressed={key === k} type="button" data-testid={`tf-${k}`} onclick={() => pick(k)}>{p.name}</button>
    {/each}
  </div>

  <div class="pair">
    <div class="side">
      <p class="cap"><b>A</b> is {m} × {n}</p>
      <div class="grid" style:grid-template-columns={`repeat(${n}, 2.7rem)`} role="group" aria-label={`The matrix A, ${m} rows and ${n} columns`} data-testid="tf-a">
        {#each A as row, i (i)}
          {#each row as v, j (j)}
            <button type="button" class="cell" class:rowhit={sel[0] === i} class:on={sel[0] === i && sel[1] === j} aria-pressed={sel[0] === i && sel[1] === j}
              aria-label={`Row ${i + 1}, column ${j + 1} of A: ${v}`} onclick={() => (sel = [i, j])}>{num(v)}</button>
          {/each}
        {/each}
      </div>
    </div>
    <div class="arrow" aria-hidden="true">ᵀ →</div>
    <div class="side">
      <p class="cap"><b>A</b>ᵀ is {n} × {m}</p>
      <div class="grid" style:grid-template-columns={`repeat(${m}, 2.7rem)`} role="group" aria-label={`The transpose of A, ${n} rows and ${m} columns`} data-testid="tf-at">
        {#each At as row, i (i)}
          {#each row as v, j (j)}
            <button type="button" class="cell" class:colhit={sel[0] === j} class:on={sel[0] === j && sel[1] === i} aria-pressed={sel[0] === j && sel[1] === i}
              aria-label={`Row ${i + 1}, column ${j + 1} of the transpose: ${v}`} onclick={() => (sel = [j, i])}>{num(v)}</button>
          {/each}
        {/each}
      </div>
    </div>
  </div>

  <p class="line" data-testid="tf-sel">Selected: entry (row {sel[0] + 1}, column {sel[1] + 1}) of A is <strong>{num(A[sel[0]][sel[1]])}</strong>. In Aᵀ it sits at row {sel[1] + 1}, column {sel[0] + 1}. Row {sel[0] + 1} of A became column {sel[0] + 1} of Aᵀ (shaded).</p>
  <div class="widget-row">
    <button class="btn btn-small" type="button" data-testid="tf-minus" onclick={() => bump(-1)} aria-label="Subtract 1 from the selected entry">−1</button>
    <button class="btn btn-small" type="button" data-testid="tf-plus" onclick={() => bump(1)} aria-label="Add 1 to the selected entry">+1</button>
    <span class="hint-inline">change the selected entry (limited to −9…9)</span>
  </div>

  <p class="status {statusClass}" data-testid="tf-status" aria-live="polite">{status}</p>

  <div class="widget-row">
    <label class="chk"><input type="checkbox" data-testid="tf-gram" bind:checked={showGram} /> Also show AᵀA</label>
  </div>
  {#if showGram}
    <div class="gram" data-testid="tf-gram-box">
      <p class="cap"><b>A</b>ᵀ<b>A</b> is {n} × {n}. Entry (i, j) is (column i of A) · (column j of A).</p>
      <div class="grid" style:grid-template-columns={`repeat(${n}, 3.4rem)`} role="group" aria-label="The matrix A transpose times A" data-testid="tf-g">
        {#each G as row, i (i)}
          {#each row as v, j (j)}
            <span class="cell static">{num(v)}</span>
          {/each}
        {/each}
      </div>
      <p class="line" data-testid="tf-gram-line">
        {#if n === 1}A 1 × 1 matrix is always symmetric. Here AᵀA = {num(G[0][0])}, the squared length of the column.
        {:else}Entry (1, 2) = {num(G[0][1])} and entry (2, 1) = {num(G[1][0])}: the dot products of the same two columns. AᵀA is symmetric, and it is for every matrix A.{/if}
      </p>
    </div>
  {/if}
  <p class="widget-hint">Tap an entry in either matrix. The ring marks the entry and its mirror image; the shaded strip is one row of A and the matching column of Aᵀ.</p>
</div>

<style>
  .pair { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 0.6rem 1rem; margin-top: 0.8rem; }
  .side { display: grid; justify-items: center; gap: 0.3rem; }
  .cap { margin: 0; font-size: 0.88rem; text-align: center; }
  .arrow { font-weight: 800; font-size: 1.1rem; color: var(--text-muted); }
  .grid { display: grid; gap: 3px; padding: 0.3rem 0.5rem; border-left: 2px solid var(--text); border-right: 2px solid var(--text); border-radius: 6px; }
  .cell { min-height: 44px; min-width: 0; border: 2px solid transparent; border-radius: 6px; background: var(--bg-sunken); color: var(--text); font: inherit; font-weight: 700; font-variant-numeric: tabular-nums; cursor: pointer; padding: 0; display: grid; place-items: center; }
  .cell.rowhit { background: color-mix(in srgb, var(--c-value) 14%, var(--bg-elev)); }
  .cell.colhit { background: color-mix(in srgb, var(--c-value) 14%, var(--bg-elev)); }
  .cell.on { border-color: var(--c-second); background: color-mix(in srgb, var(--c-second) 18%, var(--bg-elev)); color: var(--c-second); }
  .cell:focus-visible { outline: 3px solid var(--focus, var(--accent)); outline-offset: 1px; }
  .cell.static { cursor: default; min-height: 40px; }
  .line { margin: 0.6rem 0 0; font-size: 0.92rem; }
  .gram { margin-top: 0.5rem; display: grid; justify-items: center; }
  .hint-inline { font-size: 0.85rem; color: var(--text-muted); }
  .chk { display: inline-flex; align-items: center; gap: 0.4rem; font-size: 0.9rem; min-height: 36px; cursor: pointer; }
  .chk input { width: 1.1rem; height: 1.1rem; accent-color: var(--accent); }
</style>
