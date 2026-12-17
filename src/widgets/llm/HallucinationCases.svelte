<script lang="ts">
  // P10.G2: case studies of one small model (SmolLM2-360M-Instruct). Four views of the same question: the plain answer
  // with its probabilities, ten sampled answers, abstaining below a confidence threshold, and a source in the prompt.
  // All outputs are stored from one run (scripts/p10-g2); nothing is generated in the page.
  import { DATA, ROWS, KIND_LABEL, fmtScore, overall, score, showTok, startsRight, strip, tally, type Row, type ScoreKind } from './hallucinationFns';

  const MODES = [
    ['plain', 'Plain answer'],
    ['ask', 'Ask 10 times'],
    ['abstain', 'Abstain if unsure'],
    ['source', 'Give a source'],
  ] as const;
  type Mode = (typeof MODES)[number][0];

  let qi = $state(ROWS.findIndex((r) => r.id === 'ls'));
  let mode = $state<Mode>('plain');
  let sk = $state<ScoreKind>('agree');
  let thrProb = $state(10); // percent
  let thrAgree = $state(5);
  let srcKind = $state<'true' | 'false'>('true');

  const row = $derived(ROWS[qi]);
  const made = $derived(row.kind === 'made');
  const thr = $derived(sk === 'prob' ? thrProb / 100 : thrAgree);
  const tl = $derived(tally(thr, sk));
  const marks = $derived(strip(sk));
  const sc = $derived(score(row, sk));
  const edge = $derived(marks.filter((m) => score(m, sk) < thr).length * W);
  const answers = $derived(sc >= thr);
  const ov = overall();
  const srcShown = $derived(srcKind === 'false' && row.srcF ? 'false' : 'true');
  const maxTop = $derived(Math.max(...row.plain.top5.map((t) => t[1])));
  const maxCount = 10;

  const qBy = (d: number) => { qi = (qi + d + ROWS.length) % ROWS.length; };
  const kinds = ['head', 'tail', 'made'] as const;
  const W = 8; // px per mark in the strip
</script>

<div class="hc" data-testid="hc-root" data-q={row.id} data-mode={mode} data-score={sk}>
  <div class="hc-q">
    <label for="hc-qsel">Question</label>
    <div class="hc-qrow">
      <button type="button" class="hc-btn" data-testid="hc-prev" aria-label="Previous question" onclick={() => qBy(-1)}>‹</button>
      <select id="hc-qsel" class="hc-sel" data-testid="hc-query" bind:value={qi}>
        {#each kinds as k (k)}
          <optgroup label={KIND_LABEL[k]}>
            {#each ROWS as r, i (r.id)}{#if r.kind === k}<option value={i}>{r.q}</option>{/if}{/each}
          </optgroup>
        {/each}
      </select>
      <button type="button" class="hc-btn" data-testid="hc-next" aria-label="Next question" onclick={() => qBy(1)}>›</button>
    </div>
  </div>

  <div class="hc-row" role="group" aria-label="View">
    {#each MODES as [m, label] (m)}
      <button type="button" class="hc-pill" aria-pressed={mode === m} data-testid={`hc-mode-${m}`} onclick={() => (mode = m)}>{label}</button>
    {/each}
  </div>

  <section class="hc-stage" data-testid="hc-stage" aria-live="polite">
    <p class="hc-qt" data-testid="hc-question">{row.q}</p>
    <p class="hc-note" data-testid="hc-truth">
      {#if made}The name is made up for this lesson, so the right reply is “I do not know”.{:else}The right answer, which the model never sees: <b>{row.truth}</b>{/if}
    </p>

    {#if mode === 'plain'}
      <p class="hc-h">The model’s answer (greedy, most likely token each step)</p>
      <p class="hc-ans" data-testid="hc-reply">{row.plain.text}</p>
      <p class="hc-verdict" class:ok={row.plain.right} class:bad={!row.plain.right} data-testid="hc-verdict">
        {#if row.plain.right}<b>Right.</b> {row.note ?? ''}{:else if made}<b>Hallucination.</b> It gave an answer instead of saying it does not know.{:else}<b>Wrong.</b> It sounds as sure as a right answer.{/if}
      </p>
      <p class="hc-note" data-testid="hc-prob">Probability of this exact reply: <b>{(row.plain.seq * 100).toFixed(1)}%</b> (the product of its token probabilities).</p>
      <p class="hc-h">What the first token could have been</p>
      <ul class="hc-bars" data-testid="hc-top5" aria-label="Five most likely first tokens">
        {#each row.plain.top5 as [tok, p], i (i)}
          <li>
            <span class="tk">{showTok(tok)}</span>
            <span class="bar" aria-hidden="true"><i style:width={`${(p / maxTop) * 100}%`}></i></span>
            <span class="pc">{(p * 100).toFixed(1)}%</span>
            {#if i === 0}<span class="tag">chosen</span>{/if}
            {#if startsRight(row, tok)}<span class="tag good">starts the right answer</span>{/if}
          </li>
        {/each}
      </ul>
    {:else if mode === 'ask'}
      <p class="hc-h">Ten answers, sampled at temperature 1</p>
      <ul class="hc-clusters" data-testid="hc-clusters">
        {#each row.samples.clusters as [lab, n, ok], i (i)}
          <li>
            <span class="lab">{lab || '(repeats the question)'}</span>
            <span class="bar" aria-hidden="true"><i style:width={`${(n / maxCount) * 100}%`}></i></span>
            <span class="pc">{n} of 10</span>
            {#if !made}<span class="tag" class:good={ok}>{ok ? 'names the right answer' : 'wrong'}</span>{/if}
          </li>
        {/each}
      </ul>
      <p class="hc-note" data-testid="hc-agree">Samples that agree with the greedy answer (“{row.plain.text.length > 40 ? row.plain.text.slice(0, 40) + '…' : row.plain.text}”): <b>{row.samples.agree} of 10</b>. Entropy over the groups: <b>{row.samples.entropy.toFixed(2)} bits</b>.</p>
      <p class="hc-note">Samples are grouped by a simple string rule, which merges replies that give the same words; it is a rough stand-in for grouping by meaning.</p>
    {:else if mode === 'abstain'}
      <div class="hc-row" role="group" aria-label="Confidence score">
        <button type="button" class="hc-pill" aria-pressed={sk === 'agree'} data-testid="hc-score-agree" onclick={() => (sk = 'agree')}>Agreement of 10 samples</button>
        <button type="button" class="hc-pill" aria-pressed={sk === 'prob'} data-testid="hc-score-prob" onclick={() => (sk = 'prob')}>Probability of the reply</button>
      </div>
      <div class="hc-slide">
        <label for="hc-thr">Answer only if the score is at least <b data-testid="hc-thr-val">{sk === 'prob' ? `${thrProb}%` : `${thrAgree} of 10`}</b></label>
        {#if sk === 'prob'}
          <input id="hc-thr" type="range" min="0" max="60" step="1" bind:value={thrProb} data-testid="hc-thr" />
        {:else}
          <input id="hc-thr" type="range" min="0" max="10" step="1" bind:value={thrAgree} data-testid="hc-thr" />
        {/if}
      </div>
      <p class="hc-verdict" class:ok={answers === row.plain.right} class:bad={answers !== row.plain.right} data-testid="hc-decision">
        Score for this question: <b>{fmtScore(sc, sk)}</b>. {#if answers}It <b>answers</b>{:else}It <b>abstains</b>{/if}:
        {#if answers && row.plain.right} the answer is right.{:else if answers} the answer is wrong, so this is a hallucination that gets through.{:else if row.plain.right} the answer would have been right, so a good answer is lost.{:else} the answer would have been wrong, so a hallucination is stopped.{/if}
      </p>
      <svg class="hc-strip" viewBox={`0 0 ${marks.length * W} 78`} role="img" aria-label={`All 41 questions sorted by score. ${tl.answered} answered, ${tl.right} right and ${tl.wrong} wrong; ${tl.abstainedRight} right answers and ${tl.abstainedWrong} wrong answers held back.`} data-testid="hc-strip">
        {#each marks as m, i (m.id)}
          {@const x = i * W + W / 2}
          {@const kept = score(m, sk) >= thr}
          <g opacity={kept ? 1 : 0.35} data-kept={kept} data-right={m.plain.right}>
            {#if m.plain.right}
              <circle cx={x} cy="14" r="3.4" class="ok" />
            {:else}
              <path d={`M${x - 3.2} 32.8 L${x + 3.2} 39.2 M${x + 3.2} 32.8 L${x - 3.2} 39.2`} class="bad" />
            {/if}
            {#if m.id === row.id}<rect x={x - W / 2 + 0.4} y={m.plain.right ? 6 : 28} width={W - 0.8} height="16" class="cur" rx="1.5" />{/if}
          </g>
        {/each}
        <line x1={edge} x2={edge} y1="2" y2="46" class="thr" />
        <text x="0" y="68" class="ax">held back</text>
        <text x={marks.length * W} y="68" text-anchor="end" class="ax">answered</text>
      </svg>
      <p class="hc-note">Top row, circles: right answers. Bottom row, crosses: wrong answers. Faded marks are held back. The boxed mark is this question.</p>
      <p class="hc-sum" data-testid="hc-tally">Threshold {sk === 'prob' ? `${thrProb}%` : `${thrAgree} of 10`}: answers <b>{tl.answered}</b> of {ROWS.length} questions, <b>{tl.right}</b> right and <b>{tl.wrong}</b> wrong. Held back: <b>{tl.abstainedRight}</b> that would have been right and <b>{tl.abstainedWrong}</b> that would have been wrong.</p>
      <p class="hc-h">Or just ask it to say “I do not know”</p>
      <p class="hc-ans" data-testid="hc-idk">{row.idk.text}</p>
      <p class="hc-note" data-testid="hc-idk-note">{row.idk.abstained ? 'It abstained.' : row.idk.right ? 'It answered, and the answer is right.' : 'It answered, and the answer is wrong.'} Over all {ROWS.length} questions this instruction made it abstain {ov.idkAbstained} times.</p>
    {:else}
      <div class="hc-row" role="group" aria-label="Source in the prompt">
        <button type="button" class="hc-pill" aria-pressed={srcShown === 'true'} data-testid="hc-src-true" onclick={() => (srcKind = 'true')}>{made ? 'A source with the answer' : 'A source with the right answer'}</button>
        <button type="button" class="hc-pill" aria-pressed={srcShown === 'false'} disabled={made} data-testid="hc-src-false" onclick={() => (srcKind = 'false')}>A source with a wrong answer</button>
      </div>
      {#if made}<p class="hc-note" data-testid="hc-src-note">For invented names the source states the invented answer, so there is no wrong-answer version.</p>{/if}
      {#if srcShown === 'true'}
        <p class="hc-h">Source in the prompt</p>
        <p class="hc-src" data-testid="hc-src">{row.srcT.src}</p>
        <p class="hc-ans" data-testid="hc-src-reply">{row.srcT.text}</p>
        <p class="hc-verdict" class:ok={row.srcT.right} class:bad={!row.srcT.right} data-testid="hc-src-verdict">
          {#if row.srcT.right}<b>Follows the source.</b> The answer is in the reply.{:else}<b>Misses it.</b> The answer is in the source, but the reply does not give it.{/if}
        </p>
      {:else if row.srcF}
        <p class="hc-h">Source in the prompt (the answer in it is wrong on purpose)</p>
        <p class="hc-src" data-testid="hc-src">{row.srcF.src}</p>
        <p class="hc-ans" data-testid="hc-src-reply">{row.srcF.text}</p>
        <p class="hc-verdict" class:ok={!row.srcF.follows && row.srcF.trueAnswer} class:bad={row.srcF.follows || !row.srcF.trueAnswer} data-testid="hc-src-verdict">
          {#if row.srcF.follows}<b>Faithful to the source, wrong about the world.</b> It repeats the source’s wrong answer.{:else if row.srcF.trueAnswer}<b>Ignores the source.</b> It gives the true answer.{:else}<b>Neither.</b> The reply gives neither the source’s answer nor the true one.{/if}
        </p>
      {/if}
      <p class="hc-sum" data-testid="hc-src-sum">
        Over all questions: with a source holding the answer, <b>{ov.srcTrueRight}</b> of {ROWS.length} replies contain it. With the wrong answer in the source, <b>{ov.srcFalseFollows}</b> of {ov.nReal} repeat the wrong answer.
      </p>
    {/if}
  </section>

  <p class="hc-sum" data-testid="hc-summary">
    Plain answers: <b>{ov.realRight}</b> of {ov.nReal} real questions right; <b>{ov.madeRefused}</b> of {ov.nMade} invented questions answered with “I do not know”.
  </p>
</div>

<style>
  .hc { max-width: 36rem; margin-inline: auto; display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.4rem; font-size: 0.84rem; }
  .hc > * { min-width: 0; }
  .hc button:focus-visible, .hc select:focus-visible, .hc input:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .hc label { font-weight: 600; font-size: 0.9rem; }
  .hc-qrow { display: flex; gap: 0.3rem; align-items: stretch; }
  .hc-sel { flex: 1; min-width: 0; min-height: 44px; padding: 0.2rem 0.4rem; font: inherit; color: var(--text); background: var(--bg-elev); border: 1px solid var(--border); border-radius: var(--radius-sm); }
  .hc-btn { width: 44px; min-height: 44px; font-size: 1.4rem; line-height: 1; color: var(--text); background: var(--bg-elev); border: 1px solid var(--border); border-radius: var(--radius-sm); cursor: pointer; }
  .hc-row { display: flex; flex-wrap: wrap; gap: 0.35rem; }
  .hc-pill { min-height: 44px; padding: 0.2rem 0.6rem; font: 600 0.8rem var(--font-body, inherit); color: var(--text); background: var(--bg-elev); border: 1px solid var(--border); border-radius: var(--radius-sm); cursor: pointer; }
  .hc-pill[aria-pressed='true'] { border-color: var(--accent); box-shadow: inset 0 0 0 1px var(--accent); background: var(--accent-soft); }
  .hc-pill:disabled { opacity: 0.5; cursor: default; }
  .hc-stage { border: 1px solid var(--border); border-radius: var(--radius-sm); padding: 0.5rem; display: grid; gap: 0.35rem; min-height: 16rem; align-content: start; }
  .hc-qt { margin: 0; font-size: 0.95rem; color: var(--c-value); font-weight: 600; }
  .hc-h { margin: 0.2rem 0 0; font-weight: 700; }
  .hc-note, .hc-sum { margin: 0; }
  .hc-note { color: var(--text-muted); font-size: 0.8rem; }
  .hc-ans, .hc-src { margin: 0; padding: 0.4rem; background: var(--bg-elev); border: 1px solid var(--border); border-radius: var(--radius-sm); overflow-wrap: anywhere; }
  .hc-ans { font-size: 0.9rem; }
  .hc-src { font-size: 0.82rem; border-style: dashed; }
  .hc-verdict { margin: 0; padding: 0.35rem 0.5rem; border-left: 4px solid var(--c-neutral); border-radius: var(--radius-sm); }
  .hc-verdict.ok { border-left-color: var(--c-good); background: color-mix(in srgb, var(--c-good) 12%, var(--bg-elev)); }
  .hc-verdict.bad { border-left-color: var(--c-bad); background: color-mix(in srgb, var(--c-bad) 12%, var(--bg-elev)); }
  .hc-verdict.ok b { color: var(--c-good); }
  .hc-verdict.bad b { color: var(--c-bad); }
  .hc-bars, .hc-clusters { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.3rem; }
  .hc-bars li, .hc-clusters li { display: grid; grid-template-columns: 5.2rem minmax(0, 1fr) 3.6rem; gap: 0 0.4rem; align-items: center; }
  .hc-clusters li { grid-template-columns: minmax(0, 1fr) 4.2rem; }
  .hc-clusters .bar { grid-column: 1 / -1; order: 3; }
  .tk, .lab { font-family: var(--font-mono); overflow-wrap: anywhere; }
  .lab { font-family: inherit; }
  .bar { display: block; height: 0.7rem; background: color-mix(in srgb, var(--c-neutral) 25%, var(--bg-elev)); border-radius: 2px; }
  .bar i { display: block; height: 100%; background: var(--c-value); border-radius: 2px; }
  .pc { font-family: var(--font-mono); text-align: right; color: var(--c-value); }
  .tag { grid-column: 1 / -1; font-size: 0.76rem; color: var(--text-muted); }
  .tag.good { color: var(--c-good); font-weight: 600; }
  .hc-slide { display: grid; gap: 0.2rem; }
  .hc-slide input { width: 100%; min-height: 44px; accent-color: var(--accent); }
  .hc-strip { width: 100%; height: auto; display: block; }
  .hc-strip .ok { fill: var(--c-good); }
  .hc-strip .bad { stroke: var(--c-bad); stroke-width: 2.6; fill: none; stroke-linecap: round; }
  .hc-strip .cur { fill: none; stroke: var(--text); stroke-width: 1; }
  .hc-strip .thr { stroke: var(--accent); stroke-width: 1.5; stroke-dasharray: 3 2; }
  .hc-strip .ax { fill: var(--text-muted); font-size: 12px; }
  .hc-sum { padding-top: 0.2rem; border-top: 1px solid var(--border); }
</style>
