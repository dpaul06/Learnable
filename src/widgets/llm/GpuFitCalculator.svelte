<script lang="ts">
  // P10.B4: "Will it fit on my GPU?" Memory per GPU as a stacked bar, plus training FLOPs = 6ND and a time estimate.
  // All arithmetic is in gpuFitFns.ts. GPU memory sizes are vendor sizes (nominal); usable memory is somewhat lower.
  import Slider from '../kit/Slider.svelte';
  import {
    SHAPES, GPUS, PEAKS, memory, paramCount, trainFlops, trainSeconds, fmtBytes, fmtDuration, fmtSci, fmtRatio,
    type Prec, type Opt, type Mode,
  } from './gpuFitFns';

  let shapeIdx = $state(1); // -1 = custom
  let L = $state(SHAPES[1].L);
  let d = $state(SHAPES[1].d);
  let mode = $state<Mode>('train');
  let prec = $state<Prec>('bf16');
  let opt = $state<Opt>('adam');
  let master = $state(true);
  let ckpt = $state(false);
  let flash = $state(true);
  let batch = $state(8);
  let seq = $state(1024);
  let tokens = $state(3e11);
  let gpus = $state(1024);
  let peakId = $state('a100');
  let mfu = $state(0.4);

  const training = $derived(mode === 'train');
  const mem = $derived(memory({ L, d, mode, prec, opt, master, ckpt, flash, batch, seq }));
  const effPrec = $derived<Prec>(training && (prec === 'int8' || prec === 'int4') ? 'bf16' : prec);
  const flops = $derived(trainFlops(mem.N, tokens));
  const peak = $derived(PEAKS.find((p) => p.id === peakId)!.tflops);
  const secs = $derived(trainSeconds(flops, gpus, peak, mfu));
  const segs = $derived(
    [
      { key: 'weights', name: 'Weights', v: mem.weights },
      { key: 'grads', name: 'Gradients', v: mem.grads },
      { key: 'optim', name: 'Optimizer states', v: mem.optim },
      { key: 'acts', name: 'Activations', v: mem.acts },
      { key: 'kv', name: 'KV cache', v: mem.kv },
    ].filter((x) => x.v > 0),
  );
  const pct = (v: number) => `${((v / mem.total) * 100).toFixed(1)}%`;

  function pickShape(i: number) { shapeIdx = i; L = SHAPES[i].L; d = SHAPES[i].d; }
  function setMode(m: Mode) {
    mode = m;
    if (m === 'train' && (prec === 'int8' || prec === 'int4')) prec = 'bf16';
  }
  const PRECS: Prec[] = ['fp32', 'bf16', 'fp16', 'int8', 'int4'];
  const TOKEN_OPTS = [1e9, 1e10, 1e11, 3e11, 1e12, 15e12];
  const tokName = (t: number) => (t >= 1e12 ? `${t / 1e12} trillion` : `${t / 1e9} billion`);
</script>

<div class="gf" data-testid="gf-root" data-total={mem.total} data-n={mem.N}>
  <p class="gf-t">Model shape <span class="gf-s">(GPT-2 style, vocabulary 50,257, width ÷ 64 heads)</span></p>
  <div class="gf-row" role="group" aria-label="Model shape">
    {#each SHAPES as s, i (s.label)}
      <button type="button" class="gf-pill" aria-pressed={shapeIdx === i} data-testid={`gf-shape-${i}`} onclick={() => pickShape(i)}>{s.label}</button>
    {/each}
  </div>
  <Slider label="Layers" bind:value={L} min={2} max={128} step={1} digits={0} oninput={() => (shapeIdx = -1)} />
  <Slider label="Width" bind:value={d} min={256} max={16384} step={64} digits={0} oninput={() => (shapeIdx = -1)} />
  <p class="gf-n" data-testid="gf-params">Parameters N = <b>{(mem.N / 1e9).toFixed(mem.N < 1e9 ? 3 : 2)} billion</b> ({mem.N.toLocaleString('en-US')})</p>

  <p class="gf-t">What you do</p>
  <div class="gf-row" role="group" aria-label="Training or inference">
    <button type="button" class="gf-pill" aria-pressed={training} data-testid="gf-mode-train" onclick={() => setMode('train')}>Train</button>
    <button type="button" class="gf-pill" aria-pressed={!training} data-testid="gf-mode-infer" onclick={() => setMode('infer')}>Run (inference)</button>
  </div>

  <p class="gf-t">Number format <span class="gf-s">(bf16 and fp16 use the same 2 bytes)</span></p>
  <div class="gf-row" role="group" aria-label="Number format">
    {#each PRECS as p (p)}
      {@const off = training && (p === 'int8' || p === 'int4')}
      <button type="button" class="gf-pill" aria-pressed={effPrec === p} disabled={off} data-testid={`gf-prec-${p}`} onclick={() => (prec = p)}>{p}</button>
    {/each}
  </div>
  {#if training}
    <p class="gf-s">int8 and int4 are used to run models, not to train them here.</p>
    <p class="gf-t">Optimizer</p>
    <div class="gf-row" role="group" aria-label="Optimizer">
      <button type="button" class="gf-pill" aria-pressed={opt === 'sgd'} data-testid="gf-opt-sgd" onclick={() => (opt = 'sgd')}>SGD</button>
      <button type="button" class="gf-pill" aria-pressed={opt === 'sgdm'} data-testid="gf-opt-sgdm" onclick={() => (opt = 'sgdm')}>SGD + momentum</button>
      <button type="button" class="gf-pill" aria-pressed={opt === 'adam'} data-testid="gf-opt-adam" onclick={() => (opt = 'adam')}>Adam / AdamW</button>
    </div>
    <div class="gf-row">
      <label class="gf-chk"><input type="checkbox" bind:checked={master} disabled={effPrec === 'fp32'} data-testid="gf-master" /> fp32 master copy of the weights (16-bit formats)</label>
      <label class="gf-chk"><input type="checkbox" bind:checked={ckpt} data-testid="gf-ckpt" /> activation checkpointing</label>
    </div>
  {/if}
  {#if training}
    <div class="gf-row">
      <label class="gf-chk"><input type="checkbox" bind:checked={flash} data-testid="gf-flash" /> attention does not store the s×s scores (FlashAttention style)</label>
    </div>
  {/if}

  <div class="gf-sel">
    <label>Sequences per step (batch) <select bind:value={batch} data-testid="gf-batch">{#each [1, 2, 4, 8, 16, 32, 64] as b (b)}<option value={b}>{b}</option>{/each}</select></label>
    <label>Tokens per sequence <select bind:value={seq} data-testid="gf-seq">{#each [256, 512, 1024, 2048, 4096, 8192, 32768] as s (s)}<option value={s}>{s.toLocaleString('en-US')}</option>{/each}</select></label>
  </div>

  <p class="gf-t">Memory on one GPU: <b data-testid="gf-total">{fmtBytes(mem.total)}</b></p>
  <div class="gf-bar" role="img" aria-label={`Memory by kind: ${segs.map((x) => `${x.name} ${fmtBytes(x.v)}`).join(', ')}`}>
    {#each segs as x (x.key)}
      <span class={`gf-seg gf-${x.key}`} style={`width: ${(x.v / mem.total) * 100}%`}></span>
    {/each}
  </div>
  <ul class="gf-leg">
    {#each segs as x (x.key)}
      <li><span class={`gf-sw gf-${x.key}`} aria-hidden="true"></span> {x.name}: <b data-testid={`gf-seg-${x.key}`}>{fmtBytes(x.v)}</b> <span class="gf-s">({pct(x.v)})</span></li>
    {/each}
  </ul>
  {#if !training}<p class="gf-s">The KV cache (P10.C2) holds the keys and values of every earlier token, in 16 bits here. Inference activations are small and left out.</p>{/if}

  <ul class="gf-gpus" data-testid="gf-gpus">
    {#each GPUS as g (g.id)}
      {@const need = mem.total / (g.gb * 1e9)}
      <li data-testid={`gf-gpu-${g.id}`} data-fits={need <= 1}>
        <span class="gf-gname">{g.name}, {g.gb} GB</span>
        <span class="gf-gbar" aria-hidden="true"><span class="gf-gfill" class:over={need > 1} style={`width: ${Math.min(need, 1) * 100}%`}></span></span>
        <span class="gf-gres">{#if need <= 1}Fits: {(need * 100).toFixed(0)}% used{:else}Does not fit: needs {fmtRatio(need)}× the memory{/if}</span>
      </li>
    {/each}
  </ul>
  <p class="gf-s">Sizes are the vendors’ nominal sizes; the memory you can really use is a little lower. This is the whole job on one GPU. Sharing it across GPUs is P10.B6.</p>

  <p class="gf-t">Compute {#if training}to train{:else}per generated token{/if}</p>
  {#if training}
    <div class="gf-sel">
      <label>Training tokens D <select bind:value={tokens} data-testid="gf-tokens">{#each TOKEN_OPTS as t (t)}<option value={t}>{tokName(t)}</option>{/each}</select></label>
      <label>GPUs <select bind:value={gpus} data-testid="gf-gpucount">{#each [1, 8, 64, 1024] as g (g)}<option value={g}>{g}</option>{/each}</select></label>
      <label>Chip <select bind:value={peakId} data-testid="gf-peak">{#each PEAKS as p (p.id)}<option value={p.id}>{p.name}</option>{/each}</select></label>
    </div>
    <Slider label="Assumed utilization (MFU)" bind:value={mfu} min={0.1} max={0.6} step={0.05} format={(v) => `${Math.round(v * 100)}%`} />
    <p class="gf-f">FLOPs ≈ 6ND = 6 × {(mem.N / 1e9).toFixed(2)} billion × {tokName(tokens)} = <b data-testid="gf-flops">{fmtSci(flops)}</b></p>
    <p class="gf-f">Time ≈ <b data-testid="gf-time">{fmtDuration(secs)}</b> on {gpus} GPU{gpus > 1 ? 's' : ''} at {Math.round(mfu * 100)}% of peak.</p>
    <p class="gf-s">The utilization is an assumption you choose, not a measurement (P10.B8 for what limits it), and the time assumes perfect scaling over GPUs.{#if effPrec === 'fp32'} The chip peaks listed are for 16-bit math: fp32 math has a lower peak, so for fp32 training this time is too short.{/if}</p>
  {:else}
    <p class="gf-f">FLOPs per generated token ≈ 2N = <b data-testid="gf-flops">{fmtSci(2 * mem.N)}</b></p>
  {/if}
</div>

<style>
  .gf { max-width: 34rem; margin-inline: auto; display: grid; gap: 0.35rem; }
  .gf button:focus-visible, .gf select:focus-visible, .gf input:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .gf-t { margin: 0.6rem 0 0.1rem; font-size: 0.88rem; font-weight: 600; }
  .gf-s { font-weight: 400; color: var(--text-muted); font-size: 0.78rem; margin: 0; }
  .gf-n, .gf-f { margin: 0.2rem 0; font-size: 0.88rem; overflow-wrap: anywhere; }
  .gf-row { display: flex; flex-wrap: wrap; gap: 0.4rem; }
  .gf-pill { min-height: 44px; min-width: 44px; padding: 0.2rem 0.6rem; font: 600 0.82rem var(--font-body, inherit); color: var(--text); background: var(--bg-elev); border: 1px solid var(--border); border-radius: var(--radius-sm); cursor: pointer; }
  .gf-pill[aria-pressed='true'] { background: var(--c-value); border-color: var(--c-value); color: var(--bg); }
  .gf-pill:disabled { opacity: 0.45; cursor: not-allowed; }
  .gf-chk { display: flex; align-items: center; gap: 0.5rem; min-height: 44px; font-size: 0.84rem; }
  .gf-chk input { width: 1.2rem; height: 1.2rem; flex: none; }
  .gf-sel { display: grid; gap: 0.4rem; }
  .gf-sel label { display: grid; gap: 0.15rem; font-size: 0.84rem; font-weight: 600; }
  .gf-sel select { min-height: 44px; font: inherit; font-weight: 400; color: var(--text); background: var(--bg-elev); border: 1px solid var(--border); border-radius: var(--radius-sm); max-width: 100%; }
  .gf-bar { display: flex; height: 26px; border: 1px solid var(--border); border-radius: 4px; overflow: hidden; }
  .gf-seg { height: 100%; min-width: 2px; }
  .gf-weights { background: var(--c-value); }
  .gf-grads { background: var(--c-grad); }
  .gf-optim { background: var(--c-second); }
  .gf-acts { background: var(--c-neutral); }
  .gf-kv { background: repeating-linear-gradient(135deg, var(--c-value) 0 4px, transparent 4px 8px); outline: 1px solid var(--c-value); outline-offset: -1px; }
  .gf-leg { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.2rem; font-size: 0.84rem; }
  .gf-sw { display: inline-block; width: 0.8rem; height: 0.8rem; border-radius: 2px; vertical-align: -1px; }
  .gf-gpus { list-style: none; margin: 0.4rem 0 0; padding: 0; display: grid; gap: 0.5rem; }
  .gf-gpus li { display: grid; gap: 0.15rem; }
  .gf-gname { font-size: 0.82rem; font-weight: 600; }
  .gf-gbar { display: block; height: 10px; background: var(--bg-elev); border: 1px solid var(--border); border-radius: 3px; overflow: hidden; }
  .gf-gfill { display: block; height: 100%; background: var(--c-good); }
  .gf-gfill.over { background: repeating-linear-gradient(135deg, var(--c-bad) 0 4px, transparent 4px 7px); outline: 1px solid var(--c-bad); outline-offset: -1px; }
  .gf-gres { font-size: 0.82rem; }
  .gf-gpus li[data-fits='false'] .gf-gres { color: var(--c-bad); }
</style>
