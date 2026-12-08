<script lang="ts">
  // P10.A1 signature widget: the real next-token probabilities of GPT-2 small, precomputed offline.
  // The reader picks a prompt and then adds tokens one at a time. Only the 4 best tokens at each of the first 4
  // steps, and the greedy path (16 tokens), were precomputed; a token outside that tree is shown but cannot be added.
  import { tick } from 'svelte';
  import { loadTokenProbData, nodeAt, restMass, showTok, sayTok, fmtP, fmtPct, VOCAB_SIZE, type TpData } from './tokenProbFns';

  let data = $state<TpData | null>(null);
  let err = $state('');
  let pIdx = $state(0);
  let path = $state<number[]>([]);
  let undoBtn: HTMLButtonElement | undefined = $state();
  let bestBtn: HTMLButtonElement | undefined = $state();

  $effect(() => {
    loadTokenProbData()
      .then((d) => (data = d))
      .catch(() => (err = 'The probabilities could not be loaded. Reload the page and try again.'));
  });

  const prompt = $derived(data ? data.prompts[pIdx] : null);
  const node = $derived(prompt ? nodeAt(prompt, path) : null);
  const tokStr = (id: number) => data?.vocab[String(id)] ?? '';
  const hasChild = (id: number) => (prompt ? nodeAt(prompt, [...path, id]) !== null : false);
  const added = $derived(path.map((id) => tokStr(id)).join(''));
  const parent = $derived(prompt && path.length > 0 ? nodeAt(prompt, path.slice(0, -1)) : null);
  const lastP = $derived.by(() => {
    if (!parent || path.length === 0) return null;
    const k = parent.i.indexOf(path[path.length - 1]);
    return k >= 0 ? { p: parent.p[k], rank: k + 1 } : null;
  });
  const maxP = $derived(node ? Math.max(...node.p) : 1);
  const rest = $derived(node ? restMass(node) : 0);
  const effective = $derived(node ? Math.round(Math.exp(node.h)) : 0);
  const canBest = $derived(node ? hasChild(node.i[0]) : false);
  const atEnd = $derived(node !== null && !canBest);

  function choosePrompt(k: number) {
    pIdx = k;
    path = [];
  }
  function pick(id: number) {
    if (!hasChild(id)) return;
    path = [...path, id];
    tick().then(() => (bestBtn && !bestBtn.disabled ? bestBtn : undoBtn)?.focus());
  }
  function best() {
    if (node && canBest) pick(node.i[0]);
  }
  function undo() {
    path = path.slice(0, -1);
    tick().then(() => (path.length > 0 ? undoBtn : bestBtn)?.focus());
  }
  function reset() {
    path = [];
    tick().then(() => bestBtn?.focus());
  }
  const promptTail = $derived(prompt ? prompt.text.replace(/\n/g, '↵') : '');
</script>

<div class="widget tp" data-testid="tp-root" data-ready={data ? 1 : 0} data-prompt={prompt?.id ?? ''} data-path={path.join(',')} data-added={added}>
  {#if err}<p class="err" role="alert">{err}</p>{/if}
  {#if !data && !err}<p class="note" data-testid="tp-loading">Loading the probabilities (about 100 KB after compression)…</p>{/if}

  {#if data && prompt && node}
    <div class="widget-row" role="group" aria-label="Choose a prompt">
      {#each data.prompts as pr, k (pr.id)}
        <button type="button" class="btn btn-small" class:active={pIdx === k} aria-pressed={pIdx === k} data-testid="tp-prompt" data-id={pr.id} onclick={() => choosePrompt(k)}>{pr.text.length > 16 ? pr.text.slice(0, 15).replace(/\n/g, '↵') + '…' : pr.text.replace(/\n/g, '↵')}</button>
      {/each}
    </div>

    <p class="ctx">Text so far (the prompt, then the tokens you add in <span class="blue">blue</span>). The model reads all of it to give the next probabilities.</p>
    <pre class="txt" data-testid="tp-text" aria-label="Text so far">{prompt.text}<span class="blue" data-testid="tp-added">{added}</span><span class="caret" aria-hidden="true">▌</span></pre>

    <div class="widget-row">
      <button type="button" class="btn btn-primary" bind:this={bestBtn} data-testid="tp-best" disabled={!canBest} onclick={best}>Add the most likely token</button>
      <button type="button" class="btn btn-small" bind:this={undoBtn} data-testid="tp-undo" disabled={path.length === 0} onclick={undo}>Undo</button>
      <button type="button" class="btn btn-small" data-testid="tp-reset" disabled={path.length === 0} onclick={reset}>Back to the prompt</button>
    </div>

    <h4 class="sub">Next token after “…<span class="mono">{(prompt.text + added).slice(-14).replace(/\n/g, '↵')}</span>”</h4>
    <div class="bars" data-testid="tp-bars" role="group" aria-label="The 8 most likely next tokens. Press a row to add that token to the text.">
      {#each node.i as id, k (k)}
        {@const ok = hasChild(id)}
        <button type="button" class="row" class:off={!ok} disabled={!ok} data-testid="tp-row" data-tok={tokStr(id)} data-p={node.p[k]} aria-label={`${sayTok(tokStr(id))}: probability ${fmtP(node.p[k])}${ok ? '. Press to add it.' : '. Not in the precomputed branches.'}`} onclick={() => pick(id)}>
          <span class="wd">{showTok(tokStr(id))}</span><span class="bar"><i style={`width:${Math.max((node.p[k] / maxP) * 100, 1)}%`}></i></span><span class="pv">{fmtP(node.p[k])}</span>
        </button>
      {/each}
      <div class="row rest" data-testid="tp-rest" data-p={rest} aria-label={`All ${(VOCAB_SIZE - node.i.length).toLocaleString('en-US')} other tokens together: probability ${fmtP(rest)}`}>
        <span class="wd">…</span><span class="restlab">all other tokens</span><span class="pv">{fmtP(rest)}</span>
      </div>
    </div>
    <p class="read" data-testid="tp-read" aria-live="polite">The other {(VOCAB_SIZE - node.i.length).toLocaleString('en-US')} tokens share {fmtPct(rest)}. Spread over the whole vocabulary, this is as uncertain as a fair choice among about <b data-testid="tp-eff">{effective.toLocaleString('en-US')}</b> tokens (entropy {node.h.toFixed(2)} nats).</p>
    {#if lastP}
      <p class="read" data-testid="tp-last">Last token added: <b class="mono">{showTok(tokStr(path[path.length - 1]))}</b>, probability {fmtP(lastP.p)} (number {lastP.rank} in the list), so its surprise is {(-Math.log(lastP.p)).toFixed(2)} nats.</p>
    {/if}
    {#if atEnd}
      <p class="note" role="status" data-testid="tp-end">This branch ends here: only the first 4 steps of a branch, and the most-likely path, were precomputed. Press Undo, or pick another prompt.</p>
    {/if}
    <p class="widget-hint">Bars are scaled to the longest of the 8 bars of each step. Grey rows have no precomputed next step. ␣ is a space, ↵ a new line.</p>
  {/if}
</div>

<style>
  .tp .widget-row .active { border-color: var(--accent); background: var(--accent-soft); }
  .tp .btn:focus-visible, .tp .row:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .ctx { margin: 0.5rem 0 0.2rem; font-size: 0.82rem; color: var(--text-muted); }
  .txt { margin: 0 0 0.6rem; padding: 0.5rem 0.6rem; min-height: 4.5rem; max-height: 13rem; overflow: auto; white-space: pre-wrap; overflow-wrap: anywhere; font-family: var(--font-mono); font-size: 0.9rem; line-height: 1.45; border: 1px solid var(--border); border-radius: 8px; background: var(--bg); color: var(--text); }
  .blue { color: var(--c-value); font-weight: 700; }
  .caret { color: var(--text-muted); }
  .sub { margin: 0.9rem 0 0.3rem; font-size: 0.95rem; overflow-wrap: anywhere; }
  .mono { font-family: var(--font-mono); }
  .read, .note { margin: 0.45rem 0; font-size: 0.88rem; overflow-wrap: anywhere; }
  .note { color: var(--text-muted); }
  .err { color: var(--c-bad); font-size: 0.9rem; }
  .bars { display: grid; gap: 3px; }
  .row { display: grid; grid-template-columns: 5.2rem minmax(2rem, 1fr) 3.2rem; align-items: center; gap: 0.4rem; width: 100%; min-height: 36px; padding: 0 0.4rem; font: inherit; font-size: 0.85rem; text-align: left; color: var(--text); background: transparent; border: 1px solid var(--border); border-radius: 6px; }
  button.row { cursor: pointer; }
  button.row:hover:not(:disabled) { background: var(--accent-soft); }
  .row.rest { border-style: dashed; color: var(--text-muted); }
  .row.off { color: var(--text-muted); cursor: not-allowed; }
  .wd { font-family: var(--font-mono); white-space: pre; font-weight: 700; overflow: hidden; text-overflow: ellipsis; }
  .bar { display: block; height: 14px; background: var(--c-grid); border-radius: 3px; overflow: hidden; }
  .bar i { display: block; height: 100%; background: var(--c-value); }
  .row.off .bar i { opacity: 0.5; }
  .restlab { font-size: 0.78rem; }
  .pv { font-variant-numeric: tabular-nums; font-family: var(--font-mono); font-size: 0.78rem; text-align: right; white-space: nowrap; }
  :global(html[data-lite='true']) .tp * { transition: none; animation: none; }
</style>
