<script lang="ts">
  // P1.A3: a double sum as a grid. Add the rows first or the columns first: the total is the same.
  import Slider from '../kit/Slider.svelte';

  const A = [1, 2, 3, 4];
  const B = [10, 20, 30, 40];
  const SUB = '₀₁₂₃₄';
  const FORMS = [
    { id: 'mul', name: 'aᵢ × bⱼ', f: (x: number, y: number) => x * y },
    { id: 'add', name: 'aᵢ + bⱼ', f: (x: number, y: number) => x + y },
    { id: 'dif', name: '(aᵢ − bⱼ)²', f: (x: number, y: number) => (x - y) ** 2 },
  ];
  let formId = $state('mul');
  let m = $state(3);
  let n = $state(2);
  let rowsFirst = $state(true);

  const F = $derived(FORMS.find((f) => f.id === formId)!);
  const rows = $derived(A.slice(0, m));
  const cols = $derived(B.slice(0, n));
  const cell = $derived(rows.map((x) => cols.map((y) => F.f(x, y))));
  const rowSums = $derived(cell.map((r) => r.reduce((s, v) => s + v, 0)));
  const colSums = $derived(cols.map((_, j) => cell.reduce((s, r) => s + r[j], 0)));
  const total = $derived(rowSums.reduce((s, v) => s + v, 0));
  const totalCols = $derived(colSums.reduce((s, v) => s + v, 0));
  const sumA = $derived(rows.reduce((s, v) => s + v, 0));
  const sumB = $derived(cols.reduce((s, v) => s + v, 0));
  const prod = $derived(sumA * sumB);
  const line = $derived(rowsFirst ? `Rows first: ${rowSums.join(' + ')} = ${total}` : `Columns first: ${colSums.join(' + ')} = ${totalCols}`);
</script>

<div class="widget dsum">
  <p class="widget-title">A double sum is a grid</p>
  <div class="row" role="group" aria-label="Choose the cell formula">
    {#each FORMS as f}
      <button type="button" class="btn btn-small" aria-pressed={formId === f.id} onclick={() => (formId = f.id)}>{f.name}</button>
    {/each}
  </div>
  <div class="widget-controls two">
    <Slider label="Rows (i = 1 to m)" bind:value={m} min={1} max={4} step={1} digits={0} />
    <Slider label="Columns (j = 1 to n)" bind:value={n} min={1} max={4} step={1} digits={0} />
  </div>
  <div class="scroll">
    <table class="grid" aria-label="Grid of the cell values with row and column sums">
      <thead>
        <tr>
          <th scope="col"></th>
          {#each cols as y, j}<th scope="col" class="hd">b{SUB[j + 1]} = {y}</th>{/each}
          <th scope="col" class="rs">row sum</th>
        </tr>
      </thead>
      <tbody>
        {#each rows as x, i}
          <tr>
            <th scope="row" class="hd">a{SUB[i + 1]} = {x}</th>
            {#each cell[i] as v}<td>{v}</td>{/each}
            <td class="rs" class:on={rowsFirst} data-testid="rowsum">{rowSums[i]}</td>
          </tr>
        {/each}
        <tr>
          <th scope="row" class="rs">column sum</th>
          {#each colSums as v}<td class="cs" class:on={!rowsFirst} data-testid="colsum">{v}</td>{/each}
          <td class="tot" data-testid="grand">{total}</td>
        </tr>
      </tbody>
    </table>
  </div>
  <div class="row ctl" role="group" aria-label="Order of summation">
    <button type="button" class="btn btn-small" aria-pressed={rowsFirst} onclick={() => (rowsFirst = true)}>Add rows first</button>
    <button type="button" class="btn btn-small" aria-pressed={!rowsFirst} onclick={() => (rowsFirst = false)}>Add columns first</button>
  </div>
  <p class="calc" data-testid="order" aria-live="polite">{line}</p>
  <p class="calc" data-testid="agree">Both orders give {total} = {totalCols}.</p>
  <p class="calc" data-testid="factor">
    {#if formId === 'mul'}(Σaᵢ)(Σbⱼ) = {sumA} × {sumB} = {prod}: the same total, because every cell factors as aᵢ × bⱼ.
    {:else}(Σaᵢ)(Σbⱼ) = {sumA} × {sumB} = {prod}, which is not {total}: these cells do not factor into an aᵢ part times a bⱼ part.{/if}
  </p>
</div>

<style>
  .row { display: flex; flex-wrap: wrap; gap: 0.4rem; margin: 0 0.25rem; }
  .row button[aria-pressed='true'] { background: var(--accent); border-color: var(--accent); color: var(--bg); }
  .ctl { margin-top: 0.7rem; }
  .scroll { overflow-x: auto; margin: 0.7rem 0.25rem 0; }
  .grid { border-collapse: collapse; width: 100%; font-family: var(--font-mono); font-size: 0.85rem; }
  .grid th, .grid td { border: 1px solid var(--border); padding: 0.3rem 0.35rem; text-align: center; white-space: nowrap; }
  .hd { color: var(--c-value); font-weight: 600; }
  .rs { color: var(--text-muted); }
  td.rs.on, td.cs.on { background: var(--bg-sunken); color: var(--c-value); font-weight: 700; }
  .cs { color: var(--text-muted); }
  .tot { font-weight: 700; border: 2px solid var(--c-good) !important; }
  .calc { font-size: 0.88rem; margin: 0.4rem 0.25rem 0; font-family: var(--font-mono); overflow-wrap: anywhere; }
</style>
