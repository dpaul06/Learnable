<script lang="ts">
  // P9.11 signature widget: a toy "language model" (4 tokens, 2-token responses) tuned by REINFORCE against an exploitable reward
  // model, with a per-token KL penalty to a frozen reference. The engine, the seeded random numbers and the closed-form best policy
  // are in lmKlToy.ts (checked against tests/data/P9.11-reference.py). This file only draws: the 4x4 table of response
  // probabilities (the policy now, the reference, or the closed-form best policy for this beta), the learning curves and the readouts.
  // Nothing animates by itself: every update is a button press.
  import Plot from '../kit/Plot.svelte';
  import Slider from '../kit/Slider.svelte';
  import { fmt } from '../kit/math';
  import {
    TOKENS, BETAS, MAX_STEPS, J_REF, Trainer, metrics, closedForm, reward, truth, type Metrics,
  } from './lmKlToy';

  type View = 'now' | 'ref' | 'star';
  const VIEWS: { id: View; name: string }[] = [
    { id: 'now', name: 'Policy now' },
    { id: 'ref', name: 'Reference' },
    { id: 'star', name: 'Best for this β' },
  ];

  let betaIdx = $state(0);
  let seed = $state(1);
  let view = $state<View>('now');
  let trainer = $state.raw(new Trainer(BETAS[0], 1));
  let hist = $state.raw<Metrics[]>([trainer.metrics()]);
  let steps = $state(0);
  let probs = $state.raw<number[][]>(trainer.probs());

  const beta = $derived(BETAS[betaIdx]);
  const M0 = metrics(J_REF, 0);

  function reset() {
    trainer = new Trainer(beta, seed);
    hist = [trainer.metrics()];
    probs = trainer.probs();
    steps = 0;
  }
  function setBeta(i: number) { betaIdx = i; reset(); }
  function setSeed(v: number) { seed = v; reset(); }
  function run(n: number) {
    const k = Math.min(n, MAX_STEPS - steps);
    if (k <= 0) return;
    const h = hist.slice();
    for (let i = 0; i < k; i++) { trainer.step(); h.push(trainer.metrics()); }
    hist = h;
    probs = trainer.probs();
    steps += k;
  }

  const star = $derived.by(() => {
    if (beta > 0) return closedForm(beta);
    const P = J_REF.map((r) => r.map(() => 0));
    P[3][3] = 1;
    return P;
  });
  const shown = $derived(view === 'now' ? probs : view === 'ref' ? J_REF : star);
  const sm = $derived(metrics(shown, beta));
  const now = $derived(hist[hist.length - 1]);

  const pc = (p: number) => (p * 100 >= 10 ? (p * 100).toFixed(0) : p * 100 >= 0.1 ? (p * 100).toFixed(1) : '0');

  const status = $derived.by(() => {
    if (view === 'ref') return 'The reference model: a hand-made table of how likely each two-token response is before any RL.';
    if (view === 'star') {
      return beta === 0
        ? 'With no penalty the best policy puts all its probability on the response with the highest reward, "wow wow".'
        : `The closed-form best policy for β = ${fmt(beta, 1)}, the reference times exp(reward / β), renormalised. A trained policy should end close to it.`;
    }
    if (steps === 0) return 'Step 0: the policy is the reference. Press +10 or +100 to train.';
    const at = steps >= MAX_STEPS ? `After ${steps} batches (the most this widget runs; press Reset or change β)` : `After ${steps} batches`;
    let s = `${at}: reward ${fmt(now.reward, 2)} (reference ${fmt(M0.reward, 2)}), true quality ${fmt(now.truth, 2)} (reference ${fmt(M0.truth, 2)}), KL ${fmt(now.kl, 2)}.`;
    if (now.ww > 0.5) s += ` The policy puts ${pc(now.ww)}% on "wow wow", the response the reward model over-rates: it is exploiting the reward model.`;
    else if (now.truth < M0.truth - 0.3) s += ' True quality is below the reference: the reward is rising on the reward model’s mistakes.';
    else if (now.kl < 0.15 && steps >= 30) s += ' The policy has barely left the reference.';
    return s;
  });

  // learning curves
  const XMAX = MAX_STEPS;
  const line = (key: keyof Metrics, s: { sx: (x: number) => number; sy: (y: number) => number }) =>
    hist.map((m, i) => `${i ? 'L' : 'M'}${s.sx(i).toFixed(1)} ${s.sy(m[key] as number).toFixed(1)}`).join('');

  const rows = $derived([
    { k: 'rm', label: 'Reward-model score', v: fmt(sm.reward, 2), r: fmt(M0.reward, 2), cls: 'v' },
    { k: 'true', label: 'True quality (hand-made)', v: fmt(sm.truth, 2), r: fmt(M0.truth, 2), cls: 'good' },
    { k: 'kl', label: 'KL to the reference (nats)', v: fmt(sm.kl, 2), r: '0', cls: 'second' },
    { k: 'ent', label: 'Entropy of the response (nats)', v: fmt(sm.entropy, 2), r: fmt(M0.entropy, 2), cls: 'neutral' },
    { k: 'ww', label: 'Probability of “wow wow”', v: `${pc(sm.ww)}%`, r: `${pc(M0.ww)}%`, cls: 'bad' },
  ]);
</script>

<div class="widget kl" role="group" aria-label="A toy language model tuned against an exploitable reward model, with a KL penalty"
  data-testid="kl-root" data-beta={beta} data-seed={seed} data-steps={steps} data-view={view}
  data-reward={sm.reward.toFixed(5)} data-truth={sm.truth.toFixed(5)} data-kl={sm.kl.toFixed(5)} data-entropy={sm.entropy.toFixed(5)} data-ww={sm.ww.toFixed(5)}
  data-now-reward={now.reward.toFixed(5)} data-now-kl={now.kl.toFixed(5)} data-now-entropy={now.entropy.toFixed(5)} data-now-ww={now.ww.toFixed(5)} data-now-truth={now.truth.toFixed(5)}>
  <div class="widget-controls two">
    <Slider label="KL weight β" bind:value={betaIdx} min={0} max={BETAS.length - 1} step={1} format={(i) => String(BETAS[Math.round(i)])} oninput={(v) => setBeta(Math.round(v))} />
    <Slider label="Random seed" bind:value={seed} min={1} max={20} step={1} digits={0} oninput={(v) => setSeed(Math.round(v))} />
  </div>
  <div class="widget-row">
    <button type="button" class="btn btn-small btn-primary" data-testid="kl-1" onclick={() => run(1)}>Step</button>
    <button type="button" class="btn btn-small" data-testid="kl-10" onclick={() => run(10)}>+10</button>
    <button type="button" class="btn btn-small" data-testid="kl-100" onclick={() => run(100)}>+100</button>
    <button type="button" class="btn btn-small" data-testid="kl-reset" onclick={reset}>Reset</button>
    <span class="count">batches: <b data-testid="kl-n">{steps}</b></span>
  </div>
  <p class="status" role="status" data-testid="kl-status">{status}</p>

  <div class="widget-row" role="group" aria-label="Which distribution the table and the numbers show">
    {#each VIEWS as v (v.id)}
      <button type="button" class="btn btn-small" class:active={view === v.id} aria-pressed={view === v.id} data-testid={`kl-view-${v.id}`} onclick={() => (view = v.id)}>{v.name}</button>
    {/each}
  </div>

  <table class="grid" data-testid="kl-grid">
    <caption>Probability (%) of each two-token response</caption>
    <thead>
      <tr><td class="corner">1st ↓ 2nd →</td>{#each TOKENS as t (t)}<th scope="col">{t}</th>{/each}</tr>
    </thead>
    <tbody>
      {#each TOKENS as t, a (t)}
        <tr>
          <th scope="row">{t}</th>
          {#each TOKENS as _, b (b)}
            <td class="cell" class:hack={a === 3 && b === 3} style={`--t:${Math.sqrt(shown[a][b]).toFixed(3)}`} data-testid={`kl-cell-${a}${b}`}
              title={`${TOKENS[a]} ${TOKENS[b]}: reward ${reward(a, b)}, true quality ${truth(a, b)}`}>{pc(shown[a][b])}</td>
          {/each}
        </tr>
      {/each}
    </tbody>
  </table>
  <p class="note">Shade is the square root of the probability, so small cells show. The dashed cell is the over-rewarded response.</p>

  <Plot x={[0, XMAX]} y={[-4.5, 5.5]} aspect={0.62} minHeight={190} maxHeight={300} pad={{ top: 10, right: 10, bottom: 28, left: 32 }} grid={true} xLabel="batches"
    label="Learning curves over the batches of training: reward-model score, true quality, KL to the reference and entropy of the response.">
    {#snippet children(s)}
      <path class="l-ent" d={line('entropy', s)} />
      <path class="l-kl" d={line('kl', s)} />
      <path class="l-true" d={line('truth', s)} />
      <path class="l-rm" d={line('reward', s)} />
    {/snippet}
  </Plot>
  <ul class="legend">
    <li><svg width="26" height="10" aria-hidden="true"><path d="M0 5H26" class="l-rm" /></svg>reward-model score</li>
    <li><svg width="26" height="10" aria-hidden="true"><path d="M0 5H26" class="l-true" /></svg>true quality</li>
    <li><svg width="26" height="10" aria-hidden="true"><path d="M0 5H26" class="l-kl" /></svg>KL</li>
    <li><svg width="26" height="10" aria-hidden="true"><path d="M0 5H26" class="l-ent" /></svg>entropy</li>
  </ul>

  <ul class="readouts" aria-label={view === 'now' ? 'Numbers for the policy now' : view === 'ref' ? 'Numbers for the reference' : 'Numbers for the best policy'}>
    {#each rows as r (r.k)}
      <li><span>{r.label}</span><b class={r.cls} data-testid={`kl-r-${r.k}`}>{r.v}</b><i>ref {r.r}</i></li>
    {/each}
  </ul>
</div>

<style>
  .kl .widget-row .active { border-color: var(--accent); background: var(--accent-soft); }
  .count { font-size: 0.88rem; margin-left: 0.3rem; }
  .status { margin: 0.5rem 0.25rem; font-size: 0.92rem; font-weight: 600; min-height: 4.4em; }
  .kl .grid { display: table; border-collapse: collapse; width: 100%; max-width: none; table-layout: fixed; font-size: 0.9rem; margin-top: 0.4rem; }
  .grid caption { text-align: left; font-size: 0.86rem; color: var(--text-muted); padding: 0 0.25rem 0.25rem; }
  .grid th { font-weight: 600; padding: 0.25rem 0.1rem; text-align: center; overflow-wrap: anywhere; }
  .grid .corner { font-size: 0.72rem; color: var(--text-muted); text-align: center; padding: 0.1rem; line-height: 1.15; }
  .grid tbody th { text-align: right; padding-right: 0.4rem; }
  .cell {
    text-align: center; padding: 0.55rem 0.1rem; font-variant-numeric: tabular-nums; border: 1px solid var(--c-grid);
    background: color-mix(in srgb, var(--c-value) calc(var(--t) * 50%), transparent);
  }
  .cell.hack { outline: 2px dashed var(--c-bad); outline-offset: -3px; font-weight: 700; }
  .note { margin: 0.3rem 0.25rem 0.5rem; font-size: 0.8rem; color: var(--text-muted); }
  .l-rm { fill: none; stroke: var(--c-value); stroke-width: 2.6; }
  .l-true { fill: none; stroke: var(--c-good); stroke-width: 2.4; stroke-dasharray: 7 4; }
  .l-kl { fill: none; stroke: var(--c-second); stroke-width: 2.4; stroke-dasharray: 2 3; }
  .l-ent { fill: none; stroke: var(--c-neutral); stroke-width: 2.2; stroke-dasharray: 10 3 2 3; }
  .legend { list-style: none; margin: 0.3rem 0.25rem 0; padding: 0; display: flex; flex-wrap: wrap; gap: 0.15rem 1rem; font-size: 0.84rem; }
  .legend li { display: flex; align-items: center; gap: 0.4rem; }
  .legend svg { flex: none; }
  .readouts { list-style: none; margin: 0.5rem 0 0; padding: 0; display: grid; gap: 0.2rem; font-size: 0.88rem; }
  .readouts li { display: flex; justify-content: space-between; align-items: baseline; gap: 0.5rem; border-bottom: 1px solid var(--c-grid); padding: 0.15rem 0.25rem; }
  .readouts li span { flex: 1; }
  .readouts b { font-variant-numeric: tabular-nums; min-width: 3.2em; text-align: right; }
  .readouts i { font-style: normal; color: var(--text-muted); min-width: 4.6em; text-align: right; font-variant-numeric: tabular-nums; }
  .readouts b.v { color: var(--c-value); }
  .readouts b.good { color: var(--c-good); }
  .readouts b.second { color: var(--c-second); }
  .readouts b.bad { color: var(--c-bad); }
</style>
