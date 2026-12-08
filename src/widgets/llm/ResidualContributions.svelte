<script lang="ts">
  // P10.A4: the final score of a character is a sum of one part per write (plus one constant from the final LayerNorm's beta).
  // Same small trained GPT as the highway widget. The parts are exact (see residualFns.contributions), not an approximation.
  import { fmt } from '../kit/math';
  import {
    loadGpt, encodeText, runWrites, streamAt, lensLogits, softmax, topK, contributions, showChar, spokenChar,
    WRITE_NAMES, PRESETS, type Gpt, type Writes,
  } from './residualFns';

  let model = $state<Gpt | null>(null);
  let err = $state('');
  let text = $state(PRESETS[0].text);
  let pick = $state(0); // index into the top-5 list
  let rival = $state(-1); // -1 none, else index into the top-5 list

  $effect(() => {
    loadGpt().then((m) => (model = m)).catch(() => (err = 'The model could not be loaded. Reload the page and try again.'));
  });

  const run = $derived<Writes | null>(model ? runWrites(model, encodeText(model, text).ids) : null);
  const info = $derived.by(() => {
    if (!model || !run) return null;
    const logits = lensLogits(model, streamAt(run, run.writes.length - 1));
    const p = softmax(logits);
    const top = topK(p, 5);
    return { logits, p, top };
  });
  const rowsFor = $derived.by(() => {
    if (!model || !run || !info) return null;
    const a = contributions(model, run, info.top[pick]);
    const b = rival >= 0 && rival !== pick ? contributions(model, run, info.top[rival]) : null;
    const parts = a.parts.map((x, k) => x - (b ? b.parts[k] : 0));
    const bias = a.bias - (b ? b.bias : 0);
    const total = a.total - (b ? b.total : 0);
    const real = info.logits[info.top[pick]] - (b ? info.logits[info.top[rival]] : 0);
    return { parts, bias, total, real };
  });
  const bound = $derived(rowsFor ? Math.max(1, ...rowsFor.parts.map(Math.abs), Math.abs(rowsFor.bias)) : 1);
  const f2 = (x: number) => x.toFixed(2).replace('-', '−');
  const ch = (i: number) => model!.vocab[i];
  function setText(t: string) { text = t; pick = 0; rival = -1; }
  function setPick(i: number) { pick = i; if (rival === i) rival = -1; }
  const w = (x: number) => `${Math.min(50, (Math.abs(x) / bound) * 50)}%`;
</script>

<div class="rc" data-testid="rc-root">
  {#if err}
    <p class="rc-err">{err}</p>
  {:else if !model || !info || !rowsFor}
    <p class="rc-load" data-testid="rc-loading">Loading the small model (98 KB)…</p>
  {:else}
    <p class="rc-title">Text <span class="rc-sub">(the model guesses the next character)</span></p>
    <div class="rc-row" role="group" aria-label="Choose a text">
      {#each PRESETS as p, i (p.label)}
        <button type="button" class="rc-pill" aria-pressed={text === p.text} data-testid={`rc-preset-${i}`} onclick={() => setText(p.text)}>{p.label}</button>
      {/each}
    </div>

    <p class="rc-title">Character to explain <span class="rc-sub">(the model’s five likeliest)</span></p>
    <div class="rc-row" role="group" aria-label="Character to explain">
      {#each info.top as i, r (i)}
        <button type="button" class="rc-pill rc-ch" aria-pressed={pick === r} aria-label={`${spokenChar(ch(i))}, ${fmt(info.p[i] * 100, 1)} percent`} data-testid={`rc-pick-${r}`} onclick={() => setPick(r)}>{showChar(ch(i))} <span class="rc-p">{fmt(info.p[i] * 100, 0)}%</span></button>
      {/each}
    </div>
    <p class="rc-title">Compare with <span class="rc-sub">(show how far the first character is ahead of this one)</span></p>
    <div class="rc-row" role="group" aria-label="Character to compare with">
      <button type="button" class="rc-pill" aria-pressed={rival < 0} data-testid="rc-rival-none" onclick={() => (rival = -1)}>None</button>
      {#each info.top as i, r (i)}
        {#if r !== pick}
          <button type="button" class="rc-pill rc-ch" aria-pressed={rival === r} aria-label={`compare with ${spokenChar(ch(i))}`} data-testid={`rc-rival-${r}`} onclick={() => (rival = r)}>{showChar(ch(i))}</button>
        {/if}
      {/each}
    </div>

    <p class="rc-title" data-testid="rc-heading">{rival >= 0 && rival !== pick ? `Lead of “${showChar(ch(info.top[pick]))}” over “${showChar(ch(info.top[rival]))}”, by write` : `Score of “${showChar(ch(info.top[pick]))}”, by write`}</p>
    <ul class="rc-bars" data-testid="rc-bars">
      {#each rowsFor.parts as x, k (k)}
        <li>
          <span class="rc-name">{WRITE_NAMES[k]}</span>
          <span class="rc-plot" aria-hidden="true">
            <span class="rc-axis"></span>
            <span class="rc-b" class:neg={x < 0} style={`width: ${w(x)}; ${x < 0 ? 'right' : 'left'}: 50%`}></span>
          </span>
          <span class="rc-num" data-testid={`rc-part-${k}`}>{x < 0 ? '−' : '+'}{f2(Math.abs(x))}</span>
        </li>
      {/each}
      <li>
        <span class="rc-name">Final norm shift</span>
        <span class="rc-plot" aria-hidden="true">
          <span class="rc-axis"></span>
          <span class="rc-b" class:neg={rowsFor.bias < 0} style={`width: ${w(rowsFor.bias)}; ${rowsFor.bias < 0 ? 'right' : 'left'}: 50%`}></span>
        </span>
        <span class="rc-num" data-testid="rc-part-bias">{rowsFor.bias < 0 ? '−' : '+'}{f2(Math.abs(rowsFor.bias))}</span>
      </li>
    </ul>
    <p class="rc-total" data-testid="rc-total">Sum of the parts: <b>{f2(rowsFor.total)}</b>. The model’s own {rival >= 0 && rival !== pick ? 'score difference' : 'score'}: <b>{f2(rowsFor.real)}</b>.</p>
    <p class="rc-hint">The parts add up exactly because the final stream is the sum of the writes and the final norm divides them all by one number. Bars to the right push the character up; bars to the left push it down. A score on its own has no fixed zero, so the lead over another character is the clearer reading.</p>
  {/if}
</div>

<style>
  .rc { max-width: 32rem; margin-inline: auto; }
  .rc button:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .rc-title { margin: 0.7rem 0 0.3rem; font-size: 0.88rem; font-weight: 600; }
  .rc-sub { font-weight: 400; color: var(--text-muted); font-size: 0.8rem; }
  .rc-row { display: flex; flex-wrap: wrap; gap: 0.4rem; }
  .rc-pill { min-height: 44px; min-width: 44px; padding: 0.2rem 0.6rem; font: 600 0.82rem var(--font-body, inherit); color: var(--text); background: var(--bg-elev); border: 1px solid var(--border); border-radius: var(--radius-sm); cursor: pointer; }
  .rc-ch { font-family: var(--font-mono); font-size: 0.95rem; }
  .rc-p { font-weight: 400; font-size: 0.72rem; }
  .rc-pill[aria-pressed='true'] { background: var(--c-value); border-color: var(--c-value); color: #fff; }
  .rc-bars { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.3rem; }
  .rc-bars li { display: grid; grid-template-columns: 5.6rem 1fr 3.2rem; align-items: center; gap: 0.4rem; }
  .rc-name { font-size: 0.78rem; }
  .rc-plot { position: relative; height: 16px; }
  .rc-axis { position: absolute; left: 50%; top: -2px; bottom: -2px; border-left: 1px solid var(--c-neutral); }
  .rc-b { position: absolute; top: 2px; bottom: 2px; background: var(--c-second); border-radius: 2px; }
  .rc-b.neg { background: repeating-linear-gradient(135deg, var(--c-second) 0 3px, transparent 3px 5px); outline: 1px solid var(--c-second); outline-offset: -1px; }
  .rc-num { font: 0.8rem var(--font-mono); font-variant-numeric: tabular-nums; text-align: right; }
  .rc-total { margin: 0.6rem 0 0; font-size: 0.88rem; }
  .rc-hint { margin: 0.4rem 0 0; font-size: 0.78rem; color: var(--text-muted); }
  .rc-err { color: var(--c-bad); }
</style>
