<script lang="ts">
  // P10.G6 signature visual (second): what four model releases made public. A reading of cited sources, not a verdict.
  import { COMPONENTS, MODELS, STATES, type State } from './releaseMatrixData';

  let sel = $state(0);
  let showOsi = $state(false);
  const m = $derived(MODELS[sel]);
  const order: State[] = ['yes', 'partly', 'terms', 'notstated', 'no', 'na'];
  const counts = $derived(
    order
      .map((s) => ({ s, n: COMPONENTS.filter((c) => m.cells[c.id].state === s).length }))
      .filter((c) => c.n > 0)
  );
  const summary = $derived(`${m.name}: ${counts.map((c) => `${c.n} ${STATES[c.s].label.toLowerCase()}`).join(', ')}, of ${COMPONENTS.length} items.`);
</script>

<div class="widget rm" data-testid="rm-root" data-model={m.id} data-osi={showOsi}>
  <p class="widget-title">What was released? Four examples</p>
  <p class="sim" data-testid="rm-note"><b>A reading of public documents, not a ranking.</b> “Not stated” means the sources read do not say. It does not mean the item does not exist.</p>

  <div class="widget-row" role="group" aria-label="Models">
    {#each MODELS as x, i (x.id)}
      <button type="button" class="btn btn-small" class:active={sel === i} aria-pressed={sel === i} data-testid={`rm-model-${x.id}`} onclick={() => (sel = i)}>{x.name}</button>
    {/each}
  </div>
  <p class="kind" data-testid="rm-kind"><b>{m.name}.</b> {m.kind}.</p>
  <p class="widget-hint" data-testid="rm-summary" aria-live="polite">{summary}</p>

  <label class="toggle"><input type="checkbox" bind:checked={showOsi} data-testid="rm-osi" /> Show which element of the Open Source AI Definition 1.0 each item relates to</label>

  <ul class="rows" aria-label={`Release of ${m.name}`}>
    {#each COMPONENTS as c (c.id)}
      {@const cell = m.cells[c.id]}
      <li class={`row s-${cell.state}`} data-testid={`rm-row-${c.id}`} data-state={cell.state}>
        <div class="head">
          <span class="glyph" aria-hidden="true">{STATES[cell.state].glyph}</span>
          <span class="name">{c.name}</span>
          <span class="tag">{STATES[cell.state].label}</span>
        </div>
        <p class="note">{cell.note}</p>
        {#if showOsi && c.osi}<p class="osi" data-testid={`rm-osi-${c.id}`}>OSAID element: {c.osi}</p>{/if}
      </li>
    {/each}
  </ul>
  <p class="widget-hint src" data-testid="rm-source">Sources: {m.sources}.</p>
  <p class="widget-hint">● released, ◐ partly, ◆ custom terms, ? not stated, ○ not released. None is an OSI certification: OSI does not validate individual systems.</p>
</div>

<style>
  .btn.active { border-color: var(--accent); background: var(--accent-soft); }
  .sim { margin: 0 0 0.5rem; padding: 0.25rem 0.5rem; border: 1px solid var(--border); border-left: 4px solid var(--text-muted); background: var(--bg-elev); color: var(--text); font-size: 0.88rem; }
  .kind { margin: 0.6rem 0 0.2rem; font-size: 0.92rem; }
  .toggle { display: flex; align-items: flex-start; gap: 0.4rem; font-size: 0.88rem; margin: 0.3rem 0 0.4rem; }
  .rows { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.3rem; }
  .row { border: 1px solid var(--border); border-left-width: 5px; border-radius: 4px; padding: 0.2rem 0.5rem; background: var(--bg-elev); }
  .head { display: flex; flex-wrap: wrap; align-items: baseline; gap: 0.2rem 0.5rem; }
  .glyph { font-size: 1rem; line-height: 1; font-weight: 700; }
  .name { font-weight: 700; font-size: 0.92rem; }
  .tag { margin-left: auto; font-size: 0.78rem; font-weight: 700; color: var(--text-muted); }
  .note { margin: 0.15rem 0 0; font-size: 0.86rem; overflow-wrap: anywhere; }
  .osi { margin: 0.15rem 0 0; font-size: 0.82rem; color: var(--text-muted); overflow-wrap: anywhere; }
  .src { overflow-wrap: anywhere; }
  .s-yes { border-left-color: var(--c-value); border-left-width: 8px; }
  .s-yes .glyph { color: var(--c-value); }
  .s-partly { border-left-color: var(--accent); }
  .s-partly .glyph { color: var(--accent); }
  .s-terms { border-left-color: var(--c-second); border-left-style: dashed; }
  .s-terms .glyph { color: var(--c-second); }
  .s-notstated { border-left-color: var(--c-axis); border-left-style: dotted; }
  .s-no { border-left-color: var(--c-grid); }
  .s-no .glyph { color: var(--text-muted); }
</style>
