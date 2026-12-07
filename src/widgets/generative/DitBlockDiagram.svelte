<script lang="ts">
  // P8.12: static diagram of one DiT block with adaLN-Zero (Peebles and Xie, 2023, Section 3.2, Figure 3 right; the official code
  // applies the scale as 1 + gamma). Blue boxes are the usual transformer parts (P7.7). Pink boxes are controlled by the
  // conditioning vector c = timestep embedding + class embedding. The "gate" boxes start at zero, so the block starts as the identity.
  const rows = [
    { y: 34, label: 'LayerNorm', kind: 'base' },
    { y: 70, label: 'scale γ₁, shift β₁', kind: 'cond' },
    { y: 106, label: 'Self-attention', kind: 'base' },
    { y: 142, label: 'gate α₁', kind: 'cond' },
    { y: 226, label: 'LayerNorm', kind: 'base' },
    { y: 262, label: 'scale γ₂, shift β₂', kind: 'cond' },
    { y: 298, label: 'MLP', kind: 'base' },
    { y: 334, label: 'gate α₂', kind: 'cond' },
  ];
  const plusY = [196, 388];
</script>

<svg viewBox="0 0 320 440" role="img" aria-label="One DiT block. The tokens go through a LayerNorm, a scale and shift, self-attention and a gate, and are added back to the input. The same four steps follow with an MLP. A conditioning vector made from the timestep and the class label produces the scales, shifts and gates through a SiLU and one linear layer that starts at zero.">
  <defs>
    <marker id="dbd-arr" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L8 4L0 8Z" class="arrow" /></marker>
  </defs>
  <text x="95" y="14" text-anchor="middle" class="t">tokens, T × d</text>
  <!-- residual stream on the left -->
  <path d="M95 18V26" class="line" marker-end="url(#dbd-arr)" />
  <path d="M95 20H14V196H85" class="resid" marker-end="url(#dbd-arr)" />
  <path d="M95 206H14V388H85" class="resid" marker-end="url(#dbd-arr)" />
  <text x="19" y="118" class="t small" transform="rotate(-90 19 118)" text-anchor="middle">residual</text>
  <!-- main column -->
  {#each rows as r (r.y)}
    <rect x="30" y={r.y - 14} width="130" height="28" rx="6" class={`box ${r.kind}`} />
    <text x="95" y={r.y + 4.5} text-anchor="middle" class="t">{r.label}</text>
  {/each}
  <path d="M95 48V56M95 84V92M95 120V128M95 156V182" class="line" marker-end="url(#dbd-arr)" />
  <path d="M95 240V248M95 276V284M95 312V320M95 348V374" class="line" marker-end="url(#dbd-arr)" />
  <path d="M95 206V212" class="line" marker-end="url(#dbd-arr)" />
  {#each plusY as y (y)}
    <circle cx="95" cy={y} r="10" class="plus" />
    <text x="95" y={y + 5} text-anchor="middle" class="t">+</text>
  {/each}
  <text x="95" y="428" text-anchor="middle" class="t">tokens out</text>
  <path d="M95 398V416" class="line" marker-end="url(#dbd-arr)" />
  <!-- conditioning column -->
  <rect x="190" y="12" width="122" height="54" rx="6" class="box cond" />
  <text x="251" y="29" text-anchor="middle" class="t small">timestep t + class</text>
  <text x="251" y="43" text-anchor="middle" class="t small">label, embedded and</text>
  <text x="251" y="57" text-anchor="middle" class="t small">summed: vector c</text>
  <path d="M251 66V78" class="line" marker-end="url(#dbd-arr)" />
  <rect x="190" y="80" width="122" height="44" rx="6" class="box cond" />
  <text x="251" y="98" text-anchor="middle" class="t small">SiLU, then Linear</text>
  <text x="251" y="114" text-anchor="middle" class="t small">starts at zero</text>
  <path d="M251 124V140" class="line" />
  <path d="M251 140H178V335" class="bus" />
  {#each rows.filter((r) => r.kind === 'cond') as r (r.y)}
    <path d={`M178 ${r.y}H165`} class="bus" marker-end="url(#dbd-arr)" />
  {/each}
  <text x="251" y="158" text-anchor="middle" class="t small">6 vectors of</text>
  <text x="251" y="174" text-anchor="middle" class="t small">length d per block</text>
</svg>

<style>
  svg { display: block; width: 100%; max-width: 320px; margin: 0 auto; }
  .t { fill: var(--text); font-size: 12.5px; font-family: var(--font-sans); }
  .t.small { font-size: 11px; }
  .box { fill: var(--bg-elev); stroke-width: 1.6; }
  .box.base { stroke: var(--c-value); }
  .box.cond { stroke: var(--c-second); stroke-dasharray: 5 3; }
  .line { fill: none; stroke: var(--c-axis); stroke-width: 1.4; }
  .resid { fill: none; stroke: var(--c-neutral); stroke-width: 1.4; }
  .bus { fill: none; stroke: var(--c-second); stroke-width: 1.2; }
  .arrow { fill: var(--c-axis); }
  .plus { fill: var(--bg-elev); stroke: var(--c-axis); stroke-width: 1.4; }
</style>
