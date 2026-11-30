<script lang="ts">
  // P1.C3 / bridge to P4.8: a chain of steps. Forward: the values (blue). Backward: each local rate (orange) is multiplied
  // into the running product, starting from the end, so every value learns how much the end changes per unit of it.
  import Slider from '../kit/Slider.svelte';
  import { runChain, chainFd, setupSq, setupLogi, setupStack, type ChainKind, type Nudge } from './chainfns';
  import { g } from './numfmt';

  let { initial = 'sq' }: { initial?: ChainKind } = $props();

  let kind = $state<ChainKind>(initial);
  let nudge = $state<Nudge>('w');
  // the two one-neuron chains keep their own weight and bias (P4.8's numbers for the squared error)
  let P = $state({ sq: { w: 1.5, b: -1 }, logi: { w: 0.5, b: -1 } });
  const pk = $derived(kind === 'logi' ? 'logi' : 'sq');
  // stack mode
  let n = $state(5);
  let sw = $state(1);
  let sb = $state(0);
  let x0 = $state(0);
  // how many rates have been multiplied in, counted from the end (all by default)
  let stepsDone = $state(-1); // -1 means "all"

  const setup = $derived(
    kind === 'sq' ? setupSq(P.sq.w, P.sq.b, nudge) : kind === 'logi' ? setupLogi(P.logi.w, P.logi.b, nudge) : setupStack(x0, sw, sb, n),
  );
  const run = $derived(runChain(setup.start, setup.nodes));
  const N = $derived(setup.nodes.length);
  const done = $derived(stepsDone < 0 || stepsDone > N ? N : stepsDone);
  const fd = $derived(chainFd(setup.start, setup.nodes));
  const reached = (i: number) => i >= N - done; // row i already has its end slope

  // the multiplication of the rates reached so far, last node first
  const num = (v: number) => (v < 0 ? `(${g(v, 4)})` : g(v, 4));
  const factors = $derived.by(() => {
    const out: number[] = [];
    for (let i = N - 1; i >= N - done; i--) out.push(run.rates[i]);
    return out;
  });
  const prodNow = $derived(run.ends[N - done]);
  const endName = $derived(kind === 'sq' ? 'L' : kind === 'logi' ? 'L' : `h${n}`);

  // is the finite-difference check meaningful? (rounding noise is about 1e-11 at the step used)
  const fdOk = $derived(Math.abs(run.total) >= 1e-7);
  const agree = $derived(Math.abs(fd - run.total) <= 1e-5 * Math.max(Math.abs(run.total), 1e-3));

  const bound = $derived((Math.abs(sw) / 4) ** n);
  const lo = $derived(Math.abs(run.total));
  const status = $derived.by(() => {
    if (kind !== 'stack') {
      if (done < N) return { state: 'partial', cls: '', text: `Multiplied ${done} of ${N} rates so far, starting from the end. Move the slider on to reach the first value.` };
      if (!fdOk) return { state: 'tiny', cls: 'warn', text: 'The product is tiny. A finite difference cannot measure a number this small, so only the product of rates is reliable here.' };
      return agree
        ? { state: 'agree', cls: 'good', text: `The product of the local rates, ${g(run.total, 6)}, agrees with a central difference of the whole chain, ${g(fd, 6)}.` }
        : { state: 'disagree', cls: 'bad', text: `The product ${g(run.total, 6)} and the central difference ${g(fd, 6)} disagree.` };
    }
    if (done < N) return { state: 'partial', cls: '', text: `Multiplied ${done} of ${N} layers so far, starting from the output. Move the slider on to reach the input.` };
    const r = lo;
    let what: string;
    if (r > 10) what = 'The nudge is magnified: gradients can explode when the factors are above 1.';
    else if (r >= 0.1) what = 'The nudge arrives at about its original size.';
    else if (r >= 1e-3) what = 'The nudge is shrunk a lot.';
    else what = 'The nudge has almost vanished: the layers near the input hardly learn.';
    return { state: r > 10 ? 'explode' : r >= 0.1 ? 'steady' : r >= 1e-3 ? 'shrunk' : 'vanish', cls: r >= 0.1 && r <= 10 ? 'good' : 'warn', text: `${what} Each layer multiplies it by w·σ′, at most |w|/4 = ${g(Math.abs(sw) / 4, 3)} in size, so after ${n} layers the factor is at most ${g(bound, 4)}; here it is ${g(lo, 4)}.` };
  });

  const titleOf = $derived(
    kind === 'sq'
      ? `L = (w·x + b − y)², with x = 2 and y = 3 held fixed`
      : kind === 'logi'
        ? `L = −ln σ(w·x + b), with x = 2 held fixed (the right answer is "yes")`
        : `${n} layers in a row, each h → σ(w·h + b), with w = ${g(sw, 3)} and b = ${g(sb, 3)}`,
  );
  const barPct = (v: number) => Math.max(0, Math.min(100, (1 + Math.log10(Math.max(Math.abs(v), 1e-12)) / 12) * 100));

  function choose(k: ChainKind) { kind = k; stepsDone = -1; }
  function reset() {
    P = { sq: { w: 1.5, b: -1 }, logi: { w: 0.5, b: -1 } };
    nudge = 'w'; n = 5; sw = 1; sb = 0; x0 = 0; stepsDone = -1;
  }
</script>

<div class="widget cr-widget" data-kind={kind} data-total={String(run.total)} data-state={status.state}>
  <p class="widget-title">Chain of local rates: forward values, backward products</p>

  <div class="widget-row" role="group" aria-label="Which chain">
    <button type="button" class="btn btn-small" class:active={kind === 'sq'} aria-pressed={kind === 'sq'} data-testid="cr-k-sq" onclick={() => choose('sq')}>Squared error</button>
    <button type="button" class="btn btn-small" class:active={kind === 'logi'} aria-pressed={kind === 'logi'} data-testid="cr-k-logi" onclick={() => choose('logi')}>Sigmoid and logistic loss</button>
    <button type="button" class="btn btn-small" class:active={kind === 'stack'} aria-pressed={kind === 'stack'} data-testid="cr-k-stack" onclick={() => choose('stack')}>Stack of sigmoids</button>
  </div>
  <p class="cr-fn" data-testid="cr-fn">{titleOf}</p>

  {#if kind !== 'stack'}
    <div class="widget-row" role="group" aria-label="Which parameter to nudge">
      <span class="cr-lab">Slope with respect to:</span>
      <button type="button" class="btn btn-small" class:active={nudge === 'w'} aria-pressed={nudge === 'w'} data-testid="cr-n-w" onclick={() => (nudge = 'w')}>the weight w</button>
      <button type="button" class="btn btn-small" class:active={nudge === 'b'} aria-pressed={nudge === 'b'} data-testid="cr-n-b" onclick={() => (nudge = 'b')}>the bias b</button>
    </div>
    <div class="widget-controls two">
      <Slider label="Weight w" bind:value={P[pk].w} min={-3} max={3} step={0.1} digits={1} oninput={(v) => (P[pk].w = +v.toFixed(1))} />
      <Slider label="Bias b" bind:value={P[pk].b} min={-3} max={3} step={0.1} digits={1} oninput={(v) => (P[pk].b = +v.toFixed(1))} />
    </div>
  {:else}
    <div class="widget-controls two">
      <Slider label="Number of layers" bind:value={n} min={1} max={12} step={1} digits={0} oninput={(v) => { n = Math.round(v); stepsDone = -1; }} />
      <Slider label="Weight w in every layer" bind:value={sw} min={-8} max={8} step={0.5} digits={1} />
      <Slider label="Bias b in every layer" bind:value={sb} min={-6} max={6} step={0.5} digits={1} />
      <Slider label="Input h₀" bind:value={x0} min={-3} max={3} step={0.5} digits={1} />
    </div>
  {/if}

  <div class="cr-table" role="table" aria-label="Forward values and backward products" data-testid="cr-table">
    <div class="cr-row cr-hd" role="row">
      <span role="columnheader">Value</span>
      <span role="columnheader" class="c-value">forward</span>
      <span role="columnheader" class="c-grad">local rate</span>
      <span role="columnheader" class="c-grad">end slope</span>
    </div>
    {#each run.vals as v, i (i)}
      <div class="cr-row" role="row" data-testid={`cr-row-${i}`}>
        <span role="cell" class="cr-name"><b>{setup.labels[i]}</b>{#if i > 0}<span class="cr-how">{setup.nodes[i - 1].name}</span>{/if}</span>
        <span role="cell" class="c-value" data-testid={`cr-val-${i}`}>{g(v, 4)}</span>
        <span role="cell" class="c-grad" data-testid={`cr-rate-${i}`}>{i > 0 ? g(run.rates[i - 1], 4) : ''}</span>
        <span role="cell" class="c-grad cr-end" data-testid={`cr-end-${i}`}>
          {#if reached(i)}<b>{g(run.ends[i], 3)}</b>{:else}<span class="cr-wait">·</span>{/if}
          {#if kind === 'stack' && reached(i)}<span class="cr-bar" style={`width:${barPct(run.ends[i])}%`}></span>{/if}
        </span>
      </div>
    {/each}
  </div>

  <div class="widget-controls">
    <Slider label={kind === 'stack' ? 'Backward pass: layers multiplied in, from the output' : 'Backward pass: rates multiplied in, from the end'} value={done} min={0} max={N} step={1} digits={0}
      format={(v) => `${Math.round(v)} of ${N}`} oninput={(v) => (stepsDone = Math.round(v))} />
  </div>

  <div class="readouts" data-testid="cr-readouts">
    <div class="c-grad" data-testid="cr-product">
      {#if done === 0}end slope of {endName} with respect to itself = <b>1</b> (the starting value of the backward pass)
      {:else}end slope at {setup.labels[N - done]} = {factors.map(num).join(' × ')} = <b>{g(prodNow, 5)}</b>{/if}
    </div>
    {#if kind === 'stack'}
      <div class="c-grad" data-testid="cr-bound">best case for {n} layers with this w: (|w| / 4)<sup>{n}</sup> = {g(bound, 4)}; actual product = {g(lo, 4)} (the true derivative d{endName}/d{setup.startName})</div>
    {/if}
    <div data-testid="cr-fd">{#if fdOk}central difference of the whole chain: <b>{g(fd, 6)}</b>{:else}central difference: too small to measure here{/if}</div>
  </div>

  <p class={`status ${status.cls}`} data-testid="cr-status" data-state={status.state} aria-live="polite">{status.text}</p>

  <div class="widget-row"><button type="button" class="btn btn-small" data-testid="cr-reset" onclick={reset}>Reset</button></div>
  <p class="widget-hint">Blue numbers go forward, from the first value to the end. Orange numbers go backward: the local rate is how much a step's result changes per unit change of its input, and the end slope is how much the end changes per unit change of that value. Each end slope is the one below it in the table times the local rate between them. The slider replays the backward pass from the end.</p>
</div>

<style>
  .widget-row .active { border-color: var(--accent); background: var(--accent-soft); }
  .cr-lab { font-size: 0.85rem; font-weight: 700; color: var(--text-muted); }
  .cr-fn { margin: 0.4rem 0.25rem 0; font-family: var(--font-mono); font-size: 0.88rem; color: var(--text-muted); overflow-wrap: anywhere; }
  .cr-table { margin-top: 0.75rem; border: 1px solid var(--border); border-radius: var(--radius-sm); background: var(--bg); }
  .cr-row { display: grid; grid-template-columns: minmax(0, 1.5fr) minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1.1fr); gap: 0.25rem 0.4rem; align-items: start; padding: 0.3rem 0.5rem; border-bottom: 1px solid var(--border); font-family: var(--font-mono); font-size: 0.82rem; font-variant-numeric: tabular-nums; }
  .cr-row:last-child { border-bottom: 0; }
  .cr-row > span { overflow-wrap: anywhere; min-width: 0; }
  .cr-hd { background: var(--bg-sunken); font-family: var(--font-sans); font-weight: 700; font-size: 0.78rem; }
  .cr-name { display: grid; }
  .cr-how { font-family: var(--font-sans); font-size: 0.74rem; color: var(--text-muted); }
  .cr-wait { color: var(--c-neutral); }
  .cr-end { display: grid; gap: 2px; }
  .cr-bar { display: block; height: 5px; min-width: 2px; background: var(--c-grad); border-radius: 2px; }
  .readouts div { overflow-wrap: anywhere; }
</style>
