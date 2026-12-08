<script lang="ts">
  // P10.B1: a heuristic-filter playground. Simplified C4 rules (Raffel et al. 2020, section 2.2) and Gopher rules (Rae et al.
  // 2021, appendix A.1) applied to short example pages written for this lesson, or to text the reader types.
  import { SAMPLES } from './pretrainDataSamples';
  import { c4Filter, gopherChecks } from './pretrainDataFilterFns';

  let sample = $state<string>('page');
  let text = $state(SAMPLES.find((s) => s.id === 'page')!.text);
  const pick = (id: string) => { sample = id; text = SAMPLES.find((s) => s.id === id)!.text; };

  const c4 = $derived(c4Filter(text));
  const gop = $derived(gopherChecks(text));
  const fails = $derived(gop.filter((g) => !g.pass));
  const dropped = $derived(c4.lines.filter((l) => !l.keep).length);
</script>

<div class="widget pf" data-testid="pf-root" data-sample={sample} data-c4={c4.pageKept} data-gopher-fails={fails.length}>
  <div class="widget-row" role="group" aria-label="Example pages">
    {#each SAMPLES as s (s.id)}
      <button type="button" class="btn btn-small" class:active={sample === s.id} aria-pressed={sample === s.id} data-testid={`pf-sample-${s.id}`} onclick={() => pick(s.id)}>{s.label}</button>
    {/each}
  </div>
  <label class="lab" for="pf-text">The page text (edit it, one line per line)</label>
  <textarea id="pf-text" class="ta" rows="5" bind:value={text} oninput={() => (sample = '')} data-testid="pf-text"></textarea>

  <h4 class="sub">C4 rules</h4>
  <ul class="lines" data-testid="pf-lines">
    {#each c4.lines as l, i (i)}
      <li class:keep={l.keep} class:drop={!l.keep}>
        <span class="badge">{l.keep ? 'kept' : 'removed'}</span>
        <span class="lt">{l.text}</span>
        {#if !l.keep}<span class="why">{l.reason}</span>{/if}
      </li>
    {/each}
  </ul>
  <p class="status" data-testid="pf-c4-verdict" aria-live="polite">
    {#if c4.pageKept}Page kept: {c4.lines.length - dropped} of {c4.lines.length} lines survive ({c4.sentences} sentences).
    {:else}Page removed: {c4.pageReasons.join('; ')}.{/if}
  </p>

  <h4 class="sub">Gopher rules</h4>
  <p class="status" data-testid="pf-gopher-verdict" aria-live="polite">
    {fails.length === 0 ? 'No Gopher rule fires: the document is kept.' : `Removed: ${fails.length} rule${fails.length === 1 ? '' : 's'} fire${fails.length === 1 ? 's' : ''} (${fails.map((f) => f.name.toLowerCase()).join('; ')}).`}
  </p>
  <details class="tbl-wrap">
    <summary>Show all {gop.length} Gopher measurements</summary>
    <table class="tbl" aria-label="Gopher quality and repetition rules">
      <thead><tr><th scope="col">Rule</th><th scope="col">Text</th><th scope="col">Allowed</th><th scope="col">Result</th></tr></thead>
      <tbody>
        {#each gop as g (g.name)}
          <tr class:bad={!g.pass}><th scope="row">{g.name}</th><td>{g.value}</td><td>{g.limit}</td><td class="res">{g.pass ? '✓ pass' : '✗ fails'}</td></tr>
        {/each}
      </tbody>
    </table>
  </details>
</div>

<style>
  .widget-row .active { border-color: var(--accent); background: var(--accent-soft); }
  .sub { margin: 0.7rem 0.25rem 0.3rem; font-size: 1rem; }
  .lab { display: block; margin: 0.4rem 0.25rem 0.15rem; font-size: 0.85rem; color: var(--text-muted); }
  .ta { width: 100%; box-sizing: border-box; font: inherit; font-size: 0.88rem; padding: 0.4rem; border: 1px solid var(--c-grid); border-radius: 6px; background: var(--bg-elev); color: var(--text); resize: vertical; }
  .lines { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.2rem; font-size: 0.84rem; }
  .lines li { display: block; padding: 0.2rem 0.5rem; border-left: 4px solid var(--c-neutral); background: var(--bg-elev); border-radius: 0 6px 6px 0; }
  .lines li.keep { border-left-color: var(--c-good); }
  .lines li.drop { border-left-color: var(--c-bad); }
  .badge { font-size: 0.74rem; font-weight: 700; margin-right: 0.4rem; }
  .keep .badge { color: var(--c-good); }
  .drop .badge { color: var(--c-bad); }
  .lt { overflow-wrap: anywhere; }
  .drop .lt { text-decoration: line-through; text-decoration-color: var(--c-bad); }
  .why { display: block; font-size: 0.78rem; color: var(--text-muted); }
  .tbl-wrap { margin: 0.4rem 0.25rem 0; font-size: 0.88rem; }
  .tbl-wrap summary { cursor: pointer; min-height: 40px; display: flex; align-items: center; }
  .status { margin: 0.5rem 0.25rem 0; font-size: 0.92rem; font-weight: 600; }
  .tbl { width: 100%; border-collapse: collapse; font-size: 0.8rem; font-variant-numeric: tabular-nums; }
  .tbl th, .tbl td { padding: 0.15rem 0.25rem; text-align: left; border-bottom: 1px solid var(--c-grid); vertical-align: top; }
  .tbl thead th { color: var(--text-muted); font-weight: 600; }
  .tbl tbody th { font-weight: 500; }
  .tbl tr.bad td, .tbl tr.bad th { color: var(--c-bad); font-weight: 600; }
  .res { white-space: nowrap; }
</style>
