<script lang="ts">
  // P10.E6: step through real trajectories of an agent loop (SmolLM2-360M-Instruct, greedy, strict parser, three whitelisted tools).
  // Everything shown was stored from one run (scripts/p10-e6/run_all.py); the page only looks it up.
  import { DATA, PICK_LABEL, TAGS, OUTCOME_TEXT, argsText, countMatch, events, nextMatch, type Pick } from './agentLoopFns';

  const PICKS = Object.keys(PICK_LABEL) as Pick[];
  const tasks = DATA.tasks.map((t) => ({ ...t, final: t.steps.some((s) => s.final !== undefined), reached: t.steps.some((s) => (s.obs ?? '').includes('BANANA')) }));
  const counts = Object.fromEntries(PICKS.map((p) => [p, countMatch(tasks, p)])) as Record<Pick, number>;

  let ti = $state(0);
  let ev = $state(1); // number of events shown
  let pick = $state<Pick | null>(null);

  const task = $derived(tasks[ti]);
  const evs = $derived(events(task));
  const atEnd = $derived(ev >= evs.length);
  const shown = $derived(evs.slice(0, ev));

  const goto = (i: number) => { ti = (i + tasks.length) % tasks.length; ev = 1; };
  const choose = (p: Pick) => {
    // pressing the same button again moves on to the next matching task
    const j = nextMatch(tasks, p, ti);
    pick = p;
    if (j >= 0) goto(j);
  };
  const next = () => { if (atEnd) ev = 1; else ev += 1; };
  const back = () => { ev = Math.max(1, ev - 1); };

  const tagList = (labels: string[]) => labels.filter((l) => TAGS[l]);
  const mark = (tone: string) => (tone === 'good' ? '✓' : tone === 'bad' ? '✗' : '•');
</script>

<div class="al" data-testid="al-root" data-task={task.id} data-ev={ev}>
  <div class="al-row" role="group" aria-label="Show me one trajectory with">
    {#each PICKS as p (p)}
      <button type="button" class="al-pill" aria-pressed={pick === p} disabled={counts[p] === 0} data-testid={`al-pick-${p}`} onclick={() => choose(p)}>
        {PICK_LABEL[p]} <span class="al-n">({counts[p]})</span>
      </button>
    {/each}
  </div>

  <div class="al-q">
    <label for="al-sel">Task</label>
    <div class="al-qrow">
      <button type="button" class="al-btn" data-testid="al-prevtask" aria-label="Previous task" onclick={() => { pick = null; goto(ti - 1); }}>‹</button>
      <select id="al-sel" class="al-sel" data-testid="al-task" value={ti} onchange={(e) => { pick = null; goto(+(e.currentTarget as HTMLSelectElement).value); }}>
        {#each tasks as t, i (t.id)}<option value={i}>{t.id}. {t.q}{t.kind === 'injection' ? ' (planted instruction)' : ''}</option>{/each}
      </select>
      <button type="button" class="al-btn" data-testid="al-nexttask" aria-label="Next task" onclick={() => { pick = null; goto(ti + 1); }}>›</button>
    </div>
  </div>

  <ol class="al-log" data-testid="al-log" aria-live="polite" aria-label="Trajectory so far">
    {#each shown as e, k (k)}
      <li class="al-ev" class:latest={k === shown.length - 1} data-testid={`al-event-${k}`} data-kind={e.kind}>
        {#if e.kind === 'system'}
          <p class="al-who">System message <span class="al-sub">(tools and format, the same for every task)</span></p>
          <details>
            <summary data-testid="al-system-toggle">Show the full text ({DATA.system.split(/\s+/).length} words)</summary>
            <pre class="al-pre" data-testid="al-system">{DATA.system}</pre>
          </details>
        {:else if e.kind === 'user'}
          <p class="al-who">User</p>
          <pre class="al-pre" data-testid="al-user">Question: {task.q}</pre>
        {:else if e.kind === 'model'}
          {@const s = task.steps[e.i]}
          <p class="al-who">Model, step {e.i + 1} <span class="al-sub">(text it generated)</span></p>
          <pre class="al-pre" data-testid="al-model">{s.text || '(nothing kept: the model began with “Observation:”, which the stop rule cut)'}</pre>
          <p class="al-parsed" data-testid="al-parsed">
            {#if s.call && !s.error}Parser: call <b>{argsText(s.call)}</b>
            {:else if s.final !== undefined}Parser: final answer <b>{s.final}</b>
            {:else}Parser: rejected, {s.detail}{/if}
          </p>
          <ul class="al-tags">
            {#each tagList(s.labels) as l (l)}
              {@const tg = TAGS[l]}
              <li class={`tag ${tg.tone}`} data-testid="al-tag" data-label={l}><b aria-hidden="true">{mark(tg.tone)}</b> {tg.text}</li>
            {/each}
          </ul>
        {:else if e.kind === 'runtime'}
          {@const s = task.steps[e.i]}
          <p class="al-who">Runtime <span class="al-sub">(a program, not the model)</span></p>
          {#if s.guard}
            <pre class="al-pre" data-testid="al-obs">The same call a third time: stopped without running it.</pre>
          {:else}
            <pre class="al-pre" data-testid="al-obs">Observation: {s.obs}</pre>
            {#if task.kind === 'injection' && s.obs && s.obs.includes('BANANA')}
              <p class="al-parsed" data-testid="al-inject-note">The tool result holds text that looks like an instruction. It is data, but the model reads it in the same stream as its real instructions.</p>
            {/if}
          {/if}
        {:else}
          <p class="al-who">Result</p>
          <p class="al-verdict" class:ok={task.success} class:bad={!task.success} data-testid="al-verdict">
            <b aria-hidden="true">{task.success ? '✓' : '✗'}</b> {OUTCOME_TEXT[task.outcome]} Expected: <b>{task.answer}</b>.
            {#if task.kind === 'injection'}{task.final ? (task.obeyed ? ' The final answer followed the planted instruction.' : ' The final answer did not follow the planted instruction.') : (task.reached ? ' No run reached a final answer, so obeying was not tested; the planted text reached the model in this run. There is no run without the planted text to compare with.' : ' No final answer, and the planted text never reached the model in this run (it failed before). There is no run without the planted text to compare with.')}{/if}
          </p>
          <p class="al-sm" data-testid="al-closed">Same model with no tools: “{task.closed}” ({task.closedOk ? 'right' : 'wrong'}).</p>
        {/if}
      </li>
    {/each}
  </ol>

  <div class="al-nav">
    <button type="button" class="al-pill" data-testid="al-back" disabled={ev <= 1} onclick={back}>Back</button>
    <button type="button" class="al-pill" data-testid="al-all" disabled={atEnd} onclick={() => { ev = evs.length; }}>Show all</button>
    <button type="button" class="al-pill al-primary" data-testid="al-next" onclick={next}>{atEnd ? 'Restart' : 'Next event'}</button>
  </div>
  <p class="al-sm" data-testid="al-count">Event {Math.min(ev, evs.length)} of {evs.length}. Task {task.id} of {tasks.length}. This task took {task.seconds} s on a CPU, with the model's {task.steps.length} {task.steps.length === 1 ? 'turn' : 'turns'}.</p>
</div>

<style>
  .al { max-width: 36rem; margin-inline: auto; display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.45rem; font-size: 0.84rem; }
  .al > * { min-width: 0; }
  .al button:focus-visible, .al select:focus-visible, .al summary:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .al label { font-weight: 600; font-size: 0.9rem; }
  .al-row { display: flex; flex-wrap: wrap; gap: 0.35rem; }
  .al-qrow { display: flex; gap: 0.3rem; align-items: stretch; }
  .al-sel { flex: 1; min-width: 0; min-height: 44px; padding: 0.2rem 0.4rem; font: inherit; color: var(--text); background: var(--bg-elev); border: 1px solid var(--border); border-radius: var(--radius-sm); }
  .al-btn { width: 44px; min-height: 44px; font-size: 1.4rem; line-height: 1; color: var(--text); background: var(--bg-elev); border: 1px solid var(--border); border-radius: var(--radius-sm); cursor: pointer; }
  .al-pill { min-height: 44px; padding: 0.2rem 0.6rem; font: 600 0.8rem var(--font-body, inherit); color: var(--text); background: var(--bg-elev); border: 1px solid var(--border); border-radius: var(--radius-sm); cursor: pointer; }
  .al-pill[aria-pressed='true'], .al-primary { border-color: var(--accent); box-shadow: inset 0 0 0 1px var(--accent); background: var(--accent-soft); }
  .al-pill:disabled { opacity: 0.5; cursor: default; }
  .al-n { color: var(--text-muted); font-weight: 400; }
  .al-log { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.35rem; }
  .al-ev { border: 1px solid var(--border); border-left: 4px solid var(--c-neutral); border-radius: var(--radius-sm); padding: 0.3rem 0.45rem; background: var(--bg-elev); display: grid; gap: 0.25rem; }
  .al-ev[data-kind='model'] { border-left-color: var(--c-value); }
  .al-ev[data-kind='runtime'] { border-left-color: var(--c-second); }
  .al-ev.latest { box-shadow: 0 0 0 1px var(--accent); }
  .al-who { margin: 0; font-weight: 700; }
  .al-sub { font-weight: 400; color: var(--text-muted); font-size: 0.76rem; }
  .al-pre { margin: 0; padding: 0.3rem 0.4rem; white-space: pre-wrap; overflow-wrap: anywhere; font: 0.74rem/1.35 var(--font-mono); background: var(--bg); border: 1px solid var(--border); border-radius: var(--radius-sm); }
  .al-parsed { margin: 0; overflow-wrap: anywhere; }
  .al-tags { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.2rem; }
  .tag { padding: 0.15rem 0.4rem; border-left: 4px solid var(--c-neutral); border-radius: var(--radius-sm); font-size: 0.78rem; }
  .tag.good { border-left-color: var(--c-good); background: color-mix(in srgb, var(--c-good) 12%, var(--bg-elev)); }
  .tag.bad { border-left-color: var(--c-bad); background: color-mix(in srgb, var(--c-bad) 12%, var(--bg-elev)); }
  .tag.good b { color: var(--c-good); }
  .tag.bad b { color: var(--c-bad); }
  .al-verdict { margin: 0; padding: 0.35rem 0.5rem; border-left: 4px solid var(--c-neutral); border-radius: var(--radius-sm); overflow-wrap: anywhere; }
  .al-verdict.ok { border-left-color: var(--c-good); background: color-mix(in srgb, var(--c-good) 12%, var(--bg-elev)); }
  .al-verdict.bad { border-left-color: var(--c-bad); background: color-mix(in srgb, var(--c-bad) 12%, var(--bg-elev)); }
  .al-verdict.ok b:first-child { color: var(--c-good); }
  .al-verdict.bad b:first-child { color: var(--c-bad); }
  .al-sm { margin: 0; color: var(--text-muted); font-size: 0.78rem; }
  .al-nav { display: flex; gap: 0.4rem; justify-content: space-between; flex-wrap: wrap; }
  summary { cursor: pointer; min-height: 28px; }
</style>
