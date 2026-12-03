<script lang="ts">
  // P6.2 signature widget: generate text from a unigram, bigram or trigram model that is just a table of counts.
  // "Generate" draws a whole sample with a seeded random generator; the step panel shows the next-token distribution
  // (bars = the probabilities read from the counts) and lets you sample one token or pick a bar yourself.
  import { mulberry32 } from '../probability/dice';
  import {
    getTiny, loadAlice, nextDist, ranked, sampleFrom, startHist, finished, generate, show,
    K_VALUES, type AliceData,
  } from './ngramFns';

  let corpus = $state<'tiny' | 'alice'>('tiny');
  let order = $state(2);
  let kIdx = $state(0);
  let seed = $state(1);
  let gen = $state<number[]>([]);
  let rng = mulberry32(1);
  let alice = $state<AliceData | null>(null);
  let loading = $state(false);
  let err = $state('');
  let samples = $state<{ seed: number; text: string }[]>([]);
  let stepBtn: HTMLButtonElement | undefined = $state();

  const model = $derived(corpus === 'alice' && alice ? alice.model : getTiny());
  const k = $derived(K_VALUES[kIdx]);
  const hist = $derived(startHist(model, order, gen));
  const done = $derived(finished(model, gen));
  const dist = $derived(done ? null : nextDist(model, order, hist, k));
  const rank = $derived(dist ? ranked(dist.p) : []);
  const rows = $derived(rank.slice(0, 8));
  const rest = $derived(rank.slice(8));
  const restMass = $derived(dist ? rest.reduce((s, w) => s + dist.p[w], 0) : 0);
  const unseen = $derived(dist ? rank.reduce((s, w) => s + (dist.counts.has(w) ? 0 : dist.p[w]), 0) : 0);
  const maxP = $derived(rows.length && dist ? dist.p[rows[0]] : 1);
  const text = $derived(show(model, gen));
  const ctxText = $derived(dist ? (dist.ctx.length ? show(model, dist.ctx) : 'nothing (no context)') : '');

  const pf = (p: number) => (p > 0 && p < 0.0005 ? '<0.001' : p.toFixed(3));
  const pct = (p: number) => (p * 100).toFixed(1) + '%';
  const num = (n: number) => n.toLocaleString('en-US');
  const w = (i: number) => model.words[i];

  function reset() {
    gen = [];
    rng = mulberry32(seed);
  }
  function setSeed(v: number) {
    seed = Number.isFinite(v) ? Math.min(99999, Math.max(0, Math.floor(Math.abs(v)))) : 1;
    reset();
  }
  function choose(i: number) {
    gen = [...gen, i];
    stepBtn?.focus();
  }
  function sampleNext() {
    if (dist) gen = [...gen, sampleFrom(dist.p, rank, rng())];
  }
  function makeSample() {
    const s = seed;
    gen = generate(model, order, k, s);
    samples = [{ seed: s, text: show(model, gen) }, ...samples].slice(0, 4);
    rng = mulberry32(s);
    seed = s + 1;
  }
  function setOrder(n: number) { order = n; reset(); }
  function setK(i: number) { kIdx = i; reset(); }
  async function pickCorpus(c: 'tiny' | 'alice') {
    err = '';
    if (c === 'alice' && !alice) {
      loading = true;
      try { alice = await loadAlice(); } catch { err = 'The Alice data could not be loaded. Check the connection and try again.'; loading = false; return; }
      loading = false;
    }
    corpus = c;
    samples = [];
    reset();
  }
</script>

<div class="widget ng" data-testid="ng-root" data-corpus={corpus} data-order={order} data-k={k} data-seed={seed} data-gen={JSON.stringify(gen)} data-sample={text} data-done={done} data-used={dist?.orderUsed ?? ''} data-total={dist?.total ?? ''} data-unseen={unseen.toFixed(6)}>
  <div class="widget-row" role="group" aria-label="Text the model learns from">
    <button type="button" class="btn btn-small" class:active={corpus === 'tiny'} aria-pressed={corpus === 'tiny'} data-testid="ng-c-tiny" onclick={() => pickCorpus('tiny')}>8 sentences</button>
    <button type="button" class="btn btn-small" class:active={corpus === 'alice'} aria-pressed={corpus === 'alice'} data-testid="ng-c-alice" disabled={loading} onclick={() => pickCorpus('alice')}>{loading ? 'Loading…' : alice ? 'Alice' : 'Alice (82 KB download)'}</button>
  </div>
  {#if err}<p class="err" role="alert">{err}</p>{/if}
  <div class="widget-row" role="group" aria-label="Order of the model">
    {#each [1, 2, 3] as n (n)}
      <button type="button" class="btn btn-small" class:active={order === n} aria-pressed={order === n} data-testid={`ng-o-${n}`} onclick={() => setOrder(n)}>{['Unigram', 'Bigram', 'Trigram'][n - 1]}</button>
    {/each}
  </div>
  <div class="widget-row" role="group" aria-label="Add-k smoothing">
    <span class="lab">Smoothing k</span>
    {#each K_VALUES as v, i (i)}
      <button type="button" class="btn btn-small" class:active={kIdx === i} aria-pressed={kIdx === i} data-testid={`ng-k-${i}`} onclick={() => setK(i)}>{v === 0 ? '0 (none)' : v}</button>
    {/each}
  </div>

  <div class="widget-row">
    <label class="seed">Seed <input type="number" min="0" max="99999" step="1" value={seed} data-testid="ng-seed" onchange={(e) => setSeed(e.currentTarget.valueAsNumber)} /></label>
    <button type="button" class="btn btn-small btn-primary" data-testid="ng-gen" onclick={makeSample}>Generate</button>
    <button type="button" class="btn btn-small" data-testid="ng-reset" onclick={reset}>Reset</button>
  </div>

  <p class="out" data-testid="ng-text" aria-live="polite"><span class="lab">Text so far:</span> {gen.length ? text : '(empty)'}</p>

  {#if dist}
    <p class="ctx" data-testid="ng-ctx">{#if dist.orderUsed > 1}The last {dist.orderUsed - 1} token{dist.orderUsed === 2 ? ' is' : 's are'} the context: <b>{ctxText}</b>. This context occurs{:else}No context: the model counts every token in the text. The text has{/if} <b data-testid="ng-tot">{num(dist.total)}</b> {dist.orderUsed > 1 ? `time${dist.total === 1 ? '' : 's'} in the text` : 'tokens'}.</p>
    {#if dist.backedOff}<p class="note" data-testid="ng-backoff">This context never occurs in the text, so the model backs off to a shorter one.</p>{/if}
    <div class="bars" data-testid="ng-bars" role="group" aria-label="Next-token probabilities. Press a row to choose that token.">
      {#each rows as i (i)}
        <button type="button" class="row" data-testid="ng-row" data-word={w(i)} data-p={dist.p[i]} aria-label={`${w(i)}: probability ${pf(dist.p[i])}, count ${dist.counts.get(i) ?? 0} of ${dist.total}. Press to choose it.`} onclick={() => choose(i)}>
          <span class="wd">{w(i)}</span>
          <span class="bar"><i style={`width:${Math.max((dist.p[i] / maxP) * 100, 1)}%`}></i></span>
          <span class="pv">{pf(dist.p[i])}</span>
          <span class="cn">{dist.counts.get(i) ?? 0}/{dist.total}</span>
        </button>
      {/each}
      {#if rest.length}
        <div class="row other" data-testid="ng-other"><span class="wd">{num(rest.length)} others</span><span class="bar"></span><span class="pv">{pf(restMass)}</span><span class="cn">total</span></div>
      {/if}
    </div>
    <p class="read" data-testid="ng-read">Probability of a token never seen after this context: <b data-testid="ng-unseen">{pct(unseen)}</b>. Each bar is the count divided by {num(dist.total)}{k > 0 ? `, after adding ${k} to every count` : ''}.</p>
    <div class="widget-row">
      <button type="button" class="btn btn-small btn-primary" data-testid="ng-step" bind:this={stepBtn} onclick={sampleNext}>Sample next token</button>
    </div>
  {:else}
    <p class="read" data-testid="ng-end">{model.stop !== null ? 'The sample is finished (it ended with <eos> or reached 20 tokens).' : 'The sample has 30 tokens.'} Press Generate for another seed or Reset to step again.</p>
  {/if}

  {#if samples.length}
    <ul class="samples" data-testid="ng-samples" aria-label="Recent samples">
      {#each samples as s, j (j)}<li><b>seed {s.seed}:</b> {s.text}</li>{/each}
    </ul>
  {/if}
  <p class="widget-hint">The same seed, model and settings give the same text. Alice samples start after a full stop and have 30 tokens; <b>&lt;unk&gt;</b> is a rare word.</p>
</div>

<style>
  .ng .lab { font-size: 0.85rem; font-weight: 600; color: var(--text-muted); }
  .ng .widget-row .active { border-color: var(--accent); background: var(--accent-soft); }
  .ng .btn:focus-visible, .ng .row:focus-visible, .ng input:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .seed { display: inline-flex; align-items: center; gap: 0.4rem; font-size: 0.85rem; font-weight: 600; }
  .seed input { width: 5.2rem; min-height: 36px; padding: 0 0.4rem; font: inherit; border: 1px solid var(--border); border-radius: 6px; background: var(--bg); color: var(--text); }
  .out, .ctx, .read, .note { margin: 0.45rem 0; font-size: 0.9rem; overflow-wrap: anywhere; }
  .out { padding: 0.45rem 0.6rem; border: 1px solid var(--border); border-radius: 8px; min-height: 2.4rem; }
  .note { color: var(--text-muted); }
  .err { color: var(--c-bad); font-size: 0.9rem; }
  .bars { display: grid; gap: 3px; }
  .row { display: grid; grid-template-columns: 4.4rem minmax(2rem, 1fr) 2.9rem 3rem; align-items: center; gap: 0.35rem; width: 100%; min-height: 36px; padding: 0 0.3rem; font: inherit; font-size: 0.85rem; text-align: left; color: var(--text); background: transparent; border: 1px solid var(--border); border-radius: 6px; cursor: pointer; }
  .row.other { cursor: default; border-style: dashed; color: var(--text-muted); }
  .row:not(.other):hover { background: var(--accent-soft); }
  .wd { font-family: var(--font-mono); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .bar { display: block; height: 14px; background: var(--c-grid); border-radius: 3px; overflow: hidden; }
  .bar i { display: block; height: 100%; background: var(--c-value); }
  .pv, .cn { font-variant-numeric: tabular-nums; font-family: var(--font-mono); font-size: 0.78rem; text-align: right; white-space: nowrap; }
  .cn { color: var(--text-muted); }
  .samples { margin: 0.5rem 0 0; padding-left: 1.1rem; font-size: 0.85rem; }
  .samples li { margin: 0.25rem 0; overflow-wrap: anywhere; }
  :global(html[data-lite='true']) .ng * { transition: none; animation: none; }
</style>
