<script lang="ts">
  // P10.E1: step through constrained decoding with REAL numbers from SmolLM2-135M-Instruct (greedy, precomputed).
  // At every step: the model's own top 5 tokens, which of them the grammar allows, and the top 5 after the mask.
  import data from './promptMaskTraces.json';
  import Slider from '../kit/Slider.svelte';
  import { visible } from './promptPlaygroundFns';

  type Tok = [string, number, number]; // token, probability, 1 if allowed
  interface Step { c: string; top: Tok[]; mass: number; na: number; topm: [string, number][] }
  interface Trace { id: string; name: string; user: string; free: string; steps: Step[] }
  const traces = data.traces as unknown as Trace[];
  const vocab = data.meta.vocab as number;

  let ti = $state(0);
  let step = $state(1);
  const tr = $derived(traces[ti]);
  const N = $derived(tr.steps.length);
  const s = $derived(tr.steps[Math.min(step, N) - 1]);
  const soFar = $derived(tr.steps.slice(0, step - 1).map((x) => x.c).join(''));
  const changed = $derived(s.top[0][2] === 0);
  const p = (x: number) => (x >= 0.99995 ? '100%' : x < 0.0001 ? '<0.01%' : x < 0.01 || x > 0.99 ? `${(x * 100).toFixed(2)}%` : `${(x * 100).toFixed(1)}%`);
  function pick(i: number) {
    ti = i;
    step = 1;
  }
  const label = $derived(
    `Step ${step} of ${N}. The model alone prefers ${s.top[0][0] === '<end>' ? 'the end token' : visible(s.top[0][0])}. ${s.na} of ${vocab} tokens are allowed, holding ${p(s.mass)} of the probability. The decoder picks ${s.c === '<end>' ? 'the end token' : visible(s.c)}.`
  );
</script>

<div class="widget pm" data-testid="pm-root" data-trace={tr.id} data-step={step} data-n={N} data-changed={changed}>
  <p class="widget-title">Constrained decoding, one token at a time</p>
  <p class="sim" data-testid="pm-note"><b>Real model, pre-computed.</b> SmolLM2-135M-Instruct, greedy. The grammar is a small finite-state machine written for this lesson.</p>
  <div class="widget-row" role="group" aria-label="Example">
    {#each traces as t, i (t.id)}
      <button type="button" class="btn btn-small" class:active={ti === i} aria-pressed={ti === i} data-testid={`pm-trace-${t.id}`} onclick={() => pick(i)}>{t.name}</button>
    {/each}
  </div>
  <p class="lab2">User message</p>
  <div class="box" data-testid="pm-user" tabindex="0" role="region" aria-label="User message"><pre>{tr.user}</pre></div>
  <p class="lab2">Without a mask the model wrote (greedy)</p>
  <div class="box" data-testid="pm-free" tabindex="0" role="region" aria-label="Unconstrained output"><pre>{tr.free}</pre></div>

  <div class="stepbox"><Slider label="Step" value={step} min={1} max={N} step={1} digits={0} format={(x) => `${x} of ${N}`} oninput={(x) => (step = x)} /></div>
  <p class="lab2">Text built so far under the mask</p>
  <div class="box so" data-testid="pm-sofar"><pre>{soFar === '' ? '(nothing yet)' : soFar}<span class="cur">▌</span></pre></div>

  <p class="lab2">The model alone: its top 5 tokens</p>
  <ul class="bars" data-testid="pm-top" aria-label="Top five tokens before the mask">
    {#each s.top as t, i (i)}
      <li class:blocked={t[2] === 0}>
        <span class="tok">{visible(t[0])}</span>
        <span class="bar"><span class="fill" style={`width:${Math.max(1, t[1] * 100)}%`}></span></span>
        <span class="pv">{p(t[1])}</span>
        <span class="mark">{t[2] === 1 ? '✓ allowed' : '✗ blocked'}</span>
      </li>
    {/each}
  </ul>
  <p class="facts" data-testid="pm-facts"><b data-testid="pm-na">{s.na}</b> of {vocab.toLocaleString('en-US')} tokens are allowed here. They hold <b data-testid="pm-mass">{p(s.mass)}</b> of the model's probability.</p>

  <p class="lab2">After the mask and renormalising: top 5</p>
  <ul class="bars" data-testid="pm-topm" aria-label="Top five tokens after the mask">
    {#each s.topm as t, i (i)}
      <li>
        <span class="tok">{visible(t[0])}</span>
        <span class="bar"><span class="fill after" style={`width:${Math.max(1, t[1] * 100)}%`}></span></span>
        <span class="pv">{p(t[1])}</span>
        <span class="mark">{i === 0 ? '← picked' : ''}</span>
      </li>
    {/each}
  </ul>
  <p class="status" data-testid="pm-status" aria-live="polite">{changed ? 'The mask changed the choice: the model alone would have picked a blocked token.' : 'The model alone would have picked the same token.'}</p>
  <p class="sr">{label}</p>
  <p class="widget-hint">Spaces are shown as ␣ and new lines as ↵. Probabilities are the softmax of the model's logits, before and after setting the blocked logits to minus infinity.</p>
</div>

<style>
  .btn.active { border-color: var(--accent); background: var(--accent-soft); }
  .sim { margin: 0 0 0.5rem; padding: 0.25rem 0.5rem; border: 1px solid var(--border); border-left: 4px solid var(--text-muted); background: var(--bg-elev); color: var(--text); font-size: 0.88rem; }
  .lab2 { font-size: 0.85rem; margin: 0.7rem 0.1rem 0.25rem; font-weight: 600; }
  .box { max-height: 6rem; overflow: auto; border: 1px solid var(--border); border-radius: 6px; padding: 0.35rem 0.5rem; background: var(--bg-elev); }
  .box.so { background: var(--bg); }
  pre { margin: 0; white-space: pre-wrap; overflow-wrap: anywhere; font-family: var(--font-mono); font-size: 0.78rem; background: none; border: 0; padding: 0; }
  .cur { color: var(--c-value); }
  .bars { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.25rem; }
  .bars li { display: grid; grid-template-columns: 5.5rem 1fr 3.2rem; grid-template-areas: 'tok bar pv' 'mark mark mark'; gap: 0.1rem 0.4rem; align-items: center; font-size: 0.82rem; }
  .tok { grid-area: tok; font-family: var(--font-mono); font-size: 0.78rem; overflow-wrap: anywhere; }
  .bar { grid-area: bar; height: 12px; background: var(--bg-elev); border: 1px solid var(--border); border-radius: 3px; overflow: hidden; }
  .fill { display: block; height: 100%; background: var(--c-value); }
  .fill.after { background: var(--c-good); }
  .pv { grid-area: pv; text-align: right; font-family: var(--font-mono); font-variant-numeric: tabular-nums; }
  .mark { grid-area: mark; font-size: 0.74rem; color: var(--text-muted); margin-top: -0.1rem; }
  .blocked .tok { text-decoration: line-through; }
  .blocked .mark { color: var(--c-bad); font-weight: 700; }
  .facts { font-size: 0.85rem; margin: 0.4rem 0.1rem 0; }
  .status { font-size: 0.88rem; margin: 0.5rem 0.1rem 0; font-weight: 600; }
  .stepbox { margin-top: 0.6rem; }
  .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
</style>
