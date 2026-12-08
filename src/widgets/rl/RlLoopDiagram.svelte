<script lang="ts">
  // P9.1: the agent-environment loop, drawn from scratch (the idea of S&B Figure 3.1). Static; labels are text, not colour only.
</script>

<svg class="loop" viewBox="0 0 326 214" role="img"
  aria-label="The agent and the environment in a loop. The agent sends an action A of t down to the environment. The environment sends back a reward R of t plus 1 and a new state S of t plus 1.">
  <defs>
    <marker id="rl-ah-a" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0 L10 5 L0 10 z" class="head-a" /></marker>
    <marker id="rl-ah-v" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0 L10 5 L0 10 z" class="head-v" /></marker>
  </defs>
  <rect class="box" x="70" y="8" width="186" height="56" rx="10" />
  <text class="big" x="163" y="32" text-anchor="middle">Agent</text>
  <text class="small" x="163" y="52" text-anchor="middle">chooses the action</text>
  <rect class="box" x="70" y="150" width="186" height="56" rx="10" />
  <text class="big" x="163" y="174" text-anchor="middle">Environment</text>
  <text class="small" x="163" y="194" text-anchor="middle">everything else</text>

  <line class="arrow-a" x1="238" y1="64" x2="238" y2="148" marker-end="url(#rl-ah-a)" />
  <text class="small" x="246" y="102" text-anchor="start">action</text>
  <text class="lab-a" x="246" y="122" text-anchor="start"><tspan font-style="italic">A</tspan><tspan font-size="11" dy="3">t</tspan></text>

  <line class="arrow-v" x1="88" y1="148" x2="88" y2="66" marker-end="url(#rl-ah-v)" />
  <text class="small" x="80" y="82" text-anchor="end">reward</text>
  <text class="lab-v" x="80" y="99" text-anchor="end"><tspan font-style="italic">R</tspan><tspan font-size="11" dy="3">t+1</tspan></text>
  <text class="small" x="80" y="122" text-anchor="end">and state</text>
  <text class="lab-v" x="80" y="139" text-anchor="end"><tspan font-style="italic">S</tspan><tspan font-size="11" dy="3">t+1</tspan></text>
</svg>

<style>
  .loop { display: block; width: 100%; max-width: 26rem; height: auto; margin: 0 auto; }
  .box { fill: var(--bg-elev); stroke: var(--border); stroke-width: 2; }
  .big { font-size: 17px; font-weight: 700; fill: var(--text); }
  .small { font-size: 12px; fill: var(--text-muted); }
  .arrow-a { stroke: var(--c-second); stroke-width: 3; }
  .arrow-v { stroke: var(--c-value); stroke-width: 3; }
  .head-a { fill: var(--c-second); }
  .head-v { fill: var(--c-value); }
  .lab-a { font-size: 15px; fill: var(--c-second); font-weight: 700; }
  .lab-v { font-size: 15px; fill: var(--c-value); font-weight: 700; }
</style>
