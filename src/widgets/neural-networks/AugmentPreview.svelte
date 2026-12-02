<script lang="ts">
  // P4.18: augmentation preview. Part 1: change one transformation at a time on a sample picture.
  // Part 2: draw random combinations with a seeded generator and see 8 copies. Nothing animates, so Lite Mode needs no special case.
  import Slider from '../kit/Slider.svelte';
  import AugmentPix from './AugmentPix.svelte';
  import { mulberry32 } from '../probability/dice';
  import { SAMPLES, NEUTRAL, ALPHA, apply, noiseField, drawParams, warnings, type Params, type Policy, type Sample } from './augmentFns';

  const byId = (id: string) => SAMPLES.find((s) => s.id === id)!;
  let aId = $state('d6');
  let bId = $state('d9');
  let p = $state<Params>({ ...NEUTRAL });
  let seed = $state(7);
  let draw = $state(1);
  let policy = $state<Policy>({ flip: false, rotate: true, shift: true, colour: true, noise: true, cutout: false, mixup: false });

  const A = $derived(byId(aId));
  const kind = (s: Sample) => (s.c === 3 ? 'picture' : 'digit');
  const partners = $derived(SAMPLES.filter((s) => kind(s) === kind(A)));
  const B = $derived(kind(byId(bId)) === kind(A) ? byId(bId) : partners.find((s) => s.id !== aId)!);
  const scale = $derived(A.w / 8);

  const z = $derived(noiseField(seed, A.w * A.h * A.c));
  const res = $derived(apply(A, B, p, z));
  const warn = $derived(warnings(A, B, p, res));

  function pick(id: string) {
    const next = byId(id);
    if (kind(next) !== kind(A)) { p = { ...NEUTRAL }; bId = next.c === 3 ? (id === 'day' ? 'night' : 'day') : (id === 'd9' ? 'd6' : 'd9'); }
    else if (bId === id) bId = id === 'd9' ? 'd6' : id === 'night' ? 'day' : id === 'day' ? 'night' : 'd9';
    aId = id;
  }
  function reset() { p = { ...NEUTRAL }; }
  const pct = (v: number) => `${Math.round(v * 100)}%`;
  const labelText = (r: { labels: { cls: string; weight: number }[] }) => r.labels.map((l) => `${l.cls} ${pct(l.weight)}`).join(' and ');

  // ---- part 2: random copies
  const COPIES = 8;
  const copies = $derived.by(() => {
    const out = [];
    for (let i = 0; i < COPIES; i++) {
      const r = mulberry32(seed * 100003 + draw * 131 + i);
      const q = drawParams(r, policy, A);
      const partner = partners[Math.floor(r() * partners.length)];
      const zz = noiseField(seed * 1000 + draw * 10 + i, A.w * A.h * A.c);
      const rs = apply(A, partner, q, zz);
      out.push({ q, rs, partner, notes: warnings(A, partner, q, rs) });
    }
    return out;
  });
  const flagged = $derived(copies.map((c, i) => ({ i, notes: c.notes })).filter((c) => c.notes.length > 0));
  function again() { draw += 1; }
  function newSeed(e: Event) {
    const v = Math.floor(Number((e.target as HTMLInputElement).value));
    if (Number.isFinite(v) && v >= 0 && v <= 99999) { seed = v; draw = 1; }
  }
  const POLICY: { key: keyof Policy; label: string; range: string }[] = [
    { key: 'flip', label: 'Flip', range: 'mirror half the time' },
    { key: 'rotate', label: 'Rotate', range: '-15 to 15 degrees' },
    { key: 'shift', label: 'Shift', range: '1 pixel for digits, 2 for the picture' },
    { key: 'colour', label: 'Brightness and contrast', range: '-0.2 to 0.2 and 0.7 to 1.3 (saturation 0.6 to 1.4 for the picture)' },
    { key: 'noise', label: 'Noise', range: 'size 0 to 0.15' },
    { key: 'cutout', label: 'Cutout', range: 'a square of 20% to 40% of the width' },
    { key: 'mixup', label: 'Mixup', range: `lambda from Beta(${ALPHA}, ${ALPHA})` },
  ];
  const active = $derived(POLICY.filter((x) => policy[x.key]));
</script>

<div class="widget aug" data-testid="aug-root">
  <div class="widget-title">Part 1: one transformation at a time</div>
  <div class="widget-row pick" role="group" aria-label="Choose the sample picture">
    {#each SAMPLES as s (s.id)}
      <button type="button" class="btn btn-small" class:active={aId === s.id} aria-pressed={aId === s.id} data-testid={`aug-pick-${s.id}`} aria-label={s.name} onclick={() => pick(s.id)}>{s.digit !== null ? s.digit : s.cls === 'day' ? 'Day' : 'Night'}</button>
    {/each}
  </div>

  <div class="trio">
    <figure><AugmentPix data={A.data} w={A.w} h={A.h} c={A.c} label={`Original: ${A.name}`} testid="aug-orig" /><figcaption>Original</figcaption></figure>
    <figure><AugmentPix data={res.data} w={A.w} h={A.h} c={A.c} label={`Result of the transformations, label ${labelText(res)}`} testid="aug-result" /><figcaption>Result</figcaption></figure>
    <figure class:dim={p.lambda === 0}><AugmentPix data={B.data} w={B.w} h={B.h} c={B.c} label={`Image mixed in: ${B.name}`} testid="aug-mixin" /><figcaption>Mixed in (B)</figcaption></figure>
  </div>

  <div class="bars" data-testid="aug-bars" aria-label="The label of the result">
    <div class="bars-title">Label of the result</div>
    {#each res.labels as l, i (l.cls)}
      <div class="bar-row">
        <span class="bar-name">{l.cls}{res.labels.length === 2 ? (i === 0 ? ' (A)' : ' (B)') : ''}</span>
        <span class="bar-track"><span class={`bar-fill f${i}`} style={`width:${Math.round(l.weight * 100)}%`}></span></span>
        <span class="bar-val" data-testid={`aug-bar-${i}`}>{l.weight.toFixed(2)}</span>
      </div>
    {/each}
  </div>

  <div class="warns" data-testid="aug-warnings" aria-live="polite">
    {#if warn.length === 0}
      <p class="status good">No warning: nothing here should change which class this is.</p>
    {:else}
      {#each warn as t (t)}<p class="status bad"><span aria-hidden="true">⚠</span> {t}</p>{/each}
    {/if}
  </div>

  <div class="widget-controls two">
    <div class="widget-row">
      <button type="button" class="btn btn-small" class:active={p.flip} aria-pressed={p.flip} data-testid="aug-flip" onclick={() => (p.flip = !p.flip)}>Flip left to right</button>
      <button type="button" class="btn btn-small" data-testid="aug-reset" onclick={reset}>Reset all</button>
    </div>
    <Slider label="Rotate (degrees)" bind:value={p.angle} min={-180} max={180} step={5} digits={0} />
    <Slider label="Shift right (pixels)" bind:value={p.dx} min={-3 * scale} max={3 * scale} step={1} digits={0} />
    <Slider label="Shift down (pixels)" bind:value={p.dy} min={-3 * scale} max={3 * scale} step={1} digits={0} />
    <Slider label="Brightness (added)" bind:value={p.brightness} min={-0.5} max={0.5} step={0.05} digits={2} />
    <Slider label="Contrast (1 = unchanged)" bind:value={p.contrast} min={0.2} max={2} step={0.05} digits={2} />
    <Slider label={A.c === 3 ? 'Saturation (1 = unchanged)' : 'Saturation (needs the colour picture)'} bind:value={p.saturation} min={0} max={2} step={0.05} digits={2} />
    <Slider label="Noise size" bind:value={p.sigma} min={0} max={0.5} step={0.01} digits={2} />
    <Slider label="Cutout square (pixels, 0 = off)" bind:value={p.cutSize} min={0} max={A.w / 2} step={1} digits={0} />
    <Slider label="Cutout top row" bind:value={p.cutRow} min={0} max={A.h - 1} step={1} digits={0} />
    <Slider label="Cutout left column" bind:value={p.cutCol} min={0} max={A.w - 1} step={1} digits={0} />
    <label class="sel"><span>Mix in image B</span>
      <select bind:value={bId} data-testid="aug-mixsel">
        {#each partners.filter((s) => s.id !== aId) as s (s.id)}<option value={s.id}>{s.name}</option>{/each}
      </select>
    </label>
    <Slider label="Mixup lambda (0 = only A, 1 = only B)" bind:value={p.lambda} min={0} max={1} step={0.05} digits={2} />
  </div>
  <p class="widget-hint">Order of the steps: flip, rotate, shift, saturation, contrast, brightness, noise, cutout, then mixup with the unchanged image B. Black is 0 and white is 1. The noise pattern is fixed by the seed below.</p>

  <hr />
  <div class="widget-title">Part 2: random copies, as a training loop would draw them</div>
  <div class="widget-row" role="group" aria-label="Which transformations may be drawn">
    {#each POLICY as x (x.key)}
      <button type="button" class="btn btn-small" class:active={policy[x.key]} aria-pressed={policy[x.key]} data-testid={`aug-pol-${x.key}`} onclick={() => (policy[x.key] = !policy[x.key])}>{x.label}</button>
    {/each}
  </div>
  <div class="widget-row">
    <label class="seed">Seed <input type="number" min="0" max="99999" step="1" value={seed} onchange={newSeed} data-testid="aug-seed" /></label>
    <button type="button" class="btn btn-small btn-primary" data-testid="aug-again" onclick={again}>Random augment</button>
    <span class="note" data-testid="aug-draw">seed {seed}, draw {draw}</span>
  </div>
  <div class="grid" data-testid="aug-grid">
    {#each copies as c, i (i)}
      <figure class:risky={c.notes.length > 0}>
        <AugmentPix data={c.rs.data} w={A.w} h={A.h} c={A.c} label={`Copy ${i + 1}, label ${labelText(c.rs)}`} testid={`aug-copy-${i}`} />
        <figcaption><span class="cn">{i + 1}</span> {c.rs.labels.map((l) => (c.rs.labels.length === 1 ? l.cls : `${l.cls} ${l.weight.toFixed(2)}`)).join(' + ')}{#if c.notes.length > 0} <span class="warnmark" aria-label="warning">⚠</span>{/if}</figcaption>
      </figure>
    {/each}
  </div>
  {#if flagged.length > 0}
    <details class="flagged-box">
      <summary>Warnings on {flagged.length} of {COPIES} copies (red outline)</summary>
      <ul class="flagged" data-testid="aug-flagged">
        {#each flagged as f (f.i)}<li><strong>Copy {f.i + 1}.</strong> {f.notes.join(' ')}</li>{/each}
      </ul>
    </details>
  {/if}
  <p class="widget-hint">The same seed and the same draw number always give the same eight copies. Allowed now: {active.length === 0 ? 'nothing, so every copy equals the original' : active.map((x) => `${x.label.toLowerCase()} (${x.range})`).join('; ')}. Copies use image A ({A.name}); a mixup partner is another picture of the same kind chosen at random.</p>
</div>

<style>
  .pick { gap: 0.35rem; }
  .pick .btn { min-width: 40px; }
  .active { border-color: var(--accent); background: var(--accent-soft); }
  .trio { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0.5rem; margin: 0.75rem 0.25rem 0; max-width: 480px; }
  figure { margin: 0; min-width: 0; }
  figcaption { font-size: 0.8rem; text-align: center; color: var(--text-muted); margin-top: 0.2rem; overflow-wrap: anywhere; }
  .dim { opacity: 0.45; }
  .bars { margin: 0.7rem 0.25rem 0; display: grid; gap: 0.25rem; }
  .bars-title { font-size: 0.85rem; font-weight: 600; }
  .bar-row { display: grid; grid-template-columns: 5.5rem minmax(0, 1fr) 3rem; gap: 0.5rem; align-items: center; font-size: 0.85rem; }
  .bar-name { overflow-wrap: anywhere; }
  .bar-track { display: block; height: 14px; background: var(--bg-sunken); border: 1px solid var(--border); border-radius: 3px; overflow: hidden; }
  .bar-fill { display: block; height: 100%; }
  .f0 { background: var(--c-value); }
  .f1 { background: repeating-linear-gradient(45deg, var(--c-value), var(--c-value) 4px, var(--bg-elev) 4px, var(--bg-elev) 7px); }
  .bar-val { font-family: var(--font-mono); font-variant-numeric: tabular-nums; text-align: right; }
  .warns .status { margin: 0.4rem 0.25rem 0; font-size: 0.85rem; }
  .sel { display: grid; gap: 0.15rem; font-size: 0.9rem; font-weight: 600; }
  select, .seed input { min-height: 40px; font: inherit; padding: 0.2rem 0.5rem; border: 1px solid var(--border); border-radius: var(--radius-sm); background: var(--bg); color: var(--text); }
  .seed { display: inline-flex; align-items: center; gap: 0.4rem; font-size: 0.9rem; font-weight: 600; }
  .seed input { width: 6rem; }
  hr { border: 0; border-top: 1px solid var(--border); margin: 1.2rem 0 0.8rem; }
  .grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 0.5rem; margin: 0.75rem 0.25rem 0; }
  .grid figcaption { font-size: 0.74rem; line-height: 1.25; }
  .cn { font-weight: 700; color: var(--text); }
  .risky :global(canvas) { outline: 2px solid var(--c-bad); outline-offset: 1px; }
  .warnmark { color: var(--c-bad); font-weight: 700; }
  .flagged-box { margin: 0.6rem 0.25rem 0; font-size: 0.84rem; }
  .flagged-box summary { cursor: pointer; font-weight: 600; min-height: 32px; }
  .flagged { margin: 0.6rem 0.25rem 0; padding-left: 1.1rem; font-size: 0.84rem; }
  .note { font-size: 0.82rem; color: var(--text-muted); }
</style>
