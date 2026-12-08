<script lang="ts">
  // P10.A2 signature widget: byte-pair encoding learned from the reader's own text, in the browser.
  // Type or pick a text, step through the merges, and watch the token count and the vocabulary change.
  // The engine (bpeEngine.ts) is Algorithm 1 of Sennrich et al. (2016), checked against a Python reference.
  import { onMount } from 'svelte';
  import Slider from '../kit/Slider.svelte';
  import { train, segmentation, encodeText, vocabularySize, MAX_CHARS, END, UNK, type Marker, type Base } from './bpeEngine';

  const PRESETS = [
    { id: 'sennrich', label: 'Four words', text: 'low low low low low lower lower newest newest newest newest newest newest widest widest widest', marker: 'end' as Marker, base: 'chars' as Base, probe: 'lowest' },
    { id: 'paragraph', label: 'A paragraph', text: 'A tokenizer splits text into tokens. Tokenization is learned from text: the tokenizer counts pairs, merges the most common pair, and repeats. Frequent words become single tokens; rare words stay split.', marker: 'start' as Marker, base: 'chars' as Base, probe: 'a tokenizing text' },
    { id: 'banana', label: 'Repeats', text: 'banana bandana banana bandana banana', marker: 'end' as Marker, base: 'chars' as Base, probe: 'bandanas' },
    { id: 'accents', label: 'Accents', text: 'café naïve café café résumé naïve', marker: 'start' as Marker, base: 'bytes' as Base, probe: 'café ☃' },
  ];

  let text = $state(PRESETS[1].text);
  let probe = $state(PRESETS[1].probe);
  let marker = $state<Marker>('start');
  let base = $state<Base>('chars');
  let preset = $state<string>('paragraph');
  let k = $state(10);
  let playing = $state(false);
  let lite = $state(false);
  let timer: ReturnType<typeof setInterval> | undefined;

  const model = $derived(train(text, marker, base));
  const K = $derived(model.merges.length);
  const kk = $derived(Math.min(k, K));
  const seg = $derived(segmentation(model, kk).flat());
  const last = $derived(kk > 0 ? model.merges[kk - 1] : null);
  const lastSym = $derived(last ? last.a + last.b : '');
  const t0 = $derived(model.tokens[0]);
  const tNow = $derived(model.tokens[kk]);
  const V = $derived(vocabularySize(model, kk));
  const done = $derived(K > 0 && model.tokens[K] === model.runs.length);
  const probeTokens = $derived(encodeText(probe, model, kk).flat());
  const probeUnk = $derived(probeTokens.filter((s) => s === UNK).length);
  const SHOW = 400;

  const W = 320, H = 110, L = 34, R = 8, T = 8, B = 22;
  const px = (m: number) => L + (K ? (m / K) * (W - L - R) : 0);
  const py = (n: number) => H - B - (t0 ? (n / t0) * (H - B - T) : 0);
  const line = $derived(model.tokens.map((n, m) => `${m ? 'L' : 'M'}${px(m).toFixed(1)} ${py(n).toFixed(1)}`).join(''));

  function stop() { playing = false; if (timer) { clearInterval(timer); timer = undefined; } }
  function setK(v: number) { k = Math.max(0, Math.min(K, v)); }
  function next() { stop(); setK(kk + 1); }
  function back() { stop(); setK(kk - 1); }
  function toStart() { stop(); k = 0; }
  function toEnd() { stop(); k = K; }
  function play() {
    if (playing) { stop(); return; }
    if (lite || matchMedia('(prefers-reduced-motion: reduce)').matches) { k = K; return; }
    if (kk >= K) k = 0;
    playing = true;
    timer = setInterval(() => { if (k >= K) stop(); else k = k + 1; }, 450);
  }
  function load(id: string) {
    const p = PRESETS.find((x) => x.id === id)!;
    stop();
    preset = id; text = p.text; probe = p.probe; marker = p.marker; base = p.base; k = id === 'sennrich' ? 0 : 10;
  }
  function option(m: Marker | null, b: Base | null) { stop(); if (m) marker = m; if (b) base = b; preset = ''; k = Math.min(k, 10); }
  onMount(() => {
    const read = () => { lite = document.documentElement.dataset.lite === 'true'; if (lite) stop(); };
    read();
    window.addEventListener('lml-lite-change', read);
    return () => { stop(); window.removeEventListener('lml-lite-change', read); };
  });
  const pct = (a: number, b: number) => (b ? Math.round(((b - a) / b) * 100) : 0);
</script>

<div class="widget bm" data-testid="bpe-root" data-k={kk} data-big-k={K} data-tokens={tNow} data-start-tokens={t0} data-vocab={V} data-marker={marker} data-base={base} data-done={done} data-playing={playing}>
  <div class="widget-row bm-presets" role="group" aria-label="Example texts">
    {#each PRESETS as p (p.id)}
      <button type="button" class="btn btn-small" class:active={preset === p.id} aria-pressed={preset === p.id} data-testid={`bpe-preset-${p.id}`} onclick={() => load(p.id)}>{p.label}</button>
    {/each}
  </div>

  <label class="bm-lab" for="bpe-text">Your text (up to {MAX_CHARS} characters)</label>
  <textarea id="bpe-text" class="bm-text" rows="3" maxlength={MAX_CHARS} bind:value={text} data-testid="bpe-text" oninput={() => { stop(); preset = ''; k = Math.min(k, 10); }}></textarea>

  <div class="bm-opts">
    <div class="widget-row" role="group" aria-label="Starting symbols">
      <span class="bm-opt">Start from</span>
      <button type="button" class="btn btn-small" class:active={base === 'chars'} aria-pressed={base === 'chars'} data-testid="bpe-base-chars" onclick={() => option(null, 'chars')}>Characters</button>
      <button type="button" class="btn btn-small" class:active={base === 'bytes'} aria-pressed={base === 'bytes'} data-testid="bpe-base-bytes" onclick={() => option(null, 'bytes')}>UTF-8 bytes</button>
    </div>
    <div class="widget-row" role="group" aria-label="Where the space goes">
      <span class="bm-opt">A space is a symbol</span>
      <button type="button" class="btn btn-small" class:active={marker === 'start'} aria-pressed={marker === 'start'} data-testid="bpe-marker-start" onclick={() => option('start', null)}>before the word</button>
      <button type="button" class="btn btn-small" class:active={marker === 'end'} aria-pressed={marker === 'end'} data-testid="bpe-marker-end" onclick={() => option('end', null)}>after it ({END})</button>
    </div>
  </div>

  <Slider label="Merges done" bind:value={k} min={0} max={Math.max(K, 1)} step={1} digits={0} format={(v) => `${Math.min(v, K)} of ${K}`} oninput={() => stop()} />
  <div class="bm-steps">
    <button type="button" class="btn btn-small" data-testid="bpe-start" onclick={toStart}>Start</button>
    <button type="button" class="btn btn-small" aria-disabled={kk <= 0} data-testid="bpe-back" onclick={back}>Back</button>
    <button type="button" class="btn btn-small" aria-disabled={kk >= K} data-testid="bpe-next" onclick={next}>Next</button>
    <button type="button" class="btn btn-small" aria-pressed={playing} data-testid="bpe-play" onclick={play}>{playing ? 'Pause' : 'Play'}</button>
    <button type="button" class="btn btn-small" data-testid="bpe-end" onclick={toEnd}>End</button>
  </div>

  <p class="bm-status" aria-live="polite" data-testid="bpe-status">
    {#if kk === 0}
      {K ? `Start: every ${base === 'bytes' ? 'byte' : 'character'} is its own token.` : 'Type some text with at least two characters in a word.'}
    {:else if last}
      Merge {kk} of {K}: <b class="mono">{last.a}</b> + <b class="mono">{last.b}</b> → <b class="mono new">{lastSym}</b>, a pair seen {last.count} time{last.count === 1 ? '' : 's'}.{#if done && kk === K} Every word is now one token.{/if}
    {/if}
  </p>

  <div class="bm-strip" tabindex="0" role="region" aria-label={`Your text as ${tNow} tokens`} data-testid="bpe-strip">
    <ul class="bm-toks">
      {#each seg.slice(0, SHOW) as s, i (i)}
        <li class="tok" class:odd={i % 2 === 1} class:new={last !== null && s === lastSym} data-testid="bpe-tok">{s}</li>
      {/each}
    </ul>
    {#if seg.length > SHOW}<p class="widget-hint">… and {seg.length - SHOW} more tokens.</p>{/if}
  </div>
  <p class="widget-hint">Each box is one token. Tokens made by the latest merge are pink and underlined. {marker === 'start' ? (base === 'bytes' ? 'Ġ is the space byte' : '▁ is a space') : `${END} marks the end of a word`}.{base === 'bytes' ? ' Each character is shown as its UTF-8 bytes, drawn as printable characters (as GPT-2 does). All 256 byte values are starting symbols.' : ''}</p>

  <ul class="read" data-testid="bpe-read">
    <li>Tokens: <b data-testid="bpe-tokens">{tNow}</b> now, {t0} at the start{t0 > tNow ? ` (${pct(tNow, t0)}% fewer)` : ''}.</li>
    <li>Vocabulary: {model.alphabet.length} starting symbols + {kk} merges = <b data-testid="bpe-vocab">{V}</b> tokens.</li>
  </ul>

  <svg viewBox={`0 0 ${W} ${H}`} class="bm-chart" role="img" aria-label={`Line chart of the number of tokens against the number of merges. It falls from ${t0} tokens with no merges to ${model.tokens[K]} after ${K} merges. At ${kk} merges there are ${tNow}.`}>
    <line class="axis" x1={L} y1={H - B} x2={W - R} y2={H - B} />
    <line class="axis" x1={L} y1={T} x2={L} y2={H - B} />
    <path class="curve" d={line} />
    <line class="cur" x1={px(kk)} y1={T} x2={px(kk)} y2={H - B} />
    <circle class="dot" cx={px(kk)} cy={py(tNow)} r="4.5" />
    <text class="tk" x={L - 4} y={T + 8} text-anchor="end">{t0}</text>
    <text class="tk" x={L - 4} y={H - B} text-anchor="end">0</text>
    <text class="tk" x={L} y={H - 8} text-anchor="middle">0</text>
    <text class="tk" x={W - R} y={H - 8} text-anchor="end">{K}</text>
    <text class="ax" x={(L + W - R) / 2} y={H - 3} text-anchor="middle">merges</text>
    <text class="ax" x="9" y={(T + H - B) / 2} text-anchor="middle" transform={`rotate(-90 9 ${(T + H - B) / 2})`}>tokens</text>
  </svg>

  <details class="bm-merges">
    <summary>Merges so far (newest first)</summary>
    <ol class="mlist" reversed data-testid="bpe-merges">
      {#each model.merges.slice(0, kk).reverse() as mg (mg.rank)}
        <li value={mg.rank + 1} class:cur={mg.rank === kk - 1}><span class="mono">{mg.a}</span> + <span class="mono">{mg.b}</span> → <span class="mono">{mg.a + mg.b}</span> <span class="cnt">({mg.count}×)</span></li>
      {/each}
    </ol>
    {#if kk === 0}<p class="widget-hint">No merges yet.</p>{/if}
  </details>

  <div class="bm-probe">
    <label class="bm-lab" for="bpe-probe">New text, cut with the merges so far</label>
    <input id="bpe-probe" class="bm-in" type="text" maxlength="120" bind:value={probe} data-testid="bpe-probe" />
    <ul class="bm-toks" aria-label="Tokens of the new text" data-testid="bpe-probe-toks">
      {#each probeTokens as s, i (i)}
        <li class="tok" class:odd={i % 2 === 1} class:unk={s === UNK} data-testid="bpe-probe-tok">{s}</li>
      {/each}
    </ul>
    <p class="widget-hint" data-testid="bpe-probe-note">
      {probeTokens.length} token{probeTokens.length === 1 ? '' : 's'}.
      {#if probeUnk}{probeUnk} token{probeUnk === 1 ? ' is' : 's are'} {UNK}: that character was not in the text above. With UTF-8 bytes as the starting symbols this never happens.{/if}
    </p>
  </div>
</div>

<style>
  .bm .active { border-color: var(--accent); background: var(--accent-soft); }
  .bm :global(.btn:focus-visible), .bm-text:focus-visible, .bm-in:focus-visible, .bm-strip:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .bm-presets .btn, .bm-opts .btn { min-height: 40px; }
  .bm-lab { display: block; margin: 0.7rem 0.25rem 0.2rem; font-size: 0.9rem; font-weight: 600; }
  .bm-text, .bm-in { width: 100%; box-sizing: border-box; padding: 0.45rem 0.55rem; font: inherit; font-size: 0.95rem; color: var(--text); background: var(--bg); border: 1px solid var(--border-strong); border-radius: var(--radius-sm); }
  .bm-text { resize: vertical; min-height: 4.5rem; }
  .bm-opt { font-size: 0.85rem; font-weight: 600; margin-right: 0.15rem; }
  .bm-opts { margin-bottom: 0.4rem; }
  .bm-steps { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 0.3rem; margin: 0.4rem 0; }
  .bm-steps .btn { min-height: 44px; padding: 0.3rem 0.2rem; font-size: 0.85rem; }
  .bm-steps .btn[aria-disabled='true'] { opacity: 0.5; cursor: default; }
  .bm-steps .btn[aria-pressed='true'] { border-color: var(--accent); background: var(--accent-soft); }
  .bm-status { margin: 0.4rem 0.25rem; min-height: 2.6em; font-size: 0.92rem; overflow-wrap: anywhere; }
  .mono { font-family: var(--font-mono); }
  .bm-strip { max-height: 13rem; overflow: auto; padding: 0.4rem; background: var(--bg-sunken); border-radius: var(--radius-sm); }
  .bm-toks { display: flex; flex-wrap: wrap; gap: 4px; list-style: none; margin: 0.3rem 0 0; padding: 0; }
  .bm-strip .bm-toks { margin: 0; }
  .tok { font-family: var(--font-mono); font-size: 0.85rem; line-height: 1.2; padding: 0.2rem 0.35rem; border: 1px solid var(--border-strong); border-radius: 4px; background: var(--bg-elev); color: var(--text); white-space: pre; }
  .tok.odd { background: var(--bg); }
  .tok.new, .mono.new { border-color: var(--c-second); text-decoration: underline 2px; text-underline-offset: 3px; font-weight: 700; }
  .mono.new { border: 0; color: var(--c-second); }
  .tok.new { background: color-mix(in srgb, var(--c-second) 16%, var(--bg-elev)); }
  .tok.unk { border-color: var(--c-bad); border-style: dashed; color: var(--c-bad); font-weight: 700; }
  .read { margin: 0.3rem 0 0; padding-left: 1.1rem; font-size: 0.9rem; }
  .read li { margin: 0.2rem 0; }
  .bm-chart { display: block; width: 100%; max-width: 480px; height: auto; margin: 0.5rem auto 0; }
  .axis { stroke: var(--c-neutral); stroke-width: 1; }
  .curve { fill: none; stroke: var(--c-value); stroke-width: 2; }
  .cur { stroke: var(--text); stroke-width: 1; stroke-dasharray: 3 3; }
  .dot { fill: var(--c-value); stroke: var(--bg); stroke-width: 2; }
  .tk { font-size: 10px; fill: var(--text-muted); }
  .ax { font-size: 10.5px; fill: var(--text-muted); }
  .bm-merges { margin: 0.5rem 0.1rem 0; font-size: 0.9rem; }
  .bm-merges summary { cursor: pointer; font-weight: 600; min-height: 32px; }
  .mlist { margin: 0.3rem 0 0; padding-left: 2rem; max-height: 9rem; overflow: auto; font-size: 0.88rem; }
  .mlist li { margin: 0.1rem 0; overflow-wrap: anywhere; }
  .mlist li.cur { font-weight: 700; }
  .cnt { color: var(--text-muted); }
  .bm-probe { margin-top: 0.4rem; }
  :global(html[data-lite='true']) .bm * { transition: none; animation: none; }
</style>
