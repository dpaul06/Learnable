<script lang="ts">
  // P5.16 signature widget: four code-drawn "images", each with two augmented views, embedded as unit vectors on a circle (2-D, cosine
  // similarity). The stored run (tests/data/P5.16-train.py) trains a tiny linear encoder with the NT-Xent loss at temperature 0.1, 0.5 or 1,
  // or with positives only. The slider picks a training step. The loss and the cosines shown are computed here from the stored points.
  import { onDestroy, onMount } from 'svelte';
  import Slider from '../kit/Slider.svelte';
  import { N, SNAPSHOTS, STEP_EVERY, snapshot, ntXent, stats, arcCovered, spreadLabels, type RunKey } from './selfsupFns';

  let idx = $state(0);
  let negatives = $state(true);
  let tau = $state<'0.1' | '0.5' | '1'>('0.5');
  let playing = $state(false);
  let announce = $state('');
  // the live region is updated only by button actions, not by every slider step or Play tick
  const say = () => { announce = label; };
  let lite = $state(false);
  let timer: ReturnType<typeof setInterval> | undefined;

  const key = $derived<RunKey>(negatives ? tau : 'pos');
  const snap = $derived(snapshot(key, idx));
  const pts = $derived(snap.pts);
  const st = $derived(stats(pts));
  const tauNum = $derived(tau === '1' ? 1 : Number(tau));
  const loss = $derived(negatives ? ntXent(pts, tauNum) : -st.pos);
  const arc = $derived(arcCovered(pts));
  const collapsed = $derived(st.neg > 0.8);
  const step = $derived(idx * STEP_EVERY);

  const LETTERS = ['A', 'B', 'C', 'D'];
  const CIRCLE = ['circle', 'square', 'triangle', 'cross'];
  const C = 160;
  const R = 98;
  const px = (p: { x: number; y: number }, r: number) => C + p.x * r;
  const py = (p: { x: number; y: number }, r: number) => C - p.y * r;
  const labelDeg = $derived(spreadLabels(pts.map((p) => p.deg), 24));
  const lx = (i: number) => C + 130 * Math.cos((labelDeg[i] * Math.PI) / 180);
  const ly = (i: number) => C - 130 * Math.sin((labelDeg[i] * Math.PI) / 180);
  const name = (p: { img: number; view: number }) => `${LETTERS[p.img]}${p.view + 1}`;

  // marker outlines (centred at 0,0, size s)
  function marker(img: number, s: number): string {
    if (img === 0) return '';
    if (img === 1) return `M${-s} ${-s}H${s}V${s}H${-s}Z`;
    if (img === 2) return `M0 ${-s * 1.2}L${s * 1.1} ${s * 0.8}H${-s * 1.1}Z`;
    const t = s * 0.38;
    return `M${-t} ${-s}H${t}V${-t}H${s}V${t}H${t}V${s}H${-t}V${t}H${-s}V${-t}H${-t}Z`;
  }

  const label = $derived(
    `Embeddings of ${N} images with two views each at training step ${step}, ${negatives ? `with negatives, temperature ${tauNum}` : 'positives only, no negatives'}. ` +
      `Mean cosine between the two views of one image ${st.pos.toFixed(2)}, between views of different images ${st.neg.toFixed(2)}.`,
  );

  function stop() {
    playing = false;
    if (timer) clearInterval(timer);
    timer = undefined;
  }
  function play() {
    if (lite) return;
    if (idx >= SNAPSHOTS - 1) idx = 0;
    playing = true;
    timer = setInterval(() => {
      if (idx >= SNAPSHOTS - 1) stop();
      else idx += 1;
    }, 140);
  }
  onMount(() => { lite = document.documentElement.dataset.lite === 'true'; });
  onDestroy(() => { if (timer) clearInterval(timer); });

  // thumbnails: the same code-drawn image under two made-up augmentations (crop + colour change)
  const bgs = [['#e9d8a6', '#94d2bd'], ['#cfd8dc', '#ffe0b2'], ['#d7ccc8', '#b2dfdb'], ['#c5cae9', '#f8bbd0']];
  const fills = [['#c0392b', '#2471a3'], ['#1e8449', '#b9770e'], ['#7d3c98', '#d35400'], ['#2e4053', '#c0392b']];
  // crop: scale and shift inside the 40x40 box
  const crops: [number, number, number][][] = [
    [[1.5, -8, -6], [1.0, 4, 3]],
    [[1.4, -4, -9], [1.1, 2, 5]],
    [[1.6, -10, -4], [1.0, -3, 4]],
    [[1.3, -3, -3], [1.2, 6, -6]],
  ];
  function shapePath(i: number): string {
    if (i === 0) return 'M20 8a12 12 0 1 0 0.01 0Z';
    if (i === 1) return 'M9 9H31V31H9Z';
    if (i === 2) return 'M20 7L33 31H7Z';
    return 'M16 7H24V16H33V24H24V33H16V24H7V16H16Z';
  }
</script>

<div class="widget ss" data-testid="ss-root" data-key={key} data-idx={idx} data-step={step} data-loss={loss.toFixed(4)}
  data-stored={snap.storedLoss.toFixed(4)} data-pos={st.pos.toFixed(4)} data-neg={st.neg.toFixed(4)} role="group" aria-label="Self-supervised embedding demo">
  <div class="views" aria-label="The four images and two augmented views of each" role="group">
    {#each [0, 1, 2, 3] as i (i)}
      <div class="card">
        <div class="cname"><b>{LETTERS[i]}</b> {CIRCLE[i]}</div>
        <div class="thumbs">
          {#each [0, 1] as v (v)}
            <svg viewBox="0 0 40 40" width="40" height="40" aria-hidden="true" class="thumb">
              <rect width="40" height="40" fill={bgs[i][v]} />
              <g transform={`translate(${crops[i][v][1]} ${crops[i][v][2]}) translate(20 20) scale(${crops[i][v][0]}) translate(-20 -20)`}>
                <path d={shapePath(i)} fill={fills[i][v]} />
              </g>
            </svg>
          {/each}
        </div>
        <div class="vlab">views {LETTERS[i]}1, {LETTERS[i]}2</div>
      </div>
    {/each}
  </div>

  <div class="widget-row ctl" role="group" aria-label="Loss">
    <button type="button" class="btn btn-small" class:active={negatives} aria-pressed={negatives} data-testid="ss-neg-on" onclick={() => { negatives = true; say(); }}>With negatives</button>
    <button type="button" class="btn btn-small" class:active={!negatives} aria-pressed={!negatives} data-testid="ss-neg-off" onclick={() => { negatives = false; say(); }}>No negatives (positives only)</button>
  </div>
  <div class="widget-row ctl" role="group" aria-label="Temperature">
    <span class="clab">Temperature &tau;</span>
    {#each [['0.1', '0.1'], ['0.5', '0.5'], ['1', '1']] as [v, t] (v)}
      <button type="button" class="btn btn-small" class:active={tau === v} aria-pressed={tau === v} disabled={!negatives} data-testid={`ss-tau-${v}`}
        onclick={() => { tau = v as '0.1' | '0.5' | '1'; say(); }}>{t}</button>
    {/each}
  </div>

  <svg class="space" viewBox="0 0 320 320" role="img" aria-label={label}>
    <circle cx={C} cy={C} r={R} fill="none" stroke="var(--c-axis)" stroke-width="1.5" />
    <circle cx={C} cy={C} r="2" fill="var(--c-axis)" />
    {#each [0, 1, 2, 3] as i (i)}
      <line x1={px(pts[i], R)} y1={py(pts[i], R)} x2={px(pts[i + N], R)} y2={py(pts[i + N], R)} class={`pair p${i}`} stroke-width="2.5" stroke-linecap="round" />
    {/each}
    {#each pts as p, k (k)}
      <line x1={px(p, R + 8)} y1={py(p, R + 8)} x2={C + 118 * Math.cos((labelDeg[k] * Math.PI) / 180)} y2={C - 118 * Math.sin((labelDeg[k] * Math.PI) / 180)} stroke="var(--c-grid)" stroke-width="1" />
    {/each}
    {#each pts.filter((p) => p.view === 1) as p (p.img)}
      <g transform={`translate(${px(p, R)} ${py(p, R)})`} data-testid={`ss-pt-${LETTERS[p.img]}2`}>
        {#if p.img === 0}<circle r="9" class="mk hollow p0" />{:else}<path d={marker(p.img, 9)} class={`mk hollow p${p.img}`} />{/if}
      </g>
    {/each}
    {#each pts.filter((p) => p.view === 0) as p (p.img)}
      <g transform={`translate(${px(p, R)} ${py(p, R)})`} data-testid={`ss-pt-${LETTERS[p.img]}1`}>
        {#if p.img === 0}<circle r="5" class="mk fillm p0" />{:else}<path d={marker(p.img, 5)} class={`mk fillm p${p.img}`} />{/if}
      </g>
    {/each}
    {#each pts as p, k (k)}
      <text x={lx(k)} y={ly(k)} text-anchor="middle" dominant-baseline="central" class="plab">{name(p)}</text>
    {/each}
  </svg>

  <Slider label="Training step" value={idx} oninput={(v) => { stop(); idx = v; }} min={0} max={SNAPSHOTS - 1} step={1} digits={0} format={(v) => String(v * STEP_EVERY)} />
  <div class="widget-row ctl">
    <button type="button" class="btn btn-small" data-testid="ss-back" onclick={() => { stop(); idx = Math.max(0, idx - 1); say(); }}>&minus; 1 snapshot</button>
    <button type="button" class="btn btn-small" data-testid="ss-fwd" onclick={() => { stop(); idx = Math.min(SNAPSHOTS - 1, idx + 1); say(); }}>+ 1 snapshot</button>
    {#if !lite}
      <button type="button" class="btn btn-small" data-testid="ss-play" onclick={() => (playing ? stop() : play())}>{playing ? 'Pause' : 'Play'}</button>
    {/if}
    <button type="button" class="btn btn-small" data-testid="ss-reset" onclick={() => { stop(); idx = 0; say(); }}>Back to step 0</button>
  </div>

  <p class="sr" aria-live="polite" data-testid="ss-live">{announce}</p>
  <div class="stats" data-testid="ss-readout">
    <div class="stat">
      <span class="sl">{negatives ? `NT-Xent loss (τ = ${tauNum})` : 'Positives-only loss (minus the mean positive cosine)'}</span>
      <b data-testid="ss-loss">{loss.toFixed(3)}</b>
    </div>
    <div class="stat"><span class="sl">Mean cosine, two views of one image</span><b data-testid="ss-pos">{st.pos.toFixed(2)}</b></div>
    <div class="stat"><span class="sl">Mean cosine, views of different images</span><b data-testid="ss-neg">{st.neg.toFixed(2)}</b></div>
  </div>
  <p class="verdict" class:warn={collapsed} class:good={!collapsed && st.pos > 0.85 && st.neg < 0.2} data-testid="ss-verdict">
    {#if collapsed}
      Collapsed: all 8 points sit within {arc.toFixed(0)}&deg; of the circle, so the embedding no longer tells the images apart, yet the positives-only loss is near its best value of &minus;1.
    {:else if st.pos > 0.85 && st.neg < 0.2}
      Pairs are together and different images are spread around the circle (the points cover {arc.toFixed(0)}&deg;).
    {:else}
      Not trained yet: pairs are not yet close, or different images are not yet apart.
    {/if}
  </p>
  <p class="widget-hint">A stand-in for a real encoder: each image is 7 numbers (4 that identify it plus small noise, 2 of fresh random &ldquo;colour jitter&rdquo; per view, and a constant 1), and the encoder is one 2&times;7 matrix whose output is scaled to length 1. Stored run of one seed; loss and cosines are computed here from the stored points.</p>
</div>

<style>
  .ss { --id0: #1f6fd1; --id1: #c2307a; --id2: #18864b; --id3: #7a4fc4; }
  :global([data-theme='dark']) .ss { --id0: #5aa2ff; --id1: #f06fae; --id2: #4cc584; --id3: #b28cff; }
  .views { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 0.3rem; margin-bottom: 0.4rem; }
  .card { border: 1px solid var(--border); border-radius: 8px; padding: 0.25rem; background: var(--bg-elev); min-width: 0; text-align: center; }
  .cname { font-size: 0.78rem; }
  .thumbs { display: flex; justify-content: center; gap: 3px; margin: 2px 0; }
  .thumb { border-radius: 4px; max-width: 100%; height: auto; flex: 0 1 40px; }
  .vlab { font-size: 0.7rem; color: var(--text-muted); overflow-wrap: anywhere; }
  .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
  .ctl { margin: 0.3rem 0; align-items: center; }
  .ctl .active { border-color: var(--accent); background: var(--accent-soft); }
  .clab { font-size: 0.85rem; font-weight: 600; margin-right: 0.2rem; }
  .space { width: 100%; max-width: 360px; height: auto; display: block; margin: 0.2rem auto; }
  line.p0 { stroke: var(--id0); } line.p1 { stroke: var(--id1); } line.p2 { stroke: var(--id2); } line.p3 { stroke: var(--id3); }
  .space line.pair { opacity: 0.55; }
  .mk.p0 { --c: var(--id0); } .mk.p1 { --c: var(--id1); } .mk.p2 { --c: var(--id2); } .mk.p3 { --c: var(--id3); }
  .mk.fillm { fill: var(--c); stroke: var(--bg-elev); stroke-width: 1; }
  .mk.hollow { fill: var(--bg-elev); fill-opacity: 0.0; stroke: var(--c); stroke-width: 2.5; }
  .plab { font-size: 12px; fill: var(--text); font-weight: 600; }
  .stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 0.4rem; margin: 0.4rem 0; }
  .stat { border: 1px solid var(--c-grid); border-radius: 8px; padding: 0.35rem 0.5rem; display: grid; gap: 1px; background: var(--bg-elev); }
  .sl { font-size: 0.78rem; color: var(--text-muted); }
  .stat b { font-size: 1.25rem; font-variant-numeric: tabular-nums; color: var(--c-value); }
  .verdict { margin: 0; padding: 0.35rem 0.6rem; border-radius: 6px; border-left: 4px solid var(--c-neutral); font-size: 0.9rem; }
  .verdict.good { border-color: var(--c-good); background: color-mix(in srgb, var(--c-good) 10%, var(--bg-elev)); }
  .verdict.warn { border-color: var(--c-bad); background: color-mix(in srgb, var(--c-bad) 10%, var(--bg-elev)); }
  :global(html[data-lite='true']) .ss * { transition: none; animation: none; }
</style>
