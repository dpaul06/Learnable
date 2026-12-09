<script lang="ts">
  // P10.D1 signature widget: the same prompt sent to SmolLM2-135M (base) and SmolLM2-135M-Instruct.
  // All texts were produced by the real models (greedy, at most 60 new tokens, CPU) and are shown unedited.
  import { PROMPTS, MAX_NEW, splitSpecial, showTok, type CellKey, type Gen, type Tok } from './SftFns';

  let pi = $state(0);
  let mismatch = $state(false);
  let tokens = $state(false);

  const p = $derived(PROMPTS[pi]);

  type Card = { key: CellKey; model: string; input: string; templated: boolean };
  const MAIN: Card[] = [
    { key: 'baseRaw', model: 'Base model', input: 'the raw prompt', templated: false },
    { key: 'instTmpl', model: 'Instruct model (SFT + DPO)', input: 'the chat template', templated: true },
  ];
  const EXTRA: Card[] = [
    { key: 'baseTmpl', model: 'Base model', input: 'the chat template', templated: true },
    { key: 'instRaw', model: 'Instruct model (SFT + DPO)', input: 'the raw prompt', templated: false },
  ];
  const cards = $derived(mismatch ? [...MAIN, ...EXTRA] : MAIN);

  const inputText = (c: Card) => (c.templated ? p.templated : p.raw);
  const inputToks = (c: Card): Tok[] => (c.templated ? p.tokTmpl : p.tokRaw);
  const status = (g: Gen) =>
    g.stop
      ? g.n === 1
        ? `Ended its turn at once with ${g.stop}: no text.`
        : `Stopped by ${g.stop} after ${g.n} tokens.`
      : `Cut at the limit of ${MAX_NEW} new tokens.`;
</script>

<div class="widget sbi" data-testid="sbi-root" data-prompt={p.key}>
  <p class="widget-title">One prompt, two models</p>

  <div class="grp" role="group" aria-label="Choose a prompt">
    {#each PROMPTS as q, i (q.key)}
      <button type="button" class="btn btn-small" class:active={pi === i} aria-pressed={pi === i}
        data-testid={`sbi-prompt-${q.key}`} onclick={() => (pi = i)}>{q.label}</button>
    {/each}
  </div>
  <div class="grp" role="group" aria-label="Options">
    <button type="button" class="btn btn-small" class:active={mismatch} aria-pressed={mismatch}
      data-testid="sbi-mismatch" onclick={() => (mismatch = !mismatch)}>Also swap the inputs</button>
    <button type="button" class="btn btn-small" class:active={tokens} aria-pressed={tokens}
      data-testid="sbi-tokens" onclick={() => (tokens = !tokens)}>Show input tokens</button>
  </div>

  <div class="cards" data-testid="sbi-cards">
    {#each cards as c (c.key)}
      {@const g = p.out[c.key]}
      <section class="card" data-testid={`sbi-card-${c.key}`} aria-label={`${c.model} given ${c.input}`}>
        <h4><span class="who">{c.model}</span> <span class="given">gets {c.input}</span></h4>
        <p class="lab">Text sent in</p>
        {#if tokens}
          <div class="strip" data-testid={`sbi-in-${c.key}`}>
            {#each inputToks(c) as t, i (i)}
              <span class="tk" class:sp={t.sp} class:alt={i % 2 === 1}>{#if t.sp}&#9670; {/if}{showTok(t.s)}</span>
            {/each}
          </div>
        {:else}
          <pre class="txt in" data-testid={`sbi-in-${c.key}`}>{#each splitSpecial(inputText(c)) as s, i (i)}<span class:sp={s.sp}>{s.t}</span>{/each}</pre>
        {/if}
        <p class="lab">Text written by the model</p>
        <pre class="txt out" data-testid={`sbi-out-${c.key}`}>{#if g.n === 1 && g.stop}<span class="none">(nothing)</span>{:else}{g.text}{/if}{#if g.stop}<span class="sp end">{g.stop}</span>{/if}</pre>
        <p class="stat" data-testid={`sbi-stat-${c.key}`}>{status(g)}</p>
      </section>
    {/each}
  </div>
  <p class="widget-hint">
    SmolLM2-135M, greedy decoding, at most {MAX_NEW} new tokens, precomputed on a CPU. Outputs are shown as the models wrote them. A boxed
    &#9670; name such as &lt;|im_start|&gt; is one special token. Each line break is a real new-line character.
  </p>
</div>

<style>
  .grp { display: flex; flex-wrap: wrap; gap: 0.35rem; margin: 0.3rem 0 0.5rem; }
  .grp .btn.active { background: color-mix(in srgb, var(--c-value) 24%, var(--bg-elev)); border-color: var(--c-value); color: var(--text); font-weight: 700; }
  .cards { display: grid; gap: 0.6rem; grid-template-columns: repeat(auto-fit, minmax(min(100%, 17rem), 1fr)); }
  .card { background: var(--bg-sunken); border-radius: var(--radius-sm); padding: 0.5rem 0.6rem; min-width: 0; }
  h4 { margin: 0 0 0.3rem; font-size: 0.95rem; line-height: 1.3; }
  .who { font-weight: 800; }
  .given { color: var(--text-muted); font-weight: 600; }
  .lab { margin: 0.45rem 0 0.15rem; font-size: 0.75rem; letter-spacing: 0.03em; text-transform: uppercase; color: var(--text-muted); font-weight: 700; }
  .txt { margin: 0; padding: 0.35rem 0.45rem; background: var(--bg-elev); border: 1px solid var(--border); border-radius: 6px;
    font: 0.82rem/1.45 ui-monospace, monospace; white-space: pre-wrap; overflow-wrap: anywhere; color: var(--text); max-height: 15rem; overflow: auto; }
  .txt.in { color: var(--text-muted); }
  .sp { border: 1px solid var(--c-value); background: color-mix(in srgb, var(--c-value) 22%, var(--bg-elev)); border-radius: 4px; padding: 0 3px; font-weight: 700; color: var(--text); }
  .none { font-style: italic; color: var(--text-muted); }
  .end { margin-left: 3px; }
  .stat { margin: 0.35rem 0 0; font-size: 0.82rem; color: var(--text-muted); }
  .strip { display: flex; flex-wrap: wrap; gap: 3px 2px; max-height: 15rem; overflow: auto; padding: 0.3rem; background: var(--bg-elev); border: 1px solid var(--border); border-radius: 6px; }
  .tk { display: inline-block; padding: 1px 4px; border-radius: 4px; font: 0.8rem/1.3 ui-monospace, monospace; white-space: pre;
    border: 1px solid var(--c-neutral); background: var(--bg-sunken); color: var(--text); }
  .tk.alt { background: color-mix(in srgb, var(--c-neutral) 16%, var(--bg-elev)); }
  .tk.sp { border-color: var(--c-value); background: color-mix(in srgb, var(--c-value) 22%, var(--bg-elev)); font-weight: 700; }
  :global(html[data-lite='true']) .sbi * { transition: none; animation: none; }
</style>
