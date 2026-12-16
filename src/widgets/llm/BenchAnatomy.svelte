<script lang="ts">
  // P10.G1: "Benchmark anatomy". One real benchmark item taken apart: the item, the prompt, how the answer is read, and how the
  // scores add up. Every number comes from a stored run of a real small model on the CPU (benchEvalData.json); the scoring rules
  // are recomputed here from the stored log-probabilities and texts. No animation.
  import data from './benchEvalData.json';
  import {
    RULES, LETTERS, shown, questionBlock, prefix, pick, clozeScores, wilson, pct, allCfgs, cfgKey, argmax,
    type Item, type Cfg, type Fmt, type Rule,
  } from './benchEvalFns';

  type Model = { id: string; label: string; cl: Record<string, number[][]>; mc: Record<string, number[][]>; gen: Record<string, string[]> };
  const items = data.items as Item[];
  const shots = data.shots as Item[];
  const models = data.models as Model[];
  const N = items.length;

  let mi = $state(0);
  let fmt = $state<Fmt>('letters');
  let nShots = $state<0 | 5>(0);
  let rev = $state(false);
  let rule = $state<Rule>('logit');
  let ii = $state(data.start as number);

  const model = $derived(models[mi]);
  const genRule = $derived(rule === 'strict' || rule === 'lenient');
  const cfg = $derived<Cfg>({ fmt, shots: nShots, rev: genRule ? false : rev, rule });
  const item = $derived(items[ii]);

  function setFmt(f: Fmt) {
    fmt = f;
    rule = RULES[f][0].id;
    if (f === 'cloze') rev = false;
  }
  function setRule(r: Rule) {
    rule = r;
    if (r === 'strict' || r === 'lenient') rev = false;
  }

  function rowOf(m: Model, c: Cfg, i: number): number[] | string {
    if (c.fmt === 'cloze') return m.cl[String(c.shots)][i];
    if (c.rule === 'strict' || c.rule === 'lenient') return m.gen[String(c.shots)][i];
    return m.mc[`${c.shots}${c.rev ? 'r' : 'o'}`][i];
  }
  function correctOf(m: Model, c: Cfg, i: number): { ok: boolean; got: number } {
    const sh = shown(items[i], c.rev);
    const got = pick(rowOf(m, c, i), sh.c, c);
    return { ok: got === sh.key, got };
  }
  function accOf(m: Model, c: Cfg): { k: number; none: number; flags: boolean[] } {
    let k = 0, none = 0;
    const flags: boolean[] = [];
    for (let i = 0; i < N; i++) {
      const r = correctOf(m, c, i);
      if (r.ok) k++;
      if (r.got < 0) none++;
      flags.push(r.ok);
    }
    return { k, none, flags };
  }

  const acc = $derived(accOf(model, cfg));
  const ci = $derived(wilson(acc.k, N));
  const here = $derived(correctOf(model, cfg, ii));
  const sh = $derived(shown(item, cfg.rev));
  const row = $derived(rowOf(model, cfg, ii));
  const preText = $derived(prefix(shots, fmt, nShots));
  const block = $derived(questionBlock(item.q, sh.c, fmt));
  const scores = $derived(fmt === 'cloze' ? clozeScores(row as number[], sh.c, rule) : null);
  const ruleNote = $derived(RULES[fmt].find((r) => r.id === rule)!.note);

  const cfgs = allCfgs();
  const spread = $derived(cfgs.map((c) => ({ c, a: accOf(model, c).k / N })));
  const lo = $derived(Math.min(...spread.map((s) => s.a)));
  const hi = $derived(Math.max(...spread.map((s) => s.a)));
  const key = $derived(cfgKey(cfg));

  const vis = (s: string) => s.replace(/\n/g, '⏎\n');
  const f2 = (x: number) => x.toFixed(2);
  function step(d: number) { ii = (ii + d + N) % N; }
  function jump(e: Event) {
    const v = Number((e.currentTarget as HTMLInputElement).value);
    if (Number.isFinite(v)) ii = Math.min(N, Math.max(1, Math.round(v))) - 1;
  }

  const CW = 11, COLS = 20;
  const cellX = (i: number) => (i % COLS) * CW + 1;
  const cellY = (i: number) => Math.floor(i / COLS) * CW + 1;
  const SW = 320, SL = 58, SR = 8;
  const ax = (v: number) => SL + v * (SW - SL - SR);
  const rowY = (c: Cfg) => (c.fmt === 'cloze' ? 14 : c.rule === 'logit' ? 38 : 62);
</script>

<div class="ba" data-testid="ba-root" data-key={key} data-model={model.id}>
  <div class="ba-ctl" role="group" aria-label="Settings">
    <div class="ba-g"><span class="ba-l" id="ba-lm">Model</span>
      <div class="ba-row" role="group" aria-labelledby="ba-lm">
        {#each models as m, k (m.id)}
          <button type="button" class="ba-b" aria-pressed={mi === k} data-testid={`ba-model-${m.id}`} onclick={() => (mi = k)}>{m.label}</button>
        {/each}
      </div>
      {#if model.id.includes('instruct')}<p class="ba-cap">Run on plain text, not the chat template this model was tuned on.</p>{/if}
    </div>
    <div class="ba-g"><span class="ba-l" id="ba-lf">Prompt format</span>
      <div class="ba-row" role="group" aria-labelledby="ba-lf">
        <button type="button" class="ba-b" aria-pressed={fmt === 'letters'} data-testid="ba-fmt-letters" onclick={() => setFmt('letters')}>Lettered options</button>
        <button type="button" class="ba-b" aria-pressed={fmt === 'cloze'} data-testid="ba-fmt-cloze" onclick={() => setFmt('cloze')}>Answer text only</button>
      </div>
    </div>
    <div class="ba-g"><span class="ba-l" id="ba-ls">Solved examples in the prompt</span>
      <div class="ba-row" role="group" aria-labelledby="ba-ls">
        <button type="button" class="ba-b" aria-pressed={nShots === 0} data-testid="ba-shots-0" onclick={() => (nShots = 0)}>None (zero-shot)</button>
        <button type="button" class="ba-b" aria-pressed={nShots === 5} data-testid="ba-shots-5" onclick={() => (nShots = 5)}>Five (5-shot)</button>
      </div>
    </div>
    <div class="ba-g"><span class="ba-l" id="ba-lr">How the answer is read</span>
      <div class="ba-row" role="group" aria-labelledby="ba-lr">
        {#each RULES[fmt] as r (r.id)}
          <button type="button" class="ba-b" aria-pressed={rule === r.id} data-testid={`ba-rule-${r.id}`} onclick={() => setRule(r.id)}>{r.label}</button>
        {/each}
      </div>
    </div>
    {#if fmt === 'letters'}
      <div class="ba-g"><span class="ba-l" id="ba-lo">Order of the options</span>
        <div class="ba-row" role="group" aria-labelledby="ba-lo">
          <button type="button" class="ba-b" aria-pressed={!cfg.rev} disabled={genRule} data-testid="ba-order-orig" onclick={() => (rev = false)}>As in the dataset</button>
          <button type="button" class="ba-b" aria-pressed={cfg.rev} disabled={genRule} data-testid="ba-order-rev" onclick={() => (rev = true)}>Reversed</button>
        </div>
        {#if genRule}<p class="ba-cap">Generation was run in the original order only.</p>{/if}
      </div>
    {/if}
  </div>

  <div class="ba-nav" role="group" aria-label="Choose an item">
    <button type="button" class="ba-b ba-sq" aria-label="Previous item" data-testid="ba-prev" onclick={() => step(-1)}>‹</button>
    <label class="ba-num">Item <input type="number" min="1" max={N} value={ii + 1} onchange={jump} data-testid="ba-item" inputmode="numeric" /> of {N}</label>
    <button type="button" class="ba-b ba-sq" aria-label="Next item" data-testid="ba-next" onclick={() => step(1)}>›</button>
  </div>

  <section class="ba-card" aria-labelledby="ba-h1">
    <h4 id="ba-h1"><span class="ba-n" aria-hidden="true">1</span> The item</h4>
    <p class="ba-q" data-testid="ba-question">{item.q}</p>
    <ol class="ba-opts" data-testid="ba-options">
      {#each item.c as t, j (j)}
        <li class:ba-key={j === item.a}><b>{LETTERS[j]}</b> {t}{#if j === item.a} <span class="ba-tag">key</span>{/if}</li>
      {/each}
    </ol>
  </section>

  <section class="ba-card" aria-labelledby="ba-h2">
    <h4 id="ba-h2"><span class="ba-n" aria-hidden="true">2</span> The prompt the model reads</h4>
    {#if nShots > 0}
      <details class="ba-det">
        <summary>{nShots} solved examples come first ({preText.length.toLocaleString('en-US')} characters)</summary>
        <pre class="ba-pre" data-testid="ba-shots-text">{vis(preText)}</pre>
      </details>
    {/if}
    <pre class="ba-pre ba-live" data-testid="ba-prompt">{vis(block)}</pre>
    <p class="ba-cap">{fmt === 'cloze' ? 'Each answer text is scored after “Answer:”, one at a time.' : 'The model is asked what follows “Answer:”.'} ⏎ = line break.</p>
  </section>

  <section class="ba-card" aria-labelledby="ba-h3">
    <h4 id="ba-h3"><span class="ba-n" aria-hidden="true">3</span> What the model returns, and how it is read</h4>
    <p class="ba-cap" data-testid="ba-rulenote">{ruleNote}</p>
    {#if fmt === 'cloze' && scores}
      {@const r = row as number[]}
      <table class="ba-tab" data-testid="ba-table">
        <thead><tr><th scope="col">Option</th><th scope="col">Log-prob</th><th scope="col">Tokens</th><th scope="col">Chars</th><th scope="col">Score</th></tr></thead>
        <tbody>
          {#each [0, 1, 2, 3] as j (j)}
            <tr class:ba-pickrow={j === here.got}>
              <th scope="row">{LETTERS[j]}</th><td>{f2(r[j])}</td><td>{r[4 + j]}</td><td>{sh.c[j].length}</td><td><b>{f2(scores[j])}</b>{#if j === here.got} ◀{/if}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    {:else if !genRule}
      {@const r = row as number[]}
      <table class="ba-tab" data-testid="ba-table">
        <thead><tr><th scope="col">Letter</th><th scope="col">Log-prob of the letter</th></tr></thead>
        <tbody>
          {#each [0, 1, 2, 3] as j (j)}
            <tr class:ba-pickrow={j === argmax(r)}><th scope="row">{LETTERS[j]}</th><td><b>{f2(r[j])}</b>{#if j === argmax(r)} ◀{/if}</td></tr>
          {/each}
        </tbody>
      </table>
    {:else}
      <p class="ba-cap">The model wrote (⏎ = line break):</p>
      <pre class="ba-pre ba-gen" data-testid="ba-gen">{(row as string) === '' ? '(nothing: the first token was the end of the answer)' : vis(row as string)}</pre>
    {/if}
    <p class="ba-res" data-ok={here.ok} data-testid="ba-readout">
      <span aria-hidden="true">{here.ok ? '✓' : '✕'}</span>
      Read as {here.got < 0 ? 'nothing (no letter found)' : LETTERS[here.got]}; the key is {LETTERS[sh.key]}. {here.ok ? 'Counted correct.' : 'Counted wrong.'}
    </p>
  </section>

  <section class="ba-card" aria-labelledby="ba-h4">
    <h4 id="ba-h4"><span class="ba-n" aria-hidden="true">4</span> The score over {N} items</h4>
    <p class="ba-big" data-testid="ba-acc"><b>{pct(acc.k / N)}%</b> <span>({acc.k} of {N} right)</span></p>
    <p class="ba-cap" data-testid="ba-ci">95% interval (Wilson): {pct(ci[0], 1)}% to {pct(ci[1], 1)}%. Guessing gives 25%.{#if acc.none > 0}{' '}No letter could be read in {acc.none} items.{/if}{' '}Filled green: correct. Hollow red: wrong. Outlined: the item above.</p>
    <svg class="ba-strip" viewBox={`0 0 ${COLS * CW + 2} ${(N / COLS) * CW + 2}`} role="img" aria-label={`${acc.k} of ${N} items counted correct, shown as a grid of filled and hollow squares`}>
      {#each acc.flags as ok, i (i)}
        <rect x={cellX(i)} y={cellY(i)} width={CW - 2} height={CW - 2} rx="1.5" class={ok ? 'ba-cok' : 'ba-cbad'} class:ba-cur={i === ii} />
      {/each}
    </svg>
  </section>

  <section class="ba-card" aria-labelledby="ba-h5">
    <h4 id="ba-h5">Same model, other settings</h4>
    <svg class="ba-spread" viewBox={`0 0 ${SW} 84`} role="img" aria-label={`Accuracy of ${model.label} under ${spread.length} settings, from ${pct(lo, 0)} percent to ${pct(hi, 0)} percent`} data-testid="ba-spread">
      {#each [0, 0.25, 0.5, 0.75, 1] as t (t)}
        <line x1={ax(t)} x2={ax(t)} y1="4" y2="74" class={t === 0.25 ? 'ba-chance' : 'ba-grid'} />
        <text x={ax(t)} y="83" text-anchor="middle" class="ba-t">{t * 100}</text>
      {/each}
      <text x="2" y="17" class="ba-t">answer text</text>
      <text x="2" y="41" class="ba-t">letter logits</text>
      <text x="2" y="65" class="ba-t">generated</text>
      {#each spread as s (cfgKey(s.c))}
        {@const cx = ax(s.a)}
        {@const cy = rowY(s.c) + (s.c.shots === 5 ? 5 : -3)}
        {#if s.c.shots === 5}
          <rect x={cx - 3.5} y={cy - 3.5} width="7" height="7" class="ba-d5" class:ba-here={cfgKey(s.c) === key} />
        {:else}
          <circle {cx} {cy} r="4" class="ba-d0" class:ba-here={cfgKey(s.c) === key} />
        {/if}
      {/each}
    </svg>
    <p class="ba-cap" data-testid="ba-range">{model.label}: {pct(lo, 1)}% to {pct(hi, 1)}% over {spread.length} settings. Circle: zero-shot. Square: 5-shot. Dashed: guessing. Outlined: the setting above.</p>
  </section>
</div>

<style>
  .ba { max-width: 36rem; margin-inline: auto; display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.55rem; font-size: 0.84rem; }
  .ba > * { min-width: 0; }
  .ba-ctl { display: grid; gap: 0.45rem; }
  .ba-g { display: grid; gap: 0.15rem; }
  .ba-l { font-weight: 700; font-size: 0.78rem; color: var(--text-muted); }
  .ba-row { display: flex; flex-wrap: wrap; gap: 0.3rem; }
  .ba-b { min-height: 44px; padding: 0.2rem 0.6rem; font: 600 0.8rem var(--font-body, inherit); color: var(--text); background: var(--bg-elev); border: 1px solid var(--border); border-radius: var(--radius-sm); cursor: pointer; text-align: center; }
  .ba-b[aria-pressed='true'] { border-color: var(--accent); box-shadow: inset 0 0 0 1px var(--accent); background: var(--accent-soft); }
  .ba-b:disabled { opacity: 0.5; cursor: not-allowed; }
  .ba-b:focus-visible, .ba-num input:focus-visible, .ba-det summary:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .ba-sq { min-width: 44px; font-size: 1.2rem; }
  .ba-nav { display: flex; align-items: center; justify-content: space-between; gap: 0.4rem; }
  .ba-num { display: flex; align-items: center; gap: 0.35rem; font-weight: 600; }
  .ba-num input { width: 4.2rem; min-height: 44px; box-sizing: border-box; padding: 0.2rem 0.3rem; font: 600 0.9rem var(--font-mono); color: var(--text); background: var(--bg); border: 1px solid var(--border); border-radius: var(--radius-sm); text-align: center; }
  .ba-card { border: 1px solid var(--border); border-radius: var(--radius-sm); padding: 0.4rem 0.55rem 0.45rem; background: var(--bg-elev); display: grid; gap: 0.3rem; }
  .ba-card h4 { margin: 0; font-size: 0.9rem; display: flex; gap: 0.4rem; align-items: center; }
  .ba-n { display: inline-grid; place-items: center; width: 1.4rem; height: 1.4rem; border-radius: 50%; border: 2px solid var(--c-value); font-size: 0.78rem; color: var(--c-value); flex: none; }
  .ba-q { margin: 0; font-weight: 600; }
  .ba-opts { margin: 0; padding: 0; list-style: none; display: grid; gap: 0.2rem; }
  .ba-opts li { padding: 0.1rem 0.4rem; border-radius: 4px; border: 1px solid transparent; overflow-wrap: anywhere; }
  .ba-opts li.ba-key { border-color: var(--c-good); background: color-mix(in srgb, var(--c-good) 12%, var(--bg-elev)); }
  .ba-tag { margin-left: 0.35rem; font-size: 0.7rem; font-weight: 700; color: var(--c-good); border: 1px solid var(--c-good); border-radius: 3px; padding: 0 0.25rem; }
  .ba-cap { margin: 0; color: var(--text-muted); font-size: 0.78rem; }
  .ba-pre { margin: 0; padding: 0.35rem 0.45rem; font: 0.74rem/1.4 var(--font-mono); white-space: pre-wrap; overflow-wrap: anywhere; background: var(--bg); border: 1px solid var(--border); border-radius: 4px; max-height: 16rem; overflow: auto; }
  .ba-live { border-color: var(--c-value); }
  .ba-det summary { cursor: pointer; font-weight: 600; min-height: 36px; display: flex; align-items: center; }
  .ba-tab { width: 100%; border-collapse: collapse; font-size: 0.8rem; }
  .ba-tab th, .ba-tab td { padding: 0.12rem 0.3rem; text-align: right; border-bottom: 1px solid var(--border); font-family: var(--font-mono); background: transparent; }
  .ba-tab thead th { font-family: var(--font-body, inherit); font-size: 0.7rem; color: var(--text-muted); }
  .ba-tab tbody th { text-align: left; }
  .ba-tab .ba-pickrow { background: color-mix(in srgb, var(--c-value) 14%, var(--bg-elev)); }
  .ba-res { margin: 0; padding: 0.3rem 0.5rem; font-weight: 700; border: 2px solid var(--c-bad); border-radius: var(--radius-sm); }
  .ba-res[data-ok='true'] { border-color: var(--c-good); }
  .ba-big { margin: 0; font-size: 1.1rem; }
  .ba-big span { font-size: 0.82rem; color: var(--text-muted); }
  .ba-strip { width: 100%; max-width: 15rem; height: auto; }
  .ba-cok { fill: color-mix(in srgb, var(--c-good) 70%, var(--bg)); stroke: var(--c-good); stroke-width: 1; }
  .ba-cbad { fill: none; stroke: var(--c-bad); stroke-width: 1; }
  .ba-cur { stroke: var(--text); stroke-width: 2.4; }
  .ba-spread { width: 100%; height: auto; }
  .ba-grid { stroke: var(--c-grid); stroke-width: 1; }
  .ba-chance { stroke: var(--c-axis); stroke-width: 1.2; stroke-dasharray: 3 2; }
  .ba-t { font-size: 8.5px; fill: var(--text-muted); }
  .ba-d0 { fill: color-mix(in srgb, var(--c-value) 55%, var(--bg)); stroke: var(--c-value); stroke-width: 1; }
  .ba-d5 { fill: color-mix(in srgb, var(--c-second) 55%, var(--bg)); stroke: var(--c-second); stroke-width: 1; }
  .ba-here { stroke: var(--text); stroke-width: 2.2; }
</style>
