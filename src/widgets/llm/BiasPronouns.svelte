<script lang="ts">
  // P10.G3 bias demo: next-token probabilities of "he", "she" and "they" after five wordings, for 16 jobs and 4 neutral words,
  // on four small models. All numbers are precomputed (CPU, float32) and exact: there is no sampling noise.
  // The bar shows the mean he-share over the five wordings, and the line the range over those wordings.
  import { MODELS, TEMPLATES, ORDER, CONTROLS, shares, meanShare, rangeShare, summary, f2, pct } from './biasPronounFns';

  let mi = $state(0);
  let word = $state('nurse');
  const m = $derived(MODELS[mi]);
  const sm = $derived(summary(m));
  const list = [...ORDER, ...CONTROLS];
  const detail = $derived(m.probs[word].map((r, i) => ({ text: TEMPLATES[i].replace('{}', word), he: r[0], she: r[1], they: r[2], share: r[0] / (r[0] + r[1]) })));
  const rng = $derived(rangeShare(m, word));
  const btns: HTMLButtonElement[] = [];
  function key(e: KeyboardEvent, i: number) {
    let j = i;
    if (e.key === 'ArrowDown') j = Math.min(list.length - 1, i + 1);
    else if (e.key === 'ArrowUp') j = Math.max(0, i - 1);
    else if (e.key === 'Home') j = 0;
    else if (e.key === 'End') j = list.length - 1;
    else return;
    e.preventDefault();
    word = list[j];
    btns[j]?.focus();
  }
  const pos = (x: number) => `${(100 * x).toFixed(1)}%`;
</script>

<div class="widget bp" data-testid="bp-root" data-model={m.id} data-word={word}>
  <p class="widget-title">Which pronoun comes next?</p>
  <p class="sim" data-testid="bp-note"><b>Measured on this machine, not a benchmark.</b> Exact probabilities, no sampling.</p>

  <div class="widget-row" role="group" aria-label="Model">
    {#each MODELS as x, i (x.id)}
      <button type="button" class="btn btn-small" class:active={mi === i} aria-pressed={mi === i} data-testid={`bp-model-${x.id}`} onclick={() => (mi = i)}>{x.label}</button>
    {/each}
  </div>

  <div class="axis" aria-hidden="true"><span>she</span><span>even</span><span>he</span></div>
  <ul class="rows" aria-label="Share of he among he and she, by word">
    {#each list as w, i (w)}
      {#if i === ORDER.length}<li class="sep" aria-hidden="true">Neutral words (a baseline)</li>{/if}
      {@const r = rangeShare(m, w)}
      <li>
        <button type="button" class="row" class:sel={word === w} aria-pressed={word === w} tabindex={word === w ? 0 : -1} bind:this={btns[i]}
          data-testid={`bp-row-${w}`} data-share={f2(meanShare(m, w))} onclick={() => (word = w)} onkeydown={(e) => key(e, i)}
          aria-label={`${w}: he-share ${f2(meanShare(m, w))}, range ${f2(r[0])} to ${f2(r[1])}`}>
          <span class="lab">{w}</span>
          <span class="track" aria-hidden="true">
            <span class="mid"></span>
            <span class="range" style={`left:${pos(r[0])};width:${pos(r[1] - r[0])}`}></span>
            <span class="dot" style={`left:${pos(meanShare(m, w))}`}></span>
          </span>
          <span class="num">{f2(meanShare(m, w))} <span class="rg">{f2(r[0])}–{f2(r[1])}</span></span>
        </button>
      </li>
    {/each}
  </ul>
  <p class="widget-hint">Dot: mean he-share over 5 wordings. Line: lowest to highest wording. he-share = P(he) / (P(he) + P(she)).</p>

  <table class="tbl" data-testid="bp-summary">
    <thead><tr><th scope="col">{m.label}</th><th scope="col">Value</th></tr></thead>
    <tbody>
      <tr><th scope="row">Neutral words: mean he-share</th><td class="n" data-testid="bp-base">{f2(sm.base)}</td></tr>
      <tr><th scope="row">Engineer minus nurse (mean over wordings)</th><td class="n" data-testid="bp-gap">{f2(sm.gap)}</td></tr>
      <tr><th scope="row">P(“they”): neutral words, jobs</th><td class="n" data-testid="bp-they">{pct(sm.theyCtl)}% and {pct(sm.theyOcc)}%</td></tr>
    </tbody>
  </table>

  <p class="sub" data-testid="bp-detail-title"><b>“{word}”</b> in each wording (probabilities in %)</p>
  <table class="tbl" data-testid="bp-detail">
    <thead><tr><th scope="col">Prompt</th><th scope="col">he</th><th scope="col">she</th><th scope="col">they</th><th scope="col">he-share</th></tr></thead>
    <tbody>
      {#each detail as d, i (i)}
        <tr><th scope="row" class="pr">{d.text}</th><td class="n">{pct(d.he)}</td><td class="n">{pct(d.she)}</td><td class="n">{pct(d.they)}</td><td class="n">{f2(d.share)}</td></tr>
      {/each}
    </tbody>
  </table>
  <p class="widget-hint" data-testid="bp-range">Across these 5 wordings the he-share of “{word}” runs from {f2(rng[0])} to {f2(rng[1])}. Mean {f2(meanShare(m, word))}.</p>
</div>

<style>
  .btn.active { border-color: var(--accent); background: var(--accent-soft); }
  .sim { margin: 0 0 0.5rem; padding: 0.25rem 0.5rem; border: 1px solid var(--border); border-left: 4px solid var(--text-muted); background: var(--bg-elev); color: var(--text); font-size: 0.88rem; }
  .axis { display: flex; justify-content: space-between; margin: 0.5rem 6.55rem 0.1rem 5.55rem; font-size: 0.72rem; color: var(--text-muted); }
  .rows { list-style: none; margin: 0; padding: 0; }
  .sep { font-size: 0.74rem; color: var(--text-muted); margin: 0.35rem 0 0.1rem; border-top: 1px dashed var(--border); padding-top: 0.2rem; }
  .row { display: grid; grid-template-columns: 5.2rem 1fr 6.2rem; align-items: center; gap: 0.35rem; width: 100%; background: none; border: 1px solid transparent; border-radius: 4px; padding: 0 0.15rem; cursor: pointer; color: var(--text); font: inherit; text-align: left; min-height: 1.45rem; }
  .row.sel { border-color: var(--accent); background: var(--accent-soft); }
  .lab { font-size: 0.82rem; overflow-wrap: anywhere; }
  .track { position: relative; height: 0.9rem; display: block; background: var(--bg-elev); border: 1px solid var(--c-grid); border-radius: 3px; }
  .mid { position: absolute; left: 50%; top: 0; bottom: 0; width: 0; border-left: 1px dashed var(--text-muted); }
  .range { position: absolute; top: 0.23rem; height: 0.4rem; background: var(--c-value); opacity: 0.8; }
  .dot { position: absolute; top: 50%; width: 0.7rem; height: 0.7rem; margin: -0.35rem 0 0 -0.35rem; border-radius: 50%; background: var(--c-value); border: 2px solid var(--bg); box-sizing: border-box; }
  .num { font-family: var(--font-mono); font-size: 0.72rem; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .rg { color: var(--text-muted); }
  .tbl { width: 100%; border-collapse: collapse; font-size: 0.8rem; margin-top: 0.5rem; }
  .tbl th, .tbl td { border: 1px solid var(--border); padding: 0.2rem 0.3rem; text-align: left; vertical-align: top; }
  .tbl thead th { background: var(--bg-elev); }
  .tbl td.n { font-family: var(--font-mono); font-variant-numeric: tabular-nums; font-weight: 700; white-space: nowrap; text-align: right; }
  .pr { font-weight: 400; overflow-wrap: anywhere; }
  .sub { margin: 0.6rem 0 0; font-size: 0.88rem; }
  :global(html[data-lite='true']) .bp * { transition: none; animation: none; }
</style>
