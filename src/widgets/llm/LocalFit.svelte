<script lang="ts">
  // P10.F4: "will it fit?" Weights + cache + overhead against a memory budget, and the bandwidth floor for decoding.
  // Bytes divided by bandwidth: a ceiling from arithmetic, never a measured speed. No animation.
  import data from './localModels.json';
  import { CTX_STEPS, plan, kvBytesPerToken, type Model, type Kind } from './localFits';

  const models = data.models as Model[];
  const quants = data.quants;
  const machines = data.machines as { id: string; label: string; kind: Kind; mem: number; bw: number; note: string }[];

  let modelId = $state('mistral-7b-v0.3');
  let quantId = $state('q4_k_m');
  let ctxIdx = $state(3); // 8,192
  let kv8 = $state(false);
  let machineId = $state('rtx4090');
  let mem = $state(24);
  let bw = $state(1008);
  let ramGB = $state(data.ramGB);
  let ramBw = $state(data.ramBw);
  let overhead = $state(1);
  let reserve = $state(4);

  const model = $derived(models.find((m) => m.id === modelId)!);
  const quant = $derived(quants.find((q) => q.id === quantId)!);
  const machine = $derived(machines.find((m) => m.id === machineId)!);
  const ctx = $derived(CTX_STEPS[ctxIdx]);
  const num = (v: number, lo: number, hi: number) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : lo);
  const p = $derived(plan({ model, bpw: quant.bpw, ctx, kv8, kind: machine.kind, mem: num(mem, 1, 4096), bw: num(bw, 1, 20000), reserve: num(reserve, 0, 512), overhead: num(overhead, 0, 64), ramGB: num(ramGB, 0, 4096), ramBw: num(ramBw, 1, 2000) }));

  function pickMachine(id: string) {
    machineId = id;
    const m = machines.find((x) => x.id === id)!;
    mem = m.mem;
    bw = m.bw;
    reserve = 4; // GB left for the system (an assumption)
  }

  const W = 320, H = 54, L = 4, R = 4;
  const scale = $derived(Math.max(p.total, p.budget) * 1.04);
  const x = (g: number) => L + (g / scale) * (W - L - R);
  const f = (v: number, d = 1) => v.toFixed(d);
  const fmtK = (n: number) => (n >= 1024 ? `${n / 1024}K` : String(n));
  const verdictText = $derived(
    p.verdict === 'fits' ? 'Fits' : p.verdict === 'offload' ? 'Fits only with partial offload' : 'Does not fit',
  );
  const verdictMark = $derived(p.verdict === 'fits' ? '✓' : p.verdict === 'offload' ? '◐' : '✕');
  const beyond = $derived(ctx > model.maxCtx);
</script>

<div class="lf" data-testid="lf-root" data-verdict={p.verdict}>
  <div class="lf-grid">
    <label class="lf-f"><span>Model</span>
      <select bind:value={modelId} data-testid="lf-model">
        {#each models as m (m.id)}<option value={m.id}>{m.label}</option>{/each}
      </select>
    </label>
    <label class="lf-f"><span>File type (bits per weight)</span>
      <select bind:value={quantId} data-testid="lf-quant">
        {#each quants as q (q.id)}<option value={q.id}>{q.label} ({q.bpw.toFixed(2)})</option>{/each}
      </select>
    </label>
    <label class="lf-f"><span>Machine</span>
      <select value={machineId} onchange={(e) => pickMachine((e.currentTarget as HTMLSelectElement).value)} data-testid="lf-machine">
        {#each machines as m (m.id)}<option value={m.id}>{m.label}</option>{/each}
      </select>
    </label>
  </div>

  <div class="lf-sl">
    <label for="lf-ctx"><span>Context length</span><output for="lf-ctx" data-testid="lf-ctx">{ctx.toLocaleString('en-US')} tokens</output></label>
    <input id="lf-ctx" type="range" min="0" max={CTX_STEPS.length - 1} step="1" bind:value={ctxIdx} data-testid="lf-ctx-slider" aria-valuetext={`${ctx.toLocaleString('en-US')} tokens`} />
    <div class="lf-ticks" aria-hidden="true">{#each CTX_STEPS as c (c)}<span>{fmtK(c)}</span>{/each}</div>
  </div>

  <button type="button" class="lf-pill" aria-pressed={kv8} data-testid="lf-kv8" onclick={() => (kv8 = !kv8)}>Cache in 8 bits (q8_0)</button>

  <div class="lf-grid2">
    <label class="lf-f"><span>{machine.kind === 'gpu' ? 'GPU memory (GB)' : 'Memory (GB)'}</span>
      <input type="number" min="1" max="4096" step="1" bind:value={mem} data-testid="lf-mem" inputmode="decimal" />
    </label>
    <label class="lf-f"><span>Bandwidth (GB/s)</span>
      <input type="number" min="1" max="20000" step="1" bind:value={bw} data-testid="lf-bw" inputmode="decimal" />
    </label>
  </div>
  <p class="lf-cap" data-testid="lf-note">{machine.note}</p>

  <details class="lf-det">
    <summary>Assumptions you can change</summary>
    <div class="lf-grid2">
      <label class="lf-f"><span>Runtime overhead (GB)</span>
        <input type="number" min="0" max="64" step="0.5" bind:value={overhead} data-testid="lf-over" inputmode="decimal" />
      </label>
      <label class="lf-f"><span>Left for the system (GB)</span>
        <input type="number" min="0" max="512" step="1" bind:value={reserve} data-testid="lf-reserve" inputmode="decimal" />
      </label>
      {#if machine.kind === 'gpu'}
        <label class="lf-f"><span>System RAM (GB)</span>
          <input type="number" min="0" max="4096" step="1" bind:value={ramGB} data-testid="lf-ram" inputmode="decimal" />
        </label>
        <label class="lf-f"><span>System RAM bandwidth (GB/s)</span>
          <input type="number" min="1" max="2000" step="1" bind:value={ramBw} data-testid="lf-rambw" inputmode="decimal" />
        </label>
      {/if}
    </div>
    <p class="lf-cap">The overhead is a guess for the runtime's buffers. The system share is taken from the pool on a shared-memory or CPU machine, and from system RAM on a GPU machine.</p>
  </details>

  <p class="lf-verdict" data-testid="lf-verdict" data-v={p.verdict}><span class="lf-mark" aria-hidden="true">{verdictMark}</span> {verdictText}</p>

  <svg class="lf-svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Weights ${f(p.w)} GB, cache ${f(p.kv)} GB and overhead ${f(p.over)} GB, total ${f(p.total)} GB, against a budget of ${f(p.budget)} GB.`} data-testid="lf-svg">
    <rect x={x(0)} y="14" width={Math.max(0.5, x(p.w) - x(0))} height="22" class="lf-w" data-testid="lf-seg-w" />
    <rect x={x(p.w)} y="14" width={Math.max(0.5, x(p.w + p.kv) - x(p.w))} height="22" class="lf-k" data-testid="lf-seg-k" />
    <rect x={x(p.w + p.kv)} y="14" width={Math.max(0.5, x(p.total) - x(p.w + p.kv))} height="22" class="lf-o" data-testid="lf-seg-o" />
    <line x1={x(p.budget)} x2={x(p.budget)} y1="6" y2="42" class="lf-b" />
    <text x={Math.min(x(p.budget), W - 4)} y="52" class="lf-t" text-anchor={x(p.budget) > W * 0.6 ? 'end' : 'start'}>budget {f(p.budget)} GB</text>
    <text x={L} y="10" class="lf-t">0</text>
  </svg>

  <ul class="lf-leg" data-testid="lf-legend">
    <li><svg width="14" height="14" aria-hidden="true"><rect width="14" height="14" class="lf-w" /></svg> Weights <b data-testid="lf-w">{f(p.w, 2)} GB</b></li>
    <li><svg width="14" height="14" aria-hidden="true"><rect width="14" height="14" class="lf-k" /></svg> Cache <b data-testid="lf-k">{f(p.kv, 2)} GB</b></li>
    <li><svg width="14" height="14" aria-hidden="true"><rect width="14" height="14" class="lf-o" /></svg> Overhead <b data-testid="lf-o">{f(p.over, 2)} GB</b></li>
    <li>Total <b data-testid="lf-total">{f(p.total, 2)} GB</b> of <b data-testid="lf-budget">{f(p.budget, 1)} GB</b></li>
  </ul>

  <dl class="lf-read">
    <div><dt>Cache per token</dt><dd data-testid="lf-kvtok">{(kvBytesPerToken(model) * (kv8 ? 8.5 / 16 : 1)).toLocaleString('en-US', { maximumFractionDigits: 0 })} bytes</dd></div>
    <div><dt>Bytes read per token</dt><dd data-testid="lf-read">{f(p.readGB, 2)} GB</dd></div>
    <div><dt>Speed ceiling</dt><dd data-testid="lf-tok">{p.tokPerS === null ? 'none' : `${p.tokPerS >= 100 ? p.tokPerS.toFixed(0) : p.tokPerS.toFixed(1)} tokens/s`}</dd></div>
  </dl>
  {#if p.verdict === 'offload'}
    <p class="lf-cap" data-testid="lf-offload">{p.layersOnGpu} of {model.layers} layers sit in GPU memory. The other {model.layers - (p.layersOnGpu ?? 0)} are read from system RAM at {f(num(ramBw, 1, 2000), 0)} GB/s.</p>
  {:else if p.verdict === 'no'}
    <p class="lf-cap" data-testid="lf-no">{machine.kind === 'gpu' ? 'Even with the rest in system RAM there is not enough room.' : 'Over the budget. Try fewer bits, a shorter context, a smaller model, or an 8-bit cache.'}</p>
  {/if}
  {#if beyond}<p class="lf-cap" data-testid="lf-beyond">This model's config supports contexts up to {model.maxCtx.toLocaleString('en-US')} tokens; the sum is shown anyway.</p>{/if}
</div>

<style>
  .lf { max-width: 36rem; margin-inline: auto; display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.45rem; font-size: 0.84rem; }
  .lf > * { min-width: 0; }
  .lf-grid, .lf-grid2 { display: grid; gap: 0.4rem; grid-template-columns: minmax(0, 1fr); }
  .lf-grid2 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .lf-f { display: grid; gap: 0.15rem; font-weight: 600; font-size: 0.8rem; }
  .lf-f select, .lf-f input { min-height: 44px; width: 100%; box-sizing: border-box; padding: 0.2rem 0.4rem; font: 500 0.88rem var(--font-body, inherit); color: var(--text); background: var(--bg-elev); border: 1px solid var(--border); border-radius: var(--radius-sm); }
  .lf button:focus-visible, .lf input:focus-visible, .lf select:focus-visible, .lf summary:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .lf-pill { min-height: 44px; justify-self: start; padding: 0.2rem 0.65rem; font: 600 0.8rem var(--font-body, inherit); color: var(--text); background: var(--bg-elev); border: 1px solid var(--border); border-radius: var(--radius-sm); cursor: pointer; }
  .lf-pill[aria-pressed='true'] { border-color: var(--accent); box-shadow: inset 0 0 0 1px var(--accent); background: var(--accent-soft); }
  .lf-sl { display: grid; gap: 0.1rem; }
  .lf-sl label { display: flex; justify-content: space-between; gap: 0.5rem; font-weight: 600; font-size: 0.88rem; }
  .lf-sl output { font-family: var(--font-mono); color: var(--accent); }
  .lf-sl input { width: 100%; height: 36px; margin: 0; accent-color: var(--accent); touch-action: pan-y; }
  .lf-ticks { display: flex; justify-content: space-between; font-size: 0.64rem; color: var(--text-muted); padding-inline: 4px; }
  .lf-cap { margin: 0; color: var(--text-muted); font-size: 0.78rem; }
  .lf-det { border: 1px solid var(--border); border-radius: var(--radius-sm); padding: 0.3rem 0.5rem; }
  .lf-det summary { cursor: pointer; font-weight: 600; min-height: 32px; display: flex; align-items: center; }
  .lf-verdict { margin: 0; padding: 0.4rem 0.6rem; font-weight: 700; font-size: 1rem; border: 2px solid var(--c-neutral); border-radius: var(--radius-sm); background: var(--bg-elev); }
  .lf-verdict[data-v='fits'] { border-color: var(--c-good); }
  .lf-verdict[data-v='no'] { border-color: var(--c-bad); }
  .lf-mark { display: inline-block; min-width: 1.2em; }
  .lf-svg { width: 100%; height: auto; }
  .lf-w { fill: color-mix(in srgb, var(--c-value) 45%, var(--bg)); stroke: var(--c-value); stroke-width: 1; }
  .lf-k { fill: color-mix(in srgb, var(--c-second) 40%, var(--bg)); stroke: var(--c-second); stroke-width: 1; }
  .lf-o { fill: color-mix(in srgb, var(--c-neutral) 35%, var(--bg)); stroke: var(--c-neutral); stroke-width: 1; }
  .lf-b { stroke: var(--text); stroke-width: 1.6; stroke-dasharray: 3 2; }
  .lf-t { font-size: 9px; fill: var(--text-muted); }
  .lf-leg { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.2rem 0.5rem; margin: 0; padding: 0; list-style: none; }
  .lf-leg li { display: flex; align-items: center; gap: 0.3rem; flex-wrap: wrap; }
  .lf-leg svg { flex: none; }
  .lf-leg b { font-family: var(--font-mono); }
  .lf-read { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0.35rem; margin: 0; }
  .lf-read div { border: 1px solid var(--border); border-radius: var(--radius-sm); padding: 0.25rem 0.4rem; background: var(--bg-elev); }
  .lf-read dt { font-size: 0.72rem; color: var(--text-muted); }
  .lf-read dd { margin: 0; font: 700 0.82rem var(--font-mono); overflow-wrap: anywhere; }
</style>
