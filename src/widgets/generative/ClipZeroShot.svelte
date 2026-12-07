<script lang="ts">
  // P8.13 signature widget: a tiny CLIP (trained by scripts/p8-13-clip.py on the 8x8 digits) used as a zero-shot classifier.
  // View 1: pick a held-out digit or draw one, edit the ten class prompts, see cosine similarities and the softmax at a chosen scale.
  // View 2: a batch of 8 image-caption pairs, the 8x8 similarity matrix and the symmetric loss.
  import { mulberry32 } from '../probability/dice';
  import {
    N_HELD, LOGIT_SCALE, TEMPLATES, WORDS, STATS, heldPixels, heldLabel, imageEmbedding, textEmbedding, ensembleEmbedding,
    parsePrompt, fillTemplate, softmax, dot, clipLoss,
  } from './clipFns';

  const idx8 = [0, 1, 2, 3, 4, 5, 6, 7];
  const cls10 = Array.from({ length: 10 }, (_, i) => i);
  const f2 = (v: number) => v.toFixed(2).replace('-', '−');
  const pct = (v: number) => (v > 0 && v < 0.005 ? '<1%' : `${Math.round(v * 100)}%`);

  // all 360 held-out image embeddings, computed once
  let heldEmbCache: number[][] | null = null;
  const heldEmbs = () => (heldEmbCache ??= Array.from({ length: N_HELD }, (_, k) => imageEmbedding(heldPixels(k))));

  let view = $state<'zs' | 'batch'>('zs');
  let src = $state<'held' | 'draw'>('held');
  let k = $state(7);
  let pad = $state<number[]>(heldPixels(7).map((v) => (v > 0.5 ? 1 : 0)));
  let cur = $state(0);
  let mode = $state<number | 'ens' | 'custom'>(0);
  let prompts = $state<string[]>(cls10.map((c) => fillTemplate(TEMPLATES[0], c)));
  let scale = $state(LOGIT_SCALE);

  const pixels = $derived(src === 'held' ? heldPixels(k) : pad);
  const trueLabel = $derived(src === 'held' ? heldLabel(k) : null);
  const imgEmb = $derived(imageEmbedding(pixels));

  const parsed = $derived(prompts.map(parsePrompt));
  const classEmbs = $derived(
    mode === 'ens'
      ? cls10.map((c) => ensembleEmbedding(TEMPLATES.map((t) => textEmbedding(fillTemplate(t, c))!)))
      : prompts.map((p) => textEmbedding(p)),
  );
  const cos = $derived(classEmbs.map((e) => (e ? dot(imgEmb, e) : null)));
  const valid = $derived(cls10.filter((c) => cos[c] !== null));
  const probs = $derived.by(() => {
    const p: (number | null)[] = cls10.map(() => null);
    if (valid.length > 0) {
      const sm = softmax(valid.map((c) => cos[c]! * scale));
      valid.forEach((c, i) => (p[c] = sm[i]));
    }
    return p;
  });
  const best = $derived(valid.length ? valid.reduce((a, c) => (cos[c]! > cos[a]! ? c : a), valid[0]) : -1);
  const heldAcc = $derived.by(() => {
    if (valid.length < 10) return null;
    const E = heldEmbs();
    let ok = 0;
    for (let i = 0; i < N_HELD; i++) {
      let b = 0, bv = -2;
      for (let c = 0; c < 10; c++) { const v = dot(E[i], classEmbs[c]!); if (v > bv) { bv = v; b = c; } }
      if (b === heldLabel(i)) ok++;
    }
    return ok;
  });

  function setTemplate(i: number) {
    mode = i;
    prompts = cls10.map((c) => fillTemplate(TEMPLATES[i], c));
  }
  function setEnsemble() {
    mode = 'ens';
    prompts = cls10.map((c) => WORDS[c]);
  }
  function edit(c: number, v: string) {
    if (mode === 'ens') return;
    mode = 'custom';
    prompts = prompts.map((p, i) => (i === c ? v : p));
  }
  function showHeld(next: number) {
    k = ((next % N_HELD) + N_HELD) % N_HELD;
  }
  function randomHeld() {
    k = Math.floor(Math.random() * N_HELD);
  }
  function toDraw() {
    if (src === 'held') pad = heldPixels(k).map((v) => (v > 0.5 ? 1 : 0));
    src = 'draw';
  }

  // ---- drawing pad ----
  let padEl: HTMLDivElement | undefined = $state();
  let painting = false;
  let paintValue = 1;
  function cellAt(e: PointerEvent): number | null {
    if (!padEl) return null;
    const r = padEl.getBoundingClientRect();
    const col = Math.floor(((e.clientX - r.left) / r.width) * 8);
    const row = Math.floor(((e.clientY - r.top) / r.height) * 8);
    if (row < 0 || row > 7 || col < 0 || col > 7) return null;
    return row * 8 + col;
  }
  function paint(i: number) {
    if (pad[i] !== paintValue) pad = pad.map((v, j) => (j === i ? paintValue : v));
    cur = i;
  }
  function down(e: PointerEvent) {
    const i = cellAt(e);
    if (i === null) return;
    painting = true;
    paintValue = pad[i] > 0.5 ? 0 : 1;
    padEl?.setPointerCapture(e.pointerId);
    paint(i);
    e.preventDefault();
  }
  function move(e: PointerEvent) {
    if (!painting) return;
    const i = cellAt(e);
    if (i !== null) paint(i);
  }
  function up() { painting = false; }
  function key(e: KeyboardEvent) {
    const r = Math.floor(cur / 8), c = cur % 8;
    if (e.key === 'ArrowRight') cur = r * 8 + Math.min(7, c + 1);
    else if (e.key === 'ArrowLeft') cur = r * 8 + Math.max(0, c - 1);
    else if (e.key === 'ArrowDown') cur = Math.min(7, r + 1) * 8 + c;
    else if (e.key === 'ArrowUp') cur = Math.max(0, r - 1) * 8 + c;
    else if (e.key === ' ' || e.key === 'Enter') pad = pad.map((v, j) => (j === cur ? (v > 0.5 ? 0 : 1) : v));
    else return;
    e.preventDefault();
  }

  // ---- training-batch view ----
  const byClass: number[][] = cls10.map(() => []);
  for (let i = 0; i < N_HELD; i++) byClass[heldLabel(i)].push(i);
  let seed = $state(1);
  let bScale = $state(5);
  let bShow = $state<'cos' | 'row' | 'col'>('cos');
  const batch = $derived.by(() => {
    const rnd = mulberry32(seed);
    const order = cls10.slice();
    for (let i = 9; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
    return order.slice(0, 8).map((c) => {
      const kk = byClass[c][Math.floor(rnd() * byClass[c].length)];
      const caption = fillTemplate(TEMPLATES[Math.floor(rnd() * TEMPLATES.length)], c);
      return { k: kk, caption, label: c };
    });
  });
  const bImg = $derived(batch.map((b) => heldEmbs()[b.k]));
  const bTxt = $derived(batch.map((b) => textEmbedding(b.caption)!));
  const bCos = $derived(bImg.map((i) => bTxt.map((t) => dot(i, t))));
  const bLoss = $derived(clipLoss(bCos, bScale));
  const bRowP = $derived(bCos.map((r) => softmax(r.map((v) => v * bScale))));
  const bColP = $derived(idx8.map((j) => softmax(bCos.map((r) => r[j] * bScale))));
  const bCell = (i: number, j: number) => (bShow === 'cos' ? f2(bCos[i][j]) : bShow === 'row' ? String(Math.round(bRowP[i][j] * 100)) : String(Math.round(bColP[j][i] * 100)));
  const bShade = (i: number, j: number) => (bShow === 'cos' ? (bCos[i][j] + 1) / 2 : bShow === 'row' ? bRowP[i][j] : bColP[j][i]);
  const bBest = $derived(bCos.filter((r, i) => r.indexOf(Math.max(...r)) === i).length);
  const nsum = $derived(pixels.reduce((s, v) => s + v, 0));
</script>

{#snippet pic(p: number[], cls: string)}
  <svg viewBox="0 0 8 8" class={cls} aria-hidden="true">
    {#each idx8 as r (r)}{#each idx8 as c (c)}
      <rect x={c} y={r} width="1.02" height="1.02" class="px" style={`--a:${p[r * 8 + c].toFixed(3)}`} />
    {/each}{/each}
  </svg>
{/snippet}

<div class="widget cz" data-testid="cz-root" data-view={view} data-src={src} data-k={k} data-mode={String(mode)} data-best={best}
  data-scale={scale} data-ink={nsum.toFixed(2)} role="group" aria-label="Tiny CLIP zero-shot classifier">
  <div class="tabs" role="group" aria-label="View">
    <button type="button" aria-pressed={view === 'zs'} data-testid="cz-view-zs" onclick={() => (view = 'zs')}>Zero-shot classifier</button>
    <button type="button" aria-pressed={view === 'batch'} data-testid="cz-view-batch" onclick={() => (view = 'batch')}>Batch view</button>
  </div>

  {#if view === 'zs'}
    <div class="srcrow" role="group" aria-label="Image source">
      <button type="button" aria-pressed={src === 'held'} data-testid="cz-src-held" onclick={() => (src = 'held')}>Held-out digit</button>
      <button type="button" aria-pressed={src === 'draw'} data-testid="cz-src-draw" onclick={toDraw}>Draw one</button>
    </div>

    <div class="imgrow">
      {#if src === 'held'}
        <div class="imgbox" role="img" aria-label={`Held-out digit number ${k + 1}, true label ${trueLabel}`}>{@render pic(pixels, 'big')}</div>
        <div class="imgctl">
          <p class="meta" data-testid="cz-held-info">Held-out digit <b>{k + 1}</b> of {N_HELD}.<br />True label: <b data-testid="cz-true">{trueLabel}</b></p>
          <div class="btns">
            <button type="button" data-testid="cz-prev" aria-label="Previous digit" onclick={() => showHeld(k - 1)}>‹</button>
            <button type="button" data-testid="cz-next" aria-label="Next digit" onclick={() => showHeld(k + 1)}>›</button>
            <button type="button" data-testid="cz-random" onclick={randomHeld}>Random</button>
          </div>
        </div>
      {:else}
        <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
        <div class="imgbox pad" bind:this={padEl} role="application" tabindex="0" data-testid="cz-pad"
          aria-label="Drawing pad, 8 by 8 cells. Arrow keys move, space or enter toggles a cell."
          onpointerdown={down} onpointermove={move} onpointerup={up} onpointercancel={up} onkeydown={key}>
          <svg viewBox="0 0 8 8" class="big" aria-hidden="true">
            {#each idx8 as r (r)}{#each idx8 as c (c)}
              <rect x={c} y={r} width="1.02" height="1.02" class="px" style={`--a:${pad[r * 8 + c].toFixed(3)}`} />
            {/each}{/each}
            <rect x={cur % 8 + 0.05} y={Math.floor(cur / 8) + 0.05} width="0.9" height="0.9" class="cursor" />
          </svg>
        </div>
        <div class="imgctl">
          <p class="meta" data-testid="cz-pad-info">Draw with finger, mouse or keys.<br />Cell: row {Math.floor(cur / 8) + 1}, column {cur % 8 + 1}, {pad[cur] > 0.5 ? 'ink' : 'blank'}.</p>
          <div class="btns">
            <button type="button" data-testid="cz-clear" onclick={() => (pad = pad.map(() => 0))}>Clear</button>
          </div>
        </div>
      {/if}
    </div>

    <div class="tmpl" role="group" aria-label="Prompt template">
      <span class="lab">Prompt template</span>
      <div class="chips">
        {#each TEMPLATES as t, i (i)}
          <button type="button" aria-pressed={mode === i} data-testid={`cz-tmpl-${i}`} onclick={() => setTemplate(i)}>{t}</button>
        {/each}
        <button type="button" aria-pressed={mode === 'ens'} data-testid="cz-tmpl-ens" onclick={setEnsemble}>Ensemble of all six</button>
      </div>
    </div>

    <div class="tsl">
      <label for="cz-scale"><span>Logit scale (1 ÷ temperature)</span><output for="cz-scale" data-testid="cz-scale-out">{scale.toFixed(1)}</output></label>
      <input id="cz-scale" type="range" min="1" max="100" step="0.1" bind:value={scale} data-testid="cz-scale" />
      <div class="btns"><button type="button" data-testid="cz-scale-reset" onclick={() => (scale = LOGIT_SCALE)}>Use the learned value ({LOGIT_SCALE.toFixed(1)})</button></div>
    </div>

    <div class="rows" data-testid="cz-rows">
      <div class="head" aria-hidden="true"><span>Class prompt</span><span>cosine</span><span>probability</span></div>
      {#each cls10 as c (c)}
        <div class="crow" class:win={c === best} data-testid={`cz-row-${c}`} data-cos={cos[c] === null ? '' : cos[c]!.toFixed(4)} data-prob={probs[c] === null ? '' : probs[c]!.toFixed(4)}>
          <div class="inrow">
            <span class="cnum" aria-hidden="true">{c}</span>
            <input type="text" value={prompts[c]} readonly={mode === 'ens'} aria-label={`Prompt for class ${c}`} data-testid={`cz-in-${c}`}
              oninput={(e) => edit(c, (e.currentTarget as HTMLInputElement).value)} autocomplete="off" autocapitalize="off" spellcheck="false" />
            {#if c === best}<span class="mark" data-testid={`cz-win-${c}`}>✓ best</span>{/if}
          </div>
          {#if mode === 'ens'}
            <p class="warn small">Average of the six templates for “{WORDS[c]}”.</p>
          {:else if parsed[c].unknown.length}
            <p class="warn" data-testid={`cz-unk-${c}`}>Unknown {parsed[c].unknown.length === 1 ? 'word' : 'words'}, ignored: {parsed[c].unknown.join(', ')}</p>
          {/if}
          {#if cos[c] === null}
            <p class="warn" data-testid={`cz-none-${c}`}>No known word in this prompt, so it gets no score.</p>
          {:else}
            <div class="bars">
              <div class="bw"><div class="track cosbar"><i style={`width:${((cos[c]! + 1) / 2) * 100}%`}></i><u></u></div><b>{f2(cos[c]!)}</b></div>
              <div class="bw"><div class="track probbar"><i class:hatch={c === best} style={`width:${probs[c]! * 100}%`}></i></div><b>{pct(probs[c]!)}</b></div>
            </div>
          {/if}
        </div>
      {/each}
    </div>

    <p class="widget-hint">Blue bar: cosine from −1 to 1 (dashed line at 0). Grey bar: softmax probability at the chosen scale.</p>
    <div class="read" role="status" data-testid="cz-readout">
      {#if best >= 0}
        <p data-testid="cz-pred">The model picks <b>{best}</b> (“{prompts[best].trim()}”) with probability <b>{pct(probs[best]!)}</b>{#if trueLabel !== null}; the true label is <b>{trueLabel}</b>, so it is {best === trueLabel ? 'right' : 'wrong'}{/if}.</p>
      {:else}
        <p data-testid="cz-pred">No prompt has a known word yet.</p>
      {/if}
      {#if heldAcc !== null}
        <p data-testid="cz-acc">With these ten prompts, the picks are right for <b>{heldAcc} of {N_HELD}</b> held-out digits ({(heldAcc / N_HELD * 100).toFixed(1)}%).</p>
      {:else}
        <p data-testid="cz-acc">Give all ten classes a prompt with a known word to see the held-out accuracy.</p>
      {/if}
    </div>
  {:else}
    <p class="widget-hint">Eight held-out digits and their captions, one digit of each of eight different classes. Cell (row <i>i</i>, column <i>j</i>) compares image <i>i</i> with caption <i>j</i>. The outlined diagonal holds the real pairs.</p>
    <div class="tabs small" role="group" aria-label="What the cells show">
      <button type="button" aria-pressed={bShow === 'cos'} data-testid="cz-show-cos" onclick={() => (bShow = 'cos')}>Cosine</button>
      <button type="button" aria-pressed={bShow === 'row'} data-testid="cz-show-row" onclick={() => (bShow = 'row')}>Row softmax (%)</button>
      <button type="button" aria-pressed={bShow === 'col'} data-testid="cz-show-col" onclick={() => (bShow = 'col')}>Column softmax (%)</button>
    </div>
    <div class="mat" data-testid="cz-matrix" role="table" aria-label="Similarity matrix, 8 images by 8 captions">
      <div class="mrow mhead" role="row"><span class="corner" role="columnheader"></span>{#each idx8 as j (j)}<span class="ch" role="columnheader">{j + 1}</span>{/each}</div>
      {#each idx8 as i (i)}
        <div class="mrow" role="row">
          <span class="rh" role="rowheader">{@render pic(heldPixels(batch[i].k), 'thumb')}</span>
          {#each idx8 as j (j)}
            <span class="mc" class:diag={i === j} role="cell" data-testid={`cz-cell-${i}-${j}`} style={`--s:${bShade(i, j).toFixed(3)}`}
              aria-label={`image ${i + 1}, caption ${j + 1}: ${bCell(i, j)}`}>{bCell(i, j)}</span>
          {/each}
        </div>
      {/each}
    </div>
    <ol class="caps" data-testid="cz-caps">
      {#each batch as b, j (j)}<li><span class="cn">{j + 1}</span> “{b.caption}”</li>{/each}
    </ol>
    <div class="tsl">
      <label for="cz-bscale"><span>Logit scale (1 ÷ temperature)</span><output for="cz-bscale" data-testid="cz-bscale-out">{bScale.toFixed(1)}</output></label>
      <input id="cz-bscale" type="range" min="1" max="100" step="0.1" bind:value={bScale} data-testid="cz-bscale" />
      <div class="btns">
        <button type="button" data-testid="cz-bscale-reset" onclick={() => (bScale = LOGIT_SCALE)}>Use the learned value ({LOGIT_SCALE.toFixed(1)})</button>
        <button type="button" data-testid="cz-newbatch" onclick={() => (seed = seed + 1)}>New batch</button>
      </div>
    </div>
    <div class="read" role="status" data-testid="cz-loss-read">
      <p>Row losses (image → caption), mean <b data-testid="cz-lrow">{f2(bLoss.rows.reduce((a, b) => a + b, 0) / 8)}</b>:<br /><span class="mono">{bLoss.rows.map(f2).join('  ')}</span></p>
      <p>Column losses (caption → image), mean <b data-testid="cz-lcol">{f2(bLoss.cols.reduce((a, b) => a + b, 0) / 8)}</b>:<br /><span class="mono">{bLoss.cols.map(f2).join('  ')}</span></p>
      <p>Symmetric loss: <b data-testid="cz-loss">{f2(bLoss.loss)}</b>. Guessing at random would give log 8 = 2.08. {bBest} of 8 images have their own caption as the best match.</p>
    </div>
  {/if}
</div>

<style>
  .cz { max-width: 480px; margin-left: auto; margin-right: auto; }
  button { font: inherit; }
  .tabs { display: flex; gap: 4px; margin-bottom: 0.5rem; }
  .tabs button, .srcrow button, .chips button, .btns button { min-height: 40px; padding: 0.2rem 0.6rem; border: 1px solid var(--border, #888); border-radius: 6px; background: var(--bg-elev); color: var(--text); cursor: pointer; font-size: 0.85rem; }
  .tabs button { flex: 1; font-weight: 700; }
  .tabs.small button { font-size: 0.78rem; padding: 0.2rem 0.25rem; }
  button[aria-pressed='true'] { background: var(--accent); color: var(--bg-elev); border-color: var(--accent); }
  button:focus-visible, input:focus-visible, .pad:focus-visible { outline: 3px solid var(--accent); outline-offset: 1px; }
  .srcrow { display: flex; gap: 4px; margin-bottom: 0.5rem; }
  .srcrow button { flex: 1; }
  .imgrow { display: flex; gap: 0.75rem; align-items: center; margin-bottom: 0.5rem; }
  .imgbox { width: 144px; flex: none; }
  .pad { touch-action: none; cursor: crosshair; user-select: none; -webkit-user-select: none; }
  .big { display: block; width: 100%; height: auto; border: 1px solid color-mix(in srgb, var(--text-muted) 60%, transparent); }
  .px { fill: color-mix(in srgb, var(--text) calc(var(--a) * 100%), var(--bg-elev)); }
  .cursor { fill: none; stroke: var(--c-value, #1f6fd1); stroke-width: 0.12; }
  .imgctl { min-width: 0; flex: 1; }
  .meta { margin: 0 0 0.4rem; font-size: 0.88rem; }
  .btns { display: flex; flex-wrap: wrap; gap: 4px; }
  .btns button { min-width: 44px; }
  .lab { display: block; font-size: 0.9rem; font-weight: 600; margin-bottom: 0.2rem; }
  .chips { display: flex; flex-wrap: wrap; gap: 4px; margin-bottom: 0.5rem; }
  .chips button { font-size: 0.8rem; }
  .tsl label { display: flex; justify-content: space-between; gap: 0.75rem; font-size: 0.9rem; font-weight: 600; }
  .tsl output { font-variant-numeric: tabular-nums; font-family: var(--font-mono); font-weight: 700; color: var(--accent); }
  .tsl input[type='range'] { width: 100%; height: 36px; margin: 0; accent-color: var(--accent); cursor: pointer; touch-action: pan-y; }
  .rows { margin: 0.5rem 0; }
  .head { display: grid; grid-template-columns: 1fr 1fr; gap: 0.5rem; font-size: 0.75rem; color: var(--text-muted); padding-left: 1.9rem; }
  .head span:first-child { display: none; }
  .crow { padding: 0.3rem 0.3rem; border-bottom: 1px solid color-mix(in srgb, var(--text-muted) 35%, transparent); border-left: 4px solid transparent; }
  .crow.win { border-left-color: var(--c-good, #18864b); background: color-mix(in srgb, var(--c-good, #18864b) 10%, transparent); }
  .inrow { display: flex; align-items: center; gap: 0.4rem; }
  .cnum { width: 1.2rem; font-weight: 800; text-align: center; font-family: var(--font-mono); }
  .inrow input { flex: 1; min-width: 0; min-height: 36px; font: inherit; font-size: 0.9rem; padding: 0.1rem 0.4rem; border: 1px solid var(--border, #888); border-radius: 6px; background: var(--bg-elev); color: var(--text); }
  .inrow input[readonly] { color: var(--text-muted); }
  .mark { font-size: 0.78rem; font-weight: 800; color: var(--c-good, #18864b); white-space: nowrap; }
  .warn { margin: 0.15rem 0 0 1.6rem; font-size: 0.78rem; color: var(--c-bad, #c62f2f); }
  .warn.small { color: var(--text-muted); }
  .bars { display: grid; grid-template-columns: 1fr 1fr; gap: 0.5rem; margin: 0.25rem 0 0 1.6rem; }
  .bw { display: flex; align-items: center; gap: 0.3rem; min-width: 0; }
  .bw b { font-family: var(--font-mono); font-size: 0.78rem; min-width: 2.9rem; text-align: right; font-variant-numeric: tabular-nums; }
  .track { position: relative; flex: 1; height: 12px; border: 1px solid color-mix(in srgb, var(--text-muted) 70%, transparent); border-radius: 3px; background: var(--bg-elev); overflow: hidden; min-width: 0; }
  .track i { display: block; height: 100%; }
  .cosbar i { background: var(--c-value, #1f6fd1); }
  .cosbar u { position: absolute; left: 50%; top: 0; bottom: 0; width: 0; border-left: 1px dashed var(--text); }
  .probbar i { background: var(--text-muted); }
  .probbar i.hatch { background: repeating-linear-gradient(45deg, var(--c-good, #18864b) 0 4px, color-mix(in srgb, var(--c-good, #18864b) 55%, var(--bg-elev)) 4px 8px); }
  .read { margin: 0.5rem 0; font-size: 0.9rem; }
  .read p { margin: 0.25rem 0; }
  .mono { font-family: var(--font-mono); font-size: 0.8rem; word-spacing: 0; white-space: pre-wrap; }
  .mat { margin: 0.5rem 0; }
  .mrow { display: grid; grid-template-columns: 30px repeat(8, 1fr); gap: 3px; margin-bottom: 3px; align-items: stretch; }
  .ch { text-align: center; font-weight: 700; font-size: 0.8rem; }
  .rh { display: flex; align-items: center; }
  .thumb { width: 28px; height: 28px; border: 1px solid color-mix(in srgb, var(--text-muted) 60%, transparent); }
  .mc { display: flex; align-items: center; justify-content: center; min-height: 30px; font-size: 0.6rem; font-family: var(--font-mono); font-variant-numeric: tabular-nums; border-radius: 3px; overflow: hidden;
    background: color-mix(in srgb, var(--c-value, #1f6fd1) calc(var(--s) * 60%), var(--bg-elev)); color: var(--text); }
  .mc.diag { outline: 2px solid var(--c-good, #18864b); outline-offset: -1px; font-weight: 800; }
  .caps { list-style: none; margin: 0.4rem 0; padding: 0; display: grid; grid-template-columns: 1fr; gap: 0.1rem; font-size: 0.82rem; }
  .cn { display: inline-block; min-width: 1.1rem; font-weight: 800; }
  :global(html[data-lite='true']) .cz * { transition: none; animation: none; }
</style>
