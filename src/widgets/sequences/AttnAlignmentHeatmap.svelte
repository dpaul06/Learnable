<script lang="ts">
  // P6.12 signature widget: the translation alignment heatmap.
  // The trained encoder-decoder WITH attention runs in the browser (TypeScript forward pass). Each row of the heatmap is one
  // output word and each column one source word; a cell is the attention weight. Step through the output words: the selected
  // row is outlined, and the panel below shows the weighted sum of encoder states that becomes the context vector.
  // A toggle runs the P6.11 model (no attention, 180 KB, loaded only when asked) on the same source.
  import { onMount } from 'svelte';
  import { mulberry32 } from '../probability/dice';
  import Slider from '../kit/Slider.svelte';
  import {
    loadAttnModel, encode, attnDecode, randomSource, translate, sourceIds, ruleSource, RECORDED_ATTN, K_MAX,
    type AttnModel,
  } from './attnFns';
  import { loadModel as loadBase, encode as baseEncode, greedyDecode as baseDecode, RECORDED as RECORDED_BASE, type S2sModel } from './s2sFns';

  const MAX_PHRASES = 10;
  const MODEL_KB = 'about 224 KB';

  let model = $state.raw<AttnModel | null>(null);
  let base = $state.raw<S2sModel | null>(null);
  let baseLoading = $state(false);
  let err = $state('');
  let k = $state(3);
  let seed = $state(1);
  let words = $state<string[]>(['new', 'sun', 'and', 'blue', 'fish']);
  let text = $state('');
  let msg = $state('');
  let step = $state(1);
  let playing = $state(false);
  let lite = $state(false);
  let compare = $state(false);
  let timer: ReturnType<typeof setInterval> | undefined;
  let newBtn: HTMLButtonElement | undefined = $state();
  let tbody: HTMLElement | undefined = $state();

  $effect(() => {
    loadAttnModel()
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
    step = 1;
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
    if (!translate(model, w)) {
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
  function toggleCompare() {
    compare = !compare;
    if (compare && !base && !baseLoading) {
      baseLoading = true;
      loadBase()
        .then((m) => (base = m))
        .catch(() => (err = 'The model without attention could not be loaded. Reload the page and try again.'))
        .finally(() => (baseLoading = false));
    }
  }

  const run = $derived.by(() => {
    if (!model || words.length === 0) return null;
    const ids = sourceIds(model, words);
    if ('bad' in ids) return null;
    const states = encode(model, ids.ids);
    const dec = attnDecode(model, states);
    const ref = translate(model, words) ?? [];
    const out = dec.ids.map((i) => model!.tgt[i]);
    const rows = dec.steps.map((s) => model!.tgt[s.word]);
    return {
      n: words.length, states, dec, ref, out, rows,
      correct: out.length === ref.length && out.every((w, i) => w === ref[i]) && dec.ended,
    };
  });
  const cols = $derived(run ? [...words, '<eos>'] : []);
  const T = $derived(run ? run.dec.steps.length : 0);
  const st = $derived(Math.min(Math.max(step, 1), Math.max(T, 1)));
  const cur = $derived(run ? run.dec.steps[st - 1] : null);
  const bestJ = $derived(cur ? [...cur.weights.keys()].reduce((a, b) => (cur.weights[b] > cur.weights[a] ? b : a), 0) : -1);
  const kNow = $derived((words.length + 1) / 3);
  const recA = $derived(RECORDED_ATTN[kNow]);
  const recB = $derived(RECORDED_BASE[kNow]);
  const pc = (x: number) => {
    const a = (100 * x).toFixed(1);
    return (a === '100.0' && x < 1 ? (100 * x).toFixed(2) : a) + '%';
  };

  // the source position the rule of the task gives for each output row (rows beyond the reference have none)
  const gold = $derived.by(() => {
    if (!run) return [] as number[];
    const L = run.ref.length;
    return run.dec.steps.map((_, i) => (i <= L ? ruleSource(i, words.length, i === L) : -1));
  });

  // the terms of the weighted sum for the selected step: the three largest weights, the rest lumped
  const terms = $derived.by(() => {
    if (!run || !cur) return { top: [] as { j: number; w: number }[], rest: 0, nRest: 0 };
    const idx = [...cur.weights.keys()].sort((a, b) => cur.weights[b] - cur.weights[a]);
    const top = idx.slice(0, 3).filter((j) => cur.weights[j] >= 0.005).map((j) => ({ j, w: cur.weights[j] }));
    if (top.length === 0) top.push({ j: idx[0], w: cur.weights[idx[0]] });
    const used = new Set(top.map((t) => t.j));
    let rest = 0;
    let nRest = 0;
    cur.weights.forEach((w, j) => {
      if (!used.has(j)) {
        rest += w;
        nRest++;
      }
    });
    return { top, rest, nRest };
  });

  const baseRun = $derived.by(() => {
    if (!compare || !base || !run) return null;
    const ids = sourceIds(base, words);
    if ('bad' in ids) return null;
    const st2 = baseEncode(base, ids.ids);
    const dec = baseDecode(base, st2[st2.length - 1]);
    const out = dec.ids.map((i) => base!.tgt[i]);
    const ref = run.ref;
    const L = Math.max(out.length, ref.length);
    let firstWrong = -1;
    for (let i = 0; i < L; i++) if (out[i] !== ref[i]) { firstWrong = i; break; }
    if (firstWrong < 0 && !dec.ended) firstWrong = out.length;
    return { out, ended: dec.ended, correct: firstWrong < 0, firstWrong };
  });

  // The 24 x 24 heatmap and the 64-cell strips are built as plain strings: thousands of cells with their own reactive
  // effects are slow on a phone, and these cells never change on their own (only the selected row does, see the effect).
  const esc = (x: string) => x.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
  const heatRows = $derived.by(() => {
    const r = run;
    if (!r) return '';
    const g = gold; // read the reactive values once, not once per cell
    const cl = cols;
    let h = '';
    r.dec.steps.forEach((s, i) => {
      const mx = Math.max(...s.weights);
      const label = `Output step ${i + 1}, ${r.rows[i]}: largest weight ${mx.toFixed(2)} on ${cl[s.weights.indexOf(mx)]}`;
      h += `<tr class="row" data-testid="ah-row"><th scope="row" class="rowh"><button type="button" class="rowbtn" data-row="${i}" data-testid="ah-rowbtn" aria-label="${esc(label)}">${i + 1} ${esc(r.rows[i])}</button></th>`;
      for (let j = 0; j < s.weights.length; j++) {
        const w = s.weights[j];
        h += `<td class="c" style="--a:${w.toFixed(2)}" data-w="${w}">${g[i] === j ? '<i class="ring" aria-hidden="true"></i>' : ''}</td>`;
      }
      h += '</tr>';
    });
    return h;
  });
  const stripHtml = (v: ArrayLike<number>) => {
    let h = '';
    for (let q = 0; q < v.length; q++) h += `<span class="cell${v[q] < 0 ? ' neg' : ''}" style="--m:${Math.round(Math.min(1, Math.abs(v[q])) * 90)}%"></span>`;
    return h;
  };
  $effect(() => {
    heatRows;
    const sel = st - 1;
    if (!tbody) return;
    tbody.querySelectorAll('tr.row').forEach((tr, i) => {
      tr.classList.toggle('sel', i === sel);
      tr.setAttribute('data-sel', i === sel ? '1' : '0');
      const b = tr.querySelector('button');
      if (i === sel) b?.setAttribute('aria-current', 'step');
      else b?.removeAttribute('aria-current');
    });
  });
  function onBody(e: MouseEvent) {
    const b = (e.target as HTMLElement).closest('button[data-row]') as HTMLElement | null;
    if (b) pick(Number(b.dataset.row));
  }
  const num = (x: number) => (x >= 0.9995 ? '1.000' : x.toFixed(3));
  const stateOf = (j: number) => (run ? run.states[j + 1] : new Float64Array(0));

  const caption = $derived.by(() => {
    if (!run || !cur) return '';
    const best = bestJ;
    const w = run.rows[st - 1] === '<eos>' ? 'the end marker <eos>' : `“${run.rows[st - 1]}”`;
    return `Output step ${st} of ${T}: the decoder wrote ${w} (probability ${cur.prob.toFixed(3)}). The largest weight, ${cur.weights[best].toFixed(3)}, is on the source word “${cols[best]}” (position ${best + 1} of ${cols.length}).`;
  });

  function stop() {
    playing = false;
    if (timer) {
      clearInterval(timer);
      timer = undefined;
    }
  }
  function back() { stop(); if (st > 1) step = st - 1; }
  function next() { stop(); if (st < T) step = st + 1; }
  function first() { stop(); step = 1; }
  function last() { stop(); step = T; }
  function pick(i: number) { stop(); step = i + 1; }
  function play() {
    if (playing) { stop(); return; }
    if (st >= T) step = 1;
    playing = true;
    timer = setInterval(() => {
      if (step < T) step = Math.min(step, T) + 1;
      if (step >= T) stop();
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

<div class="widget ah" data-testid="ah-root" data-ready={model ? 1 : 0} data-k={kNow} data-words={words.join(' ')} data-step={st} data-total={T} data-out={run ? run.out.join(' ') : ''} data-correct={run ? (run.correct ? 1 : 0) : ''} data-lite={lite} data-compare={compare ? 1 : 0}>
  {#if err}<p class="err" role="alert">{err}</p>{/if}
  {#if !model && !err}<p class="note" data-testid="ah-loading">Loading the model ({MODEL_KB})…</p>{/if}

  <Slider label="Phrases in the source" bind:value={k} min={1} max={K_MAX} step={1} format={(v) => `${v} (${3 * v - 1} words)`} oninput={onK} />
  <div class="widget-row">
    <button type="button" class="btn btn-small btn-primary" data-testid="ah-new" bind:this={newBtn} onclick={newSource}>New source</button>
    <label class="src">Source <input type="text" value={text} autocomplete="off" autocapitalize="off" spellcheck="false" data-testid="ah-input" aria-describedby="ah-help" onchange={(e) => onText(e.currentTarget.value)} /></label>
  </div>
  <p class="note" id="ah-help">Type a source and press Enter: phrases “adjective noun” joined by “and”. Adjectives: big, small, red, green, blue, old, new, happy. Nouns: dog, cat, book, fish, bread, cheese, sun, wolf, train, car.</p>
  {#if msg}<p class="err" role="alert" data-testid="ah-msg">{msg}</p>{/if}

  {#if run && cur}
    <h4 class="sub">Attention weights: which source words each output word used</h4>
    <div class="hm-wrap" tabindex="0" role="region" aria-label="Alignment heatmap; rows are output words, columns are source words. It scrolls sideways when the sentence is long." data-testid="ah-wrap">
      <table class="hm" style={`--n:${cols.length}`} data-testid="ah-map">
        <thead>
          <tr>
            <th class="corner" scope="col"><span class="sr">Output word</span></th>
            {#each cols as c, j (j)}
              <th scope="col" class="colh" class:selcol={j === bestJ}><span>{c}</span></th>
            {/each}
          </tr>
        </thead>
        <tbody bind:this={tbody} onclick={onBody}>{@html heatRows}</tbody>
      </table>
    </div>
    <p class="note key"><span class="kw"><span class="sw" aria-hidden="true"></span> weight: darker blue is larger, each row sums to 1</span> <span class="kw"><i class="ring sample" aria-hidden="true"></i> the source word the rule of the task says this output comes from</span></p>

    <div class="widget-row steprow" role="group" aria-label="Step through the output words">
      <button type="button" class="btn btn-small" data-testid="ah-first" onclick={first} disabled={st === 1}>First</button>
      <button type="button" class="btn btn-small" data-testid="ah-back" onclick={back} disabled={st === 1}>Back</button>
      <button type="button" class="btn btn-small btn-primary" data-testid="ah-next" onclick={next} disabled={st >= T}>Next</button>
      <button type="button" class="btn btn-small" data-testid="ah-last" onclick={last} disabled={st >= T}>Last</button>
      {#if !lite}<button type="button" class="btn btn-small" data-testid="ah-play" aria-pressed={playing} onclick={play}>{playing ? 'Pause' : 'Play'}</button>{/if}
    </div>
    <Slider label="Output step" value={st} min={1} max={Math.max(T, 2)} step={1} format={(v) => `${v} of ${T}`} oninput={(v) => { stop(); step = Math.round(v); }} />
    <p class="read" aria-live="polite" data-testid="ah-caption">{caption}</p>

    <h4 class="sub">The weighted sum for this step</h4>
    <ul class="terms" data-testid="ah-terms" aria-label="Terms of the weighted sum">
      {#each terms.top as t (t.j)}
        <li data-testid="ah-term" data-j={t.j}>
          <span class="wt">{t.w.toFixed(3)} ×</span>
          <span class="tw">{cols[t.j]}</span>
          <span class="strip" role="img" aria-label={`Encoder state after reading ${cols[t.j]}: 64 numbers`}>
            {@html stripHtml(stateOf(t.j))}
          </span>
        </li>
      {/each}
      {#if terms.nRest > 0}
        <li class="rest" data-testid="ah-rest"><span class="wt">{terms.rest.toFixed(3)} ×</span><span class="tw">others ({terms.nRest})</span></li>
      {/if}
      <li class="sum" data-testid="ah-context">
        <span class="wt">=</span><span class="tw">context</span>
        <span class="strip" role="img" aria-label="Context vector for this step: 64 numbers, the weighted average of the encoder states">
          {@html stripHtml(cur.context)}
        </span>
      </li>
    </ul>
    <p class="note key"><span class="kw"><span class="sw pos" aria-hidden="true"></span> positive</span> <span class="kw"><span class="sw negs" aria-hidden="true"></span> negative</span> <span>each strip is 64 numbers; darker is larger</span></p>

    <dl class="facts">
      <dt>Reference</dt><dd data-testid="ah-ref">{run.ref.join(' ')}</dd>
      <dt>Attention</dt><dd data-testid="ah-model">{run.out.join(' ')}{run.dec.ended ? '' : ' … (stopped at 40 words)'}</dd>
    </dl>
    <p class="read" data-testid="ah-verdict">
      {#if run.correct}<b class="good">✓ The translation with attention is exactly right.</b>{:else}<b class="bad">✗ The translation with attention is wrong.</b>{/if}
    </p>

    <div class="widget-row">
      <button type="button" class="btn btn-small" data-testid="ah-compare" aria-pressed={compare} onclick={toggleCompare}>{compare ? 'Hide' : 'Show'} the P6.11 model without attention</button>
    </div>
    {#if compare}
      {#if baseLoading || !base}
        <p class="note" data-testid="ah-base-loading">Loading the model without attention (about 180 KB)…</p>
      {:else if baseRun}
        <dl class="facts">
          <dt>No attention</dt><dd data-testid="ah-base-out">{baseRun.out.join(' ')}{baseRun.ended ? '' : ' … (stopped at 40 words)'}</dd>
        </dl>
        <p class="read" data-testid="ah-base-verdict">
          {#if baseRun.correct}<b class="good">✓ The model without attention is exactly right on this source.</b>{:else}<b class="bad">✗ The model without attention is wrong{baseRun.firstWrong >= 0 ? `, first at word ${baseRun.firstWrong + 1}` : ''}.</b>{/if}
        </p>
      {/if}
    {/if}

    <p class="read rec" data-testid="ah-rec">
      {#if recA}On 500 new sentences with {kNow} {kNow === 1 ? 'phrase' : 'phrases'}, the recorded run of the model with attention got <b>{pc(recA[0])}</b> exactly right{#if recB}, and the recorded run of the model without attention got <b>{pc(recB[0])}</b>{/if}.{:else}Sources with more than {K_MAX} phrases were not in the training sentences, and no accuracy was recorded for them.{/if}
    </p>
  {/if}
  <p class="widget-hint">The trained network of the notebook, run in your browser. One source says little: the recorded accuracy is the evidence. In the strips, blue is a positive and pink a negative value of the model (see the key under them).</p>
</div>

<style>
  .ah .btn:focus-visible, .ah input:focus-visible, .ah :global(.rowbtn:focus-visible), .ah .hm-wrap:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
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
  .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }

  .hm-wrap { overflow-x: auto; max-width: 100%; border: 1px solid var(--border); border-radius: 6px; background: var(--bg); }
  .hm { border-collapse: separate; border-spacing: 1px; table-layout: fixed; width: max(100%, calc(var(--n) * 24px + 90px)); font-size: 0.72rem; }
  .hm :global(th), .hm :global(td) { padding: 0; }
  .corner { width: 88px; }
  .colh { height: 4.6rem; vertical-align: bottom; font-family: var(--font-mono); font-weight: 500; color: var(--text-muted); }
  .colh span { display: inline-block; writing-mode: vertical-rl; transform: rotate(180deg); white-space: nowrap; padding: 2px 0; }
  .colh.selcol { color: var(--text); font-weight: 700; }
  .hm :global(.rowh) { position: sticky; left: 0; z-index: 1; background: var(--bg); text-align: left; font-weight: 500; }
  .hm :global(.rowbtn) { all: unset; box-sizing: border-box; display: block; width: 100%; min-height: 24px; line-height: 24px; padding: 0 0.3rem; font-family: var(--font-mono); font-size: 0.72rem; cursor: pointer; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; color: var(--text-muted); }
  .hm :global(tr.sel .rowbtn) { color: var(--text); font-weight: 700; background: var(--accent-soft); }
  .hm :global(.c) { position: relative; height: 24px; border-radius: 2px; background: var(--bg-elev, transparent); box-shadow: inset 0 0 0 1px var(--c-grid); }
  .hm :global(.c::before) { content: ''; position: absolute; inset: 0; border-radius: 2px; background: var(--c-value); opacity: var(--a, 0); }
  .hm :global(tr.sel .c) { box-shadow: inset 0 2px 0 var(--accent), inset 0 -2px 0 var(--accent); z-index: 0; }
  .hm :global(.ring) { z-index: 1; }
  :global(.ah .ring) { position: absolute; inset: 5px; margin: auto; width: 12px; height: 12px; border-radius: 50%; border: 2px solid var(--text); background: transparent; box-sizing: border-box; }
  .ah .ring.sample { position: static; display: inline-block; width: 12px; height: 12px; vertical-align: middle; margin-right: 0.25rem; }
  .key { display: flex; flex-wrap: wrap; align-items: center; gap: 0.2rem 0.8rem; }
  .kw { display: inline-flex; align-items: center; gap: 0.3rem; }
  .sw { display: inline-block; width: 0.8rem; height: 0.8rem; border-radius: 3px; border: 1px solid var(--border); background: linear-gradient(90deg, transparent, var(--c-value)); flex: none; }
  .sw.pos { background: var(--c-value); }
  .sw.negs { background: var(--c-second); }

  .terms { margin: 0; padding: 0; list-style: none; display: grid; gap: 0.3rem; }
  .terms li { display: grid; grid-template-columns: 4.4rem 4.2rem minmax(0, 1fr); align-items: center; gap: 0.3rem; font-size: 0.85rem; }
  .terms .wt { font-family: var(--font-mono); text-align: right; }
  .terms .tw { font-family: var(--font-mono); overflow-wrap: anywhere; }
  .terms .rest { color: var(--text-muted); }
  .terms .sum { border-top: 1px solid var(--border); padding-top: 0.3rem; font-weight: 600; }
  .strip { display: grid; grid-template-columns: repeat(64, minmax(0, 1fr)); gap: 0; height: 14px; }
  .strip :global(.cell) { display: block; border: 0; background: color-mix(in srgb, var(--c-value) var(--m, 0%), transparent); box-shadow: inset 0 0 0 0.5px color-mix(in srgb, var(--border) 50%, transparent); }
  .strip :global(.cell.neg) { background: color-mix(in srgb, var(--c-second) var(--m, 0%), transparent); }

  .facts { display: grid; grid-template-columns: auto 1fr; gap: 0.2rem 0.6rem; margin: 0.6rem 0 0.2rem; font-size: 0.88rem; }
  .facts dt { font-weight: 600; }
  .facts dd { margin: 0; font-family: var(--font-mono); overflow-wrap: anywhere; }
  :global(html[data-lite='true']) .ah * { transition: none; animation: none; }
</style>
