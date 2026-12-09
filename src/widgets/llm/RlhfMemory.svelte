<script lang="ts">
  // P10.D2: memory of the weights of the four models during PPO, from the P10.B4 rule (16 bytes per trained
  // parameter with Adam in mixed precision, 2 bytes per frozen parameter in 16 bits). Activations, the sampling
  // cache and the batch are not counted.
  import { memoryGb, gpus80, fmtGb } from './RlhfFns';

  const POLICY = [1.3, 7, 13, 70, 175];
  const RMV = [1.3, 6, 7, 13, 70];
  let p = $state(7);
  let v = $state(7);
  const m = $derived(memoryGb(p, v));
  const rows = $derived([
    { k: 'policy', label: 'Policy (trained)', gb: m.policy, rule: '16 bytes each' },
    { k: 'ref', label: 'Reference (frozen)', gb: m.ref, rule: '2 bytes each' },
    { k: 'value', label: 'Value model (trained)', gb: m.value, rule: '16 bytes each' },
    { k: 'rm', label: 'Reward model (frozen)', gb: m.rm, rule: '2 bytes each' },
  ]);
  const max = $derived(Math.max(...rows.map((r) => r.gb)));
</script>

<div class="widget rm" data-testid="rm-root" data-p={p} data-v={v}>
  <p class="widget-title">Weights in memory during PPO</p>

  <div class="grp" role="group" aria-label="Policy size in billions of parameters">
    <span class="lab">Policy and reference, billions:</span>
    {#each POLICY as x (x)}
      <button type="button" class="btn btn-small" class:active={p === x} aria-pressed={p === x}
        data-testid={`rm-p-${x}`} onclick={() => (p = x)}>{x}B</button>
    {/each}
  </div>
  <div class="grp" role="group" aria-label="Reward model and value model size in billions of parameters">
    <span class="lab">Reward and value models, billions:</span>
    {#each RMV as x (x)}
      <button type="button" class="btn btn-small" class:active={v === x} aria-pressed={v === x}
        data-testid={`rm-v-${x}`} onclick={() => (v = x)}>{x}B</button>
    {/each}
  </div>

  <ul class="bars" data-testid="rm-bars" aria-label="Weights memory of each model in gigabytes">
    {#each rows as r (r.k)}
      <li data-testid={`rm-row-${r.k}`}>
        <span class="l">{r.label}</span>
        <span class="bar"><span class="fill" class:fz={r.k === 'ref' || r.k === 'rm'} style={`width:${Math.max(1.5, (100 * r.gb) / max)}%`}></span></span>
        <span class="gb" data-testid={`rm-gb-${r.k}`}>{fmtGb(r.gb)} GB</span>
      </li>
    {/each}
  </ul>

  <p class="total" aria-live="polite">
    Total weights, gradients and optimizer states: <b data-testid="rm-total">{fmtGb(m.total)} GB</b>,
    at least <b data-testid="rm-gpus">{gpus80(m.total)}</b> GPUs with 80 GB each, before activations and the cache of the sampling step.
  </p>
  <p class="widget-hint">
    Trained: 16 bytes per parameter (P10.B4). Frozen: 2 bytes (16-bit weights). InstructGPT (Ouyang et al., 2022) used a 175B policy
    with 6B reward and value models. The paper gives no memory total, so this is arithmetic, not a measurement.
  </p>
</div>

<style>
  .grp { display: flex; flex-wrap: wrap; align-items: center; gap: 0.35rem; margin: 0.3rem 0 0.4rem; }
  .lab { font-size: 0.85rem; color: var(--text-muted); flex-basis: 100%; }
  .grp .btn.active { background: color-mix(in srgb, var(--c-value) 24%, var(--bg-elev)); border-color: var(--c-value); color: var(--text); font-weight: 700; }
  .bars { list-style: none; margin: 0.5rem 0; padding: 0; display: grid; gap: 0.45rem; }
  .bars li { display: grid; grid-template-columns: 1fr auto; gap: 0.1rem 0.5rem; align-items: center; }
  .l { font-size: 0.85rem; grid-column: 1; }
  .gb { font-size: 0.85rem; font-variant-numeric: tabular-nums; grid-column: 2; grid-row: 1; text-align: right; }
  .bar { grid-column: 1 / 3; display: block; height: 0.7rem; background: var(--bg-sunken); border-radius: 4px; overflow: hidden; }
  .fill { display: block; height: 100%; background: var(--c-value); }
  .fill.fz { background: repeating-linear-gradient(135deg, var(--c-value) 0 4px, color-mix(in srgb, var(--c-value) 35%, var(--bg-elev)) 4px 8px); }
  .total { margin: 0.3rem 0.2rem 0; font-size: 0.95rem; }
  :global(html[data-lite='true']) .rm * { transition: none; animation: none; }
</style>
