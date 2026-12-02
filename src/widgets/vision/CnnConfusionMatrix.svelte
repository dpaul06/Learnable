<script lang="ts">
  // P5.7: the confusion matrix of the lesson run on the 10,000 test images (logged numbers). Row = true class, column =
  // predicted class. Off-diagonal cells are shaded by their count, so the mistakes stand out; choose a class to list what it
  // was mistaken for.
  import RUN from './cnnRunData.json';

  const classes = RUN.classes as string[];
  const cm = RUN.confusion as number[][];
  const short = ['plane', 'auto', 'bird', 'cat', 'deer', 'dog', 'frog', 'horse', 'ship', 'truck'];
  let sel = $state(3);
  const maxOff = Math.max(...cm.flatMap((row, i) => row.filter((_, j) => j !== i)));
  const rowSum = (i: number) => cm[i].reduce((a, b) => a + b, 0);
  const mistakes = $derived(
    cm[sel].map((n, j) => ({ j, n })).filter((o) => o.j !== sel && o.n > 0).sort((a, b) => b.n - a.n).slice(0, 4),
  );
  const L = 40; // left margin for the row labels
  const T = 34; // top margin for the column labels
  const cell = 28;
  const size = L + 10 * cell + 2;
  const offs = cm.flatMap((row, i) => row.map((n, j) => ({ i, j, n }))).filter((o) => o.i !== o.j).sort((x, y) => y.n - x.n).slice(0, 4);
  const label = `Confusion matrix on the test set, 10 by 10. Rows are true classes and columns are predicted classes. The diagonal holds the correct predictions: ${cm.map((r, i) => `${classes[i]} ${r[i]}`).join(', ')}. The largest mistakes: ${offs.map((o) => `${classes[o.i]} predicted as ${classes[o.j]}, ${o.n}`).join('; ')}.`;
</script>

<div class="widget cm" data-testid="cm-root" data-sel={sel} data-total={cm.flat().reduce((a, b) => a + b, 0)}>
  <svg viewBox={`0 0 ${size} ${T + 10 * cell + 14}`} class="mat" role="img" aria-label={label} data-testid="cm-svg">
    <text x={L + 5 * cell} y="9" class="axt">predicted class</text>
    <text x={L / 2} y={T - 6} class="axt">true</text>
    {#each short as s, j (j)}
      <text x={L + j * cell + cell / 2} y={T - 5} class="lab" class:selc={j === sel}>{s}</text>
    {/each}
    {#each short as s, i (i)}
      <text x={L - 4} y={T + i * cell + cell / 2 + 3} class="lab rowlab" class:selc={i === sel}>{s}</text>
    {/each}
    {#each cm as row, i (i)}
      {#each row as n, j (j)}
        {#if i === j}
          <rect x={L + j * cell} y={T + i * cell} width={cell} height={cell} class="cell diag" style={`--a:${0.1 + 0.55 * (n / 1000)}`} />
        {:else}
          <rect x={L + j * cell} y={T + i * cell} width={cell} height={cell} class="cell off" style={`--a:${0.06 + 0.84 * (n / maxOff)}`} />
        {/if}
        <text x={L + j * cell + cell / 2} y={T + i * cell + cell / 2 + 3} class="num" class:strong={i !== j && n / maxOff > 0.5}>{n}</text>
      {/each}
    {/each}
    <rect x={L} y={T + sel * cell} width={10 * cell} height={cell} class="rowsel" />
  </svg>
  <p class="widget-hint">Blue: correct predictions on the diagonal, darker for more. Pink: mistakes, darker for more.</p>

  <div class="pick">
    <label for="cm-class">True class</label>
    <select id="cm-class" bind:value={sel} data-testid="cm-select">
      {#each classes as c, i (i)}<option value={i}>{c}</option>{/each}
    </select>
  </div>
  <p class="readout" data-testid="cm-readout">Of the {rowSum(sel).toLocaleString('en-US')} test images of class <b>{classes[sel]}</b>, <b>{cm[sel][sel]}</b> were predicted correctly. Most common mistakes: {#each mistakes as m, k (m.j)}{k ? ', ' : ''}<b>{classes[m.j]}</b> ({m.n}){/each}.</p>
</div>

<style>
  .mat { display: block; width: 100%; max-width: 360px; height: auto; margin: 0.3rem auto; }
  .lab { font-size: 8.5px; text-anchor: middle; fill: var(--text-muted); }
  .lab.rowlab { text-anchor: end; }
  .lab.selc { fill: var(--text); font-weight: 700; }
  .axt { font-size: 9px; text-anchor: middle; fill: var(--text-muted); font-style: italic; }
  .cell { stroke: var(--bg); stroke-width: 1; }
  .cell.diag { fill: color-mix(in srgb, var(--c-value) calc(var(--a) * 100%), var(--bg-elev)); }
  .cell.off { fill: color-mix(in srgb, var(--c-second) calc(var(--a) * 100%), var(--bg-elev)); }
  .num { font-size: 8.5px; text-anchor: middle; fill: var(--text); font-variant-numeric: tabular-nums; paint-order: stroke; stroke: var(--bg-elev); stroke-width: 2.4px; stroke-linejoin: round; }
  .rowsel { fill: none; stroke: var(--text); stroke-width: 1.6; }
  .pick { display: flex; align-items: center; gap: 0.6rem; margin: 0.4rem 0; font-size: 0.9rem; font-weight: 600; }
  .pick select { font: inherit; padding: 0.3rem 0.5rem; min-height: 44px; border: 1px solid var(--c-axis); border-radius: 6px; background: var(--bg-elev); color: var(--text); }
  .readout { margin: 0.3rem 0; font-size: 0.92rem; }
</style>
