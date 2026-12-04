<script lang="ts">
  // P6.11 signature widget: a whole sentence squeezed into one vector.
  // The trained encoder-decoder (two GRUs, 64 units) runs in the browser. Step through: the encoder reads the source
  // word by word into one state, its last state (64 numbers) is the context vector, and the decoder writes the translation.
  import { onMount } from 'svelte';
  import { mulberry32 } from '../probability/dice';
  import Slider from '../kit/Slider.svelte';
  import {
    loadModel, encode, greedyDecode, randomSource, translate, sourceIds, RECORDED, K_MAX,
    type S2sModel,
  } from './s2sFns';

  const MAX_PHRASES = 10;

  let model = $state<S2sModel | null>(null);
  let err = $state('');
  let k = $state(3);
  let seed = $state(1);
  let words = $state<string[]>([]);
  let text = $state('');
  let msg = $state('');
  let step = $state(0);
  let playing = $state(false);
  let lite = $state(false);
  let timer: ReturnType<typeof setInterval> | undefined;
  let newBtn: HTMLButtonElement | undefined = $state();

  $effect(() => {
    loadModel()
      .then((m) => {
        model = m;
        setRandom(k, seed);
      })
      .catch(() => (err = 'The model could not be loaded. Reload the page and try again.'));
  });

  function setWords(w: string[]) {
    stop();
    words = w;
    text = w.join(' ');
    msg = '';
    step = lite ? 1e9 : 0;
  }
  function setRandom(kk: number, sd: number) {
    if (!model) return;
    setWords(randomSource(model, kk, mulberry32(sd * 1000 + kk)));
  }
  function onK(v: number) {
    k = Math.round(v);
    setRandom(k, seed);
  }
  function newSource() {
    seed = seed >= 9999 ? 1 : seed + 1;
    setRandom(k, seed);
    newBtn?.focus();
  }
  function onText(raw: string) {
    if (!model) return;
    const w = raw.toLowerCase().split(/[^a-zñ<>]+/).filter(Boolean);
    const ids = sourceIds(model, w);
    if ('bad' in ids) {
      msg = `“${ids.bad}” is not a word of this toy language. Use the words listed below the box.`;
      return;
    }
    const ref = translate(model, w);
    if (!ref) {
      msg = 'The source must be phrases “adjective noun”, joined by “and” (for example: big dog and red cat).';
      return;
    }
    if ((w.length + 1) / 3 > MAX_PHRASES) {
      msg = `At most ${MAX_PHRASES} phrases.`;
      return;
    }
    const kk = (w.length + 1) / 3;
    if (kk <= K_MAX) k = kk;
    setWords(w);
  }

  const run = $derived.by(() => {
    if (!model || words.length === 0) return null;
    const ids = sourceIds(model, words);
    if ('bad' in ids) return null;
    const states = encode(model, ids.ids);
    const dec = greedyDecode(model, states[states.length - 1]);
    const ref = translate(model, words) ?? [];
    const out = dec.ids.map((i) => model!.tgt[i]);
    return { n: words.length, srcIds: ids.ids, states, dec, ref, out, correct: out.length === ref.length && out.every((w, i) => w === ref[i]) && dec.ended };
  });
  const nWords = $derived(words.length);
  const total = $derived(run ? nWords + 1 + run.dec.states.length : 0);
  const st = $derived(Math.min(step, total));
  const phase = $derived(st === 0 ? 'start' : st <= nWords + 1 ? 'read' : 'write');
  const shown = $derived.by<Float64Array | null>(() => {
    if (!run) return null;
    if (st <= nWords + 1) return run.states[st];
    return run.dec.states[st - nWords - 2];
  });
  const written = $derived.by(() => {
    if (!run || st <= nWords + 1) return [] as { w: string; ok: boolean }[];
    const upto = st - nWords - 1;
    const all = [...run.out, ...(run.dec.ended ? ['<eos>'] : [])];
    return all.slice(0, upto).map((w, i) => ({ w, ok: i < run.ref.length ? w === run.ref[i] : w === '<eos>' && i === run.ref.length }));
  });
  const firstWrong = $derived.by(() => {
    if (!run) return -1;
    const L = Math.max(run.out.length, run.ref.length);
    for (let i = 0; i < L; i++) if (run.out[i] !== run.ref[i]) return i;
    return run.dec.ended ? -1 : run.out.length;
  });
  const kNow = $derived((nWords + 1) / 3);
  const rec = $derived(RECORDED[kNow]);
  const bits = $derived(Math.round(kNow * Math.log2(80)));
  const pc = (x: number) => {
    const a = (100 * x).toFixed(1);
    return (a === '100.0' && x < 1 ? (100 * x).toFixed(2) : a) + '%';
  };

  const cellStyle = (v: number) => {
    const a = Math.round(Math.min(1, Math.abs(v)) * 90);
    return `--m:${a}%`;
  };
  const caption = $derived.by(() => {
    if (!run) return '';
    if (phase === 'start') return 'Start: the encoder’s state is all zeros. Press Next to read the first word.';
    if (phase === 'read') {
      if (st <= nWords) return `The encoder reads word ${st} of ${nWords}, “${words[st - 1]}”, and updates its state.`;
      return 'The encoder has read the end marker. Its state now is the context vector: the 64 numbers are all that the decoder will receive.';
    }
    const j = st - nWords - 1;
    const wj = j <= run.out.length ? run.out[j - 1] : '<eos>';
    return `Decoder step ${j}: it wrote “${wj}” (probability ${run.dec.probs[j - 1].toFixed(3)}). The strip is the decoder’s state after this step.`;
  });
  const stripLabel = $derived(phase === 'write' ? 'Decoder state (64 numbers)' : phase === 'start' ? 'Encoder state (64 numbers)' : st <= nWords ? 'Encoder state (64 numbers)' : 'Context vector (64 numbers)');

  function stop() {
    playing = false;
    if (timer) {
      clearInterval(timer);
      timer = undefined;
    }
  }
  function back() { stop(); if (st > 0) step = st - 1; }
  function next() { stop(); if (st < total) step = st + 1; }
  function reset() { stop(); step = 0; }
  function end() { stop(); step = total; }
  function play() {
    if (playing) { stop(); return; }
    if (st >= total) step = 0;
    playing = true;
    timer = setInterval(() => {
      if (step < total) step = Math.min(step, total) + 1;
      if (step >= total) stop();
    }, 650);
  }
  onMount(() => {
    const sync = () => {
      lite = document.documentElement.dataset.lite === 'true';
      if (lite) stop();
    };
    lite = document.documentElement.dataset.lite === 'true';
    window.addEventListener('lml-lite-change', sync);
    return () => { stop(); window.removeEventListener('lml-lite-change', sync); };
  });
</script>

<div class="widget sq" data-testid="sq-root" data-ready={model ? 1 : 0} data-k={kNow} data-words={words.join(' ')} data-step={st} data-total={total} data-phase={phase} data-out={run ? run.out.join(' ') : ''} data-correct={run ? (run.correct ? 1 : 0) : ''} data-first-wrong={firstWrong} data-lite={lite}>
  {#if err}<p class="err" role="alert">{err}</p>{/if}
  {#if !model && !err}<p class="note" data-testid="sq-loading">Loading the model (about 180 KB)…</p>{/if}

  <Slider label="Phrases in the source" bind:value={k} min={1} max={K_MAX} step={1} format={(v) => `${v} (${3 * v - 1} words)`} oninput={onK} />
  <div class="widget-row">
    <button type="button" class="btn btn-small btn-primary" data-testid="sq-new" bind:this={newBtn} onclick={newSource}>New source</button>
    <label class="src">Source <input type="text" value={text} autocomplete="off" autocapitalize="off" spellcheck="false" data-testid="sq-input" aria-describedby="sq-help" onchange={(e) => onText(e.currentTarget.value)} /></label>
  </div>
  <p class="note" id="sq-help">Type a source and press Enter: phrases “adjective noun” joined by “and”. Adjectives: big, small, red, green, blue, old, new, happy. Nouns: dog, cat, book, fish, bread, cheese, sun, wolf, train, car.</p>
  {#if msg}<p class="err" role="alert" data-testid="sq-msg">{msg}</p>{/if}

  {#if run}
    <div class="widget-row steprow" role="group" aria-label="Step through the translation">
      <button type="button" class="btn btn-small" data-testid="sq-reset" onclick={reset} disabled={st === 0}>Start</button>
      <button type="button" class="btn btn-small" data-testid="sq-back" onclick={back} disabled={st === 0}>Back</button>
      <button type="button" class="btn btn-small btn-primary" data-testid="sq-next" onclick={next} disabled={st >= total}>Next</button>
      <button type="button" class="btn btn-small" data-testid="sq-end" onclick={end} disabled={st >= total}>End</button>
      {#if !lite}<button type="button" class="btn btn-small" data-testid="sq-play" aria-pressed={playing} onclick={play}>{playing ? 'Pause' : 'Play'}</button>{/if}
    </div>
    <Slider label="Step" value={st} min={0} max={total} step={1} format={(v) => `${v} of ${total}`} oninput={(v) => { stop(); step = Math.round(v); }} />

    <h4 class="sub">Source</h4>
    <ol class="chips" data-testid="sq-source" aria-label="Source words">
      {#each [...words, '<eos>'] as w, i (i)}
        <li class="chip" class:read={i < Math.min(st, nWords + 1)} class:cur={phase === 'read' && i === st - 1} aria-current={phase === 'read' && i === st - 1 ? 'step' : undefined} data-testid="sq-src">{w}</li>
      {/each}
    </ol>

    <h4 class="sub">{stripLabel}</h4>
    <div class="strip" data-testid="sq-strip" role="img" aria-label={`${stripLabel}: 64 numbers between minus one and one, blue for positive and pink for negative, darker is larger`}>
      {#each shown ?? [] as v, i (i)}
        <span class="cell" class:neg={v < 0} style={cellStyle(v)}></span>
      {/each}
    </div>
    <p class="note key"><span class="kw"><span class="sw pos" aria-hidden="true"></span> positive</span> <span class="kw"><span class="sw negs" aria-hidden="true"></span> negative</span> <span>darker is larger; always 64 numbers</span></p>
    <p class="read" aria-live="polite" data-testid="sq-caption">{caption}</p>

    <h4 class="sub">Written by the decoder</h4>
    <ol class="chips" data-testid="sq-written" aria-label="Words written so far">
      {#each written as c, i (i)}
        <li class="chip out" class:ok={c.ok} class:wrong={!c.ok} data-testid="sq-out" data-ok={c.ok ? 1 : 0}><span aria-hidden="true">{c.ok ? '✓' : '✗'}</span> {c.w}</li>
      {:else}
        <li class="chip empty">nothing yet</li>
      {/each}
    </ol>

    <dl class="facts">
      <dt>Reference</dt><dd data-testid="sq-ref">{run.ref.join(' ')}</dd>
      {#if st >= total}<dt>Model</dt><dd data-testid="sq-model">{run.out.join(' ')}{run.dec.ended ? '' : ' … (stopped at 40 words)'}</dd>{/if}
    </dl>
    <p class="read" data-testid="sq-verdict">
      {#if st < total}<b>Step to the end to see the model’s translation.</b>{:else if run.correct}<b class="good">✓ The model’s translation is exactly right.</b>{:else}<b class="bad">✗ The model’s translation is wrong{firstWrong >= 0 ? `, first at word ${firstWrong + 1}` : ''}.</b>{/if}
      The source has {nWords} words and about {bits} bits of choice (80<sup>{kNow}</sup> possible sources); the context vector has 64 numbers.
    </p>
    <p class="read rec" data-testid="sq-rec">
      {#if rec}On 500 new sentences with {kNow} {kNow === 1 ? 'phrase' : 'phrases'}, the recorded run (this model, greedy decoding) got <b>{pc(rec[0])}</b> exactly right, and <b>{pc(rec[1])}</b> of the words in the right place.{:else}Sources with more than {K_MAX} phrases were not in the training sentences, and no accuracy was recorded for them.{/if}
    </p>
  {/if}
  <p class="widget-hint">The trained network of the notebook, run in your browser. One source says little: the recorded accuracy is the evidence. Blue and pink are values computed by the model.</p>
</div>

<style>
  .sq .btn:focus-visible, .sq input:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .src { display: flex; align-items: center; gap: 0.4rem; font-size: 0.85rem; font-weight: 600; flex: 1 1 100%; min-width: 0; }
  .src input { flex: 1; min-width: 0; min-height: 36px; padding: 0 0.4rem; font: inherit; font-size: 0.9rem; font-family: var(--font-mono); border: 1px solid var(--border); border-radius: 6px; background: var(--bg); color: var(--text); }
  .steprow { flex-wrap: nowrap; gap: 0.3rem; }
  .steprow .btn { padding-left: 0.55rem; padding-right: 0.55rem; min-width: 0; }
  .sub { margin: 0.8rem 0 0.3rem; font-size: 0.95rem; }
  .read, .note { margin: 0.45rem 0; font-size: 0.88rem; overflow-wrap: anywhere; }
  .note { color: var(--text-muted); }
  .err { color: var(--c-bad); font-size: 0.9rem; }
  .good { color: var(--c-good); }
  .bad { color: var(--c-bad); }
  .chips { margin: 0; padding: 0; list-style: none; display: flex; flex-wrap: wrap; gap: 4px; min-height: 2rem; }
  .chip { padding: 0.15rem 0.45rem; border: 1px solid var(--border); border-radius: 999px; font-family: var(--font-mono); font-size: 0.85rem; color: var(--text-muted); }
  .chip.read { color: var(--text); border-color: var(--c-value); }
  .chip.cur { background: var(--accent-soft); border-color: var(--accent); border-width: 2px; padding: 0.1rem 0.4rem; color: var(--text); font-weight: 700; }
  .chip.out.ok { color: var(--text); border-color: var(--c-good); }
  .chip.out.wrong { color: var(--text); border-color: var(--c-bad); border-style: dashed; }
  .chip.empty { border-style: dashed; }
  .strip { display: grid; grid-template-columns: repeat(16, minmax(0, 1fr)); gap: 2px; }
  .cell { display: block; aspect-ratio: 1; border-radius: 3px; border: 1px solid var(--border); background: color-mix(in srgb, var(--c-value) var(--m, 0%), transparent); }
  .cell.neg { background: color-mix(in srgb, var(--c-second) var(--m, 0%), transparent); }
  .key { display: flex; flex-wrap: wrap; align-items: center; gap: 0.2rem 0.8rem; }
  .kw { display: inline-flex; align-items: center; gap: 0.3rem; white-space: nowrap; }
  .sw { display: inline-block; width: 0.8rem; height: 0.8rem; border-radius: 3px; border: 1px solid var(--border); }
  .sw.pos { background: var(--c-value); }
  .sw.negs { background: var(--c-second); }
  .facts { display: grid; grid-template-columns: auto 1fr; gap: 0.2rem 0.6rem; margin: 0.6rem 0; font-size: 0.88rem; }
  .facts dt { font-weight: 600; }
  .facts dd { margin: 0; font-family: var(--font-mono); overflow-wrap: anywhere; }
  :global(html[data-lite='true']) .sq * { transition: none; animation: none; }
</style>
