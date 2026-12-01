<script lang="ts">
  // P1.F2: a convex set (the segment between any two points stays inside) next to a set that is not convex.
</script>

<figure class="cs">
  <svg viewBox="0 0 360 168" role="img" aria-label="Two shapes. Left: an oval, a convex set; the straight segment between two points inside it stays inside. Right: an L-shaped region, not convex; the segment between two points inside it leaves the shape for part of its length, drawn in red.">
    <ellipse class="shape ok" cx="88" cy="70" rx="72" ry="52" />
    <line class="seg good" x1="50" y1="52" x2="128" y2="92" />
    <circle class="pt" cx="50" cy="52" r="5" /><circle class="pt" cx="128" cy="92" r="5" />
    <text class="lab" x="40" y="44" text-anchor="end">A</text><text class="lab" x="136" y="110">B</text>
    <text class="cap" x="88" y="148" text-anchor="middle">convex</text>

    <polygon class="shape bad" points="200,16 245,16 245,85 335,85 335,130 200,130" />
    <line class="seg dash" x1="222" y1="35" x2="320" y2="112" />
    <line class="seg out" x1="245" y1="53.1" x2="285.6" y2="85" />
    <circle class="pt" cx="222" cy="35" r="5" /><circle class="pt" cx="320" cy="112" r="5" />
    <text class="lab" x="214" y="34" text-anchor="end">A</text><text class="lab" x="328" y="124">B</text>
    <text class="cap" x="268" y="148" text-anchor="middle">not convex</text>
  </svg>
</figure>

<style>
  .cs { margin: 0; }
  svg { display: block; width: 100%; max-width: 480px; margin: 0 auto; font-family: var(--font-sans); }
  .shape { stroke-width: 2; }
  .shape.ok { fill: color-mix(in srgb, var(--c-good) 18%, var(--bg-elev)); stroke: var(--c-good); }
  .shape.bad { fill: color-mix(in srgb, var(--c-neutral) 18%, var(--bg-elev)); stroke: var(--c-neutral); }
  .seg { stroke-width: 3; stroke-linecap: round; }
  .seg.good { stroke: var(--c-good); }
  .seg.dash { stroke: var(--text-muted); stroke-dasharray: 5 4; }
  .seg.out { stroke: var(--c-bad); stroke-width: 4.5; }
  .pt { fill: var(--c-value); stroke: var(--bg-elev); stroke-width: 2; }
  .lab { fill: var(--text); font-size: 14px; font-weight: 700; font-style: italic; }
  .cap { fill: var(--text); font-size: 14px; font-weight: 700; }
</style>
