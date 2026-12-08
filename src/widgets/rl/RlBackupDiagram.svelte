<script lang="ts">
  // P9.3: the backup diagram of v_pi (the idea of S&B's diagram next to Eq. 3.14, drawn from scratch). Static; every mark has a text label.
</script>

<svg class="bk" viewBox="0 0 326 236" role="img"
  aria-label="Backup diagram for the value of a state. The state s at the top has two actions, each chosen with probability pi of a given s, drawn as solid dots. Each action leads to two possible next states s prime, with probability p and reward r. The value of s is an average over the actions, and for each action an average over the next states of r plus gamma times the value of the next state.">
  <g class="edges">
    <line x1="163" y1="34" x2="82" y2="92" /><line x1="163" y1="34" x2="244" y2="92" />
    <line x1="82" y1="102" x2="44" y2="168" /><line x1="82" y1="102" x2="120" y2="168" />
    <line x1="244" y1="102" x2="206" y2="168" /><line x1="244" y1="102" x2="282" y2="168" />
  </g>
  <circle class="open top" cx="163" cy="24" r="11" />
  <circle class="dot" cx="82" cy="97" r="6" /><circle class="dot" cx="244" cy="97" r="6" />
  <circle class="open" cx="44" cy="178" r="11" /><circle class="open" cx="120" cy="178" r="11" />
  <circle class="open" cx="206" cy="178" r="11" /><circle class="open" cx="282" cy="178" r="11" />

  <text class="lab" x="163" y="28" text-anchor="middle"><tspan font-style="italic">s</tspan></text>
  <text class="lab" x="44" y="182" text-anchor="middle"><tspan font-style="italic">s′</tspan></text>
  <text class="lab" x="120" y="182" text-anchor="middle"><tspan font-style="italic">s′</tspan></text>
  <text class="lab" x="206" y="182" text-anchor="middle"><tspan font-style="italic">s′</tspan></text>
  <text class="lab" x="282" y="182" text-anchor="middle"><tspan font-style="italic">s′</tspan></text>

  <text class="pol" x="104" y="56" text-anchor="end">π(a | s)</text>
  <text class="pol" x="222" y="56" text-anchor="start">π(a | s)</text>
  <text class="env" x="163" y="132" text-anchor="middle">p(s′, r | s, a)</text>
  <text class="env2" x="163" y="148" text-anchor="middle">on every branch below a dot</text>

  <text class="small" x="163" y="214" text-anchor="middle">open circle: a state · solid dot: a state and action</text>
  <text class="small" x="163" y="230" text-anchor="middle">average over actions, then over the world’s answer</text>
</svg>

<style>
  .bk { display: block; width: 100%; max-width: 26rem; height: auto; margin: 0 auto; }
  .edges line { stroke: var(--border); stroke-width: 2; }
  .open { fill: var(--bg-elev); stroke: var(--c-value); stroke-width: 2.5; }
  .open.top { fill: color-mix(in srgb, var(--c-value) 25%, var(--bg-elev)); }
  .dot { fill: var(--c-second); stroke: var(--bg-elev); stroke-width: 2; }
  .lab { font-size: 13px; fill: var(--text); font-weight: 600; }
  .pol { font-size: 12px; fill: var(--c-second); font-weight: 700; }
  .env { font-size: 12px; fill: var(--c-value); font-weight: 700; }
  .env2 { font-size: 10.5px; fill: var(--text-muted); }
  .small { font-size: 10.5px; fill: var(--text-muted); }
</style>
