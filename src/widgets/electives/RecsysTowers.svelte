<script lang="ts">
  // P11.3: static diagram. Top: the two-tower model (a user tower and an item tower meet only in a dot product).
  // Bottom: the usual two-stage pipeline (candidate generation, then ranking). Sizes (millions, hundreds, dozens)
  // follow Covington et al. 2016, Figure 2.
</script>

<div class="widget rt" data-testid="rt-root">
  <svg viewBox="0 0 326 392" role="img" aria-label="Top: user features go through a user tower to a user vector, item features go through an item tower to an item vector, and the score is the dot product of the two vectors. Bottom: millions of items go through candidate generation to hundreds of candidates, then through a ranking model to dozens, which are shown.">
    <defs><marker id="rt-a" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--text-muted)" /></marker></defs>
    <text class="h" x="163" y="16" text-anchor="middle">Two towers meet only at the end</text>
    <rect class="boxu" x="14" y="28" width="116" height="40" rx="6" /><text class="t" x="72" y="45" text-anchor="middle">user features</text><text class="s" x="72" y="60" text-anchor="middle">history, device, time</text>
    <rect class="boxi" x="196" y="28" width="116" height="40" rx="6" /><text class="t" x="254" y="45" text-anchor="middle">item features</text><text class="s" x="254" y="60" text-anchor="middle">ID, text, category</text>
    <line class="arr" x1="72" y1="68" x2="72" y2="86" /><line class="arr" x1="254" y1="68" x2="254" y2="86" />
    <rect class="boxu" x="14" y="86" width="116" height="52" rx="6" /><text class="t" x="72" y="109" text-anchor="middle">user tower</text><text class="s" x="72" y="125" text-anchor="middle">a neural network</text>
    <rect class="boxi" x="196" y="86" width="116" height="52" rx="6" /><text class="t" x="254" y="109" text-anchor="middle">item tower</text><text class="s" x="254" y="125" text-anchor="middle">a neural network</text>
    <line class="arr" x1="72" y1="138" x2="72" y2="156" /><line class="arr" x1="254" y1="138" x2="254" y2="156" />
    <rect class="boxu" x="34" y="156" width="76" height="28" rx="14" /><text class="t" x="72" y="174" text-anchor="middle">user vector</text>
    <rect class="boxi" x="216" y="156" width="76" height="28" rx="14" /><text class="t" x="254" y="174" text-anchor="middle">item vector</text>
    <path class="arr" d="M72 184 L72 202 L140 214" fill="none" /><path class="arr" d="M254 184 L254 202 L186 214" fill="none" />
    <rect class="boxs" x="118" y="212" width="90" height="30" rx="6" /><text class="t" x="163" y="231" text-anchor="middle">dot product</text>

    <text class="h" x="163" y="278" text-anchor="middle">The usual pipeline</text>
    <rect class="boxn" x="10" y="292" width="92" height="56" rx="6" /><text class="t" x="56" y="312" text-anchor="middle">all items</text><text class="s" x="56" y="328" text-anchor="middle">millions</text>
    <rect class="boxu" x="116" y="292" width="92" height="56" rx="6" /><text class="t" x="162" y="312" text-anchor="middle">candidates</text><text class="s" x="162" y="328" text-anchor="middle">hundreds</text>
    <rect class="boxi" x="222" y="292" width="94" height="56" rx="6" /><text class="t" x="269" y="312" text-anchor="middle">shown</text><text class="s" x="269" y="328" text-anchor="middle">dozens</text>
    <line class="arr" x1="102" y1="320" x2="114" y2="320" /><line class="arr" x1="208" y1="320" x2="220" y2="320" />
    <text class="t" x="109" y="366" text-anchor="middle">retrieval</text><text class="s" x="109" y="380" text-anchor="middle">fast, coarse</text>
    <text class="t" x="215" y="366" text-anchor="middle">ranking</text><text class="s" x="215" y="380" text-anchor="middle">slow, rich</text>
  </svg>
</div>

<style>
  svg { display: block; width: 100%; max-width: 26rem; height: auto; margin: 0 auto; }
  .h { font-size: 12.5px; font-weight: 700; fill: var(--text); }
  .t { font-size: 11.5px; font-weight: 600; fill: var(--text); }
  .s { font-size: 10.5px; fill: var(--text-muted); }
  .boxu { fill: var(--bg-elev); stroke: var(--c-value); stroke-width: 2; }
  .boxi { fill: var(--bg-elev); stroke: var(--c-second); stroke-width: 2; }
  .boxs { fill: var(--bg-elev); stroke: var(--text); stroke-width: 2; }
  .boxn { fill: var(--bg-elev); stroke: var(--c-neutral); stroke-width: 2; }
  .arr { stroke: var(--text-muted); stroke-width: 1.6; marker-end: url(#rt-a); }
</style>
