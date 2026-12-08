<script lang="ts">
  // P10.C2: real GPT-2 small timings, one machine and one run (medians over three repeats of the same loop).
  // The data are the time of each of 200 greedy decode steps with and without a KV cache (CPU, float32).
  import data from './kvCacheMeasured.json';

  const stepsN = data.stepMsCache.length;
  let k = $state(100);
  const W = 320;
  const Hh = 198;
  const l = 40;
  const r = 8;
  const t = 22;
  const b = 36;
  const maxY = $derived(Math.ceil(Math.max(...data.stepMsNoCache) / 10) * 10);
  const x = (i: number) => l + ((i - 1) / (stepsN - 1)) * (W - l - r);
  const y = (v: number) => t + (1 - v / maxY) * (Hh - t - b);
  const path = (a: number[]) => a.map((v, i) => `${i === 0 ? 'M' : 'L'}${x(i + 1).toFixed(1)},${y(v).toFixed(1)}`).join('');
  const ticksY = $derived([0, 1, 2, 3, 4].map((i) => (maxY * i) / 4));
  const ticksX = [1, 50, 100, 150, 200];
  const ctx = $derived(data.promptTokens + k - 1);
</script>

<div class="km" data-testid="km-root">
  <svg viewBox={`0 0 ${W} ${Hh}`} class="km-svg" role="img"
    aria-label={`Time of each decode step of GPT-2 small. Without a cache it rises from ${data.stepMsNoCache[0]} ms at step 1 to ${data.stepMsNoCache[stepsN - 1]} ms at step ${stepsN}. With a cache it stays between ${Math.min(...data.stepMsCache)} and ${Math.max(...data.stepMsCache)} ms.`}>
    {#each ticksY as v (v)}
      <line x1={l} x2={W - r} y1={y(v)} y2={y(v)} class="km-grid" />
      <text x={l - 4} y={y(v) + 3} text-anchor="end" class="km-t">{v}</text>
    {/each}
    {#each ticksX as v (v)}
      <text x={x(v)} y={Hh - 22} text-anchor={v === 200 ? 'end' : 'middle'} class="km-t">{v}</text>
    {/each}
    <text x={(l + W - r) / 2} y={Hh - 4} text-anchor="middle" class="km-t">decode step (new tokens so far)</text>
    <text x="4" y="10" class="km-t">ms per step</text>
    <path d={path(data.stepMsNoCache)} class="km-no" />
    <path d={path(data.stepMsCache)} class="km-yes" />
    <line x1={x(k)} x2={x(k)} y1={t} y2={Hh - b} class="km-cur" />
    <circle cx={x(k)} cy={y(data.stepMsNoCache[k - 1])} r="4" class="km-dot-no" />
    <rect x={x(k) - 3.5} y={y(data.stepMsCache[k - 1]) - 3.5} width="7" height="7" class="km-dot-yes" />
  </svg>
  <p class="km-legend"><span class="km-key km-k-yes"></span> with a cache (squares) <span class="km-key km-k-no"></span> without (circles)</p>
  <label class="km-label">Step <b data-testid="km-k">{k}</b> (context of {ctx} tokens in the pass without a cache)
    <input type="range" min="1" max={stepsN} step="1" bind:value={k} data-testid="km-slider" />
  </label>
  <dl class="km-dl">
    <dt>Without a cache</dt><dd data-testid="km-no">{data.stepMsNoCache[k - 1].toFixed(1)} ms</dd>
    <dt>With a cache</dt><dd data-testid="km-yes">{data.stepMsCache[k - 1].toFixed(1)} ms</dd>
  </dl>
  <p class="km-hint">GPT-2 small (124M parameters, MIT licence), 32-bit numbers, CPU ({data.machine.cpu}, {data.machine.threads} threads), greedy decoding of {stepsN} tokens after a {data.promptTokens}-token prompt. Each point is the median of three runs of one loop on one machine, with other programs running. Your hardware will differ.</p>
</div>

<style>
  .km { max-width: 32rem; margin-inline: auto; }
  .km-svg { display: block; width: 100%; height: auto; }
  .km-grid { stroke: var(--c-grid); }
  .km-t { font: 10px var(--font-mono, monospace); fill: var(--text-muted); }
  .km-no { fill: none; stroke: var(--c-second); stroke-width: 2; }
  .km-yes { fill: none; stroke: var(--c-value); stroke-width: 2; }
  .km-cur { stroke: var(--text-muted); stroke-dasharray: 3 3; }
  .km-dot-no { fill: var(--c-second); stroke: var(--bg-elev); }
  .km-dot-yes { fill: var(--c-value); stroke: var(--bg-elev); }
  .km-legend { margin: 0.3rem 0 0; font-size: 0.8rem; display: flex; flex-wrap: wrap; gap: 0.2rem 0.8rem; align-items: center; }
  .km-key { display: inline-block; width: 14px; height: 4px; vertical-align: middle; margin-right: 0.25rem; }
  .km-k-yes { background: var(--c-value); }
  .km-k-no { background: var(--c-second); }
  .km-label { display: block; margin-top: 0.4rem; font-size: 0.84rem; }
  .km-label input { display: block; width: 100%; min-height: 44px; margin: 0; }
  .km-label input:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .km-dl { display: grid; grid-template-columns: 1fr auto; gap: 0.1rem 0.6rem; margin: 0.3rem 0 0; font-size: 0.84rem; }
  .km-dl dt { color: var(--text-muted); }
  .km-dl dd { margin: 0; text-align: right; font: 600 0.84rem var(--font-mono, monospace); }
  .km-hint { margin: 0.5rem 0 0; font-size: 0.76rem; color: var(--text-muted); }
</style>
