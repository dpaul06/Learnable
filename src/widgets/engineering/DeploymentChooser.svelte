<script lang="ts">
  // P12.4: deployment chooser. Pick requirements; the five options light up with reasons; the arithmetic panel
  // splits a latency budget and sizes the replicas of an always-on API. All numbers are made up (see deployment.ts).
  import Slider from '../kit/Slider.svelte';
  import { evaluate, size, p99Total, LEVEL_LABEL, LEVEL_MARK, NETWORK_MS, PREPOST_MS, LN100, BATCH_ROWS, type When, type Traffic, type OptionId } from './deployment';

  let when = $state<When>('live');
  let budgetMs = $state(1000);
  let rps = $state(50);
  let traffic = $state<Traffic>('steady');
  let sizeMb = $state(200);
  let stay = $state(false);
  let modelMs = $state(20);
  let busy = $state(0.7);
  let picked = $state<OptionId>('api');

  const req = $derived({ when, budgetMs, rps, traffic, sizeMb, stay, modelMs, busy });
  const verdicts = $derived(evaluate(req));
  const sz = $derived(size(req));
  const current = $derived(verdicts.find((v) => v.id === picked) ?? verdicts[0]);

  const f0 = (x: number) => Math.round(x).toLocaleString('en-US');
  const pct = (x: number) => `${Math.round(100 * x)}%`;

  const WHEN = [['bulk', 'Ahead of time'], ['live', 'When asked']] as const;
  const BUDGET = [[100, '100 ms'], [1000, '1 s'], [10000, '10 s']] as const;
  const RPS = [[1, '1'], [50, '50'], [2000, '2,000']] as const;
  const TRAFFIC = [['steady', 'Steady'], ['spiky', 'Spiky']] as const;
  const SIZE = [[5, '5 MB'], [200, '200 MB'], [4000, '4 GB']] as const;
  const STAY = [[false, 'May leave device'], [true, 'Must stay / offline']] as const;
  const BUSY = [[0.5, '50%'], [0.7, '70%'], [0.9, '90%']] as const;

  // plot of the total p99 against the busy share of one replica
  const W = 326, H = 130, L = 40, Rr = 10, T0 = 10, B = 30;
  const yMax = $derived(Math.max(budgetMs * 1.6, 200));
  const X = (x: number) => L + (x / 0.95) * (W - L - Rr);
  const Y = (v: number) => H - B - (Math.min(v, yMax) / yMax) * (H - B - T0);
  const curve = $derived.by(() => {
    const pts: string[] = [];
    for (let i = 0; i <= 95; i++) {
      const rho = i / 100;
      const v = p99Total(modelMs, rho);
      pts.push(`${X(rho).toFixed(1)},${Y(v).toFixed(1)}`);
      if (v > yMax) break;
    }
    return pts.join(' ');
  });
  const here = $derived(p99Total(modelMs, Math.min(sz.rho, 0.95)));
  const ticks = $derived([0, yMax / 2, yMax].map((v) => Math.round(v / 50) * 50));
  const tlabel = (v: number) => (v >= 1000 ? `${v / 1000} s` : `${v}`);
</script>

<div class="widget dc" data-testid="dc-root" data-replicas={sz.replicas} data-rho={sz.rho} data-p99={sz.totalP99} data-picked={picked}>
  <div class="grp" role="group" aria-label="When are predictions needed">
    <span class="lbl">Predictions are needed</span>
    {#each WHEN as [v, t] (v)}<button type="button" class="btn" class:active={when === v} aria-pressed={when === v} data-testid={`dc-when-${v}`} onclick={() => (when = v)}>{t}</button>{/each}
  </div>
  <div class="grp" role="group" aria-label="Latency budget for one answer">
    <span class="lbl">Latency budget (live only)</span>
    {#each BUDGET as [v, t] (v)}<button type="button" class="btn" class:active={budgetMs === v} aria-pressed={budgetMs === v} data-testid={`dc-budget-${v}`} onclick={() => (budgetMs = v)}>{t}</button>{/each}
  </div>
  <div class="grp" role="group" aria-label="Peak requests per second">
    <span class="lbl">Peak requests per second</span>
    {#each RPS as [v, t] (v)}<button type="button" class="btn" class:active={rps === v} aria-pressed={rps === v} data-testid={`dc-rps-${v}`} onclick={() => (rps = v)}>{t}</button>{/each}
  </div>
  <div class="grp" role="group" aria-label="Traffic shape">
    <span class="lbl">Traffic</span>
    {#each TRAFFIC as [v, t] (v)}<button type="button" class="btn" class:active={traffic === v} aria-pressed={traffic === v} data-testid={`dc-traffic-${v}`} onclick={() => (traffic = v)}>{t}</button>{/each}
  </div>
  <div class="grp" role="group" aria-label="Model file size">
    <span class="lbl">Model file</span>
    {#each SIZE as [v, t] (v)}<button type="button" class="btn" class:active={sizeMb === v} aria-pressed={sizeMb === v} data-testid={`dc-size-${v}`} onclick={() => (sizeMb = v)}>{t}</button>{/each}
  </div>
  <div class="grp" role="group" aria-label="Where the data may go">
    <span class="lbl">The user’s data</span>
    {#each STAY as [v, t] (String(v))}<button type="button" class="btn" class:active={stay === v} aria-pressed={stay === v} data-testid={`dc-stay-${v}`} onclick={() => (stay = v)}>{t}</button>{/each}
  </div>

  <p class="sub">Options (tap one for its reasons)</p>
  <ul class="opts" data-testid="dc-options">
    {#each verdicts as v (v.id)}
      <li>
        <button type="button" class={`opt ${v.level}`} class:sel={picked === v.id} aria-pressed={picked === v.id} data-testid={`dc-opt-${v.id}`} data-level={v.level} onclick={() => (picked = v.id)}>
          <span class="mark" aria-hidden="true">{LEVEL_MARK[v.level]}</span>
          <span class="nm">{v.name}</span>
          <span class="lv">{LEVEL_LABEL[v.level]}</span>
        </button>
      </li>
    {/each}
  </ul>
  <div class="why" data-testid="dc-why" aria-live="polite">
    <strong>{current.name}: {LEVEL_LABEL[current.level].toLowerCase()}</strong>
    <ul>{#each current.reasons as t (t)}<li>{t}</li>{/each}</ul>
  </div>

  <p class="sub">{when === 'live' ? 'Arithmetic for an always-on API' : 'Arithmetic for a batch job'} (made-up numbers)</p>
  <Slider label="Model time per request" bind:value={modelMs} min={5} max={200} step={5} digits={0} format={(v) => `${v} ms`} />
  {#if when === 'live'}
    <div class="grp" role="group" aria-label="Target busy share per replica">
      <span class="lbl">Keep each replica at most</span>
      {#each BUSY as [v, t] (v)}<button type="button" class="btn" class:active={busy === v} aria-pressed={busy === v} data-testid={`dc-busy-${v}`} onclick={() => (busy = v)}>{t} busy</button>{/each}
    </div>
  {/if}
  {#if when === 'live'}
    <dl class="read" data-testid="dc-read">
      <dt>Work arriving</dt><dd data-testid="dc-load">{f0(rps)} × {modelMs} ms = {sz.load.toFixed(2)} replicas’ worth</dd>
      <dt>Replicas</dt><dd data-testid="dc-replicas"><strong>{sz.replicas}</strong>, each {pct(sz.rho)} busy</dd>
      <dt>Model stage, mean</dt><dd data-testid="dc-mean">{f0(sz.meanMs)} ms (queue + scoring)</dd>
      <dt>Model stage, p99</dt><dd data-testid="dc-p99m">{f0(sz.p99Ms)} ms = {modelMs} × {LN100.toFixed(3)} ÷ (1 − {sz.rho.toFixed(2)})</dd>
      <dt>Whole request, p99</dt><dd data-testid="dc-p99"><strong>{f0(sz.totalP99)} ms</strong> = {NETWORK_MS} network + {PREPOST_MS} pre/post + {f0(sz.p99Ms)}</dd>
      <dt>Budget</dt><dd data-testid="dc-verdict" class:bad={sz.overBudget} class:good={!sz.overBudget}>{sz.overBudget ? `over by ${f0(sz.totalP99 - budgetMs)} ms` : `${f0(budgetMs - sz.totalP99)} ms to spare`} (budget {budgetMs >= 1000 ? `${budgetMs / 1000} s` : `${budgetMs} ms`})</dd>
    </dl>
    <svg viewBox={`0 0 ${W} ${H}`} role="img" data-testid="dc-plot"
      aria-label={`Estimated p99 of a whole request against how busy each replica is. At ${pct(sz.rho)} busy it is ${f0(sz.totalP99)} ms. The budget is ${budgetMs} ms. The curve rises steeply as the busy share nears 100%.`}>
      <rect class="frame" x={L} y={T0} width={W - L - Rr} height={H - B - T0} />
      {#each ticks as v (v)}
        <line class="grid" x1={L} x2={W - Rr} y1={Y(v)} y2={Y(v)} />
        <text class="tk" x={L - 4} y={Y(v) + 3} text-anchor="end">{tlabel(v)}</text>
      {/each}
      {#each [0, 0.5, 0.9] as v (v)}<text class="tk" x={X(v)} y={H - B + 13} text-anchor="middle">{Math.round(v * 100)}%</text>{/each}
      <text class="tk" x={(L + W - Rr) / 2} y={H - 2} text-anchor="middle">how busy each replica is</text>
      <line class="budget" x1={L} x2={W - Rr} y1={Y(budgetMs)} y2={Y(budgetMs)} />
      <text class="bt" x={L + 4} y={Y(budgetMs) - 3}>budget</text>
      <polyline class="curve" points={curve} />
      <circle class="cur" cx={X(Math.min(sz.rho, 0.95))} cy={Y(here)} r="5" />
    </svg>
  {:else}
    <dl class="read" data-testid="dc-read">
      <dt>Rows to score</dt><dd>{f0(BATCH_ROWS)}</dd>
      <dt>One worker</dt><dd data-testid="dc-batch">{modelMs} ms per row = {sz.batchHours.toFixed(1)} hours</dd>
      <dt>Eight workers</dt><dd>{(sz.batchHours / 8).toFixed(1)} hours</dd>
    </dl>
    <p class="note">No one waits for a batch job, so p99 and queues do not matter. Only rows per second does.</p>
  {/if}
</div>

<style>
  .btn.active { background: var(--accent); border-color: var(--accent); color: var(--bg); }
  .grp { display: flex; flex-wrap: wrap; gap: 0.4rem; align-items: center; margin-top: 0.5rem; }
  .lbl { flex-basis: 100%; font-size: 0.85rem; font-weight: 600; color: var(--text-muted); }
  .sub { margin: 0.9rem 0 0.3rem; font-weight: 700; font-size: 0.92rem; }
  .opts { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.35rem; }
  .opts li { margin: 0; }
  .opt { display: grid; grid-template-columns: 1.4rem 1fr auto; gap: 0.4rem; align-items: center; width: 100%; min-height: 44px; padding: 0.35rem 0.6rem; text-align: left; font: inherit; font-size: 0.92rem; color: var(--text); background: var(--bg-elev); border: 2px solid var(--border-strong); border-radius: var(--radius-sm); cursor: pointer; }
  .opt.fit { border-style: solid; border-color: var(--c-good); }
  .opt.maybe { border-style: dashed; border-color: var(--c-neutral); }
  .opt.hard { border-style: dotted; border-color: var(--c-bad); color: var(--text-muted); }
  .opt.sel { background: var(--bg-sunken); box-shadow: 0 0 0 2px var(--accent); }
  .mark { font-weight: 800; text-align: center; }
  .opt.fit .mark { color: var(--c-good); }
  .opt.hard .mark { color: var(--c-bad); }
  .lv { font-size: 0.8rem; font-weight: 700; }
  .why { margin-top: 0.5rem; padding: 0.5rem 0.7rem; background: var(--bg-sunken); border-radius: var(--radius-sm); font-size: 0.9rem; }
  .why ul { margin: 0.3rem 0 0; padding-left: 1.1rem; }
  .why li { margin: 0.2rem 0; }
  .read { display: grid; grid-template-columns: max-content 1fr; gap: 0.2rem 0.7rem; margin: 0.4rem 0 0; font-size: 0.9rem; }
  .read dt { font-weight: 700; color: var(--text-muted); }
  .read dd { margin: 0; font-variant-numeric: tabular-nums; min-width: 0; overflow-wrap: anywhere; }
  .read dd.good { color: var(--c-good); font-weight: 700; }
  .read dd.bad { color: var(--c-bad); font-weight: 700; }
  .note { margin: 0.5rem 0 0; font-size: 0.9rem; }
  svg { display: block; width: 100%; max-width: 360px; height: auto; margin: 0.4rem auto 0; background: var(--bg-sunken); border-radius: var(--radius-sm); }
  .frame { fill: none; stroke: var(--border-strong); }
  .grid { stroke: var(--border); stroke-dasharray: 3 3; }
  .tk, .bt { font-size: 10.5px; fill: var(--text-muted); }
  .curve { fill: none; stroke: var(--c-value); stroke-width: 2.5; }
  .budget { stroke: var(--text); stroke-width: 1.5; stroke-dasharray: 6 4; }
  .cur { fill: var(--c-second); stroke: var(--bg); stroke-width: 1.5; }
</style>
