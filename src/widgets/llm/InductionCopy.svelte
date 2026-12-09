<script lang="ts">
  // P10.E2 signature visual: a toy induction circuit on a token list you can edit.
  // Step 1: a previous-token head writes a note at every position. Step 2: the current token asks for a match.
  // Step 3: the induction head attends to the matches. Step 4: it copies the token found there.
  // Lite Mode / reduced motion: no animation and no Play; the Next and Back buttons do everything.
  import { onMount } from 'svelte';
  import { parseTokens, toy, PRESETS, STEPS, MAX_TOKENS, MAX_LEN } from './inductionFns';

  let text = $state(PRESETS[0].text);
  let preset = $state<string>(PRESETS[0].id);
  let step = $state(0);
  let playing = $state(false);
  let lite = $state(false);
  let timer: ReturnType<typeof setInterval> | undefined;

  const tokens = $derived(parseTokens(text));
  const ok = $derived(tokens.length >= 2);
  const t = $derived(toy(ok ? tokens : ['a', 'b']));
  const n = $derived(t.tokens.length);
  const pct = (x: number) => `${Math.round(x * 100)}%`;
  const noMatch = $derived(t.matches.length === 0);

  function stop() {
    playing = false;
    if (timer) {
      clearInterval(timer);
      timer = undefined;
    }
  }
  function go(s: number) {
    step = Math.max(0, Math.min(4, s));
  }
  function next() {
    stop();
    go(step + 1);
  }
  function back() {
    stop();
    go(step - 1);
  }
  function reset() {
    stop();
    step = 0;
  }
  function play() {
    if (playing) {
      stop();
      return;
    }
    if (lite) return;
    if (step >= 4) step = 0;
    playing = true;
    timer = setInterval(() => {
      if (step >= 4) stop();
      else step = step + 1;
    }, 1300);
  }
  function pick(id: string) {
    const p = PRESETS.find((x) => x.id === id)!;
    stop();
    preset = id;
    text = p.text;
    step = 0;
  }
  function edit() {
    stop();
    preset = '';
    step = 0;
  }
  onMount(() => {
    const read = () => {
      lite = document.documentElement.dataset.lite === 'true' || matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (lite) stop();
    };
    read();
    window.addEventListener('lml-lite-change', read);
    return () => {
      stop();
      window.removeEventListener('lml-lite-change', read);
    };
  });

  const result = $derived.by(() => {
    if (!ok) return 'Type at least two tokens.';
    if (step < 4) return '';
    if (noMatch) return `No position has the note “${t.cur}”: the current token has no earlier copy. The induction head has nothing to copy, so this circuit says nothing about what comes next.`;
    return `The induction head promotes ${t.pred.map((e) => `“${e.token}” (${pct(e.p)})`).join(' and ')} as the next token.`;
  });
  const explain = $derived.by(() => {
    if (!ok) return 'Type at least two tokens.';
    if (step === 2) return noMatch ? `${STEPS[2]} Answer: none. “${t.cur}” has not appeared before.` : `${STEPS[2]} Answer: ${t.matches.length} position${t.matches.length === 1 ? '' : 's'} (marked ◆).`;
    return STEPS[step];
  });
</script>

<div class="widget ic" data-testid="ic-root" data-step={step} data-n={n} data-matches={t.matches.join(',')} data-pred={t.pred.map((e) => `${e.token}:${e.p.toFixed(3)}`).join(',')} data-lite={lite}>
  <p class="widget-title">Pattern copying with two attention heads</p>
  <p class="sim" data-testid="ic-note"><b>A toy, written by hand.</b> It shows the rule of an induction circuit, not a trained model. The real heads of GPT-2 small are in the next figure.</p>

  <div class="widget-row" role="group" aria-label="Example sequences">
    {#each PRESETS as p (p.id)}
      <button type="button" class="btn btn-small" class:active={preset === p.id} aria-pressed={preset === p.id} data-testid={`ic-preset-${p.id}`} onclick={() => pick(p.id)}>{p.name}</button>
    {/each}
  </div>
  <label class="lab2" for="ic-in">Your own tokens, separated by spaces ({2} to {MAX_TOKENS} tokens, up to {MAX_LEN} characters each)</label>
  <input id="ic-in" class="txt" type="text" data-testid="ic-input" bind:value={text} oninput={edit} autocomplete="off" autocapitalize="off" spellcheck="false" />

  {#if ok}
    <div class="tablebox">
      <table class="tab" data-testid="ic-table">
        <caption class="sr">Tokens, the note written at each position, and the attention from the last token</caption>
        <thead>
          <tr><th scope="col">#</th><th scope="col">Token</th><th scope="col">Note: token before</th><th scope="col">Attention</th></tr>
        </thead>
        <tbody>
          {#each t.tokens as tok, i (i)}
            {@const isMatch = t.matches.includes(i)}
            {@const showTag = step >= 1}
            {@const hl = step >= 2 && isMatch}
            <tr class:last={i === n - 1} class:hl data-testid={`ic-row-${i}`} data-match={isMatch}>
              <td class="pos">{i + 1}</td>
              <td class="tk"><span class="chip" class:cur={i === n - 1}>{tok}</span>{#if i === n - 1}<span class="nowtag">current</span>{/if}</td>
              <td class="note" style={`transition-delay:${lite ? 0 : i * 70}ms`} class:on={showTag} data-testid={`ic-note-${i}`}>
                {#if showTag}{i === 0 ? '(start)' : t.tags[i]}{:else}·{/if}{#if hl}<span class="diamond" aria-label="matches the current token"> ◆</span>{/if}
              </td>
              <td class="att" data-testid={`ic-att-${i}`}>
                {#if step >= 3 && i < n - 1}
                  <span class="bar"><span class="fill" style={`width:${t.weights[i] * 100}%`}></span></span>
                  <span class="pv">{isMatch ? pct(t.weights[i]) : '0%'}</span>
                {:else}<span class="dim">·</span>{/if}
              </td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  {:else}
    <p class="status" data-testid="ic-need">Type at least two tokens.</p>
  {/if}

  <div class="steps">
    <p class="expl" data-testid="ic-explain" aria-live="polite">{explain}</p>
    {#if result}<p class="result" data-testid="ic-result">{result}</p>{/if}
  </div>
  <div class="widget-row">
    <button type="button" class="btn btn-small" data-testid="ic-back" onclick={back} disabled={step === 0 || !ok}>◀ Back</button>
    <button type="button" class="btn btn-small btn-primary" data-testid="ic-next" onclick={next} disabled={step === 4 || !ok}>Next ▶</button>
    <button type="button" class="btn btn-small" data-testid="ic-play" onclick={play} disabled={lite || !ok} aria-pressed={playing}>{playing ? 'Pause' : 'Play'}</button>
    <button type="button" class="btn btn-small" data-testid="ic-reset" onclick={reset} disabled={step === 0}>Reset</button>
    <span class="count" data-testid="ic-count">Step {step} of 4</span>
  </div>
  {#if lite}<p class="widget-hint" data-testid="ic-lite">Lite Mode or reduced motion is on: Play is off. Use Next and Back.</p>{/if}
  <p class="widget-hint">Tokens are compared exactly, so “The” and “the” are different. Only earlier positions are searched. Tokens after the 14th are dropped.</p>
</div>

<style>
  .btn.active { border-color: var(--accent); background: var(--accent-soft); }
  .sim { margin: 0 0 0.5rem; padding: 0.25rem 0.5rem; border: 1px solid var(--border); border-left: 4px solid var(--text-muted); background: var(--bg-elev); color: var(--text); font-size: 0.88rem; }
  .lab2 { display: block; font-size: 0.85rem; margin: 0.7rem 0.1rem 0.25rem; font-weight: 600; }
  .txt { width: 100%; box-sizing: border-box; min-height: 40px; padding: 0.3rem 0.5rem; font-family: var(--font-mono); font-size: 0.9rem; border: 1px solid var(--border); border-radius: 6px; background: var(--bg); color: var(--text); }
  .tablebox { margin-top: 0.6rem; }
  .tab { width: 100%; border-collapse: collapse; table-layout: fixed; font-size: 0.85rem; }
  .tab th { text-align: left; font-size: 0.74rem; color: var(--text-muted); font-weight: 600; padding: 0.15rem 0.25rem; border-bottom: 1px solid var(--border); overflow-wrap: anywhere; }
  .tab td { padding: 0.22rem 0.25rem; border-bottom: 1px solid var(--border); vertical-align: middle; overflow-wrap: anywhere; }
  .tab th:nth-child(1), .tab td:nth-child(1) { width: 1.7rem; }
  .tab th:nth-child(2), .tab td:nth-child(2) { width: 6.6rem; }
  .tab th:nth-child(3), .tab td:nth-child(3) { width: 5.6rem; }
  .pos { color: var(--text-muted); font-variant-numeric: tabular-nums; }
  .chip { display: inline-block; padding: 0 0.35rem; border: 1px solid var(--border); border-radius: 4px; background: var(--bg-elev); font-family: var(--font-mono); font-size: 0.82rem; }
  .chip.cur { border-color: var(--c-value); border-width: 2px; }
  .nowtag { display: block; font-size: 0.68rem; color: var(--c-value); font-weight: 700; }
  .note { font-family: var(--font-mono); font-size: 0.8rem; color: var(--text-muted); opacity: 0.4; transition: opacity 0.35s; }
  .note.on { opacity: 1; color: var(--text); }
  .hl .note { color: var(--c-second); font-weight: 700; }
  .hl .chip { border-color: var(--c-second); }
  .diamond { color: var(--c-second); }
  .att { display: grid; grid-template-columns: 1fr 2.4rem; gap: 0.3rem; align-items: center; }
  .bar { height: 12px; background: var(--bg-elev); border: 1px solid var(--border); border-radius: 3px; overflow: hidden; }
  .fill { display: block; height: 100%; background: var(--c-value); transition: width 0.45s; }
  .pv { text-align: right; font-family: var(--font-mono); font-size: 0.78rem; font-variant-numeric: tabular-nums; }
  .dim { color: var(--text-muted); }
  .steps { margin-top: 0.7rem; }
  .expl { margin: 0 0.1rem 0.3rem; font-size: 0.9rem; min-height: 4.2rem; }
  .result { margin: 0 0.1rem; font-size: 0.9rem; font-weight: 700; }
  .status { font-size: 0.88rem; margin: 0.5rem 0.1rem 0; font-weight: 600; }
  .count { font-size: 0.85rem; color: var(--text-muted); font-variant-numeric: tabular-nums; }
  .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  :global(html[data-lite='true']) .ic * { transition: none !important; animation: none !important; }
  @media (prefers-reduced-motion: reduce) { .note, .fill { transition: none; } }
</style>
