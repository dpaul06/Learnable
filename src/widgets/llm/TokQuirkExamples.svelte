<script lang="ts">
  // P10.A3 second widget: short strings (numbers, spaces and capitals, spelling, code, accents and emoji, rare tokens)
  // cut by the same 5 real tokenizers as the first widget. Token IDs can be shown under every box.
  import { TOKENIZERS, TOKENIZER_NOTE, QUIRKS, show, showText, fmtInt } from './tokQuirkFns';

  const NOTE: Record<string, string> = { 'caf\u00e9': '(é as one character)', 'cafe\u0301': '(e + accent)' };
  let gi = $state(0);
  let tid = $state('cl100k');
  let ids = $state(false);

  const group = $derived(QUIRKS[gi]);
  const info = $derived(TOKENIZERS.find((k) => k.id === tid)!);
</script>

<div class="widget tqe" data-testid="tqe-root">
  <p class="widget-title">Cut short strings into tokens</p>

  <div class="grp" role="group" aria-label="Choose a kind of string">
    {#each QUIRKS as g, i (g.id)}
      <button type="button" class="btn btn-small" class:active={gi === i} aria-pressed={gi === i}
        data-testid={`tqe-group-${g.id}`} onclick={() => (gi = i)}>{g.title}</button>
    {/each}
  </div>
  <div class="grp" role="group" aria-label="Choose a tokenizer">
    {#each TOKENIZERS as k (k.id)}
      <button type="button" class="btn btn-small" class:active={tid === k.id} aria-pressed={tid === k.id}
        data-testid={`tqe-tok-${k.id}`} onclick={() => (tid = k.id)}>{k.label}</button>
    {/each}
  </div>
  <div class="grp" role="group" aria-label="Options">
    <button type="button" class="btn btn-small ids" aria-pressed={ids} data-testid="tqe-ids" onclick={() => (ids = !ids)}>{ids ? 'Hide token IDs' : 'Show token IDs'}</button>
  </div>
  <p class="note">{TOKENIZER_NOTE[tid]} Vocabulary: {fmtInt(info.vocab)} entries. A dot (·) is a space, ↵ a new line, ⇥ a tab.</p>

  <ul class="items" data-testid="tqe-items">
    {#each group.items as it, k (k)}
      {@const z = it.tok[tid]}
      <li data-testid="tqe-item">
        <div class="head">
          <code class="src">{showText(it.text)}{#if NOTE[it.text]} <span class="nt">{NOTE[it.text]}</span>{/if}</code>
          <span class="cnt" data-testid="tqe-count">{z.t.length} {z.t.length === 1 ? 'token' : 'tokens'}</span>
        </div>
        <div class="strip">
          {#each z.t as t, i (i)}
            {@const s = show(t, tid === 'mistral' && i === 0)}
            <span class="cell">
              <span class="tk" class:alt={i % 2 === 1} class:partial={s.partial} data-testid="tqe-token">{s.text}</span>
              {#if ids && z.i}<span class="id" data-testid="tqe-id">{z.i[i]}</span>{/if}
            </span>
          {/each}
        </div>
      </li>
    {/each}
  </ul>
  <p class="widget-hint">Dashed boxes are tokens that hold only part of a character, shown as raw bytes in hex. Token IDs are specific to each tokenizer.</p>
</div>

<style>
  .grp { display: flex; flex-wrap: wrap; gap: 0.35rem; margin: 0.3rem 0 0.5rem; }
  .grp .btn.active, .grp .btn.ids[aria-pressed='true'] { background: var(--c-value); border-color: var(--c-value); color: var(--bg); }
  :global(html[data-theme='dark']) .grp .btn.active,
  :global(html[data-theme='dark']) .grp .btn.ids[aria-pressed='true'] { color: #101216; }
  .note { font-size: 0.82rem; color: var(--text-muted); margin: 0.2rem 0.25rem 0.5rem; }
  .items { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.5rem; }
  .items li { padding: 0.4rem 0.5rem; background: var(--bg-sunken); border-radius: var(--radius-sm); }
  .head { display: flex; justify-content: space-between; align-items: baseline; gap: 0.5rem; }
  .nt { color: var(--text-muted); font-family: inherit; }
  .src { font-size: 0.85rem; overflow-wrap: anywhere; color: var(--text); background: transparent; padding: 0; }
  .cnt { font-size: 0.82rem; font-weight: 700; white-space: nowrap; font-variant-numeric: tabular-nums; }
  .strip { display: flex; flex-wrap: wrap; gap: 3px 2px; margin-top: 0.3rem; line-height: 1.35; }
  .cell { display: inline-flex; flex-direction: column; align-items: center; }
  .tk {
    display: inline-block; padding: 1px 4px; border-radius: 4px; font-size: 0.95rem; white-space: pre;
    border: 1px solid var(--c-value); background: color-mix(in srgb, var(--c-value) 16%, var(--bg-elev));
  }
  .tk.alt { border-color: var(--c-neutral); background: color-mix(in srgb, var(--c-neutral) 18%, var(--bg-elev)); }
  .tk.partial { border-style: dashed; font: 0.72rem ui-monospace, monospace; color: var(--text-muted); }
  .id { font: 0.68rem ui-monospace, monospace; color: var(--text-muted); }
  :global(html[data-lite='true']) .tqe * { transition: none; animation: none; }
</style>
