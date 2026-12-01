<script lang="ts">
  // P1.D5: a joint probability table drawn as a heatmap, with the marginals as bars on the right and bottom edges.
  // Tap a row label or a column label to condition: that slice is highlighted and its renormalized conditional
  // distribution is drawn beside the marginal. Tap a cell to read its joint, marginal and conditional numbers, and
  // press + or - to change its weight: every probability is weight / total, so the table renormalizes by itself.
  import { onMount } from 'svelte';
  import { fmt } from '../kit/math';

  type Preset = {
    key: string;
    label: string;
    xName: string; // what the rows are
    yName: string; // what the columns are
    rows: string[];
    cols: string[];
    w: number[][]; // weights, adding up to 100 so each probability is a clean hundredth
    xs?: number[]; // numeric values of the rows variable (only when the labels are numbers)
    ys?: number[]; // numeric values of the columns variable
    note: string;
  };

  const PRESETS: Preset[] = [
    {
      key: 'weather',
      label: 'Weather and umbrella',
      xName: 'weather',
      yName: 'umbrella',
      rows: ['Sunny', 'Cloudy', 'Rainy'],
      cols: ['No', 'Yes'],
      w: [[36, 4], [20, 10], [6, 24]],
      note: 'People carry an umbrella more often when it rains, so the rows are not copies of each other.',
    },
    {
      key: 'indep',
      label: 'Independent',
      xName: 'X',
      yName: 'Y',
      rows: ['1', '2', '3', '4'],
      cols: ['1', '2', '3', '4'],
      w: [[4, 3, 2, 1], [8, 6, 4, 2], [12, 9, 6, 3], [16, 12, 8, 4]],
      xs: [1, 2, 3, 4],
      ys: [1, 2, 3, 4],
      note: 'Each cell is the product of its row total and its column total, so every row has the same shape.',
    },
    {
      key: 'diag',
      label: 'Dependent (diagonal)',
      xName: 'X',
      yName: 'Y',
      rows: ['1', '2', '3', '4'],
      cols: ['1', '2', '3', '4'],
      w: [[19, 2, 2, 2], [2, 19, 2, 2], [2, 2, 19, 2], [2, 2, 2, 19]],
      xs: [1, 2, 3, 4],
      ys: [1, 2, 3, 4],
      note: 'Y usually equals X. Both marginals are uniform, yet the joint table is far from uniform.',
    },
    {
      key: 'square',
      label: 'Y = X squared',
      xName: 'X',
      yName: 'Y',
      rows: ['−2', '−1', '0', '1', '2'],
      cols: ['0', '1', '4'],
      w: [[0, 0, 20], [0, 20, 0], [20, 0, 0], [0, 20, 0], [0, 0, 20]],
      xs: [-2, -1, 0, 1, 2],
      ys: [0, 1, 4],
      note: 'Y is completely determined by X, so the variables are dependent, even though they are uncorrelated (the covariance is 0).',
    },
    {
      key: 'hours',
      label: 'Hours and score',
      xName: 'hours studied',
      yName: 'exam score',
      rows: ['1', '2', '3'],
      cols: ['50', '70', '90'],
      w: [[20, 8, 2], [8, 20, 12], [2, 8, 20]],
      xs: [1, 2, 3],
      ys: [50, 70, 90],
      note: 'More study hours go with higher scores. Both variables are numbers, so each slice also has a mean.',
    },
  ];

  let { initial = 'weather' }: { initial?: string } = $props();
  const first = PRESETS.find((q) => q.key === initial) ?? PRESETS[0];

  let presetKey = $state<string>(first.key);
  let w = $state<number[][]>(first.w.map((r) => r.slice()));
  let sel = $state<{ r: number; c: number }>({ r: first.rows.length - 1, c: first.cols.length - 1 });
  let cond = $state<{ kind: 'row' | 'col'; i: number } | null>(null);
  let lite = $state(false);
  let root: HTMLElement | undefined = $state();

  const preset = $derived(PRESETS.find((q) => q.key === presetKey) ?? PRESETS[0]);
  const R = $derived(w.length);
  const C = $derived(w[0].length);
  const T = $derived(w.reduce((s, row) => s + row.reduce((a, b) => a + b, 0), 0));
  const p = $derived(w.map((row) => row.map((v) => v / T)));
  const px = $derived(p.map((row) => row.reduce((a, b) => a + b, 0))); // marginal of the rows variable X
  const py = $derived(Array.from({ length: C }, (_, j) => p.reduce((s, row) => s + row[j], 0))); // marginal of Y
  const maxP = $derived(Math.max(...p.flat(), 1e-9));
  const maxDev = $derived(Math.max(...p.flatMap((row, i) => row.map((v, j) => Math.abs(v - px[i] * py[j])))));
  const independent = $derived(maxDev < 1e-9);

  // The conditional distribution of the slice (P(Y | X = row) or P(X | Y = column)), when it is defined.
  const slice = $derived.by(() => {
    if (!cond) return null;
    if (cond.kind === 'row') {
      const d = px[cond.i];
      return d > 1e-12 ? { denom: d, values: p[cond.i].map((v) => v / d), marg: py } : { denom: 0, values: [] as number[], marg: py };
    }
    const d = py[cond.i];
    return d > 1e-12 ? { denom: d, values: p.map((row) => row[cond.i] / d), marg: px } : { denom: 0, values: [] as number[], marg: px };
  });
  const sliceDiff = $derived(slice && slice.denom > 0 ? Math.max(...slice.values.map((v, k) => Math.abs(v - slice.marg[k]))) : 0);

  // Means, only for tables whose values are numbers (the weather table has no numbers to average).
  const numeric = $derived(!!preset.xs && !!preset.ys);
  const meanX = $derived(preset.xs ? preset.xs.reduce((s, v, i) => s + v * px[i], 0) : 0);
  const meanY = $derived(preset.ys ? preset.ys.reduce((s, v, j) => s + v * py[j], 0) : 0);
  // E[Y | X = row i] for every row with P(X = x) > 0
  const rowMeans = $derived(preset.ys ? p.map((row, i) => (px[i] > 1e-12 ? row.reduce((s, v, j) => s + preset.ys![j] * (v / px[i]), 0) : null)) : []);
  const totalExpY = $derived(rowMeans.reduce((s: number, m, i) => s + (m === null ? 0 : m * px[i]), 0));
  const sliceMean = $derived.by(() => {
    if (!cond || !slice || slice.denom === 0 || !numeric) return null;
    return cond.kind === 'row'
      ? preset.ys!.reduce((s, v, j) => s + v * slice.values[j], 0)
      : preset.xs!.reduce((s, v, i) => s + v * slice.values[i], 0);
  });

  // Bar scales: the longest bar is the largest number drawn on that edge (at least 0.1, so tiny tables do not look huge).
  const rightMax = $derived(Math.max(0.1, ...px, ...(cond?.kind === 'col' && slice ? slice.values : [])));
  const bottomMax = $derived(Math.max(0.1, ...py, ...(cond?.kind === 'row' && slice ? slice.values : [])));

  const f3 = (v: number) => v.toFixed(3);
  const f2 = (v: number) => v.toFixed(2);
  const rowName = (i: number) => preset.rows[i];
  const colName = (j: number) => preset.cols[j];
  const xEq = (i: number) => `${preset.xName} = ${rowName(i)}`;
  const yEq = (j: number) => `${preset.yName} = ${colName(j)}`;
  const inSlice = (i: number, j: number) => !!cond && (cond.kind === 'row' ? cond.i === i : cond.i === j);
  const cellAlpha = (v: number) => 6 + 54 * (v / maxP); // percent of blue: at most 60 so the numbers stay readable

  function choose(pr: Preset) {
    presetKey = pr.key;
    w = pr.w.map((r) => r.slice());
    sel = { r: pr.rows.length - 1, c: pr.cols.length - 1 };
    cond = null;
  }
  function reset() {
    choose(preset);
  }
  function setRowCond(i: number) {
    cond = cond && cond.kind === 'row' && cond.i === i ? null : { kind: 'row', i };
    sel = { r: i, c: sel.c };
  }
  function setColCond(j: number) {
    cond = cond && cond.kind === 'col' && cond.i === j ? null : { kind: 'col', i: j };
    sel = { r: sel.r, c: j };
  }
  function bump(d: number) {
    const cur = w[sel.r][sel.c];
    const next = Math.max(0, Math.min(999, cur + d));
    if (next === cur) return;
    if (T - cur + next <= 0) return; // the table must keep some probability
    const copy = w.map((r) => r.slice());
    copy[sel.r][sel.c] = next;
    w = copy;
  }
  const canMinus = $derived(w[sel.r][sel.c] > 0 && T - 1 > 0);
  const canPlus = $derived(w[sel.r][sel.c] < 999);

  function cellKey(e: KeyboardEvent, i: number, j: number) {
    let ni = i, nj = j;
    if (e.key === 'ArrowUp') ni = Math.max(0, i - 1);
    else if (e.key === 'ArrowDown') ni = Math.min(R - 1, i + 1);
    else if (e.key === 'ArrowLeft') nj = Math.max(0, j - 1);
    else if (e.key === 'ArrowRight') nj = Math.min(C - 1, j + 1);
    else if (e.key === '+' || e.key === '=') {
      sel = { r: i, c: j };
      bump(1);
      return e.preventDefault();
    } else if (e.key === '-' || e.key === '−') {
      sel = { r: i, c: j };
      bump(-1);
      return e.preventDefault();
    } else return;
    e.preventDefault();
    sel = { r: ni, c: nj };
    root?.querySelector<HTMLElement>(`[data-cell="${ni}-${nj}"]`)?.focus();
  }

  const status = $derived.by(() => {
    const parts: string[] = [];
    if (!cond) {
      parts.push(independent
        ? 'Independent: every cell equals its row total times its column total, so every row has the same shape as the column totals.'
        : `Dependent: the largest gap between a cell and (row total × column total) is ${f3(maxDev)}, so the rows differ in shape.`);
      parts.push('Tap a row label or a column label to condition on it.');
    } else if (slice && slice.denom === 0) {
      const name = cond.kind === 'row' ? xEq(cond.i) : yEq(cond.i);
      parts.push(`The probability of ${name} is 0, so conditioning on it is not defined (it would divide by 0).`);
    } else if (cond && slice) {
      const given = cond.kind === 'row' ? xEq(cond.i) : yEq(cond.i);
      const target = cond.kind === 'row' ? 'Y' : 'X';
      parts.push(`Conditioning on ${given}: the slice has total probability ${f3(slice.denom)}. Dividing the slice by that total gives a distribution that adds to 1.`);
      parts.push(sliceDiff < 1e-9
        ? `It equals the marginal of ${target}: knowing ${given} changes nothing here.`
        : `It differs from the marginal of ${target} by up to ${f3(sliceDiff)}: knowing ${given} changes what you expect.`);
    }
    return parts.join(' ');
  });

  const selJoint = $derived(p[sel.r][sel.c]);
  const selCondY = $derived(px[sel.r] > 1e-12 ? selJoint / px[sel.r] : null); // P(Y = y | X = x)
  const selCondX = $derived(py[sel.c] > 1e-12 ? selJoint / py[sel.c] : null); // P(X = x | Y = y)
  const ratioOr = (a: number, b: number) => (b > 1e-12 ? `${f3(a)} / ${f3(b)} = ${f3(a / b)}` : 'not defined, the denominator is 0');

  onMount(() => {
    const sync = () => {
      lite = document.documentElement.dataset.lite === 'true' || matchMedia('(prefers-reduced-motion: reduce)').matches;
    };
    sync();
    window.addEventListener('lml-lite-change', sync);
    return () => window.removeEventListener('lml-lite-change', sync);
  });
</script>

<div class="widget joint" bind:this={root} class:lite>
  <p class="widget-title">Joint, marginal and conditional probability</p>

  <div class="chips" role="group" aria-label="Choose a table">
    {#each PRESETS as pr}
      <button type="button" class="btn btn-small" aria-pressed={presetKey === pr.key} onclick={() => choose(pr)}>{pr.label}</button>
    {/each}
  </div>
  <p class="widget-hint"><b>Rows</b> are the values of <i>X</i> ({preset.xName}), <b>columns</b> are the values of <i>Y</i> ({preset.yName}). {preset.note}</p>

  <div class="status" aria-live="polite" data-testid="status">{status}</div>

  <div class="map" style:--cols={C} role="group" aria-label={`Joint probability table: ${R} rows by ${C} columns`}>
    <!-- header row: column labels (tap to condition on Y) -->
    <div class="corner"></div>
    {#each preset.cols as name, j}
      <button type="button" class="hd col" aria-pressed={cond?.kind === 'col' && cond.i === j} aria-label={`Condition on ${yEq(j)} (column)`} data-testid={`col-${j}`} onclick={() => setColCond(j)}>
        <span class="hd-small">Y =</span> {name}
      </button>
    {/each}
    <div class="corner top">P(X)</div>

    {#each preset.rows as name, i}
      <button type="button" class="hd row" aria-pressed={cond?.kind === 'row' && cond.i === i} aria-label={`Condition on ${xEq(i)} (row)`} data-testid={`row-${i}`} onclick={() => setRowCond(i)}>
        <span class="hd-small">X =</span> {name}
      </button>
      {#each preset.cols as _, j}
        {@const inS = inSlice(i, j)}
        <button
          type="button"
          class="cell"
          class:slice={inS}
          class:dim={!!cond && !inS}
          class:sel={sel.r === i && sel.c === j}
          style:--a={`${cellAlpha(p[i][j])}%`}
          aria-label={`P(${xEq(i)}, ${yEq(j)}) = ${f3(p[i][j])}${inS && slice && slice.denom > 0 ? `; conditional ${f3(cond!.kind === 'row' ? slice.values[j] : slice.values[i])}` : ''}`}
          aria-pressed={sel.r === i && sel.c === j}
          tabindex={sel.r === i && sel.c === j ? 0 : -1}
          data-cell={`${i}-${j}`}
          data-testid={`cell-${i}-${j}`}
          onclick={() => (sel = { r: i, c: j })}
          onkeydown={(e) => cellKey(e, i, j)}
        >
          <span class="j" data-testid={`p-${i}-${j}`}>{f2(p[i][j])}</span>
          {#if inS && slice && slice.denom > 0}
            <span class="cd" data-testid={`cond-${i}-${j}`}>{f2(cond!.kind === 'row' ? slice.values[j] : slice.values[i])}</span>
          {/if}
        </button>
      {/each}
      <!-- right edge: marginal of X (and P(X | Y = column) when conditioning on a column) -->
      <div class="edge right" class:hl={cond?.kind === 'row' && cond.i === i}>
        <div class="line">
          <span class="bar m" style:width={`calc((100% - 38px) * ${px[i] / rightMax})`}></span>
          <span class="num m" data-testid={`px-${i}`}>{f2(px[i])}</span>
        </div>
        {#if cond?.kind === 'col' && slice && slice.denom > 0}
          <div class="line">
            <span class="bar c" style:width={`calc((100% - 38px) * ${slice.values[i] / rightMax})`}></span>
            <span class="num c" data-testid={`cx-${i}`}>{f2(slice.values[i])}</span>
          </div>
        {/if}
      </div>
    {/each}

    <!-- bottom edge: marginal of Y (and P(Y | X = row) when conditioning on a row) -->
    <div class="corner bottom">P(Y)</div>
    {#each preset.cols as _, j}
      <div class="edge bottom" class:hl={cond?.kind === 'col' && cond.i === j}>
        <div class="vbars">
          <span class="vbar m" style:height={`${(py[j] / bottomMax) * 100}%`}></span>
          {#if cond?.kind === 'row' && slice && slice.denom > 0}
            <span class="vbar c" style:height={`${(slice.values[j] / bottomMax) * 100}%`}></span>
          {/if}
        </div>
        <span class="num m" data-testid={`py-${j}`}>{f2(py[j])}</span>
        {#if cond?.kind === 'row' && slice && slice.denom > 0}
          <span class="num c" data-testid={`cy-${j}`}>{f2(slice.values[j])}</span>
        {/if}
      </div>
    {/each}
    <div class="corner"></div>
  </div>

  <p class="legend">
    <span class="lg"><span class="sw cellsw"></span>cell: joint probability, darker = larger</span>
    <span class="lg"><span class="sw m"></span>marginal</span>
    <span class="lg"><span class="sw c"></span>conditional (the slice divided by its total; pink, striped)</span>
  </p>

  <p class="widget-hint">Numbers are rounded to 2 decimals, so a row or column can look like it adds to 0.99 or 1.01. Bar lengths are scaled to the largest number on that edge, so the bars stretch when you condition.</p>

  <div class="editor">
    <span class="ed-label" data-testid="selected-name">Selected cell: {xEq(sel.r)}, {yEq(sel.c)}</span>
    <div class="ed-row">
      <button type="button" class="btn btn-small step" aria-label="Decrease the weight of the selected cell" data-testid="minus" disabled={!canMinus} onclick={() => bump(-1)}>−</button>
      <span class="ed-val">weight <b data-testid="weight">{w[sel.r][sel.c]}</b> of total <b data-testid="total">{T}</b></span>
      <button type="button" class="btn btn-small step" aria-label="Increase the weight of the selected cell" data-testid="plus" disabled={!canPlus} onclick={() => bump(1)}>+</button>
      <button type="button" class="btn btn-small" onclick={reset}>Reset table</button>
    </div>
    <p class="widget-hint">Every probability is a weight divided by the total, so changing one weight rescales the whole table and it still adds to 1. Arrow keys move between cells; + and − change the weight.</p>
  </div>

  <div class="readouts two" data-testid="readouts">
    <span class="full">joint P({xEq(sel.r)}, {yEq(sel.c)}) = <b data-testid="r-joint">{f3(selJoint)}</b></span>
    <span>marginal P({xEq(sel.r)}) = <b data-testid="r-px">{f3(px[sel.r])}</b></span>
    <span>marginal P({yEq(sel.c)}) = <b data-testid="r-py">{f3(py[sel.c])}</b></span>
    <span class="full">P({yEq(sel.c)} | {xEq(sel.r)}) = joint / P(X) = <b data-testid="r-cy">{ratioOr(selJoint, px[sel.r])}</b></span>
    <span class="full">P({xEq(sel.r)} | {yEq(sel.c)}) = joint / P(Y) = <b data-testid="r-cx">{ratioOr(selJoint, py[sel.c])}</b></span>
    <span class="full">product of marginals P(X)·P(Y) for this cell = <b data-testid="r-prod">{f3(px[sel.r] * py[sel.c])}</b>, the joint is <b>{f3(selJoint)}</b></span>
    {#if cond && slice && slice.denom > 0}
      <span class="full" data-testid="r-slice">P({cond.kind === 'row' ? 'Y' : 'X'} | {cond.kind === 'row' ? xEq(cond.i) : yEq(cond.i)}) = ({(cond.kind === 'row' ? preset.cols : preset.rows).map((n, k) => `${n}: ${f3(slice.values[k])}`).join(', ')}), adding to <b>{f3(slice.values.reduce((a, b) => a + b, 0))}</b></span>
    {/if}
    {#if numeric}
      <span class="full">means: 𝔼[X] = <b data-testid="r-ex">{fmt(meanX, 3)}</b>, 𝔼[Y] = <b data-testid="r-ey">{fmt(meanY, 3)}</b></span>
      {#if sliceMean !== null && cond}
        <span class="full" data-testid="r-slicemean-line">{cond.kind === 'row' ? `𝔼[Y | ${xEq(cond.i)}]` : `𝔼[X | ${yEq(cond.i)}]`} = mean of the conditioned slice = <b data-testid="r-slicemean">{fmt(sliceMean, 3)}</b></span>
      {/if}
      <span class="full">law of total expectation: the sum over x of 𝔼[Y | X = x]·P(X = x) = <b data-testid="r-total">{fmt(totalExpY, 3)}</b>, equal to 𝔼[Y]</span>
    {:else}
      <span class="full">conditional means are not shown here: the values of {preset.xName} and {preset.yName} in this table are not numbers, so there is nothing to average.</span>
    {/if}
    <span class="full">independence check: the largest |P(x,y) − P(x)·P(y)| over all cells = <b data-testid="r-dev">{f3(maxDev)}</b> ({independent ? 'zero, so X and Y are independent' : 'not zero, so X and Y are dependent'})</span>
  </div>
</div>

<style>
  .chips { display: flex; flex-wrap: wrap; gap: 0.4rem; margin: 0.5rem 0.25rem 0; }
  .chips button[aria-pressed='true'] { background: var(--accent); border-color: var(--accent); color: var(--bg); }
  .map {
    --rl: 3.6rem; /* row label column */
    --ml: 4.6rem; /* right marginal column */
    display: grid;
    grid-template-columns: var(--rl) repeat(var(--cols), minmax(0, 1fr)) var(--ml);
    gap: 3px;
    margin: 0.7rem 0 0;
    align-items: stretch;
  }
  .corner { font-size: 0.72rem; font-weight: 700; color: var(--text-muted); display: flex; align-items: center; justify-content: center; text-align: center; }
  .corner.top, .corner.bottom { justify-content: center; }
  .hd {
    font: inherit; font-size: 0.8rem; font-weight: 700; color: var(--text); background: var(--bg-sunken);
    border: 1px solid var(--border); border-radius: 6px; padding: 0.15rem 0.1rem; min-height: 44px; cursor: pointer; line-height: 1.15;
    display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; overflow-wrap: anywhere;
  }
  .hd .hd-small { font-size: 0.66rem; font-weight: 600; color: var(--text-muted); }
  .hd[aria-pressed='true'] { background: var(--c-second); border-color: var(--c-second); color: var(--bg); }
  .hd[aria-pressed='true'] .hd-small { color: var(--bg); }
  .cell {
    font: inherit; position: relative; min-height: 48px; padding: 0; border-radius: 6px; cursor: pointer;
    background: color-mix(in srgb, var(--c-value) var(--a), var(--bg-elev));
    color: var(--text); border: 1px solid var(--border);
    display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 0;
    font-variant-numeric: tabular-nums; transition: opacity 0.2s ease;
  }
  .lite .cell, .lite .bar, .lite .vbar { transition: none; }
  .cell .j { font-size: 0.85rem; font-weight: 700; line-height: 1.15; }
  .cell .cd { font-size: 0.74rem; font-weight: 700; line-height: 1.1; color: var(--text); background: color-mix(in srgb, var(--c-second) 30%, transparent); border-radius: 3px; padding: 0 3px; margin-top: 1px; }
  .cell.slice { border: 2px solid var(--c-second); }
  .cell.dim { opacity: 0.38; }
  .cell.sel { box-shadow: 0 0 0 2px var(--bg-elev), 0 0 0 4px var(--text); z-index: 1; }
  .cell:focus-visible, .hd:focus-visible { outline: 3px solid var(--accent); outline-offset: 1px; z-index: 2; }
  .edge { display: flex; min-width: 0; padding: 2px 0; }
  .edge.right { flex-direction: column; justify-content: center; gap: 3px; padding-left: 3px; }
  .edge.right.hl { background: color-mix(in srgb, var(--c-second) 12%, transparent); border-radius: 6px; }
  .edge.bottom { flex-direction: column; align-items: center; gap: 1px; padding-top: 4px; border-radius: 6px; }
  .edge.bottom.hl { background: color-mix(in srgb, var(--c-second) 12%, transparent); }
  .line { display: flex; align-items: center; gap: 4px; min-height: 18px; }
  .line .bar { display: block; height: 9px; min-width: 1px; flex: 0 0 auto; transition: width 0.25s ease; box-sizing: border-box; }
  .bar.m, .vbar.m, .sw.m { background: var(--c-value); }
  .bar.c, .vbar.c, .sw.c { background: repeating-linear-gradient(45deg, var(--c-second) 0 3px, color-mix(in srgb, var(--c-second) 40%, var(--bg-elev)) 3px 6px); }
  .num { font-size: 0.72rem; font-weight: 700; font-variant-numeric: tabular-nums; line-height: 1.2; white-space: nowrap; }
  .num.m { color: var(--c-value); }
  .num.c { color: var(--c-second); }
  .vbars { display: flex; align-items: flex-end; justify-content: center; gap: 3px; height: 44px; width: 100%; }
  .vbar { display: block; width: 40%; max-width: 16px; min-height: 1px; transition: height 0.25s ease; }
  .legend { margin: 0.5rem 0.25rem 0; font-size: 0.8rem; color: var(--text-muted); display: flex; flex-wrap: wrap; gap: 0.15rem 0.9rem; align-items: center; }
  .sw { display: inline-block; width: 14px; height: 10px; margin-right: 0.3rem; vertical-align: middle; }
  .sw.cellsw { background: color-mix(in srgb, var(--c-value) 45%, var(--bg-elev)); border: 1px solid var(--border); }
  .editor { margin: 0.8rem 0.25rem 0; }
  .ed-label { font-weight: 700; font-size: 0.9rem; }
  .ed-row { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center; margin-top: 0.4rem; }
  .step { min-width: 44px; min-height: 44px; font-size: 1.15rem; font-weight: 700; }
  .ed-val { font-size: 0.9rem; font-variant-numeric: tabular-nums; }
  .readouts b { color: var(--c-value); overflow-wrap: anywhere; }
</style>
