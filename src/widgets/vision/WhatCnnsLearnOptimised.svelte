<script lang="ts">
  // P5.8 (Go deeper): the picture found by gradient ascent on the pixels that makes the network's score for one class as large as possible
  // (score minus the best other score, with a small penalty on the pixel sizes, pixels kept in 0-1). Computed by scripts/p5-8-what-cnns-learn.py.
  import { fmt } from '../kit/math';
  import Pix from './WhatCnnsLearnPix.svelte';
  import raw from './whatCnnsLearnData.json' with { type: 'json' };
  import { S, CLASSES, OPTIMISED } from './whatCnnsLearnFns';

  let cls = $state(0);
  const o = $derived(OPTIMISED[cls]);
  const rgb = $derived(Array.from(o.img, (v) => [v, v, v]).flat());
  const best = $derived(o.logits.indexOf(Math.max(...o.logits)));
</script>

<div class="widget wco" data-testid="wco-root" data-class={cls}>
  <div class="widget-row" role="group" aria-label="Which class to maximise">
    {#each CLASSES as n, c (c)}
      <button type="button" class="btn btn-small" class:active={cls === c} aria-pressed={cls === c} data-testid={`wco-c-${c}`} onclick={() => (cls = c)}>{n}</button>
    {/each}
  </div>
  <div class="row">
    <div class="frame"><Pix {rgb} w={S} h={S} label={`Picture that maximises the score of ${CLASSES[cls]}`} /></div>
    <ul class="scores" data-testid="wco-scores">
      {#each CLASSES as n, c (c)}
        <li class:top={c === cls}>{n}: <strong>{fmt(o.logits[c], 1)}</strong></li>
      {/each}
    </ul>
  </div>
  <p class="small" data-testid="wco-note">The network’s highest score is for <strong>{CLASSES[best]}</strong>. On the 1,000 real test pictures the highest score averages {fmt(raw.typicalScore, 1)} and the largest is {fmt(raw.largestScore, 1)}. {o.logits[cls] > raw.largestScore ? 'This picture’s score is far above that, so it lies far outside anything the network was trained on.' : 'This score is within that range, but the picture still looks nothing like a real shape.'}</p>
</div>

<style>
  .wco { display: grid; gap: 0.55rem; }
  .row { display: flex; gap: 1rem; align-items: center; flex-wrap: wrap; }
  .frame { width: 160px; border: 1px solid var(--border); border-radius: 4px; line-height: 0; }
  .scores { list-style: none; padding: 0; margin: 0; font-size: 0.9rem; font-variant-numeric: tabular-nums; }
  .scores li.top { color: var(--c-value); }
  .small { font-size: 0.85rem; margin: 0; }
</style>
