<script lang="ts">
  // P10.E3: validation-loss curves of a real run (LoRA by hand on SmolLM2-135M, CPU, an invented task), from loraRun.json.
  // Pick which runs to show, move the step marker, read the loss of each run at that step.
  import data from './loraRun.json';

  type Run = { id: string; label: string; trainable: number; seconds: number; val: [number, number][] };
  const runs = data.runs as Run[];
  const STYLE: Record<string, { color: string; dash: string; shape: 'o' | 's' | 't' | 'd' | 'x' }> = {
    full: { color: 'var(--c-value)', dash: '', shape: 'o' },
    lora16: { color: 'var(--c-good)', dash: '6 3', shape: 's' },
    lora4: { color: 'var(--c-second)', dash: '2 3', shape: 't' },
    lora1: { color: 'var(--text)', dash: '9 3 2 3', shape: 'd' },
  };
  let on = $state<Record<string, boolean>>({ full: true, lora16: true, lora4: true, lora1: true });
  const steps = data.val_steps as number[];
  let si = $state(steps.length - 1);
  const step = $derived(steps[si]);

  const W = 320, H = 230, L = 34, R = 18, T = 8, B = 28;
  const xmax = steps[steps.length - 1];
  const ymax = 5, ymin = 0.15; // a log scale: the early drop and the late differences both show
  const X = (s: number) => L + (s / xmax) * (W - L - R);
  const Y = (v: number) => T + (Math.log(ymax / v) / Math.log(ymax / ymin)) * (H - T - B);
  const path = (run: Run) => run.val.map(([s, v], i) => `${i ? 'L' : 'M'}${X(s).toFixed(1)},${Y(v).toFixed(1)}`).join(' ');
  const at = (run: Run, s: number) => run.val.find((p) => p[0] === s)![1];
  const marks = (run: Run) => run.val.filter((_, i) => i % 6 === 0);
  const fmt3 = (v: number) => v.toFixed(3);
  const yTicks = [0.2, 0.5, 1, 2, 4];
  const xTicks = [0, 100, 200, 300].filter((t) => t <= xmax);
</script>

<div class="lc" data-testid="lc-root" data-step={step}>
  <div class="lc-row" role="group" aria-label="Runs to show">
    {#each runs as run (run.id)}
      <button type="button" class="lc-pill" aria-pressed={on[run.id]} data-testid={`lc-run-${run.id}`} onclick={() => (on[run.id] = !on[run.id])}>
        <svg width="26" height="12" viewBox="0 0 26 12" aria-hidden="true"><line x1="0" y1="6" x2="26" y2="6" stroke={STYLE[run.id].color} stroke-width="2.2" stroke-dasharray={STYLE[run.id].dash} />
          {#if STYLE[run.id].shape === 'o'}<circle cx="13" cy="6" r="3" fill={STYLE[run.id].color} />{:else if STYLE[run.id].shape === 's'}<rect x="10" y="3" width="6" height="6" fill={STYLE[run.id].color} />{:else if STYLE[run.id].shape === 't'}<polygon points="13,2.5 16.5,9 9.5,9" fill={STYLE[run.id].color} />{:else}<polygon points="13,2 16.5,6 13,10 9.5,6" fill={STYLE[run.id].color} />{/if}
        </svg>
        {run.label}
      </button>
    {/each}
  </div>

  <svg class="lc-svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Validation loss (logarithmic scale) against training step for the runs that are switched on">
    {#each yTicks as t (t)}
      <line x1={L} x2={W - R} y1={Y(t)} y2={Y(t)} class="lc-grid" />
      <text x={L - 4} y={Y(t) + 3} class="lc-tick" text-anchor="end">{t}</text>
    {/each}
    {#each xTicks as t (t)}
      <text x={X(t)} y={H - 14} class="lc-tick" text-anchor="middle">{t}</text>
    {/each}
    <text x={(L + W - R) / 2} y={H - 2} class="lc-tick" text-anchor="middle">training step</text>
    <line x1={L} x2={W - R} y1={Y(data.floor)} y2={Y(data.floor)} class="lc-floor" />
    <text x={W - R} y={Y(data.floor) - 3} class="lc-tick" text-anchor="end">floor {data.floor.toFixed(2)}</text>
    {#each runs as run (run.id)}
      {#if on[run.id]}
        <path d={path(run)} fill="none" stroke={STYLE[run.id].color} stroke-width="2" stroke-dasharray={STYLE[run.id].dash} />
        {#each marks(run) as [s, v] (s)}
          {#if STYLE[run.id].shape === 'o'}<circle cx={X(s)} cy={Y(v)} r="2.6" fill={STYLE[run.id].color} />{:else if STYLE[run.id].shape === 's'}<rect x={X(s) - 2.5} y={Y(v) - 2.5} width="5" height="5" fill={STYLE[run.id].color} />{:else if STYLE[run.id].shape === 't'}<polygon points={`${X(s)},${Y(v) - 3.4} ${X(s) + 3.2},${Y(v) + 2.6} ${X(s) - 3.2},${Y(v) + 2.6}`} fill={STYLE[run.id].color} />{:else}<polygon points={`${X(s)},${Y(v) - 3.4} ${X(s) + 3},${Y(v)} ${X(s)},${Y(v) + 3.4} ${X(s) - 3},${Y(v)}`} fill={STYLE[run.id].color} />{/if}
        {/each}
      {/if}
    {/each}
    <line x1={X(step)} x2={X(step)} y1={T} y2={H - B} class="lc-cursor" />
  </svg>

  <div class="lc-sl">
    <label for="lc-step"><span>Step</span><output for="lc-step" data-testid="lc-step">{step}</output></label>
    <input id="lc-step" type="range" min="0" max={steps.length - 1} step="1" bind:value={si} data-testid="lc-slider" aria-valuetext={`step ${step}`} />
  </div>
  <ul class="lc-read" data-testid="lc-read">
    <li data-testid="lc-val-base">Before training (base model): <b>{fmt3(data.base_val)}</b></li>
    {#each runs as run (run.id)}
      {#if on[run.id]}<li data-testid={`lc-val-${run.id}`}>{run.label}: <b>{fmt3(at(run, step))}</b></li>{/if}
    {/each}
  </ul>

</div>

<style>
  .lc { max-width: 34rem; margin-inline: auto; display: grid; gap: 0.4rem; }
  .lc button:focus-visible, .lc input:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .lc-row { display: flex; flex-wrap: wrap; gap: 0.4rem; }
  .lc-pill { display: inline-flex; align-items: center; gap: 0.4rem; min-height: 44px; padding: 0.2rem 0.6rem; font: 600 0.8rem var(--font-body, inherit); color: var(--text); background: var(--bg-elev); border: 1px solid var(--border); border-radius: var(--radius-sm); cursor: pointer; }
  .lc-pill[aria-pressed='true'] { border-color: var(--accent); box-shadow: inset 0 0 0 1px var(--accent); background: var(--accent-soft); }
  .lc-svg { width: 100%; height: auto; }
  .lc-grid { stroke: var(--border); stroke-width: 0.6; }
  .lc-tick { font-size: 9px; fill: var(--text-muted); }
  .lc-floor { stroke: var(--c-neutral); stroke-width: 1; stroke-dasharray: 1 3; }
  .lc-cursor { stroke: var(--text-muted); stroke-width: 1; }
  .lc-sl { display: grid; gap: 0.1rem; }
  .lc-sl label { display: flex; justify-content: space-between; font-size: 0.9rem; font-weight: 600; }
  .lc-sl output { font-family: var(--font-mono); color: var(--accent); }
  .lc-sl input { width: 100%; height: 36px; margin: 0; accent-color: var(--accent); touch-action: pan-y; }
  .lc-read { margin: 0; padding-left: 1.1rem; display: grid; gap: 0.1rem; font-size: 0.86rem; }
</style>
