<script lang="ts">
  // P12.9: write-up checker. Switch the sections of one invented README on and off; the list shows the questions
  // a reader would still have. Each question needs one or two sections (see portfolio.ts).
  import { SECTIONS, QUESTIONS, TITLE, WEAK_HEADLINE, open, type SectionId } from './portfolio';

  let on = $state<Record<SectionId, boolean>>({ problem: false, data: false, baseline: false, metric: false, results: false, errors: false, limits: false, reproduce: false, demo: false });
  const included = $derived(SECTIONS.filter((s) => on[s.id]).map((s) => s.id));
  const unanswered = $derived(open(included));
  const answered = $derived(QUESTIONS.length - unanswered.length);
  const name = (id: SectionId) => SECTIONS.find((s) => s.id === id)!.name;
  function setAll(v: boolean) { for (const s of SECTIONS) on[s.id] = v; }
</script>

<div class="widget wc" data-testid="wc-root" data-included={included.join(',')} data-open={unanswered.length} data-answered={answered}>
  <div class="presets" role="group" aria-label="Presets">
    <button type="button" class="btn" data-testid="wc-weak" onclick={() => setAll(false)}>Weak README</button>
    <button type="button" class="btn" data-testid="wc-strong" onclick={() => setAll(true)}>Strong README</button>
  </div>
  <p class="lbl">Sections of the README (tap to add or remove)</p>
  <ul class="secs" aria-label="Sections of the README">
    {#each SECTIONS as s (s.id)}
      <li>
        <button type="button" class="btn sb" class:active={on[s.id]} aria-pressed={on[s.id]} data-testid={`wc-sec-${s.id}`} onclick={() => (on[s.id] = !on[s.id])}>
          <span class="mark" aria-hidden="true">{on[s.id] ? '\u2713' : '+'}</span>
          <span class="nm">{s.name}</span>
        </button>
      </li>
    {/each}
  </ul>

  <p class="count" data-testid="wc-count" aria-live="polite">
    {unanswered.length === 0 ? `All ${QUESTIONS.length} questions are answered.` : `${unanswered.length} of ${QUESTIONS.length} reader questions are still open.`}
  </p>
  <div class="meter" aria-hidden="true"><span style:width={`${(100 * answered) / QUESTIONS.length}%`}></span></div>

  <div class="cols">
    <section aria-label="README preview">
      <h4>README preview</h4>
      <div class="readme" data-testid="wc-readme">
        <p class="t"># {TITLE}</p>
        {#if !on.results}<p class="head" data-testid="wc-headline">{WEAK_HEADLINE}</p>{/if}
        {#each SECTIONS.filter((s) => on[s.id]) as s (s.id)}
          <p data-testid={`wc-text-${s.id}`}><strong>{s.name}.</strong> {s.text}</p>
        {/each}
        {#if included.length === 0}<p class="dim">Run main.py</p>{/if}
      </div>
    </section>
    <section aria-label="Questions a reader still has">
      <h4>Questions a reader still has</h4>
      {#if unanswered.length === 0}
        <p class="dim">None from this list. A real reader will have others.</p>
      {:else}
        <ul class="qs" data-testid="wc-open">
          {#each unanswered as q (q.q)}
            <li><span class="q" aria-hidden="true">?</span> <span>{q.q}{' '}<span class="need">({q.needs.map(name).join(' + ')})</span></span></li>
          {/each}
        </ul>
      {/if}
    </section>
  </div>
</div>

<style>
  .presets { display: flex; flex-wrap: wrap; gap: 0.4rem; }
  .btn { min-height: 44px; min-width: 44px; }
  .lbl { margin: 0.7rem 0.1rem 0.3rem; font-size: 0.85rem; font-weight: 600; color: var(--text-muted); }
  .secs { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.35rem; }
  .secs li { margin: 0; min-width: 0; }
  .sb { display: flex; align-items: center; gap: 0.4rem; width: 100%; text-align: left; font-size: 0.88rem; padding: 0.3rem 0.5rem; }
  .sb.active { border-color: var(--accent); background: var(--accent-soft); }
  .mark { font-weight: 800; width: 1rem; text-align: center; flex: none; }
  .nm { font-weight: 700; min-width: 0; overflow-wrap: anywhere; }
  .count { margin: 0.7rem 0.1rem 0.3rem; font-weight: 700; font-size: 0.95rem; }
  .meter { height: 8px; border-radius: 4px; background: var(--bg-sunken); border: 1px solid var(--border-strong); overflow: hidden; }
  .meter span { display: block; height: 100%; background: var(--accent); }
  .cols { display: grid; gap: 0.6rem; margin-top: 0.6rem; }
  @media (min-width: 760px) { .cols { grid-template-columns: 1fr 1fr; } }
  h4 { margin: 0 0 0.3rem; font-size: 0.9rem; }
  .readme { background: var(--bg-sunken); border: 1px solid var(--border-strong); border-radius: var(--radius-sm); padding: 0.4rem 0.7rem; font-size: 0.86rem; }
  .readme p { margin: 0.35rem 0; overflow-wrap: anywhere; }
  .readme .t { font-weight: 800; font-family: var(--font-mono, monospace); }
  .readme .head { font-weight: 700; }
  .dim { color: var(--text-muted); }
  .qs { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.3rem; font-size: 0.86rem; }
  .qs li { margin: 0; display: flex; gap: 0.4rem; align-items: baseline; }
  .q { font-weight: 800; flex: none; width: 1rem; text-align: center; }
  .need { color: var(--text-muted); font-size: 0.78rem; }
  :global(html[data-lite='true']) .wc * { transition: none; animation: none; }
</style>
