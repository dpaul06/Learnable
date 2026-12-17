<script lang="ts">
  // P12.9: project idea picker. Pick an interest and a scope; the card names the lessons to read again, a small
  // project, the baseline to beat and what to check. The suggestions are examples written for this lesson.
  import { INTERESTS, type Interest, type Scope } from './portfolio';

  let interest = $state<Interest>('tables');
  let scope = $state<Scope>('weekend');
  const info = $derived(INTERESTS.find((i) => i.id === interest)!);
  const idea = $derived(info.ideas[scope]);
</script>

<div class="widget pp" data-testid="pp-root" data-interest={interest} data-scope={scope}>
  <p class="lbl">I am curious about</p>
  <ul class="ints" aria-label="Interests">
    {#each INTERESTS as i (i.id)}
      <li><button type="button" class="btn" class:active={interest === i.id} aria-pressed={interest === i.id} data-testid={`pp-int-${i.id}`} onclick={() => (interest = i.id)}>{i.name}</button></li>
    {/each}
  </ul>
  <p class="lbl">Time I have</p>
  <div class="row" role="group" aria-label="Scope">
    <button type="button" class="btn" class:active={scope === 'weekend'} aria-pressed={scope === 'weekend'} data-testid="pp-scope-weekend" onclick={() => (scope = 'weekend')}>A weekend</button>
    <button type="button" class="btn" class:active={scope === 'weeks'} aria-pressed={scope === 'weeks'} data-testid="pp-scope-weeks" onclick={() => (scope = 'weeks')}>A few weeks</button>
  </div>
  <dl class="card" data-testid="pp-card" aria-live="polite">
    <dt>Read again</dt><dd data-testid="pp-lessons">{info.lessons.join(', ')}</dd>
    <dt>Project</dt><dd data-testid="pp-project">{idea.project}</dd>
    <dt>Baseline to beat</dt><dd>{idea.baseline}</dd>
    <dt>What to check</dt><dd>{idea.check}</dd>
  </dl>
  <p class="note">These are examples, not a list to copy. Whatever data you pick, read its licence first (P12.2).</p>
</div>

<style>
  .lbl { margin: 0.4rem 0.1rem 0.3rem; font-size: 0.85rem; font-weight: 600; color: var(--text-muted); }
  .btn { min-height: 44px; min-width: 44px; }
  .btn.active { background: var(--accent); border-color: var(--accent); color: var(--bg); }
  .ints { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: 0.4rem; }
  .ints li { margin: 0; }
  .row { display: flex; flex-wrap: wrap; gap: 0.4rem; }
  .card { margin: 0.8rem 0 0; padding: 0.5rem 0.7rem; background: var(--bg-sunken); border-radius: var(--radius-sm); font-size: 0.9rem; }
  .card dt { font-weight: 700; color: var(--text-muted); font-size: 0.8rem; margin-top: 0.4rem; }
  .card dt:first-child { margin-top: 0; }
  .card dd { margin: 0.1rem 0 0; overflow-wrap: anywhere; }
  .note { margin: 0.5rem 0.1rem 0; font-size: 0.82rem; color: var(--text-muted); }
  :global(html[data-lite='true']) .pp * { transition: none; animation: none; }
</style>
