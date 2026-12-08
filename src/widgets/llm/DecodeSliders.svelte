<script lang="ts">
  // P10.A5 signature widget: sliders for temperature, top-k, top-p, min-p and a repetition penalty reshape the next-token
  // distribution of GPT-2 small (real logits, rounded to 0.01) over its whole vocabulary of 50,257 tokens.
  // Order of operations (as in Hugging Face transformers 4.57): repetition penalty, temperature, top-k, top-p, min-p.
  import Slider from '../kit/Slider.svelte';
  import { mulberry32 } from '../probability/dice';
  import { PROMPTS, VOCAB, DEFAULTS, run, draw, fmtP, showTok, type Opts } from './decodeFns';

  const PRESETS = [
    { key: 'sure', label: 'Confident' },
    { key: 'mid', label: 'Medium' },
    { key: 'open', label: 'Open' },
  ];
  const KOFF = 101;

  let pi = $state(1);
  let T = $state(1);
  let kS = $state(KOFF);
  let p = $state(1);
  let minp = $state(0);
  let theta = $state(1);
  let seen = $state<number[]>([]);
  let seed = $state(1);
  let result = $state('');
  let drawBtn: HTMLButtonElement | undefined = $state();

  const pr = $derived(PROMPTS[pi]);
  const opts = $derived<Opts>({ T, k: kS >= KOFF ? 0 : kS, p, minp, theta, seen });
  const res = $derived(run(pr, opts));
  const base = $derived(run(pr, DEFAULTS));
  const scale = $derived(Math.max(0.0001, ...base.named, base.other, ...res.named, res.other));
  const nOther = $derived(VOCAB - pr.named.length);
  const keptOther = $derived(res.kept - res.named.filter((x) => x > 0).length);
  const anyCut = $derived(res.kept < VOCAB);

  const tLabel = (v: number) => (v === 0 ? '0 (greedy)' : v.toFixed(2));
  const kLabel = (v: number) => (v >= KOFF ? 'off' : String(v));
  const pLabel = (v: number) => (v >= 1 ? 'off' : v.toFixed(2));
  const mLabel = (v: number) => (v <= 0 ? 'off' : v.toFixed(2));
  const rLabel = (v: number) => (v <= 1 ? 'off' : v.toFixed(2));
  const n0 = (x: number) => x.toLocaleString('en-US');
  const w = (x: number) => `${Math.max(x / scale, x > 0 ? 0.004 : 0) * 100}%`;

  function setPrompt(i: number) {
    pi = i;
    seen = [];
    result = '';
  }
  function toggleSeen(i: number) {
    seen = seen.includes(i) ? seen.filter((x) => x !== i) : [...seen, i];
    result = '';
  }
  function reset() {
    T = 1; kS = KOFF; p = 1; minp = 0; theta = 1; seen = []; result = '';
  }
  function setSeed(v: number) {
    seed = Number.isFinite(v) ? Math.min(99999, Math.max(0, Math.floor(Math.abs(v)))) : 1;
    result = '';
  }
  const nameOfRank = (rank: number) => {
    const lab = res.labels[rank];
    return lab >= 0 ? `“${showTok(pr.named[lab][0])}”` : `another token (rank ${n0(rank + 1)})`;
  };
  function drawOne() {
    seed = seed >= 99999 ? 1 : seed + 1;
    const u = mulberry32(seed)();
    const rank = draw(res, u);
    result = `Seed ${seed}, u = ${u.toFixed(4)}: drew ${nameOfRank(rank)}, with probability ${fmtP(res.pm[rank])}.`;
    drawBtn?.focus();
  }
  function drawMany() {
    const rng = mulberry32(seed);
    const counts = new Array<number>(pr.named.length).fill(0);
    let other = 0;
    const N = 1000;
    for (let i = 0; i < N; i++) {
      const lab = res.labels[draw(res, rng())];
      if (lab >= 0) counts[lab]++;
      else other++;
    }
    const top = counts.map((c, i) => [i, c] as const).filter((x) => x[1] > 0).sort((a, b) => b[1] - a[1] || a[0] - b[0]).slice(0, 4);
    const parts = top.map(([i, c]) => `“${showTok(pr.named[i][0])}” ${c}`);
    parts.push(`all other tokens ${other}`);
    result = `1000 draws, seed ${seed}: ${parts.join(', ')}.`;
  }
</script>

<div class="widget dc" data-testid="dc-root" data-prompt={pr.key} data-kept={res.kept} data-bits={res.bits} data-keptmass={res.keptMass} data-other={res.other} data-named={JSON.stringify(res.named)}>
  <div class="widget-row" role="group" aria-label="Prompt">
    {#each PRESETS as pre, i (pre.key)}
      <button type="button" class="btn btn-small" class:active={pi === i} aria-pressed={pi === i} data-testid={`dc-preset-${pre.key}`} onclick={() => setPrompt(i)}>{pre.label}</button>
    {/each}
  </div>
  <p class="prompt">GPT-2 small reads <b data-testid="dc-prompt">“{pr.prompt}”</b> and scores every token for what comes next.</p>

  <div class="ctl">
    <Slider label="Temperature T" bind:value={T} min={0} max={2} step={0.05} format={tLabel} />
    <Slider label="Top-k (keep the k best tokens)" bind:value={kS} min={1} max={KOFF} step={1} format={kLabel} />
    <Slider label="Top-p (keep a mass of p)" bind:value={p} min={0.05} max={1} step={0.01} format={pLabel} />
    <Slider label="Min-p (threshold relative to the best)" bind:value={minp} min={0} max={0.5} step={0.01} format={mLabel} />
    <Slider label="Repetition penalty θ" bind:value={theta} min={1} max={2} step={0.01} format={rLabel} />
  </div>
  <div class="widget-row">
    <button type="button" class="btn btn-small" data-testid="dc-reset" onclick={reset}>Reset</button>
    <span class="note">Press a token to mark it as already in the text (↻); the repetition penalty acts only on marked tokens.</span>
  </div>

  <div class="bars" data-testid="dc-bars" role="group" aria-label="Probability of each of the 12 most likely tokens and of all other tokens, after the settings">
    {#each pr.named as nm, i (i)}
      <button type="button" class="row" class:cut={res.named[i] === 0} aria-pressed={seen.includes(i)} data-testid="dc-row" data-tok={nm[0]} data-p={res.named[i]} data-seen={seen.includes(i) ? 1 : 0}
        aria-label={`${nm[0].trim() || nm[0]}: probability ${fmtP(res.named[i])}${res.named[i] === 0 ? ', cut' : ''}. Press to mark it as already in the text.`} onclick={() => toggleSeen(i)}>
        <span class="mk" aria-hidden="true">{seen.includes(i) ? '↻' : ''}</span>
        <span class="wd">{showTok(nm[0])}</span>
        <span class="bar"><b style={`width:${w(base.named[i])}`}></b><i style={`width:${w(res.named[i])}`}></i></span>
        <span class="pv">{res.named[i] === 0 ? '✕ cut' : fmtP(res.named[i])}</span>
      </button>
    {/each}
    <div class="row rest" data-testid="dc-other" data-p={res.other}>
      <span class="mk"></span>
      <span class="wd" title={`${n0(nOther)} tokens`}>others</span>
      <span class="bar"><b style={`width:${w(base.other)}`}></b><i style={`width:${w(res.other)}`}></i></span>
      <span class="pv">{res.other === 0 ? '✕ cut' : fmtP(res.other)}</span>
    </div>
  </div>
  <p class="key"><span class="sw sw-ghost" aria-hidden="true"></span> model’s own probability <span class="sw sw-fin" aria-hidden="true"></span> after the settings. ␣ marks a leading space.</p>

  <p class="read" data-testid="dc-read" role="status">
    Tokens that can still be drawn: <b data-testid="dc-kept-text">{n0(res.kept)}</b> of {n0(VOCAB)}{anyCut ? ` (${n0(keptOther)} of them among the others)` : ' (some with almost no probability)'}.
    Probability that the cutting kept, before renormalising: <b data-testid="dc-keptmass-text">{res.keptMass.toFixed(3)}</b>.
    Entropy of the result: <b data-testid="dc-bits-text">{res.bits.toFixed(2)}</b> bits.
  </p>

  <div class="widget-row">
    <label class="seed">Seed <input type="number" min="0" max="99999" step="1" value={seed} data-testid="dc-seed" onchange={(e) => setSeed(e.currentTarget.valueAsNumber)} /></label>
    <button type="button" class="btn btn-small btn-primary" data-testid="dc-draw" bind:this={drawBtn} onclick={drawOne}>Draw one token</button>
    <button type="button" class="btn btn-small" data-testid="dc-draw-many" onclick={drawMany}>Draw 1000</button>
  </div>
  <p class="read" data-testid="dc-result" aria-live="polite">{result}</p>
  <p class="widget-hint">Data: GPT-2 small logits after the prompt, rounded to 0.01, over all {n0(VOCAB)} tokens. Tokens with equal rounded logits tie, and a top-k cut keeps tied tokens in a fixed order. In the same browser the same seed gives the same draw.</p>
</div>

<style>
  .dc .widget-row .active { border-color: var(--accent); background: var(--accent-soft); }
  .dc .btn:focus-visible, .dc .row:focus-visible, .dc input:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .prompt { margin: 0.4rem 0; font-size: 0.92rem; overflow-wrap: anywhere; }
  .ctl { display: grid; gap: 0.35rem; margin: 0.5rem 0; }
  .note { font-size: 0.82rem; color: var(--text-muted); }
  .bars { display: grid; gap: 3px; margin-top: 0.5rem; }
  .row { display: grid; grid-template-columns: 0.9rem 6.2rem minmax(2rem, 1fr) 3.6rem; align-items: center; gap: 0.35rem; width: 100%; min-height: 34px; padding: 0 0.35rem; font: inherit; font-size: 0.85rem; text-align: left; color: var(--text); background: transparent; border: 1px solid var(--border); border-radius: 6px; }
  button.row { cursor: pointer; }
  button.row:hover { background: var(--accent-soft); }
  button.row[aria-pressed='true'] { border-color: var(--c-second); }
  .row.rest { border-style: dashed; color: var(--text-muted); }
  .row.cut .wd { text-decoration: line-through; color: var(--text-muted); }
  .mk { color: var(--c-second); font-weight: 700; text-align: center; }
  .wd { font-family: var(--font-mono); font-size: 0.8rem; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .bar { position: relative; display: block; height: 16px; background: var(--c-grid); border-radius: 3px; overflow: hidden; }
  .bar b { position: absolute; left: 0; top: 0; bottom: 0; border: 1.5px solid var(--c-neutral); border-radius: 3px; box-sizing: border-box; background: transparent; transition: width 0.12s; }
  .bar i { position: absolute; left: 0; top: 4px; bottom: 4px; background: var(--c-value); border-radius: 2px; transition: width 0.12s; }
  .pv { font-variant-numeric: tabular-nums; font-family: var(--font-mono); font-size: 0.76rem; text-align: right; white-space: nowrap; }
  .key { font-size: 0.8rem; color: var(--text-muted); margin: 0.5rem 0; }
  .sw { display: inline-block; width: 0.9rem; height: 0.7rem; vertical-align: -0.05rem; border-radius: 2px; }
  .sw-ghost { border: 2px solid var(--c-neutral); background: var(--c-grid); }
  .sw-fin { background: var(--c-value); }
  .read { margin: 0.45rem 0; font-size: 0.88rem; overflow-wrap: anywhere; }
  .seed { display: inline-flex; align-items: center; gap: 0.4rem; font-size: 0.85rem; font-weight: 600; }
  .seed input { width: 5.2rem; min-height: 36px; padding: 0 0.4rem; font-size: 0.9rem; border: 1px solid var(--border); border-radius: 6px; background: var(--bg); color: var(--text); }
  :global(html[data-lite='true']) .dc * { transition: none; animation: none; }
</style>
