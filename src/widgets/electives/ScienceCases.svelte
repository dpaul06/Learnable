<script lang="ts">
  // P11.10: the anatomy of three scientific-ML systems. Pick a system, then a stage; the stage stays selected when
  // the system changes, so the same stage can be compared across systems. Text and numbers are in scienceCases.ts.
  import { CASES, STAGES } from './scienceCases';
  let c = $state(0);
  let s = $state(0);
  const cur = $derived(CASES[c]);
  const cell = $derived(cur.stages[s]);
</script>

<div class="widget sc" data-testid="sc-root" data-case={CASES[c].id} data-stage={s}>
  <div class="widget-row" role="group" aria-label="System">
    {#each CASES as k, i (k.id)}
      <button type="button" class="btn btn-small" class:active={c === i} aria-pressed={c === i} data-testid={`sc-case-${i}`} onclick={() => (c = i)}>{k.label}</button>
    {/each}
  </div>
  <p class="paper" data-testid="sc-paper">{cur.paper}</p>
  <ol class="stages" aria-label="Stages">
    {#each STAGES as name, i (name)}
      <li class:on={s === i}>
        <button type="button" class="st" aria-expanded={s === i} aria-controls="sc-detail" data-testid={`sc-stage-${i}`} onclick={() => (s = i)}>
          <span class="num">{i + 1}</span>
          <span class="txt"><span class="nm">{name}</span><span class="hd">{cur.stages[i].head}</span></span>
        </button>
        {#if s === i}
          <div class="detail" id="sc-detail" data-testid="sc-detail">
            <p class="body">{cell.body}</p>
            <p class="src">Source: {cell.src}</p>
          </div>
        {/if}
      </li>
    {/each}
  </ol>
</div>

<style>
  .widget-row :global(.btn-small) { min-height: 44px; }
  .widget-row .active { border-color: var(--accent); background: var(--accent-soft); }
  .paper { margin: 0.4rem 0.1rem; font-size: 0.82rem; color: var(--text-muted); }
  .stages { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.3rem; }
  .stages li { border: 1px solid var(--border); border-radius: 8px; background: var(--bg-elev); overflow: hidden; }
  .stages li.on { border-color: var(--accent); }
  .st { display: flex; gap: 0.6rem; align-items: flex-start; width: 100%; min-height: 44px; padding: 0.45rem 0.6rem; background: transparent; color: var(--text); border: 0; font: inherit; text-align: left; cursor: pointer; }
  .num { flex: none; width: 1.5rem; height: 1.5rem; border-radius: 50%; display: grid; place-items: center; font-size: 0.8rem; font-weight: 700; border: 1.5px solid var(--text-muted); color: var(--text-muted); }
  .on .num { background: var(--accent-soft); border-color: var(--accent); color: var(--accent); }
  .txt { display: grid; gap: 0.1rem; min-width: 0; }
  .nm { font-weight: 700; font-size: 0.9rem; }
  .hd { font-size: 0.84rem; color: var(--text-muted); overflow-wrap: anywhere; }
  .detail { padding: 0.1rem 0.7rem 0.7rem 2.7rem; }
  .body { margin: 0.2rem 0; font-size: 0.88rem; line-height: 1.5; overflow-wrap: anywhere; }
  .src { margin: 0.3rem 0 0; font-size: 0.78rem; color: var(--text-muted); overflow-wrap: anywhere; }
</style>
