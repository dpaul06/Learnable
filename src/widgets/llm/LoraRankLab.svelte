<script lang="ts">
  // P10.E3: a frozen W, the trainable pair B (d x r) and A (r x k), a rank slider with the parameter count,
  // and (second part) the whole model: trainable parameters and training memory for full fine-tuning, LoRA and QLoRA.
  // All arithmetic is in loraFns.ts. Memory follows P10.B4 (bytes per parameter); activations are not counted.
  import {
    LAYERS, MODELS, MODS, MOD_NAME, fullParams, loraParams, breakEvenRank, maxRank, totalParams, loraTotal, modShape,
    memFull, memLora, memQlora, fmtInt, fmtPct, fmtBytes, type Mod,
  } from './loraFns';

  let layerId = $state('sq4096');
  let rankIdx = $state(3); // index into the list of ranks

  const layer = $derived(LAYERS.find((l) => l.id === layerId)!);
  const ranks = $derived.by(() => {
    const top = maxRank(layer.d, layer.k);
    const out: number[] = [];
    for (let r = 1; r < top; r *= 2) out.push(r);
    out.push(top);
    return out;
  });
  const idx = $derived(Math.min(rankIdx, ranks.length - 1));
  const r = $derived(ranks[idx]);
  const full = $derived(fullParams(layer.d, layer.k));
  const lora = $derived(loraParams(layer.d, layer.k, r));
  const pct = $derived((100 * lora) / full);
  const over = $derived(lora > full);
  const breakEven = $derived(breakEvenRank(layer.d, layer.k));

  // the picture: areas to scale, thin shapes at least 2 px
  const S = 84; // px for the longer side of W
  const sc = $derived(S / Math.max(layer.d, layer.k));
  const wW = $derived(layer.k * sc);
  const hW = $derived(layer.d * sc);
  const rr = $derived(Math.max(2, r * sc));
  const gap = 22;
  const x0 = 6;
  const xB = $derived(x0 + S + gap + 6);
  const xA = $derived(xB + rr + gap);
  const vbW = $derived(xA + wW + 6);

  // the whole model
  let modelId = $state('smol135');
  let wr = $state(16);
  let mods = $state<Record<Mod, boolean>>({ q: true, k: true, v: true, o: true, gate: true, up: true, down: true });
  const model = $derived(MODELS.find((m) => m.id === modelId)!);
  const chosen = $derived(MODS.filter((m) => mods[m]));
  const N = $derived(totalParams(model));
  const T = $derived(loraTotal(model, wr, chosen));
  const capMin = $derived(Math.min(...MODS.filter((m) => mods[m]).map((m) => Math.min(...modShape(model, m)))));
  const capped = $derived(wr > capMin);
  const rows = $derived([
    { key: 'full', name: 'Full fine-tuning', m: memFull(model) },
    { key: 'lora', name: 'LoRA', m: memLora(model, wr, chosen) },
    { key: 'qlora', name: 'QLoRA', m: memQlora(model, wr, chosen) },
  ]);
  const maxTotal = $derived(rows[0].m.total);
  const wrOpts = [1, 4, 8, 16, 64, 256];
  const bad = $derived(chosen.length === 0);
</script>

<div class="lr" data-testid="lr-root" data-d={layer.d} data-k={layer.k} data-r={r} data-lora={lora} data-full={full} data-model-trainable={T}>
  <p class="lr-t">1. One weight matrix <span class="lr-s">(W is d × k: d outputs, k inputs)</span></p>
  <div class="lr-row" role="group" aria-label="Shape of the weight matrix">
    {#each LAYERS as l (l.id)}
      <button type="button" class="lr-pill" aria-pressed={layerId === l.id} data-testid={`lr-layer-${l.id}`} onclick={() => (layerId = l.id)}>{l.label}</button>
    {/each}
  </div>

  <div class="lr-sl">
    <label for="lr-rank"><span>Rank r</span><output for="lr-rank" data-testid="lr-r">{fmtInt(r)}</output></label>
    <input id="lr-rank" type="range" min="0" max={ranks.length - 1} step="1" value={idx} data-testid="lr-rank"
      aria-valuetext={`rank ${r}`} oninput={(e) => (rankIdx = Number((e.currentTarget as HTMLInputElement).value))} />
    <span class="lr-s">Steps double: 1, 2, 4, … up to min(d, k) = {fmtInt(maxRank(layer.d, layer.k))}.</span>
  </div>

  <svg class="lr-svg" viewBox={`0 0 ${vbW} ${S + 38}`} role="img"
    aria-label={`W is ${layer.d} by ${layer.k} and frozen. B is ${layer.d} by ${r}. A is ${r} by ${layer.k}.`}>
    <rect x={x0} y={20} width={wW} height={hW} class="lr-w" />
    <text x={x0} y={12} class="lr-lab">W frozen</text>
    <text x={x0} y={20 + hW + 13} class="lr-lab">{fmtInt(layer.d)} × {fmtInt(layer.k)}</text>
    <text x={x0 + S + 4} y={20 + hW / 2 + 5} class="lr-op">+</text>
    <rect x={xB} y={20} width={rr} height={hW} class="lr-b" />
    <text x={xB} y={12} class="lr-lab">B</text>
    <text x={xB} y={20 + hW + 13} class="lr-lab">{fmtInt(layer.d)} × {fmtInt(r)}</text>
    <text x={xB + rr + 5} y={20 + hW / 2 + 5} class="lr-op">×</text>
    <rect x={xA} y={20} width={wW} height={rr} class="lr-a" />
    <text x={xA} y={12} class="lr-lab">A</text>
    <text x={xA} y={20 + rr + 13} class="lr-lab">{fmtInt(r)} × {fmtInt(layer.k)}</text>
  </svg>
  <p class="lr-s">Drawn to scale (thin shapes are drawn 2 px wide). The product BA has the shape of W. Only B and A are trained.</p>

  <ul class="lr-nums">
    <li>Full update ΔW: <b data-testid="lr-full">{fmtInt(full)}</b> numbers</li>
    <li>LoRA, r(d + k): <b data-testid="lr-lora">{fmtInt(lora)}</b> numbers</li>
    <li>LoRA is <b data-testid="lr-pct">{fmtPct(pct)}</b> of the full update{#if !over}: 1 in <b data-testid="lr-ratio">{fmtInt(full / lora)}</b>{/if}</li>
    <li>Rank of BA: at most <b data-testid="lr-rankbound">{fmtInt(r)}</b>. Rank of W: up to {fmtInt(maxRank(layer.d, layer.k))}.</li>
  </ul>
  {#if over}
    <p class="lr-warn" data-testid="lr-over" role="status">At this rank B and A hold more numbers than W itself. LoRA only saves parameters when r is below dk/(d + k) = {breakEven.toFixed(breakEven < 100 ? 1 : 0)}.</p>
  {:else}
    <p class="lr-s" data-testid="lr-break">LoRA saves parameters while r is below dk/(d + k) = {breakEven.toFixed(breakEven < 100 ? 1 : 0)}.</p>
  {/if}

  <p class="lr-t">2. A whole model <span class="lr-s">(shapes from each model’s config.json)</span></p>
  <div class="lr-row" role="group" aria-label="Model">
    {#each MODELS as m (m.id)}
      <button type="button" class="lr-pill" aria-pressed={modelId === m.id} data-testid={`lm-model-${m.id}`} onclick={() => (modelId = m.id)}>{m.label}</button>
    {/each}
  </div>
  <p class="lr-t2">Rank r for every adapted matrix</p>
  <div class="lr-row" role="group" aria-label="Rank for the whole model">
    {#each wrOpts as o (o)}
      <button type="button" class="lr-pill lr-pill-s" aria-pressed={wr === o} data-testid={`lm-r-${o}`} onclick={() => (wr = o)}>{o}</button>
    {/each}
  </div>
  <p class="lr-t2">Which matrices get an adapter</p>
  <div class="lr-mods" role="group" aria-label="Matrices with an adapter">
    {#each MODS as m (m)}
      <label class="lr-chk"><input type="checkbox" bind:checked={mods[m]} data-testid={`lm-mod-${m}`} /><span class="lr-ml"><code>{MOD_NAME[m]}</code><span class="lr-s lr-blk">{modShape(model, m)[0]}×{modShape(model, m)[1]}</span></span></label>
    {/each}
  </div>

  {#if !bad && capped}
    <p class="lr-warn" role="status" data-testid="lm-cap">Rank {wr} is above min(d, k) for a ticked matrix ({capMin} here), and B·A cannot have a rank above min(d, k), so those extra numbers add no capacity.</p>
  {/if}
  {#if bad}
    <p class="lr-warn" role="status" data-testid="lm-none">Tick at least one matrix.</p>
  {:else}
    <p class="lr-n">Model: <b data-testid="lm-n">{fmtInt(N)}</b> parameters. Adapters: <b data-testid="lm-t">{fmtInt(T)}</b> = <b data-testid="lm-pct">{fmtPct((100 * T) / N)}</b> of the model. Saved adapter in 16 bits: <b data-testid="lm-file">{fmtBytes(2 * T)}</b>, against {fmtBytes(2 * N)} for the model.</p>
    <p class="lr-t2">Training memory before activations</p>
    <ul class="lr-mem">
      {#each rows as row (row.key)}
        <li data-testid={`lm-row-${row.key}`} data-total={row.m.total}>
          <span class="lr-mname">{row.name}: <b data-testid={`lm-total-${row.key}`}>{fmtBytes(row.m.total)}</b> <span class="lr-s">(weights {fmtBytes(row.m.weights)}, gradients {fmtBytes(row.m.grads)}, optimizer {fmtBytes(row.m.optim)})</span></span>
          <span class="lr-bar" aria-hidden="true">
            <span class="lr-seg lr-sw" style={`width: ${(row.m.weights / maxTotal) * 100}%`}></span><span class="lr-seg lr-sg" style={`width: ${(row.m.grads / maxTotal) * 100}%`}></span><span class="lr-seg lr-so" style={`width: ${(row.m.optim / maxTotal) * 100}%`}></span>
          </span>
        </li>
      {/each}
    </ul>
    <p class="lr-s">One scale for the bars: blue weights, orange gradients, pink optimizer states. Full: 16-bit weights and gradients, fp32 copy and Adam states (2 + 2 + 12 bytes per parameter). LoRA: frozen 16-bit base, fp32 adapters (16 bytes per adapter number). QLoRA: frozen linear layers at about 4.13 bits, embeddings and norms in 16 bits (an assumption), fp32 adapters. No activations (P10.B4).</p>
  {/if}
</div>

<style>
  .lr { max-width: 34rem; margin-inline: auto; display: grid; gap: 0.35rem; }
  .lr button:focus-visible, .lr input:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .lr-t { margin: 0.5rem 0 0.1rem; font-size: 0.92rem; font-weight: 700; }
  .lr-t2 { margin: 0.35rem 0 0; font-size: 0.86rem; font-weight: 600; }
  .lr-s { font-weight: 400; color: var(--text-muted); font-size: 0.78rem; margin: 0; }
  .lr-n { margin: 0.2rem 0; font-size: 0.88rem; overflow-wrap: anywhere; }
  .lr-row { display: flex; flex-wrap: wrap; gap: 0.4rem; }
  .lr-pill { min-height: 44px; min-width: 44px; padding: 0.2rem 0.6rem; font: 600 0.8rem var(--font-body, inherit); color: var(--text); background: var(--bg-elev); border: 1px solid var(--border); border-radius: var(--radius-sm); cursor: pointer; text-align: left; }
  .lr-pill-s { text-align: center; }
  .lr-pill[aria-pressed='true'] { background: var(--c-value); border-color: var(--c-value); color: var(--bg); }
  .lr-sl { display: grid; gap: 0.15rem; }
  .lr-sl label { display: flex; justify-content: space-between; gap: 0.75rem; font-size: 0.9rem; font-weight: 600; }
  .lr-sl output { font-variant-numeric: tabular-nums; font-family: var(--font-mono); color: var(--accent); }
  .lr-sl input { width: 100%; height: 36px; margin: 0; accent-color: var(--accent); cursor: pointer; touch-action: pan-y; }
  .lr-svg { width: 100%; height: auto; max-height: 190px; }
  .lr-w { fill: var(--c-neutral); fill-opacity: 0.35; stroke: var(--c-neutral); stroke-width: 1; }
  .lr-b { fill: var(--c-value); stroke: var(--c-value); }
  .lr-a { fill: var(--c-second); stroke: var(--c-second); }
  .lr-lab { font-size: 9.5px; fill: var(--text); font-weight: 600; }
  .lr-op { font-size: 16px; fill: var(--text); font-weight: 700; }
  .lr-nums { margin: 0; padding-left: 1.1rem; display: grid; gap: 0.15rem; font-size: 0.88rem; }
  .lr-warn { margin: 0; padding: 0.4rem 0.6rem; border: 1px solid var(--c-bad); border-radius: var(--radius-sm); font-size: 0.84rem; }
  .lr-mods { display: grid; grid-template-columns: 1fr 1fr; gap: 0 0.4rem; }
  .lr-chk { display: flex; align-items: center; gap: 0.35rem; min-height: 44px; font-size: 0.8rem; }
  .lr-ml { display: grid; line-height: 1.2; min-width: 0; }
  .lr-blk { display: block; }
  .lr-ml code { font-size: 0.8rem; background: none; padding: 0; }
  .lr-chk input { width: 1.2rem; height: 1.2rem; flex: none; }
  .lr-mem { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.6rem; }
  .lr-mem li { display: grid; gap: 0.15rem; }
  .lr-mname { font-size: 0.88rem; }
  .lr-bar { display: flex; height: 16px; border: 1px solid var(--border); border-radius: 3px; overflow: hidden; }
  .lr-seg { height: 100%; }
  .lr-sw { background: var(--c-value); }
  .lr-sg { background: var(--c-grad); }
  .lr-so { background: var(--c-second); }
</style>
