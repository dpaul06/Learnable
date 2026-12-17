<script lang="ts">
  // P12.3: "Which run was best?" Five learning rates, ten seeds each (precomputed, see trackingLab.ts).
  // Step 1: one seed only, pick a winner. Step 2: reveal all ten seeds. Step 3 (optional): look at the test scores.
  import { SETTINGS, SEEDS, VAL, TEST, SUMMARY, META, winnersFor, winCounts, bestByMean, fmt } from './trackingLab';

  const lrText = (x: number) => (Number.isInteger(x) ? x.toFixed(1) : String(x));
  let seed = $state(0);
  let pick = $state<string | null>(null);
  let revealed = $state(false);
  let peek = $state(false);

  const col = $derived(SETTINGS.map((_, k) => VAL[k][seed]));
  const top = $derived(winnersFor(seed));
  const wins = winCounts();
  const meanBest = bestByMean();
  const pickRow = $derived(pick ? SETTINGS.findIndex((s) => s.id === pick) : -1);

  const W = 326, LBL = 72, X0 = LBL + 4, X1 = W - 10, LO = 0.7, HI = 0.86, ROW = 50, TOP = 6;
  const sx = (v: number) => X0 + ((v - LO) / (HI - LO)) * (X1 - X0);
  const H = TOP + ROW * SETTINGS.length + 24;
  const rowY = (k: number) => TOP + k * ROW + ROW - 12; // baseline of row k
  // stack equal values upwards
  function stacks(k: number) {
    const seen = new Map<number, number>();
    return SEEDS.map((s) => {
      const v = VAL[k][s];
      const n = seen.get(v) ?? 0;
      seen.set(v, n + 1);
      return { s, v, n };
    });
  }
  const allDots = SETTINGS.map((_, k) => stacks(k));
  const verdict = $derived.by(() => {
    if (!pick) return 'Pick the setting you would keep.';
    const mine = col[pickRow];
    if (top.includes(pick)) return `With seed ${seed} alone, ${pick} has the top score (${fmt(mine)})${top.length > 1 ? ', tied with ' + top.filter((t) => t !== pick).join(', ') : ''}.`;
    return `With seed ${seed} alone, ${top.join(' and ')} had the top score (${fmt(Math.max(...col))}). You picked ${pick} (${fmt(mine)}).`;
  });
  function setSeed(s: number) { seed = s; }
</script>

<div class="widget tl" data-testid="tl-root" data-seed={seed} data-pick={pick ?? ''} data-revealed={revealed} data-peek={peek}>
  <p class="lead">Five settings differ only in the learning rate. Each was trained with ten seeds. Which setting is best?</p>

  <div role="group" aria-label="Seed you ran">
    <span class="lbl">Your run used seed</span>
    <div class="seeds">
      {#each SEEDS as s (s)}
        <button type="button" class="btn sd" class:active={seed === s} aria-pressed={seed === s} data-testid={`tl-seed-${s}`} onclick={() => setSeed(s)}>{s}</button>
      {/each}
    </div>
  </div>

  <svg class="plot" viewBox={`0 0 ${W} ${H}`} role="img" data-testid="tl-plot"
    aria-label={revealed ? `Validation accuracy of five settings, ten seeds each, drawn as dots with the mean and its 95 percent interval.` : `Validation accuracy of five settings with seed ${seed}: ${SETTINGS.map((s, k) => `${s.id} ${fmt(col[k])}`).join(', ')}.`}>
    {#each [0.7, 0.75, 0.8, 0.85] as v (v)}
      <line class="grid" x1={sx(v)} y1={TOP} x2={sx(v)} y2={H - 22} />
      <text class="tk" x={sx(v)} y={H - 8} text-anchor="middle">{v.toFixed(2)}</text>
    {/each}
    {#each SETTINGS as s, k (s.id)}
      <line class="base" x1={X0} y1={rowY(k) + 4} x2={X1} y2={rowY(k) + 4} />
      <text class="rl" class:mine={pick === s.id} x="2" y={rowY(k) - 2}>{s.id}</text>
      <text class="tk" x="2" y={rowY(k) + 11}>lr {lrText(s.lr)}</text>
      {#if revealed}
        <line class="ci" x1={sx(SUMMARY[k].mean - SUMMARY[k].half)} x2={sx(SUMMARY[k].mean + SUMMARY[k].half)} y1={rowY(k) + 4} y2={rowY(k) + 4} />
        {#each allDots[k] as d (d.s)}
          <circle class="dot" class:cur={d.s === seed} cx={sx(d.v)} cy={rowY(k) - 3 - d.n * 5.8} r="2.6" />
        {/each}
        <path class="mean" d={`M${sx(SUMMARY[k].mean)} ${rowY(k) + 0} l4 4 l-4 4 l-4 -4 z`} />
      {:else}
        <circle class="dot cur" cx={sx(col[k])} cy={rowY(k) - 3} r="4" />
        {#if top.includes(s.id)}<text class="star" x={sx(col[k])} y={rowY(k) - 12} text-anchor="middle">best</text>{/if}
      {/if}
    {/each}
  </svg>
  <p class="cap">Horizontal axis: accuracy on the 150 validation examples (it starts at 0.70, not 0).{revealed ? ' Circles: the ten seeds (the ringed one is your seed). Diamond and bar: the mean and its 95% interval.' : ''}</p>

  <div role="group" aria-label="Pick the winner">
    <span class="lbl">The winner is</span>
    <div class="seeds">
      {#each SETTINGS as s (s.id)}
        <button type="button" class="btn" class:active={pick === s.id} aria-pressed={pick === s.id} data-testid={`tl-pick-${s.id}`} onclick={() => (pick = s.id)}>{s.id}</button>
      {/each}
    </div>
  </div>
  <p class="status" data-testid="tl-verdict" aria-live="polite">{verdict}</p>

  <div class="widget-row">
    <button type="button" class="btn btn-primary" data-testid="tl-reveal" aria-pressed={revealed} onclick={() => (revealed = !revealed)}>{revealed ? 'Hide the other seeds' : 'Reveal all ten seeds'}</button>
  </div>

  {#if revealed}
    <div data-testid="tl-reveal-panel">
      <p class="status" data-testid="tl-summary">
        If you had run only one seed, the winner would have been: {SEEDS.map((s) => `seed ${s}: ${winnersFor(s).join(' ')}`).join(' · ')}.
      </p>
      <p class="cap" data-testid="tl-wins">Seeds in which each setting has the top score (ties count for each): {SETTINGS.map((s) => `${s.id} ${wins[s.id]}`).join(', ')}. Best mean over the ten seeds: {meanBest}.</p>
      <table class="tb" data-testid="tl-table" aria-label="Summary over ten seeds">
        <thead><tr><th>Setting (lr)</th><th>Mean</th><th>±95%</th><th>Range</th>{#if peek}<th>Test</th>{/if}</tr></thead>
        <tbody>
          {#each SUMMARY as s, k (s.id)}
            <tr class:cur={s.id === meanBest} data-testid={`tl-row-${s.id}`}>
              <td>{s.id} ({lrText(s.lr)})</td><td>{fmt(s.mean)}</td><td>{fmt(s.half)}</td><td>{fmt(s.min, 2)}–{fmt(s.max, 2)}</td>{#if peek}<td>{fmt(s.test_mean)}</td>{/if}
            </tr>
          {/each}
        </tbody>
      </table>
      <div class="widget-row">
        <button type="button" class="btn" data-testid="tl-peek" aria-pressed={peek} onclick={() => (peek = !peek)}>{peek ? 'Hide the test scores' : 'Look behind the curtain: test scores'}</button>
      </div>
      {#if peek}
        <p class="cap" data-testid="tl-peek-note">Test: the mean accuracy over the ten seeds on a separate test set of {META.n_test.toLocaleString('en-US')} examples. The lab computed it to show what the validation set could not. A real project opens its test set once, for the final choice only.</p>
      {/if}
    </div>
  {/if}
</div>

<style>
  .tl .btn { min-height: 44px; min-width: 44px; padding: 0.3rem 0.7rem; font-size: 0.9rem; }
  .tl .active { border-color: var(--accent); background: var(--accent-soft); }
  .tl .btn-primary { background: var(--accent); color: var(--bg); }
  .tl .sd { padding: 0.3rem 0.2rem; }
  .seeds { display: grid; grid-template-columns: repeat(5, 1fr); gap: 0.35rem; max-width: 20rem; margin: 0.3rem 0 0.2rem; }
  .lead { margin: 0 0.1rem 0.4rem; font-size: 0.92rem; }
  .lbl { font-size: 0.88rem; font-weight: 600; }
  .cap { margin: 0.15rem 0.1rem 0.4rem; font-size: 0.8rem; color: var(--text-muted); }
  .status { margin: 0.4rem 0.1rem; font-size: 0.88rem; font-weight: 600; overflow-wrap: anywhere; }
  .plot { display: block; width: 100%; max-width: 26rem; height: auto; margin: 0.5rem auto 0; }
  .grid { stroke: var(--border); stroke-width: 1; stroke-dasharray: 2 3; }
  .base { stroke: var(--border); stroke-width: 1.2; }
  .tk { font-size: 10.5px; fill: var(--text-muted); }
  .rl { font-size: 14px; font-weight: 700; fill: var(--text); }
  .rl.mine { fill: var(--c-second); }
  .star { font-size: 10px; font-weight: 700; fill: var(--text); }
  .dot { fill: var(--c-neutral); stroke: var(--bg-elev); stroke-width: 1; }
  .dot.cur { fill: var(--c-value); stroke: var(--text); stroke-width: 1.4; }
  .ci { stroke: var(--c-value); stroke-width: 3; stroke-linecap: round; opacity: 0.85; }
  .mean { fill: var(--c-second); stroke: var(--bg-elev); stroke-width: 1; }
  .tb { width: 100%; border-collapse: collapse; font-size: 0.8rem; font-variant-numeric: tabular-nums; margin-top: 0.3rem; }
  .tb th, .tb td { text-align: left; padding: 0.1rem 0.2rem; border-bottom: 1px solid var(--border); white-space: nowrap; }
  .tb tr.cur td { font-weight: 700; background: var(--accent-soft); }
  :global(html[data-lite='true']) .tl * { transition: none; animation: none; }
</style>
