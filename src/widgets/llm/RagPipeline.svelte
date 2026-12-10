<script lang="ts">
  // P10.E5: step through query, retrieve, rerank, prompt and answer for 23 prepared questions. Every score, prompt choice
  // and answer is stored from one real run (scripts/p10-e5/run_rag.py); the page only looks them up.
  import { DATA, CTX_LABEL, VERDICT_TEXT, buildPrompt, candidates, condKey, countCorrect, f3, reranked, searchTop3HadIt, verdict, type CtxKey } from './ragPipelineFns';

  const STEPS = ['Question', 'Retrieve', 'Rerank', 'Prompt', 'Answer'];
  const CTXS = Object.keys(CTX_LABEL) as CtxKey[];
  const nQ = DATA.questions.length;

  let qi = $state(0);
  let ctx = $state<CtxKey>('retrieved');
  let k = $state(3);
  let step = $state(0);

  const key = $derived(condKey(ctx, k));
  const row = $derived(DATA.rows[qi]);
  const cond = $derived(row.conds[key]);
  const prompt = $derived(buildPrompt(DATA.questions[qi].q, ctx === 'closed' ? null : cond.ids));
  const v = $derived(verdict(ctx, cond, searchTop3HadIt(row)));
  const right = $derived(v === 'right-grounded' || v === 'right-lucky' || v === 'closed-right');
  const nOk = $derived(countCorrect(key));
  const kLocked = $derived(ctx !== 'retrieved');
  const cands = $derived(candidates(row));
  const shownCands = $derived(reranked(row));
  const rightRank = $derived(cands.findIndex((c) => c.rel) + 1);
  const info = (id: number) => ({ cos: row.cand[String(id)][0], rel: row.cand[String(id)][1] === 1 });
  const promptWords = $derived(prompt.user.split(/\s+/).length);

  const stepBy = (d: number) => { step = Math.min(STEPS.length - 1, Math.max(0, step + d)); };
  const qBy = (d: number) => { qi = (qi + d + nQ) % nQ; };
</script>

<div class="rp" data-testid="rp-root" data-q={qi} data-ctx={ctx} data-k={k} data-step={step}>
  <div class="rp-q">
    <label for="rp-qsel">Question</label>
    <div class="rp-qrow">
      <button type="button" class="rp-btn" data-testid="rp-prev" aria-label="Previous question" onclick={() => qBy(-1)}>‹</button>
      <select id="rp-qsel" class="rp-sel" data-testid="rp-query" bind:value={qi}>
        {#each DATA.questions as qq, i (i)}<option value={i}>{qq.q}</option>{/each}
      </select>
      <button type="button" class="rp-btn" data-testid="rp-next" aria-label="Next question" onclick={() => qBy(1)}>›</button>
    </div>
  </div>

  <div class="rp-q">
    <label for="rp-ctx">Context given to the model</label>
    <select id="rp-ctx" class="rp-sel rp-full" data-testid="rp-ctx" bind:value={ctx}>
      {#each CTXS as c (c)}<option value={c}>{CTX_LABEL[c]}</option>{/each}
    </select>
  </div>

  <div class="rp-row" role="group" aria-label="Number of retrieved chunks, k">
    <span class="rp-lab">k</span>
    {#each [1, 3, 5] as kk (kk)}
      <button type="button" class="rp-pill" aria-pressed={k === kk} disabled={kLocked} data-testid={`rp-k-${kk}`} onclick={() => (k = kk)}>{kk}</button>
    {/each}
    {#if kLocked}<span class="rp-note" data-testid="rp-klock">k is used only for “Retrieved top-k”; this choice has its own fixed number of chunks.</span>{/if}
  </div>

  <ol class="rp-steps" aria-label="Pipeline stages">
    {#each STEPS as s, i (s)}
      <li>
        <button type="button" class="rp-step" aria-current={step === i ? 'step' : undefined} data-testid={`rp-step-${i}`} onclick={() => (step = i)}>
          <span class="n">{i + 1}</span>{s}
        </button>
      </li>
    {/each}
  </ol>

  <section class="rp-stage" data-testid="rp-stage" aria-live="polite">
    {#if step === 0}
      <p class="rp-h">1. Question</p>
      <p class="rp-qt" data-testid="rp-question">{DATA.questions[qi].q}</p>
      <p class="rp-note">The right answer, which the model never sees: <b data-testid="rp-right">{DATA.questions[qi].a}</b></p>
    {:else if step === 1}
      <p class="rp-h">2. Retrieve: the question is embedded and the nearest chunks are read</p>
      {#if ctx === 'closed'}
        <p class="rp-note" data-testid="rp-skip">Skipped: closed book means no retrieval.</p>
      {:else if ctx === 'reranked'}
        <p class="rp-note">The search returns its top 10 by cosine; the next stage reorders them. Ranks and cosines:</p>
        <ol class="rp-list" data-testid="rp-list">
          {#each cands as c (c.id)}
            <li class:ev={c.rel}><span class="rk">{c.rank}</span><span class="sc">{f3(c.cos ?? 0)}</span><span class="t">#{c.id}</span>{#if c.rel}<b class="tag">holds the evidence</b>{/if}
              <span class="tx">{DATA.chunks[String(c.id)]}</span></li>
          {/each}
        </ol>
      {:else}
        <ol class="rp-list" data-testid="rp-list">
          {#each cond.ids as id, i (id)}
            {@const c = info(id)}
            <li class:ev={c.rel}>
              <span class="rk">{i + 1}</span>
              <span class="sc">{c.cos === null ? '' : f3(c.cos)}</span><span class="t">#{id}</span>
              {#if c.rel}<b class="tag">holds the evidence</b>{/if}
              <span class="tx">{DATA.chunks[String(id)]}</span>
            </li>
          {/each}
        </ol>
        {#if ctx === 'distractors'}
          <p class="rp-note" data-testid="rp-note1">The chunk that holds the evidence was removed on purpose, to see what the model does when retrieval misses. These are the next three chunks by cosine.</p>
        {:else if ctx.startsWith('pos')}
          <p class="rp-note" data-testid="rp-note1">The right chunk was moved to a chosen place among the four next-best chunks. The cosines are those of the search.</p>
        {:else}
          <p class="rp-note" data-testid="rp-note1">{cond.gold ? 'The evidence is among these chunks.' : 'The evidence is not among these chunks.'} {rightRank ? `The first chunk with the evidence has rank ${rightRank} of ${DATA.info.nChunks}.` : `No chunk with the evidence is in the top 10 of ${DATA.info.nChunks}.`}</p>
        {/if}
      {/if}
    {:else if step === 2}
      <p class="rp-h">3. Rerank: a second model rereads the candidates</p>
      {#if ctx !== 'reranked'}
        <p class="rp-note" data-testid="rp-skip">Skipped. Choose “Reranked top-3” above to see a small language model score each of the top 10 with yes or no.</p>
      {:else}
        <p class="rp-note">SmolLM2-360M-Instruct is asked whether each chunk contains the answer. Score: log-probability of yes minus no. The first three go into the prompt.</p>
        <ol class="rp-list" data-testid="rp-list">
          {#each shownCands as c, i (c.id)}
            <li class:ev={c.rel} class:cut={i >= 3}>
              <span class="rk">{i + 1}</span><span class="sc">{c.judge.toFixed(2)}</span><span class="t">#{c.id}, was {c.rank}</span>
              {#if c.rel}<b class="tag">holds the evidence</b>{/if}
              <span class="tx">{DATA.chunks[String(c.id)]}</span>
            </li>
          {/each}
        </ol>
      {/if}
    {:else if step === 3}
      <p class="rp-h">4. Assemble the prompt ({cond.tok} tokens)</p>
      <p class="rp-sm">System message</p>
      <pre class="rp-pre" data-testid="rp-system">{prompt.system}</pre>
      <p class="rp-sm">User message</p>
      <pre class="rp-pre" data-testid="rp-prompt">{prompt.user}</pre>
      <p class="rp-note">{promptWords} words in the user message.</p>
    {:else}
      <p class="rp-h">5. Generate: the model answers (greedy)</p>
      <p class="rp-ans" data-testid="rp-answer">{cond.ans}</p>
      <p class="rp-verdict" class:ok={right} class:bad={!right} data-testid="rp-verdict"><b>{right ? '✓' : '✗'}</b> {VERDICT_TEXT[v]}</p>
    {/if}
    <div class="rp-nav">
      <button type="button" class="rp-pill" data-testid="rp-stepprev" disabled={step === 0} onclick={() => stepBy(-1)}>Back</button>
      <button type="button" class="rp-pill" data-testid="rp-stepnext" disabled={step === STEPS.length - 1} onclick={() => stepBy(1)}>Next stage</button>
    </div>
  </section>

  <p class="rp-sum" data-testid="rp-sum">With “{CTX_LABEL[ctx]}{ctx === 'retrieved' ? `, k = ${k}` : ''}” the model answered <b>{nOk}</b> of {nQ} questions correctly (a rule: an accepted answer string appears in its reply; one model, one tiny corpus).</p>
</div>

<style>
  .rp { max-width: 36rem; margin-inline: auto; display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.4rem; font-size: 0.84rem; }
  .rp > * { min-width: 0; }
  .rp button:focus-visible, .rp select:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .rp label { font-weight: 600; font-size: 0.9rem; }
  .rp-qrow { display: flex; gap: 0.3rem; align-items: stretch; }
  .rp-sel { flex: 1; min-width: 0; min-height: 44px; padding: 0.2rem 0.4rem; font: inherit; color: var(--text); background: var(--bg-elev); border: 1px solid var(--border); border-radius: var(--radius-sm); }
  .rp-full { width: 100%; }
  .rp-btn { width: 44px; min-height: 44px; font-size: 1.4rem; line-height: 1; color: var(--text); background: var(--bg-elev); border: 1px solid var(--border); border-radius: var(--radius-sm); cursor: pointer; }
  .rp-row { display: flex; flex-wrap: wrap; gap: 0.4rem; align-items: center; }
  .rp-lab { font-weight: 600; }
  .rp-pill { min-height: 44px; min-width: 44px; padding: 0.2rem 0.7rem; font: 600 0.82rem var(--font-body, inherit); color: var(--text); background: var(--bg-elev); border: 1px solid var(--border); border-radius: var(--radius-sm); cursor: pointer; }
  .rp-pill[aria-pressed='true'] { border-color: var(--accent); box-shadow: inset 0 0 0 1px var(--accent); background: var(--accent-soft); }
  .rp-pill:disabled { opacity: 0.5; cursor: default; }
  .rp-steps { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 0.2rem; }
  .rp-step { width: 100%; min-height: 44px; padding: 0.1rem 0; font: 600 0.7rem var(--font-body, inherit); display: grid; justify-items: center; align-content: center; color: var(--text); background: var(--bg-elev); border: 1px solid var(--border); border-radius: var(--radius-sm); cursor: pointer; }
  .rp-step .n { color: var(--c-value); font-size: 0.82rem; }
  .rp-step[aria-current='step'] { border-color: var(--accent); box-shadow: inset 0 0 0 1px var(--accent); background: var(--accent-soft); }
  .rp-stage { border: 1px solid var(--border); border-radius: var(--radius-sm); padding: 0.5rem; display: grid; gap: 0.35rem; min-height: 14rem; align-content: start; }
  .rp-h { margin: 0; font-weight: 700; }
  .rp-qt { margin: 0; font-size: 0.95rem; color: var(--c-value); font-weight: 600; }
  .rp-note, .rp-sm, .rp-sum { margin: 0; }
  .rp-note, .rp-sm { color: var(--text-muted); font-size: 0.8rem; }
  .rp-list { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.3rem; }
  .rp-list li { display: grid; grid-template-columns: 1.2rem auto 1fr; gap: 0 0.5rem; padding: 0.25rem 0.45rem; border: 1px solid var(--border); border-left: 4px dashed var(--c-neutral); border-radius: var(--radius-sm); background: var(--bg-elev); }
  .rp-list li.ev { border-left: 4px solid var(--c-value); background: color-mix(in srgb, var(--c-value) 10%, var(--bg-elev)); }
  .rp-list li.cut { opacity: 0.88; }
  .rk { font-weight: 700; color: var(--text-muted); }
  .sc { font-family: var(--font-mono); color: var(--c-value); }
  .t { color: var(--text-muted); font-size: 0.76rem; align-self: center; }
  .tag { color: var(--c-value); font-size: 0.76rem; grid-column: 1 / -1; }
  .tx { grid-column: 1 / -1; line-height: 1.3; overflow-wrap: anywhere; }
  .rp-pre { margin: 0; padding: 0.4rem; white-space: pre-wrap; overflow-wrap: anywhere; font: 0.76rem/1.35 var(--font-mono); background: var(--bg-elev); border: 1px solid var(--border); border-radius: var(--radius-sm); }
  .rp-ans { margin: 0; padding: 0.4rem; font-size: 0.9rem; background: var(--bg-elev); border: 1px solid var(--border); border-radius: var(--radius-sm); overflow-wrap: anywhere; }
  .rp-verdict { margin: 0; padding: 0.35rem 0.5rem; border-left: 4px solid var(--c-neutral); border-radius: var(--radius-sm); }
  .rp-verdict.ok { border-left-color: var(--c-good); background: color-mix(in srgb, var(--c-good) 12%, var(--bg-elev)); }
  .rp-verdict.bad { border-left-color: var(--c-bad); background: color-mix(in srgb, var(--c-bad) 12%, var(--bg-elev)); }
  .rp-verdict.ok b { color: var(--c-good); }
  .rp-verdict.bad b { color: var(--c-bad); }
  .rp-nav { display: flex; gap: 0.4rem; justify-content: space-between; }
  .rp-sum { padding-top: 0.2rem; border-top: 1px solid var(--border); }
</style>
