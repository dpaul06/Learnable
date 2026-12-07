<script lang="ts">
  // P7.11 signature widget: write text with the small character-level GPT trained in the lesson's notebook.
  // The forward pass runs in the browser (gptFns.ts). Random numbers come from a seeded generator, so a seed,
  // a start text and the same presses give the same text (in the same browser).
  import { mulberry32 } from '../probability/dice';
  import Slider from '../kit/Slider.svelte';
  import { loadGpt, nextLogits, nextProbs, encodeText, drawFrom, type Gpt } from './gptFns';

  const PRESETS = [
    { label: 'ROMEO.', text: 'ROMEO.' },
    { label: 'To be, or not to be', text: 'To be, or not to be' },
    { label: 'My lord,', text: 'My lord, ' },
  ];
  const TOPK = [0, 10, 3];
  const MAX_START = 40;
  const MAX_TEXT = 400;

  let model = $state<Gpt | null>(null);
  let err = $state('');
  let T = $state(0.8);
  let topK = $state(0);
  let seed = $state(1);
  let startText = $state('ROMEO.');
  let text = $state('ROMEO.');
  let dropped = $state(0);
  let last = $state<{ ch: string; p: number } | null>(null);
  let busy = $state(false);
  let rng = mulberry32(1);
  let stepBtn: HTMLButtonElement | undefined = $state();

  $effect(() => {
    loadGpt()
      .then((m) => {
        model = m;
        applyStart(startText);
      })
      .catch(() => (err = 'The model could not be loaded. Reload the page and try again.'));
  });

  const show = (c: string) => (c === ' ' ? '␣' : c === '\n' ? '↵' : c);
  const sayChar = (c: string) => (c === ' ' ? 'space' : c === '\n' ? 'new line' : c);
  const pf = (p: number) => (p > 0 && p < 0.0005 ? '<0.001' : p.toFixed(3));
  const tLabel = (v: number) => (v === 0 ? '0 (greedy)' : v.toFixed(1));

  const ids = $derived(model ? encodeText(model, text).ids : []);
  const ctxN = $derived(model ? Math.min(ids.length, model.T) : 0);
  const view = $derived.by(() => {
    if (!model || ids.length === 0) return null;
    const logits = nextLogits(model, ids);
    const p = nextProbs(logits, T, topK);
    const order = [...Array(p.length).keys()].sort((a, b) => p[b] - p[a] || a - b);
    const rows = order.slice(0, 8);
    const shown = rows.reduce((s, i) => s + p[i], 0);
    return { p, rows, rest: Math.max(0, 1 - shown), restN: p.filter((v, i) => v > 0 && !rows.includes(i)).length };
  });
  const outside = $derived(model && text.length > model.T ? text.length - model.T : 0);

  function applyStart(s: string) {
    if (!model) return;
    const { ids: kept, dropped: d } = encodeText(model, s.slice(0, MAX_START));
    dropped = d;
    const clean = kept.map((i) => model!.vocab[i]).join('');
    text = clean || '\n';                 // an empty start is a new line
    if (d > 0) startText = clean;
    rng = mulberry32(seed);
    last = null;
  }
  function setSeed(v: number) {
    seed = Number.isFinite(v) ? Math.min(99999, Math.max(0, Math.floor(Math.abs(v)))) : 1;
    applyStart(startText);
  }
  function append(i: number, p: number) {
    if (!model || text.length >= MAX_TEXT) return;
    const ch = model.vocab[i];
    text += ch;
    last = { ch, p };
  }
  function stepOnce(): boolean {
    if (!view || !model || text.length >= MAX_TEXT) return false;
    const i = drawFrom(view.p, rng());
    append(i, view.p[i]);
    return true;
  }
  function step() {
    stepOnce();
    stepBtn?.focus();
  }
  async function write20() {
    if (busy) return;
    busy = true;
    for (let k = 0; k < 20; k++) {
      if (!stepOnce()) break;
      await new Promise((r) => setTimeout(r, 0));
    }
    busy = false;
    stepBtn?.focus();
  }
  function reset() {
    applyStart(startText);
    stepBtn?.focus();
  }
  function usePreset(s: string) {
    startText = s;
    applyStart(s);
  }
  function setTopK(k: number) {
    topK = k;
  }
  const tail = $derived(text.slice(-12));
</script>

<div class="widget gw" data-testid="gw-root" data-t={T} data-k={topK} data-seed={seed} data-ready={model ? 1 : 0} data-text={text}>
  {#if err}<p class="err" role="alert">{err}</p>{/if}
  {#if !model && !err}<p class="note" data-testid="gw-loading">Loading the model (about 98 KB)…</p>{/if}

  <div class="widget-row" role="group" aria-label="Start texts">
    {#each PRESETS as s (s.label)}
      <button type="button" class="btn btn-small" aria-pressed={startText === s.text} class:active={startText === s.text} data-testid="gw-preset" onclick={() => usePreset(s.text)}>{s.label}</button>
    {/each}
  </div>
  <div class="widget-row">
    <label class="start">Start text <input type="text" maxlength={MAX_START} autocomplete="off" autocapitalize="off" spellcheck="false" bind:value={startText} data-testid="gw-start" oninput={() => applyStart(startText)} /></label>
    <label class="seed">Seed <input type="number" min="0" max="99999" step="1" value={seed} data-testid="gw-seed" onchange={(e) => setSeed(e.currentTarget.valueAsNumber)} /></label>
  </div>
  {#if dropped > 0}<p class="note" data-testid="gw-dropped">{dropped} character{dropped === 1 ? '' : 's'} of the start text {dropped === 1 ? 'is' : 'are'} not in the model’s alphabet ({model?.vocab.length} plain characters) and {dropped === 1 ? 'was' : 'were'} left out.</p>{/if}

  <Slider label="Temperature T" bind:value={T} min={0} max={2} step={0.1} format={tLabel} oninput={() => { T = Math.round(T * 10) / 10; }} />
  <div class="widget-row" role="group" aria-label="Top-k: how many of the best characters may be drawn">
    <span class="lab">Top-k</span>
    {#each TOPK as k (k)}
      <button type="button" class="btn btn-small" class:active={topK === k} aria-pressed={topK === k} data-testid={`gw-k-${k}`} onclick={() => setTopK(k)}>{k === 0 ? 'All' : k}</button>
    {/each}
  </div>

  <p class="ctx" data-testid="gw-ctx">The model reads the last {ctxN} of {ids.length} characters{outside > 0 ? ` (the first ${outside} are cropped away)` : ''}.</p>
  <pre class="txt" data-testid="gw-text" aria-label="Text so far" aria-live="off">{#if outside > 0}<span class="old">{text.slice(0, outside)}</span>{/if}{text.slice(outside)}<span class="caret" aria-hidden="true">▌</span></pre>

  <div class="widget-row">
    <button type="button" class="btn btn-primary" bind:this={stepBtn} data-testid="gw-step" disabled={busy} onclick={step}>Step: draw one character</button>
    <button type="button" class="btn btn-small" data-testid="gw-write" disabled={busy} onclick={write20}>Write 20</button>
    <button type="button" class="btn btn-small" data-testid="gw-reset" disabled={busy} onclick={reset}>Back to the start</button>
  </div>
  {#if last}<p class="read" data-testid="gw-last">Last character drawn: <b class="mono">{show(last.ch)}</b> (probability {pf(last.p)}).</p>{/if}

  <h4 class="sub">The next character after “…<span class="mono">{tail.replace(/\n/g, '↵')}</span>”</h4>
  {#if view && model}
    <div class="bars" data-testid="gw-bars" role="group" aria-label="Probability of each next character. Press a row to add that character to the text.">
      {#each view.rows as i, k (k)}
        <button type="button" class="row" class:zero={view.p[i] === 0} data-testid="gw-row" data-ch={model.vocab[i]} data-p={view.p[i]} aria-label={`${sayChar(model.vocab[i])}: probability ${pf(view.p[i])}. Press to add it.`} onclick={() => append(i, view!.p[i])}>
          <span class="wd">{show(model.vocab[i])}</span><span class="bar"><i style={`width:${view.p[i] === 0 ? 0 : Math.max(view.p[i] * 100, 0.5)}%`}></i></span><span class="pv">{pf(view.p[i])}</span>
        </button>
      {/each}
      {#if view.restN > 0}
        <div class="row rest" data-testid="gw-rest" aria-label={`${view.restN} more characters, together probability ${pf(view.rest)}`}><span class="wd">+{view.restN}</span><span class="bar"></span><span class="pv">{pf(view.rest)}</span></div>
      {/if}
    </div>
  {/if}
  <p class="widget-hint">This is the model of the notebook: 2 blocks, width 48, 4 heads, 63,552 numbers, trained by gradient descent on the plays and poems of Shakespeare. Its weights are shipped as 8-bit integers (98 KB) and the forward pass runs in your browser. Bars show the probabilities after dividing the scores by T and keeping the top-k; at T = 0 all of it is on one character. ␣ is a space and ↵ a new line. Press a bar to choose that character yourself.</p>
</div>

<style>
  .gw .widget-row .active { border-color: var(--accent); background: var(--accent-soft); }
  .gw .btn:focus-visible, .gw .row:focus-visible, .gw input:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .lab { font-size: 0.85rem; font-weight: 600; }
  .start, .seed { display: inline-flex; align-items: center; gap: 0.4rem; font-size: 0.85rem; font-weight: 600; }
  .start input { width: 10.5rem; font-family: var(--font-mono); }
  .seed input { width: 5rem; }
  .start input, .seed input { min-height: 36px; padding: 0 0.4rem; font-size: 0.9rem; border: 1px solid var(--border); border-radius: 6px; background: var(--bg); color: var(--text); }
  .ctx { margin: 0.5rem 0 0.2rem; font-size: 0.82rem; color: var(--text-muted); }
  .txt { margin: 0 0 0.6rem; padding: 0.5rem 0.6rem; min-height: 4.5rem; max-height: 13rem; overflow: auto; white-space: pre-wrap; overflow-wrap: anywhere; font-family: var(--font-mono); font-size: 0.9rem; line-height: 1.45; border: 1px solid var(--border); border-radius: 8px; background: var(--bg); color: var(--c-value); }
  .old { color: var(--c-neutral); }
  .caret { color: var(--text-muted); }
  .sub { margin: 0.9rem 0 0.3rem; font-size: 0.95rem; overflow-wrap: anywhere; }
  .mono { font-family: var(--font-mono); }
  .read, .note { margin: 0.45rem 0; font-size: 0.88rem; overflow-wrap: anywhere; }
  .note { color: var(--text-muted); }
  .err { color: var(--c-bad); font-size: 0.9rem; }
  .bars { display: grid; gap: 3px; }
  .row { display: grid; grid-template-columns: 2.2rem minmax(2rem, 1fr) 3rem; align-items: center; gap: 0.4rem; width: 100%; min-height: 34px; padding: 0 0.4rem; font: inherit; font-size: 0.85rem; text-align: left; color: var(--text); background: transparent; border: 1px solid var(--border); border-radius: 6px; }
  button.row { cursor: pointer; }
  button.row:hover { background: var(--accent-soft); }
  .row.rest { border-style: dashed; color: var(--text-muted); }
  .row.zero { color: var(--text-muted); }
  .wd { font-family: var(--font-mono); white-space: nowrap; font-weight: 700; }
  .bar { display: block; height: 14px; background: var(--c-grid); border-radius: 3px; overflow: hidden; }
  .bar i { display: block; height: 100%; background: var(--c-value); }
  .pv { font-variant-numeric: tabular-nums; font-family: var(--font-mono); font-size: 0.78rem; text-align: right; white-space: nowrap; }
  :global(html[data-lite='true']) .gw * { transition: none; animation: none; }
</style>
