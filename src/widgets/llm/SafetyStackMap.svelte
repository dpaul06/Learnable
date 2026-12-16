<script lang="ts">
  // P10.G3 signature visual: pick a risk, see where it enters and what each layer of the safety stack does about it.
  // A diagram of the lesson's reading of its sources (safetyStackData.ts), not a measurement of any layer.
  import { RISKS, LAYERS, STATES, type State } from './safetyStackData';

  let sel = $state(0);
  const risk = $derived(RISKS[sel]);
  const order: State[] = ['main', 'helps', 'finds', 'cost', 'little'];
  const rows = $derived(LAYERS.map((l) => ({ ...l, cell: risk.cells[l.id] })));
  const counts = $derived(
    order.map((s) => ({ s, n: rows.filter((r) => r.cell.state === s).length })).filter((c) => c.n > 0)
  );
  let hideLittle = $state(true);
  const shown = $derived(hideLittle ? rows.filter((r) => r.cell.state !== 'little') : rows);
  const summary = $derived(
    `${risk.name}. ${counts.map((c) => `${c.n} layer${c.n === 1 ? '' : 's'}: ${STATES[c.s].label.toLowerCase()}`).join(', ')}.`
  );
</script>

<div class="widget ssm" data-testid="ssm-root" data-risk={risk.id} data-hide-little={hideLittle} data-shown={shown.length}>
  <p class="widget-title">The safety stack: pick a risk</p>
  <p class="sim" data-testid="ssm-note"><b>A map, not a measurement.</b> The marks are the lesson’s reading of its sources, not how well a layer works.</p>

  <div class="widget-row" role="group" aria-label="Risks">
    {#each RISKS as r, i (r.id)}
      <button type="button" class="btn btn-small" class:active={sel === i} aria-pressed={sel === i} data-testid={`ssm-risk-${r.id}`} onclick={() => (sel = i)}>{r.name}</button>
    {/each}
  </div>

  <p class="enters" data-testid="ssm-enters"><b>Where it enters.</b> {risk.enters}</p>
  <p class="widget-hint" data-testid="ssm-summary" aria-live="polite">{summary}</p>

  <label class="toggle"><input type="checkbox" checked={!hideLittle} onchange={(e) => (hideLittle = !e.currentTarget.checked)} data-testid="ssm-hide" /> Also show layers with little effect</label>

  <ol class="layers" aria-label={`Layers of the stack for: ${risk.name}`}>
    {#each shown as r (r.id)}
      <li class={`layer s-${r.cell.state}`} data-testid={`ssm-layer-${r.id}`} data-state={r.cell.state}>
        <div class="head">
          <span class="glyph" aria-hidden="true">{STATES[r.cell.state].glyph}</span>
          <span class="name">{r.name}</span>
          <span class="tag">{STATES[r.cell.state].label}</span>
        </div>
        <p class="note">{r.cell.note}{#if r.ref}{' '}<span class="ref">({r.ref})</span>{/if}</p>
      </li>
    {/each}
  </ol>
  <p class="widget-hint">● main defence, ◐ helps, ◎ finds problems, ▲ can cause it, ○ little effect. Layers run from a model’s start to its use.</p>
</div>

<style>
  .btn.active { border-color: var(--accent); background: var(--accent-soft); }
  .sim { margin: 0 0 0.5rem; padding: 0.25rem 0.5rem; border: 1px solid var(--border); border-left: 4px solid var(--text-muted); background: var(--bg-elev); color: var(--text); font-size: 0.88rem; }
  .enters { margin: 0.6rem 0 0.2rem; font-size: 0.92rem; }
  .toggle { display: flex; align-items: center; gap: 0.4rem; font-size: 0.88rem; margin: 0.3rem 0 0.4rem; }
  .layers { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.3rem; }
  .layer { border: 1px solid var(--border); border-left-width: 5px; border-radius: 4px; padding: 0.2rem 0.5rem; background: var(--bg-elev); }
  .head { display: flex; flex-wrap: wrap; align-items: baseline; gap: 0.2rem 0.5rem; }
  .glyph { font-size: 1rem; line-height: 1; }
  .name { font-weight: 700; font-size: 0.92rem; }
  .tag { margin-left: auto; font-size: 0.78rem; font-weight: 700; color: var(--text-muted); }
  .note { margin: 0.15rem 0 0; font-size: 0.86rem; overflow-wrap: anywhere; }
  .ref { color: var(--text-muted); }
  .s-main { border-left-color: var(--c-value); border-left-width: 8px; }
  .s-main .glyph { color: var(--c-value); }
  .s-helps { border-left-color: var(--accent); }
  .s-helps .glyph { color: var(--accent); }
  .s-finds { border-left-color: var(--c-second); }
  .s-finds .glyph { color: var(--c-second); }
  .s-cost { border-left-color: var(--text); border-left-style: dashed; }
  .s-cost .glyph { color: var(--text); }
  .s-little { border-left-color: var(--c-grid); }
  .s-little .glyph { color: var(--text-muted); }
  .s-little { opacity: 0.92; }
</style>
