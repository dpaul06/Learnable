<script lang="ts">
  // P7.1 signature widget: a recurrent layer reads a 7-word sentence one word per step (each step waits for the one
  // before), a self-attention layer computes all 7 positions in one step. Step through time, and pick two words to
  // compare the number of hops information needs to travel between them. Counting in whyFns.ts. Nothing is trained
  // here: the picture shows the order of the computation, not what either network has learned.
  import { onMount } from 'svelte';
  import { WORDS, rnnSteps, attnSteps, rnnDone, attnDone, rnnHops, attnHops, ordered, attnPairs, rnnState } from './whyFns';

  const n = WORDS.length;
  const W = 320;
  const COL = W / n;
  const R = 14;
  const cx = (i: number) => COL * (i + 0.5);

  let step = $state(0);
  let from = $state(1);
  let to = $state(5);
  let playing = $state(false);
  let lite = $state(false);
  let timer: ReturnType<typeof setInterval> | undefined;

  const pair = $derived(ordered(from, to));
  const a = $derived(pair[0]);
  const b = $derived(pair[1]);
  const rHops = $derived(rnnHops(a, b));
  const aHops = $derived(attnHops(a, b));
  const rDone = $derived(rnnDone(step, n));
  const aDone = $derived(attnDone(step, n));

  // all n x n links of the attention layer, drawn faint; the chosen pair is drawn on top
  const fan = (() => {
    let d = '';
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) d += `M${cx(i)} 28L${cx(j)} 82`;
    return d;
  })();

  function stop() {
    playing = false;
    if (timer) { clearInterval(timer); timer = undefined; }
  }
  function setStep(v: number) { stop(); step = Math.max(0, Math.min(n, v)); }
  function next() { setStep(step + 1); }
  function back() { setStep(step - 1); }
  function reset() { setStep(0); }
  function play() {
    if (playing) { stop(); return; }
    if (step >= n) step = 0;
    playing = true;
    timer = setInterval(() => {
      if (step < n) step += 1;
      if (step >= n) stop();
    }, 800);
  }

  onMount(() => {
    const sync = () => {
      lite = document.documentElement.dataset.lite === 'true';
      if (lite) { stop(); step = n; }
    };
    sync();
    window.addEventListener('lml-lite-change', sync);
    return () => { stop(); window.removeEventListener('lml-lite-change', sync); };
  });

  const hopLabel = (h: number) => `${h} ${h === 1 ? 'hop' : 'hops'}`;
</script>

<div class="widget why" data-testid="why-root" data-step={step} data-from={from} data-to={to} data-rnn-hops={rHops} data-attn-hops={aHops}
  data-rnn-done={rDone} data-attn-done={aDone} data-lite={lite}>
  <div class="why-pick">
    <label>From word
      <select data-testid="why-from" value={from} onchange={(e) => { from = Number(e.currentTarget.value); }}>
        {#each WORDS as w, i (i)}<option value={i}>{i + 1}. {w}</option>{/each}
      </select>
    </label>
    <label>To word
      <select data-testid="why-to" value={to} onchange={(e) => { to = Number(e.currentTarget.value); }}>
        {#each WORDS as w, i (i)}<option value={i}>{i + 1}. {w}</option>{/each}
      </select>
    </label>
  </div>
  <div class="widget-row" role="group" aria-label="Move through time">
    <button type="button" class="btn btn-small" data-testid="why-back" onclick={back}>◀ Back</button>
    <button type="button" class="btn btn-small btn-primary" data-testid="why-next" onclick={next}>Next step ▶</button>
    {#if !lite}
      <button type="button" class="btn btn-small" data-testid="why-play" aria-pressed={playing} onclick={play}>{playing ? 'Pause' : 'Play'}</button>
    {/if}
    <button type="button" class="btn btn-small" data-testid="why-reset" onclick={reset}>Reset</button>
    <b class="why-step" data-testid="why-stepno" aria-live="polite">Step {step} of {n}</b>
  </div>

  <p class="why-title">Recurrent layer: one word per step</p>
  <svg viewBox={`0 0 ${W} 126`} class="why-svg" role="img" data-testid="why-rnn-svg"
    aria-label={`A recurrent layer over the words ${WORDS.join(', ')}. After step ${step}, ${rDone} of ${n} words are finished. Information from word ${a + 1}, ${WORDS[a]}, to word ${b + 1}, ${WORDS[b]}, passes through ${hopLabel(rHops)}.`}>
    {#each WORDS as w, i (i)}
      {#if i === a || i === b}<rect class="sel" x={cx(i) - 21} y="4" width="42" height="21" rx="5" />{/if}
      <text class="word" x={cx(i)} y="19" text-anchor="middle">{w}</text>
      <line class="down" x1={cx(i)} y1="27" x2={cx(i)} y2={76 - R - 1} />
    {/each}
    {#each WORDS as _, i (i)}
      {#if i < n - 1}
        {@const on = i >= a && i < b}
        <line class="chain" class:path={on} x1={cx(i) + R} y1="76" x2={cx(i + 1) - R - 4} y2="76" />
        <polygon class="head" class:path={on} points={`${cx(i + 1) - R},76 ${cx(i + 1) - R - 5},73 ${cx(i + 1) - R - 5},79`} />
        {#if on}<text class="hop" x={cx(i) + COL / 2} y="66" text-anchor="middle">{i - a + 1}</text>{/if}
      {/if}
    {/each}
    {#each WORDS as _, i (i)}
      {@const st = rnnState(i + 1, step)}
      {#if st === 'now'}<circle class="ring" cx={cx(i)} cy="76" r={R + 4} />{/if}
      <circle class="node" class:done={st !== 'wait'} class:path={i === a || i === b} cx={cx(i)} cy="76" r={R} />
      <text class="num" class:on={st !== 'wait'} x={cx(i)} y="80" text-anchor="middle">{i + 1}</text>
      <text class="sub" x={cx(i)} y="108" text-anchor="middle">h{i + 1}</text>
    {/each}
  </svg>

  <p class="why-title">Self-attention layer: every word in the same step</p>
  <svg viewBox={`0 0 ${W} 126`} class="why-svg" role="img" data-testid="why-attn-svg"
    aria-label={`A self-attention layer over the same words. After step ${step}, ${aDone} of ${n} words are finished. Word ${a + 1}, ${WORDS[a]}, and word ${b + 1}, ${WORDS[b]}, are joined by ${hopLabel(aHops)}.`}>
    {#each WORDS as w, i (i)}
      {#if i === a || i === b}<rect class="sel" x={cx(i) - 21} y="4" width="42" height="21" rx="5" />{/if}
      <text class="word" x={cx(i)} y="19" text-anchor="middle">{w}</text>
    {/each}
    {#if step >= 1}
      <path class="fan" d={fan} />
      {#if a !== b}<line class="pathline" x1={cx(a)} y1="28" x2={cx(b)} y2="82" />{/if}
    {/if}
    {#each WORDS as _, i (i)}
      <circle class="node" class:done={step >= 1} class:path={i === a || i === b} cx={cx(i)} cy="96" r={R} />
      <text class="num" class:on={step >= 1} x={cx(i)} y="100" text-anchor="middle">1</text>
      <text class="sub" x={cx(i)} y="124" text-anchor="middle">z{i + 1}</text>
    {/each}
  </svg>

  <ul class="readouts" aria-live="polite">
    <li><span>Recurrent: words done</span><b data-testid="why-rdone">{rDone} of {n}</b></li>
    <li><span>Attention: words done</span><b data-testid="why-adone">{aDone} of {n}</b></li>
    <li><span>“{WORDS[a]}” to “{WORDS[b]}”: recurrent</span><b data-testid="why-rhops">{hopLabel(rHops)}</b></li>
    <li><span>“{WORDS[a]}” to “{WORDS[b]}”: attention</span><b data-testid="why-ahops">{hopLabel(aHops)}</b></li>
    <li><span>Steps for all {n} words</span><b data-testid="why-total">{rnnSteps(n)} against {attnSteps(n)}</b></li>
    <li><span>Pairs one attention layer joins</span><b data-testid="why-pairs">{attnPairs(n)}</b></li>
  </ul>
  <p class="status" data-testid="why-note" aria-live="polite">
    {#if step === 0}Nothing is computed yet. Press Next step.{:else if step < n}Recurrent: word {step} is being computed, and it had to wait for word {Math.max(1, step - 1)}{step === 1 ? ' (there is nothing before it)' : ''}. Words {step + 1} to {n} are still waiting. Self-attention finished all {n} words in step 1.{:else}Recurrent: the last word is done only now, at step {n}. Self-attention was done at step 1.{/if}
  </p>
  {#if lite}<p class="widget-hint">Lite Mode is on, so there is no Play button and the picture starts at its end state. Use Back and Reset to see the earlier steps.</p>{/if}
</div>

<style>
  .why-pick { display: grid; grid-template-columns: 1fr 1fr; gap: 0.5rem; margin-bottom: 0.5rem; }
  .why-pick label { display: grid; gap: 0.2rem; font-size: 0.85rem; font-weight: 600; }
  .why select { min-height: 44px; font: inherit; color: var(--text); background: var(--bg-elev); border: 1px solid var(--border); border-radius: var(--radius-sm); padding: 0.3rem 0.5rem; width: 100%; max-width: 100%; }
  .why button:focus-visible, .why select:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .why-step { font-size: 0.9rem; font-variant-numeric: tabular-nums; margin-left: auto; white-space: nowrap; }
  .why-title { margin: 0.6rem 0 0; font-size: 0.88rem; font-weight: 600; }
  .why-svg { display: block; width: 100%; max-width: 26rem; height: auto; margin: 0 auto; }
  .word { font-size: 12px; fill: var(--text); font-family: var(--font-mono); }
  .sel { fill: none; stroke: var(--c-second); stroke-width: 2; }
  .down { stroke: var(--c-axis); stroke-opacity: 0.45; stroke-width: 1; }
  .chain { stroke: var(--c-axis); stroke-opacity: 0.6; stroke-width: 1.5; }
  .head { fill: var(--c-axis); fill-opacity: 0.7; }
  .chain.path { stroke: var(--c-second); stroke-opacity: 1; stroke-width: 3; }
  .head.path { fill: var(--c-second); fill-opacity: 1; }
  .hop { font-size: 11px; font-weight: 700; fill: var(--c-second); font-family: var(--font-mono); }
  .node { fill: var(--bg-elev); stroke: var(--c-neutral); stroke-width: 1.5; stroke-dasharray: 3 2; }
  .node.done { fill: var(--c-value); stroke: var(--c-value); stroke-dasharray: none; }
  .node.path { stroke: var(--c-second); stroke-width: 2.5; }
  .ring { fill: none; stroke: var(--accent); stroke-width: 2.2; }
  .num { font-size: 12px; font-weight: 700; fill: var(--text-muted); font-family: var(--font-mono); }
  .num.on { fill: #fff; }
  .sub { font-size: 10px; fill: var(--text-muted); font-family: var(--font-mono); }
  .fan { fill: none; stroke: var(--c-axis); stroke-opacity: 0.22; stroke-width: 0.8; }
  .pathline { stroke: var(--c-second); stroke-width: 3; stroke-linecap: round; }
  .readouts { list-style: none; margin: 0.5rem 0 0; padding: 0; display: grid; gap: 0.2rem; font-size: 0.9rem; }
  .readouts li { display: flex; justify-content: space-between; gap: 0.75rem; border-bottom: 1px solid var(--c-grid); padding: 0.15rem 0.25rem; }
  .readouts b { font-variant-numeric: tabular-nums; white-space: nowrap; }
  .status { margin: 0.4rem 0 0; font-size: 0.88rem; }
  :global(html[data-lite='true']) .why * { transition: none; animation: none; }
</style>
