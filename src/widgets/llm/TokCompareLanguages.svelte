<script lang="ts">
  // P10.A3 signature visual: the same sentence in 16 languages, cut by 5 real tokenizers (precomputed locally,
  // see tests/data/P10.A3-tokenize.py). Pick a language and a tokenizer; the bars compare the token count of every
  // language under that tokenizer, with the UTF-8 byte count as a tick and the English count as a dashed line.
  import {
    TOKENIZERS, TOKENIZER_NOTE, LANGUAGES, EN, MAX_SCALE, count, ratio, show, fmtInt,
  } from './tokQuirkFns';

  let li = $state(LANGUAGES.findIndex((l) => l.code === 'hi'));
  let tid = $state('cl100k');

  const lang = $derived(LANGUAGES[li]);
  const toks = $derived(lang.tok[tid].t);
  const n = $derived(toks.length);
  const nEn = $derived(count(LANGUAGES[EN], tid));
  const r = $derived(ratio(lang, tid));
  const partialCount = $derived(toks.filter((t) => typeof t !== 'string').length);
  const info = $derived(TOKENIZERS.find((k) => k.id === tid)!);
  const pct = (x: number) => ((x / MAX_SCALE) * 100).toFixed(2) + '%';
  const rFmt = (x: number) => (x >= 10 ? x.toFixed(0) : x.toFixed(1));
</script>

<div class="widget tcl" data-testid="tcl-root">
  <p class="widget-title">One sentence, 16 languages, 5 tokenizers</p>

  <div class="grp" role="group" aria-label="Choose a language">
    {#each LANGUAGES as l, i (l.code)}
      <button type="button" class="btn btn-small" class:active={li === i} aria-pressed={li === i}
        data-testid={`tcl-lang-${l.code}`} onclick={() => (li = i)}>{l.name}</button>
    {/each}
  </div>
  <div class="grp" role="group" aria-label="Choose a tokenizer">
    {#each TOKENIZERS as k (k.id)}
      <button type="button" class="btn btn-small" class:active={tid === k.id} aria-pressed={tid === k.id}
        data-testid={`tcl-tok-${k.id}`} onclick={() => (tid = k.id)}>{k.label}</button>
    {/each}
  </div>
  <p class="note" data-testid="tcl-note">{TOKENIZER_NOTE[tid]} Vocabulary: {fmtInt(info.vocab)} entries.</p>

  <p class="sent" lang={lang.code} dir={lang.code === 'ar' ? 'rtl' : 'ltr'} data-testid="tcl-sentence">{lang.text}</p>

  <div class="strip" dir={lang.code === 'ar' ? 'rtl' : 'ltr'} aria-label={`${n} tokens`} data-testid="tcl-strip">
    {#each toks as t, i (i)}
      {@const s = show(t, tid === 'mistral' && i === 0)}
      <span class="tk" class:alt={i % 2 === 1} class:partial={s.partial} data-testid="tcl-token">{s.text}</span>
    {/each}
  </div>

  <dl class="stats" aria-live="polite" data-testid="tcl-stats">
    <div><dt>Tokens</dt><dd data-testid="tcl-n">{n}</dd></div>
    <div><dt>UTF-8 bytes</dt><dd data-testid="tcl-bytes">{lang.bytes}</dd></div>
    <div><dt>Characters</dt><dd data-testid="tcl-chars">{lang.chars}</dd></div>
    <div><dt>Compared with English</dt><dd data-testid="tcl-ratio">{lang.code === 'en' ? 'baseline' : `×${rFmt(r)}`}</dd></div>
  </dl>
  {#if partialCount > 0}
    <p class="warnline" data-testid="tcl-partial">{partialCount} of the {n} tokens are only part of a character (dashed boxes, shown as raw bytes in hex).</p>
  {/if}

  <p class="legend">Tokens for every language with {info.label}. Tap a row to show it above. Dashed line: the English count ({nEn}). Dark tick: the number of UTF-8 bytes.</p>
  <div class="bars" role="group" aria-label={`Token count per language, ${info.label}`}>
    {#each LANGUAGES as l, i (l.code)}
      {@const c = count(l, tid)}
      <button type="button" class="row" class:sel={li === i} aria-pressed={li === i}
        data-testid={`tcl-row-${l.code}`} data-count={c} onclick={() => (li = i)}>
        <span class="lab">{l.name}</span>
        <span class="track">
          <span class="bar" style:width={pct(c)}></span>
          <span class="en" style:left={pct(nEn)}></span>
          <span class="tick" style:left={pct(l.bytes)}></span>
        </span>
        <span class="num">{c}{#if l.code !== 'en'}<small> ×{rFmt(c / nEn)}</small>{/if}</span>
      </button>
    {/each}
  </div>
  <p class="widget-hint">One short sentence per language, so the ratios are only illustrative. The English sentence is “{LANGUAGES[EN].text}” and the other fifteen were written for this lesson as plain translations. They were not checked by native speakers, so the wording may be unnatural, which can change token counts a little.</p>
</div>

<style>
  .grp { display: flex; flex-wrap: wrap; gap: 0.35rem; margin: 0.3rem 0 0.5rem; }
  .grp .btn.active { background: var(--c-value); border-color: var(--c-value); color: var(--bg); }
  :global(html[data-theme='dark']) .grp .btn.active { color: #101216; }
  .note { font-size: 0.82rem; color: var(--text-muted); margin: 0.2rem 0.25rem 0.5rem; }
  .sent { margin: 0.3rem 0.25rem; font-size: 1rem; font-weight: 600; line-height: 1.5; overflow-wrap: anywhere; }
  .strip { display: flex; flex-wrap: wrap; gap: 2px; margin: 0.4rem 0.2rem; line-height: 1.35; }
  .tk {
    display: inline-block; padding: 1px 4px; border-radius: 4px; font-size: 0.95rem; white-space: pre;
    border: 1px solid var(--c-value); background: color-mix(in srgb, var(--c-value) 16%, var(--bg-elev));
  }
  .tk.alt { border-color: var(--c-neutral); background: color-mix(in srgb, var(--c-neutral) 18%, var(--bg-elev)); }
  .tk.partial { border-style: dashed; font: 0.72rem ui-monospace, monospace; color: var(--text-muted); }
  .stats { display: grid; grid-template-columns: repeat(2, 1fr); gap: 0.35rem 0.8rem; margin: 0.6rem 0.2rem; padding: 0.55rem 0.7rem; background: var(--bg-sunken); border-radius: var(--radius-sm); }
  .stats div { display: flex; justify-content: space-between; gap: 0.4rem; }
  dt { color: var(--text-muted); font-size: 0.82rem; }
  dd { margin: 0; font-weight: 700; font-variant-numeric: tabular-nums; }
  .warnline { font-size: 0.82rem; color: var(--text-muted); margin: 0.2rem 0.25rem; }
  .legend { font-size: 0.82rem; color: var(--text-muted); margin: 0.7rem 0.25rem 0.3rem; }
  .bars { display: grid; gap: 2px; }
  .row {
    display: grid; grid-template-columns: 5.4rem 1fr 4.6rem; align-items: center; gap: 0.4rem; min-height: 28px;
    padding: 1px 4px; font: inherit; font-size: 0.82rem; color: var(--text); text-align: left; cursor: pointer;
    background: transparent; border: 1px solid transparent; border-radius: 4px; touch-action: manipulation;
  }
  .row.sel { border-color: var(--c-value); background: color-mix(in srgb, var(--c-value) 8%, var(--bg-elev)); font-weight: 700; }
  .lab { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .track { position: relative; display: block; height: 14px; }
  .bar { position: absolute; left: 0; top: 2px; height: 10px; background: var(--c-value); border-radius: 2px; }
  .row.sel .bar { top: 0; height: 14px; }
  .en { position: absolute; top: 0; bottom: 0; border-left: 2px dashed var(--text-muted); }
  .tick { position: absolute; top: 0; bottom: 0; width: 2px; margin-left: -1px; background: var(--text); }
  .num { font-variant-numeric: tabular-nums; text-align: right; white-space: nowrap; }
  .num small { color: var(--text-muted); font-weight: 400; }
  :global(html[data-lite='true']) .tcl * { transition: none; animation: none; }
</style>
