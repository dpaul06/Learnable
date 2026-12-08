<script lang="ts">
  // P10.A4 signature widget: the residual stream of the small trained character-level GPT of P7.11 as a highway.
  // Each write (embedding, attention 1, MLP 1, attention 2, MLP 2) joins the stream at the last position; the logit lens
  // reads the stream after every write with the final LayerNorm and the unembedding. The model is the real trained one.
  import { onMount, onDestroy } from 'svelte';
  import { fmt } from '../kit/math';
  import {
    loadGpt, encodeText, runWrites, streamAt, writeAt, lensLogits, softmax, topK, norm, showChar, spokenChar,
    WRITE_NAMES, WRITE_SHORT, PRESETS, type Gpt, type Writes,
  } from './residualFns';

  const STATIONS = [40, 92, 144, 196, 248];
  let model = $state<Gpt | null>(null);
  let err = $state('');
  let text = $state(PRESETS[0].text);
  let dropped = $state(0);
  let step = $state(0);
  let playing = $state(false);
  let calm = $state(false);
  let timer: ReturnType<typeof setInterval> | undefined;
  let stepBtns: HTMLButtonElement[] = $state([]);

  $effect(() => {
    loadGpt().then((m) => (model = m)).catch(() => (err = 'The model could not be loaded. Reload the page and try again.'));
  });

  const ids = $derived.by(() => {
    if (!model) return [] as number[];
    const e = encodeText(model, text);
    return e.ids;
  });
  $effect(() => { if (model) dropped = encodeText(model, text).dropped; });
  const run = $derived<Writes | null>(model && ids.length ? runWrites(model, ids) : null);
  const n = WRITE_NAMES.length;

  type Look = { stream: Float64Array; write: Float64Array; p: Float64Array; top: number[] };
  const looks = $derived.by<Look[]>(() => {
    if (!model || !run) return [];
    return WRITE_NAMES.map((_, k) => {
      const stream = streamAt(run, k);
      const p = softmax(lensLogits(model!, stream));
      return { stream, write: writeAt(run, k), p, top: topK(p, 5) };
    });
  });
  const cur = $derived(looks[Math.min(step, n - 1)]);
  const ch = (i: number) => model!.vocab[i];
  const lastChar = $derived(model && ids.length ? ch(ids[ids.length - 1]) : '');

  const bound = $derived.by(() => {
    if (!cur) return 1;
    let m = 0;
    for (const v of cur.stream) m = Math.max(m, Math.abs(v));
    for (const v of cur.write) m = Math.max(m, Math.abs(v));
    return Math.max(m, 0.5);
  });

  const NOTES = [
    'The stream starts as the embedding of the last character plus its position. This is the only thing in the stream so far.',
    'Attention 1 reads the stream at every position, mixes in information from earlier characters, and adds the result to this position’s stream.',
    'MLP 1 reads the stream at this position only and adds its own vector.',
    'Attention 2 reads the stream again, now with what block 1 wrote, and adds its vector.',
    'MLP 2 adds the last write. What the stream holds now goes through the final norm and the unembedding: this is the model’s real output.',
  ];

  onMount(() => {
    const check = () => { calm = matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.lite === 'true'; };
    check();
    const mo = new MutationObserver(check);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-lite'] });
    return () => mo.disconnect();
  });
  onDestroy(() => clearInterval(timer));

  function stop() { playing = false; clearInterval(timer); }
  function go(k: number) { stop(); step = Math.max(0, Math.min(n - 1, k)); }
  function play() {
    if (playing) { stop(); return; }
    if (calm) { step = n - 1; return; }
    if (step >= n - 1) step = 0;
    playing = true;
    timer = setInterval(() => {
      if (step >= n - 1) { stop(); return; }
      step += 1;
      if (step >= n - 1) stop();
    }, 1400);
  }
  function setText(t: string) { stop(); text = t.slice(0, 40); step = 0; }
  function onStepKey(e: KeyboardEvent) {
    const at = stepBtns.indexOf(e.target as HTMLButtonElement);
    const from = at >= 0 ? at : step;
    let to = from;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') to = Math.min(n - 1, from + 1);
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') to = Math.max(0, from - 1);
    else if (e.key === 'Home') to = 0;
    else if (e.key === 'End') to = n - 1;
    else return;
    e.preventDefault();
    go(to);
    stepBtns[to]?.focus();
  }
  const bars = (v: Float64Array, b: number) => Array.from(v, (x) => Math.min(20, (Math.abs(x) / b) * 20));
</script>

{#snippet strip(v: Float64Array, cls: string, tid: string)}
  <svg class={`rh-strip ${cls}`} viewBox="0 0 288 44" role="img" aria-label={`${v.length} numbers, ${tid}`} data-testid={tid}>
    <line x1="0" x2="288" y1="22" y2="22" class="rh-zero" />
    {#each bars(v, bound) as h, j (j)}
      <rect x={j * 6 + 1} y={v[j] >= 0 ? 22 - h : 22} width="4" height={Math.max(h, 0.5)} class:neg={v[j] < 0} />
    {/each}
  </svg>
{/snippet}

<div class="rh" data-testid="rh-root" data-step={step}>
  {#if err}
    <p class="rh-err">{err}</p>
  {:else if !model}
    <p class="rh-load" data-testid="rh-loading">Loading the small model (98 KB)…</p>
  {:else}
    <p class="rh-title">Text so far <span class="rh-sub">(the model must guess the next character)</span></p>
    <div class="rh-row" role="group" aria-label="Choose a text">
      {#each PRESETS as p (p.label)}
        <button type="button" class="rh-pill" aria-pressed={text === p.text} data-testid={`rh-preset-${PRESETS.indexOf(p)}`} onclick={() => setText(p.text)}>{p.label}</button>
      {/each}
    </div>
    <label class="rh-label">Or type your own (up to 40 characters)
      <input class="rh-input" type="text" maxlength="40" value={text.replace(/\n/g, ' ')} data-testid="rh-input" oninput={(e) => setText((e.currentTarget as HTMLInputElement).value)} />
    </label>
    {#if dropped > 0}<p class="rh-note">{dropped} character{dropped === 1 ? '' : 's'} outside the model’s 80-character alphabet were dropped.</p>{/if}

    {#if !run}
      <p class="rh-note" data-testid="rh-empty">Type at least one character from the alphabet (letters, digits, common punctuation).</p>
    {:else}
      <p class="rh-title">Step <span class="rh-sub">({step + 1} of {n}: {WRITE_NAMES[step]})</span></p>
      <div class="rh-steps" role="group" aria-label="Writes to the stream" onkeydown={onStepKey}>
        {#each WRITE_SHORT as s, k (k)}
          <button type="button" class="rh-step" class:done={k < step} aria-pressed={k === step} aria-label={`Step ${k + 1}, ${WRITE_NAMES[k]}`} data-testid={`rh-step-${k}`} bind:this={stepBtns[k]} onclick={() => go(k)}>{k + 1} {s}</button>
        {/each}
      </div>
      <div class="rh-row rh-nav">
        <button type="button" class="btn btn-small" data-testid="rh-back" aria-disabled={step === 0} onclick={() => { if (step > 0) go(step - 1); }}>← Back</button>
        <button type="button" class="btn btn-small" data-testid="rh-next" aria-disabled={step === n - 1} onclick={() => { if (step < n - 1) go(step + 1); }}>Next →</button>
        <button type="button" class="btn btn-small btn-primary" data-testid="rh-play" onclick={play}>{playing ? 'Pause' : calm ? 'Show the last step' : 'Play'}</button>
      </div>

      <svg class="rh-road" viewBox="0 0 320 290" role="img" aria-label={`The residual stream as a road with ${n} on-ramps. The stream has taken ${step + 1} of ${n} writes. After each write the lens guess is shown on the right.`} data-testid="rh-road">
        <defs>
          <marker id="rh-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0 L8,4 L0,8 z" class="rh-head" /></marker>
        </defs>
        <rect x="150" y="14" width="36" height="262" rx="4" class="rh-road-bg" />
        <rect x="150" y="14" width="36" height={STATIONS[step] + 12 - 14} rx="4" class="rh-road-fill" />
        <text x="168" y="9" text-anchor="middle" class="rh-t">stream</text>
        {#each STATIONS as y, k (k)}
          <line x1="96" x2="147" y1={y} y2={y} class="rh-ramp" class:future={k > step} class:now={k === step} marker-end="url(#rh-arrow)" />
          <text x="4" y={y + 4} class="rh-t" class:dim={k > step} font-weight={k === step ? 700 : 400}>{WRITE_SHORT[k]}</text>
          {#if k <= step}
            <text x="196" y={y + 4} class="rh-t rh-guess" font-weight={k === step ? 700 : 400}>{showChar(ch(looks[k].top[0]))} {fmt(looks[k].p[looks[k].top[0]] * 100, 0)}%</text>
          {/if}
        {/each}
        <text x="196" y="9" class="rh-t dim">lens guess</text>
        <text x="168" y="287" text-anchor="middle" class="rh-t dim">↓ final norm, unembedding</text>
      </svg>

      <p class="rh-note" data-testid="rh-note" aria-live="polite"><b>Step {step + 1}, {WRITE_NAMES[step]}.</b> {NOTES[step]}</p>

      <div class="rh-card">
        <div class="rh-head2"><b>Stream after this write</b> <span class="rh-len" data-testid="rh-stream-len">length {norm(cur.stream).toFixed(2)}</span></div>
        {@render strip(cur.stream, 'v', 'rh-stream')}
        <div class="rh-head2"><b>This write</b> <span class="rh-len" data-testid="rh-write-len">length {norm(cur.write).toFixed(2)}</span></div>
        {@render strip(cur.write, 'w', 'rh-write')}
        <p class="rh-scale">48 numbers each; bars above the line are positive, below are negative. Both strips use the same scale, ±{fmt(bound, 2)}.</p>
      </div>

      <p class="rh-title">Logit lens: what the stream says now <span class="rh-sub">(after “{showChar(lastChar)}”, the next character is…)</span></p>
      <ul class="rh-lens" data-testid="rh-lens">
        {#each cur.top as i, r (i)}
          <li>
            <span class="rh-ch" aria-label={spokenChar(ch(i))}>{showChar(ch(i))}</span>
            <span class="rh-bar" aria-hidden="true"><span class="rh-fill" style={`width: ${Math.max(1, cur.p[i] * 100)}%`}></span></span>
            <span class="rh-pct" data-testid={`rh-lens-${r}`}>{(cur.p[i] * 100).toFixed(1)}%</span>
          </li>
        {/each}
      </ul>
      {#if step === n - 1}<p class="rh-note" data-testid="rh-final">This last row is the model’s actual prediction. The earlier rows read an unfinished stream.</p>{/if}
    {/if}
    <p class="rh-hint">The model is the 63,552-number character-level GPT trained in P7.11 on Shakespeare, run in your browser. Blue is a forward value; the pink arrows are the writes. In Lite Mode nothing moves: use the buttons.</p>
  {/if}
</div>

<style>
  .rh { max-width: 32rem; margin-inline: auto; }
  .rh button:focus-visible, .rh-input:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .rh-title { margin: 0.7rem 0 0.3rem; font-size: 0.88rem; font-weight: 600; }
  .rh-sub { font-weight: 400; color: var(--text-muted); font-size: 0.8rem; }
  .rh-row { display: flex; flex-wrap: wrap; gap: 0.4rem; }
  .rh-pill, .rh-step { min-height: 44px; min-width: 0; padding: 0.2rem 0.6rem; font: 600 0.82rem var(--font-body, inherit); color: var(--text); background: var(--bg-elev); border: 1px solid var(--border); border-radius: var(--radius-sm); cursor: pointer; }
  .rh-pill[aria-pressed='true'], .rh-step[aria-pressed='true'] { background: var(--c-value); border-color: var(--c-value); color: #fff; }
  .rh-label { display: block; margin-top: 0.5rem; font-size: 0.82rem; color: var(--text-muted); }
  .rh-input { display: block; width: 100%; min-height: 44px; margin-top: 0.2rem; padding: 0.2rem 0.5rem; font: 0.9rem var(--font-mono); color: var(--text); background: var(--bg-elev); border: 1px solid var(--border); border-radius: var(--radius-sm); box-sizing: border-box; }
  .rh-steps { display: flex; flex-wrap: wrap; gap: 0.3rem; }
  .rh-step.done { border-color: var(--c-value); }
  .rh-nav { margin-top: 0.4rem; }
  .rh :global(.btn[aria-disabled='true']) { opacity: 0.5; cursor: not-allowed; }
  .rh-road { display: block; width: 100%; max-width: 22rem; margin: 0.6rem auto 0; height: auto; }
  .rh-road-bg { fill: none; stroke: var(--c-neutral); stroke-dasharray: 4 3; }
  .rh-road-fill { fill: var(--c-value); opacity: 0.85; }
  .rh-ramp { stroke: var(--c-second); stroke-width: 3; }
  .rh-ramp.now { stroke-width: 6; }
  .rh-ramp.future { stroke: var(--c-neutral); stroke-dasharray: 4 3; stroke-width: 2; }
  .rh-head { fill: var(--c-second); }
  .rh-t { font: 12px var(--font-mono, monospace); fill: var(--text); }
  .rh-t.dim { fill: var(--text-muted); }
  .rh-guess { fill: var(--c-value); }
  .rh-note { margin: 0.6rem 0 0; font-size: 0.88rem; }
  .rh-err { color: var(--c-bad); }
  .rh-card { margin-top: 0.6rem; padding: 0.4rem 0.5rem; border: 1px solid var(--border); border-radius: var(--radius-sm); background: var(--bg-elev); }
  .rh-head2 { display: flex; justify-content: space-between; gap: 0.5rem; margin-top: 0.2rem; font-size: 0.84rem; }
  .rh-len { color: var(--text-muted); font: 0.76rem var(--font-mono); }
  .rh-strip { display: block; width: 100%; height: auto; }
  .rh-zero { stroke: var(--c-grid); }
  .rh-strip.v rect { fill: var(--c-value); }
  .rh-strip.w rect { fill: var(--c-second); }
  .rh-strip rect.neg { opacity: 0.55; stroke: currentColor; }
  .rh-scale { margin: 0.3rem 0 0; font-size: 0.74rem; color: var(--text-muted); }
  .rh-lens { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.25rem; }
  .rh-lens li { display: grid; grid-template-columns: 2rem 1fr 3.6rem; align-items: center; gap: 0.4rem; }
  .rh-ch { font: 700 1rem var(--font-mono); text-align: center; border: 1px solid var(--border); border-radius: 4px; background: var(--bg-elev); }
  .rh-bar { height: 14px; background: var(--c-grid); border-radius: 3px; overflow: hidden; }
  .rh-fill { display: block; height: 100%; background: var(--c-value); }
  .rh-pct { font: 0.8rem var(--font-mono); font-variant-numeric: tabular-nums; text-align: right; }
  .rh-hint { margin: 0.6rem 0 0; font-size: 0.78rem; color: var(--text-muted); }
</style>
