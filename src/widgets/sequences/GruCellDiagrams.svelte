<script lang="ts">
  // P6.8 signature visual: schematic cells of the plain RNN, the LSTM and the GRU side by side (stacked on a phone).
  // Static SVG: no interaction, nothing animated. Parameter counts are for d = 100 inputs and d_h = 128 units in PyTorch.
</script>

<div class="cells" data-testid="gd-root">
  <figure class="cell" data-testid="gd-rnn">
    <figcaption><b>Plain cell</b> (P6.5)</figcaption>
    <svg viewBox="0 0 300 190" role="img" aria-labelledby="gd-rnn-t gd-rnn-d"><defs><marker id="gd-ah" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0L10 5L0 10z" class="mk" /></marker></defs>
      <title id="gd-rnn-t">Plain recurrent cell</title>
      <desc id="gd-rnn-d">The old state and the input go into one tanh box that produces the new state, which replaces the old state entirely.</desc>
      <text x="110" y="18" text-anchor="middle" class="lab val">h<tspan class="sub" dy="3">t</tspan></text>
      <line x1="110" y1="68" x2="110" y2="26" class="arrow" />
      <rect x="62" y="68" width="96" height="40" rx="8" class="box" />
      <text x="110" y="93" text-anchor="middle" class="lab">tanh</text>
      <line x1="75" y1="150" x2="75" y2="108" class="arrow" />
      <line x1="145" y1="150" x2="145" y2="108" class="arrow" />
      <text x="75" y="168" text-anchor="middle" class="lab val">h<tspan class="sub" dy="3">t−1</tspan></text>
      <text x="145" y="168" text-anchor="middle" class="lab val">x<tspan class="sub" dy="3">t</tspan></text>
      <text x="200" y="88" class="note">no gate: the state</text>
      <text x="200" y="104" class="note">is rewritten</text>
    </svg>
    <p class="eq">h<sub>t</sub> = tanh(W<sub>x</sub>x<sub>t</sub> + W<sub>h</sub>h<sub>t−1</sub> + b)</p>
    <p class="cnt">1 block: <b>29,440</b> parameters</p>
  </figure>

  <figure class="cell" data-testid="gd-lstm">
    <figcaption><b>LSTM</b> (P6.7)</figcaption>
    <svg viewBox="0 0 300 190" role="img" aria-labelledby="gd-lstm-t gd-lstm-d">
      <title id="gd-lstm-t">LSTM cell</title>
      <desc id="gd-lstm-d">A memory line runs along the top from the old cell state to the new one. The forget gate multiplies it, and the input gate times the candidate is added to it. The output gate multiplies the tanh of the new memory to give the hidden state. Four boxes read the input and the old hidden state.</desc>
      <line x1="8" y1="28" x2="292" y2="28" class="arrow hw" />
      <text x="8" y="16" class="lab val">c<tspan class="sub" dy="3">t−1</tspan></text>
      <text x="292" y="16" text-anchor="end" class="lab val">c<tspan class="sub" dy="3">t</tspan></text>
      <circle cx="40" cy="28" r="9" class="node" /><text x="40" y="32" text-anchor="middle" class="lab">×</text>
      <circle cx="122" cy="28" r="9" class="node" /><text x="122" y="33" text-anchor="middle" class="lab">+</text>
      <circle cx="122" cy="78" r="9" class="node" /><text x="122" y="82" text-anchor="middle" class="lab">×</text>
      <polyline points="205,28 205,48" class="arrow" />
      <rect x="187" y="48" width="36" height="18" rx="6" class="box" /><text x="205" y="61" text-anchor="middle" class="lab sm">tanh</text>
      <polyline points="205,66 205,79" class="arrow" />
      <circle cx="205" cy="88" r="9" class="node" /><text x="205" y="92" text-anchor="middle" class="lab">×</text>
      <polyline points="214,88 292,88" class="arrow" />
      <text x="292" y="80" text-anchor="end" class="lab val">h<tspan class="sub" dy="3">t</tspan></text>
      <line x1="40" y1="118" x2="40" y2="37" class="arrow" />
      <polyline points="95,118 95,78 113,78" class="arrow" />
      <polyline points="150,118 150,78 131,78" class="arrow" />
      <line x1="122" y1="69" x2="122" y2="37" class="arrow" />
      <line x1="205" y1="118" x2="205" y2="97" class="arrow" />
      <rect x="18" y="118" width="44" height="26" rx="6" class="box" /><text x="40" y="135" text-anchor="middle" class="lab sm">σ f</text>
      <rect x="73" y="118" width="44" height="26" rx="6" class="box" /><text x="95" y="135" text-anchor="middle" class="lab sm">σ i</text>
      <rect x="128" y="118" width="44" height="26" rx="6" class="box" /><text x="150" y="135" text-anchor="middle" class="lab sm">tanh g</text>
      <rect x="183" y="118" width="44" height="26" rx="6" class="box" /><text x="205" y="135" text-anchor="middle" class="lab sm">σ o</text>
      <line x1="30" y1="166" x2="215" y2="166" class="bus" />
      <line x1="40" y1="166" x2="40" y2="144" class="arrow" /><line x1="95" y1="166" x2="95" y2="144" class="arrow" />
      <line x1="150" y1="166" x2="150" y2="144" class="arrow" /><line x1="205" y1="166" x2="205" y2="144" class="arrow" />
      <text x="122" y="184" text-anchor="middle" class="lab val">x<tspan class="sub" dy="3">t</tspan>, h<tspan class="sub" dy="3">t−1</tspan></text>
    </svg>
    <p class="eq">c<sub>t</sub> = f ⊙ c<sub>t−1</sub> + i ⊙ g<br />h<sub>t</sub> = o ⊙ tanh(c<sub>t</sub>)</p>
    <p class="cnt">4 blocks: <b>117,760</b> parameters</p>
  </figure>

  <figure class="cell" data-testid="gd-gru">
    <figcaption><b>GRU</b> (this lesson)</figcaption>
    <svg viewBox="0 0 300 190" role="img" aria-labelledby="gd-gru-t gd-gru-d">
      <title id="gd-gru-t">GRU cell</title>
      <desc id="gd-gru-d">The state line runs along the top from the old state to the new one. The update gate z multiplies the old state, and one minus z times the candidate n is added. The reset gate r scales the old state inside the candidate. Three boxes read the input and the old state. There is no separate memory and no output gate.</desc>
      <line x1="8" y1="28" x2="292" y2="28" class="arrow hw" />
      <text x="8" y="16" class="lab val">h<tspan class="sub" dy="3">t−1</tspan></text>
      <text x="292" y="16" text-anchor="end" class="lab val">h<tspan class="sub" dy="3">t</tspan></text>
      <circle cx="35" cy="28" r="9" class="node" /><text x="35" y="32" text-anchor="middle" class="lab">×</text>
      <circle cx="190" cy="28" r="9" class="node" /><text x="190" y="33" text-anchor="middle" class="lab">+</text>
      <circle cx="190" cy="78" r="9" class="node" /><text x="190" y="82" text-anchor="middle" class="lab">×</text>
      <line x1="35" y1="118" x2="35" y2="37" class="arrow" />
      <polyline points="35,98 140,98 140,78 181,78" class="arrow dash" />
      <text x="88" y="92" text-anchor="middle" class="lab sm">1 − z</text>
      <line x1="190" y1="118" x2="190" y2="87" class="arrow" />
      <line x1="190" y1="69" x2="190" y2="37" class="arrow" />
      <polyline points="122,131 165,131" class="arrow" />
      <text x="143" y="124" text-anchor="middle" class="lab sm">r ⊙</text>
      <rect x="13" y="118" width="44" height="26" rx="6" class="box" /><text x="35" y="135" text-anchor="middle" class="lab sm">σ z</text>
      <rect x="78" y="118" width="44" height="26" rx="6" class="box" /><text x="100" y="135" text-anchor="middle" class="lab sm">σ r</text>
      <rect x="165" y="118" width="50" height="26" rx="6" class="box" /><text x="190" y="135" text-anchor="middle" class="lab sm">tanh n</text>
      <line x1="25" y1="166" x2="205" y2="166" class="bus" />
      <line x1="35" y1="166" x2="35" y2="144" class="arrow" /><line x1="100" y1="166" x2="100" y2="144" class="arrow" />
      <line x1="190" y1="166" x2="190" y2="144" class="arrow" />
      <text x="115" y="184" text-anchor="middle" class="lab val">x<tspan class="sub" dy="3">t</tspan>, h<tspan class="sub" dy="3">t−1</tspan></text>
      <text x="212" y="64" class="note">one state,</text>
      <text x="212" y="78" class="note">no output gate</text>
    </svg>
    <p class="eq">h<sub>t</sub> = (1 − z) ⊙ n + z ⊙ h<sub>t−1</sub></p>
    <p class="cnt">3 blocks: <b>88,320</b> parameters</p>
  </figure>
</div>

<style>
  .cells { display: grid; grid-template-columns: repeat(auto-fit, minmax(290px, 1fr)); gap: 0.9rem; margin: 0.5rem 0; }
  .cell { margin: 0; padding: 0.5rem 0.4rem 0.6rem; border: 1px solid var(--border); border-radius: 10px; background: var(--surface, transparent); min-width: 0; }
  figcaption { font-size: 0.95rem; margin: 0 0.3rem 0.1rem; }
  svg { width: 100%; max-width: 340px; height: auto; display: block; margin: 0 auto; }
  .box { fill: var(--accent-soft); stroke: var(--accent); stroke-width: 1.5; }
  .node { fill: var(--bg, transparent); stroke: var(--text); stroke-width: 1.5; }
  .arrow { stroke: var(--text); stroke-width: 1.6; fill: none; marker-end: url(#gd-ah); }
  .arrow.hw { stroke-width: 2.4; stroke: var(--c-value); }
  .arrow.dash { stroke-dasharray: 4 3; }
  .mk { fill: var(--text); }
  .bus { stroke: var(--text-muted); stroke-width: 1.4; }
  .lab { font-size: 13px; fill: var(--text); font-family: var(--font-sans, sans-serif); }
  .lab.sm { font-size: 11px; }
  .lab.val { fill: var(--c-value); font-weight: 700; }
  .sub { font-size: 9px; }
  .note { font-size: 11px; fill: var(--text-muted); }
  .eq, .cnt { margin: 0.2rem 0.3rem; font-size: 0.85rem; overflow-wrap: anywhere; }
  .cnt { color: var(--text-muted); }
</style>
