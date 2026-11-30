<script lang="ts">
  // P1.D6: "1000 people". A medical test shown as natural frequencies. 1000 small marks are coloured by condition
  // (has it / does not) and test result (positive / negative). Sliders set the prevalence, the sensitivity and the
  // specificity. The readouts give exact expected counts and the two posteriors P(condition | positive) and
  // P(condition | negative); a toggle keeps only the positives; an optional second, independent test updates the posterior.
  import Slider from '../kit/Slider.svelte';
  import { fmt } from '../kit/math';

  const N = 1000;
  const PITCH = 10;
  let boxW = $state(400);
  const COLS = $derived(boxW < 480 ? 25 : 40); // 25 x 40 on phones keeps the marks big enough to see
  const ROWS = $derived(N / COLS);

  type Kind = 'TP' | 'FN' | 'FP' | 'TN';
  const KEYS: Kind[] = ['TP', 'FN', 'FP', 'TN'];
  const NAMES: Record<Kind, string> = {
    TP: 'Has it, tests positive (true positive)',
    FN: 'Has it, tests negative (false negative)',
    FP: 'Does not have it, tests positive (false positive)',
    TN: 'Does not have it, tests negative (true negative)',
  };

  let prevalence = $state(1); // percent, 0.1 to 50
  let sensitivity = $state(90); // percent
  let specificity = $state(90); // percent
  let group = $state<'condition' | 'result'>('condition');
  let onlyPos = $state(false);
  let second = $state(false);
  let secondResult = $state<'pos' | 'neg'>('pos');

  const p = $derived(prevalence / 100);
  const se = $derived(sensitivity / 100);
  const sp = $derived(specificity / 100);

  // exact expected counts among N people
  const exact = $derived({
    TP: N * p * se,
    FN: N * p * (1 - se),
    FP: N * (1 - p) * (1 - sp),
    TN: N * (1 - p) * sp,
  });
  const nPos = $derived(exact.TP + exact.FP);
  const nNeg = $derived(exact.FN + exact.TN);
  const EPS = 1e-9;
  const postPos = $derived(nPos > EPS ? exact.TP / nPos : null); // P(condition | positive)
  const postNeg = $derived(nNeg > EPS ? exact.FN / nNeg : null); // P(condition | negative)

  // whole people for the grid: largest-remainder rounding so the four counts always add up to 1000
  const rounded = $derived.by(() => {
    const keys = KEYS;
    const base = keys.map((k) => Math.floor(exact[k] + EPS));
    let left = N - base.reduce((s, v) => s + v, 0);
    const order = keys
      .map((k, i) => ({ i, r: exact[k] - base[i] }))
      .sort((a, b) => b.r - a.r || a.i - b.i);
    for (let j = 0; left > 0 && j < order.length; j++, left--) base[order[j].i] += 1;
    return { TP: base[0], FN: base[1], FP: base[2], TN: base[3] } as Record<Kind, number>;
  });
  const roundingNote = $derived(KEYS.some((k) => Math.abs(exact[k] - rounded[k]) > 1e-6));

  const order = $derived<Kind[]>(group === 'condition' ? ['TP', 'FN', 'FP', 'TN'] : ['TP', 'FP', 'FN', 'TN']);
  const cells = $derived.by(() => {
    const out: Kind[] = [];
    for (const k of order) for (let i = 0; i < rounded[k]; i++) out.push(k);
    return out;
  });

  // odds form
  const priorOdds = $derived(p / (1 - p));
  const lrPos = $derived(1 - sp > EPS ? se / (1 - sp) : se > EPS ? Infinity : NaN);
  const postOddsPos = $derived(postPos === null ? null : postPos >= 1 - EPS ? Infinity : postPos / (1 - postPos));

  // second, independent test, given only to the people who tested positive the first time
  const second2 = $derived({
    TPp: exact.TP * se, // has it, positive again
    FPp: exact.FP * (1 - sp), // does not have it, positive again
    TPn: exact.TP * (1 - se), // has it, negative the second time
    FPn: exact.FP * sp, // does not have it, negative the second time
  });
  const secondTotal = $derived(secondResult === 'pos' ? second2.TPp + second2.FPp : second2.TPn + second2.FPn);
  const secondPost = $derived(secondTotal > EPS ? (secondResult === 'pos' ? second2.TPp : second2.TPn) / secondTotal : null);

  const pct = (x: number) => {
    const v = x * 100;
    const d = v >= 1 ? 1 : 2;
    return String(+v.toFixed(d)) + '%';
  };
  const num = (x: number) => fmt(x, 2);
  const oddsText = (x: number | null) => (x === null ? 'undefined' : x === Infinity ? 'infinite' : Number.isNaN(x) ? 'undefined' : fmt(x, 3));

  const status = $derived.by(() => {
    const parts: string[] = [];
    if (postPos === null) {
      parts.push('Nobody tests positive at these settings (the test never says positive), so P(condition | positive) is undefined: there is no positive result to condition on.');
    } else {
      parts.push(
        `Of the ${num(nPos)} people expected to test positive, ${num(exact.TP)} have the condition: P(condition | positive) = ${pct(postPos)}, against ${pct(p)} before the test.`,
      );
      if (Math.abs(postPos - p) < 1e-9) parts.push('A positive result changes nothing: the test is as likely to be positive for people with the condition as for people without it.');
      else if (postPos < p) parts.push('A positive result makes the condition less likely than before, because this test is positive more often for people without the condition than for people with it.');
      else if (exact.FP > exact.TP + 1e-9) parts.push(`False positives (${num(exact.FP)}) outnumber true positives (${num(exact.TP)}), because more people are without the condition than with it, so most positives are false alarms.`);
      else if (exact.FP < exact.TP - 1e-9) parts.push(`True positives (${num(exact.TP)}) outnumber false positives (${num(exact.FP)}), so most positives are real.`);
      else parts.push('True positives and false positives are equally many.');
    }
    if (postNeg === null) parts.push('Nobody tests negative, so P(condition | negative) is undefined.');
    else parts.push(`After a negative result the chance is ${pct(postNeg)}.`);
    return parts.join(' ');
  });

  const gridLabel = $derived(
    `Grid of ${N} people. ${rounded.TP} have the condition and test positive, ${rounded.FN} have it and test negative, ${rounded.FP} do not have it and test positive, ${rounded.TN} do not have it and test negative. Rounded to whole people.`,
  );
  const isNeg = (k: Kind) => k === 'FN' || k === 'TN';
  const isSick = (k: Kind) => k === 'TP' || k === 'FN';

  function reset() {
    prevalence = 1;
    sensitivity = 90;
    specificity = 90;
  }
  const atDefault = $derived(prevalence === 1 && sensitivity === 90 && specificity === 90);
</script>

<div class="widget bgrid">
  <p class="widget-title">1000 people and one medical test</p>

  <div class="widget-controls">
    <Slider label="Prevalence: share of people with the condition" bind:value={prevalence} min={0.1} max={50} step={0.1} format={(v) => `${fmt(v, 1)}%`} />
    <Slider label="Sensitivity: P(positive | has it)" bind:value={sensitivity} min={0} max={100} step={1} format={(v) => `${fmt(v, 0)}%`} />
    <Slider label="Specificity: P(negative | does not have it)" bind:value={specificity} min={0} max={100} step={1} format={(v) => `${fmt(v, 0)}%`} />
  </div>

  <div class="chips" role="group" aria-label="Display options">
    <button type="button" class="btn btn-small" aria-pressed={group === 'result'} onclick={() => (group = group === 'result' ? 'condition' : 'result')}>
      Group by test result
    </button>
    <button type="button" class="btn btn-small" aria-pressed={onlyPos} onclick={() => (onlyPos = !onlyPos)}>Show only the positives</button>
    <button type="button" class="btn btn-small" disabled={atDefault} onclick={reset}>Reset to 1%, 90%, 90%</button>
  </div>

  <div class="gridbox" bind:clientWidth={boxW}>
  <svg class="grid" viewBox={`0 0 ${COLS * PITCH} ${ROWS * PITCH}`} role="img" aria-label={gridLabel} data-testid="grid">
    {#each cells as k, i}
      {@const x = (i % COLS) * PITCH + 1}
      {@const y = Math.floor(i / COLS) * PITCH + 1}
      {#if isSick(k)}
        <rect class="m {k}" class:dim={onlyPos && isNeg(k)} {x} {y} width="8" height="8" rx="1" data-kind={k} />
      {:else}
        <circle class="m {k}" class:dim={onlyPos && isNeg(k)} cx={x + 4} cy={y + 4} r="4" data-kind={k} />
      {/if}
    {/each}
  </svg>
  </div>
  <p class="widget-hint">
    Squares have the condition, circles do not. Filled marks tested positive, hollow marks tested negative.
    {#if group === 'condition'}The groups run in reading order: sick people first, then the rest.{:else}The groups run in reading order: all the positives first, then the negatives.{/if}
  </p>

  <div class="lhead" aria-hidden="true"><span>Group</span><span>Expected</span><span>Drawn</span></div>
  <ul class="legend" aria-label="Counts per group">
    {#each order as k}
      <li data-kind={k}>
        <svg class="sw" viewBox="0 0 10 10" aria-hidden="true">
          {#if isSick(k)}<rect class="m {k}" x="1" y="1" width="8" height="8" rx="1" />{:else}<circle class="m {k}" cx="5" cy="5" r="4" />{/if}
        </svg>
        <span class="lt">{NAMES[k]}</span>
        <span class="cnt" data-testid={`exact-${k}`}>{num(exact[k])}</span>
        <span class="grid-cnt" data-testid={`grid-${k}`}>{rounded[k]}</span>
      </li>
    {/each}
  </ul>
  <p class="widget-hint" data-testid="rounding">
    “Expected” is the exact expected count out of {N} people and “Drawn” is the number of marks in the grid{#if roundingNote}; it is not a whole number here, so the grid shows whole people (rounded so that the four counts still add up to {N}){:else}; here all four are whole numbers, so the grid matches them exactly{/if}. The probabilities below use the exact counts.
  </p>

  <div class="readouts">
    <span class="full" data-testid="post-pos">
      <strong>P(condition | positive)</strong>
      {#if postPos === null}is undefined (no positives).{:else}= true positives / all positives = {num(exact.TP)} / {num(nPos)} = <strong>{pct(postPos)}</strong>{/if}
    </span>
    <span class="full" data-testid="post-neg">
      <strong>P(condition | negative)</strong>
      {#if postNeg === null}is undefined (no negatives).{:else}= false negatives / all negatives = {num(exact.FN)} / {num(nNeg)} = <strong>{pct(postNeg)}</strong>{/if}
    </span>
    <span class="full" data-testid="odds">
      Odds form: prior odds {fmt(priorOdds, 4)} × likelihood ratio (sensitivity / (1 − specificity)) {oddsText(lrPos)} = posterior odds {oddsText(postOddsPos)}.
    </span>
  </div>

  <div class="status" aria-live="polite" data-testid="status">{status}</div>

  <div class="chips second-row">
    <button type="button" class="btn btn-small" aria-pressed={second} onclick={() => (second = !second)}>Test the positives a second time</button>
  </div>
  {#if second}
    <div class="second" data-testid="second">
      <p class="widget-hint nm">
        A second test with the same sensitivity and specificity is given to everyone who tested positive the first time. Assumption: given the condition status, the two results are independent.
      </p>
      <div class="chips" role="group" aria-label="Result of the second test">
        <button type="button" class="btn btn-small" aria-pressed={secondResult === 'pos'} onclick={() => (secondResult = 'pos')}>Second test positive</button>
        <button type="button" class="btn btn-small" aria-pressed={secondResult === 'neg'} onclick={() => (secondResult = 'neg')}>Second test negative</button>
      </div>
      <p class="rd" data-testid="second-counts">
        Of the {num(nPos)} first positives, expected: {num(second2.TPp)} with the condition and positive again, {num(second2.FPp)} without it and positive again, {num(second2.TPn)} with it and negative, {num(second2.FPn)} without it and negative.
      </p>
      <p class="rd" data-testid="second-post">
        {#if secondPost === null}
          Nobody is expected to have this second result, so the posterior is undefined.
        {:else}
          P(condition | positive, then {secondResult === 'pos' ? 'positive' : 'negative'}) = {num(secondResult === 'pos' ? second2.TPp : second2.TPn)} / {num(secondTotal)} = <strong>{pct(secondPost)}</strong>.
        {/if}
      </p>
    </div>
  {/if}
</div>

<style>
  .chips { display: flex; flex-wrap: wrap; align-items: center; gap: 0.4rem; margin: 0.7rem 0.25rem 0; }
  .chips button[aria-pressed='true'] { background: var(--accent); border-color: var(--accent); color: var(--bg); }
  .grid { display: block; width: 100%; height: auto; margin: 0.8rem 0 0; }
  .m { stroke-width: 1.4; }
  .m.TP, .m.FN { --mk: var(--c-second); }
  .m.FP, .m.TN { --mk: var(--c-value); }
  .m.TP, .m.FP { fill: var(--mk); stroke: var(--mk); }
  .m.FN, .m.TN { fill: color-mix(in srgb, var(--mk) 12%, var(--bg-elev)); stroke: var(--mk); }
  .m.dim { opacity: 0.16; }
  .legend { list-style: none; margin: 0.4rem 0.25rem 0; padding: 0; display: grid; gap: 0.35rem; }
  .legend li {
    display: grid; grid-template-columns: 22px minmax(0, 1fr) auto auto; gap: 0.1rem 0.5rem; align-items: center; font-size: 0.85rem;
  }
  .sw { width: 20px; height: 20px; }
  .lt { min-width: 0; overflow-wrap: anywhere; }
  .cnt { font-family: var(--font-mono); font-weight: 700; font-variant-numeric: tabular-nums; text-align: right; min-width: 4.4em; }
  .grid-cnt { font-family: var(--font-mono); font-variant-numeric: tabular-nums; color: var(--text-muted); white-space: nowrap; min-width: 3.4em; text-align: right; }
  .lhead { display: grid; grid-template-columns: 22px minmax(0, 1fr) auto auto; gap: 0 0.5rem; margin: 0.5rem 0.25rem 0; font-size: 0.75rem; color: var(--text-muted); }
  .lhead span:nth-child(1) { grid-column: 2; }
  .lhead span:nth-child(2) { text-align: right; min-width: 4.4em; }
  .lhead span:nth-child(3) { text-align: right; min-width: 3.4em; }
  .readouts { font-size: 0.88rem; }
  .readouts span { overflow-wrap: anywhere; }
  .second { margin: 0 0.25rem; }
  .second .nm { margin: 0.5rem 0 0; }
  .rd { font-size: 0.88rem; margin: 0.5rem 0 0; overflow-wrap: anywhere; }
  .second-row { margin-top: 0.8rem; }
</style>
