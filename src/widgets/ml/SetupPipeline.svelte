<script lang="ts">
  // P3.A1: the supervised-learning pipeline as an accessible inline-SVG diagram.
  // Two layouts of the same diagram: a vertical stack (phones) and a horizontal row (wide), switched by a container query.
  // Stages are tabs: click or tap one, or use Left/Right/Up/Down/Home/End.
  import { tick } from 'svelte';

  type Stage = {
    name: string;
    gist: string;
    does: string;
    out: string;
    house: string;
    titanic: string;
    trap: string;
    next: string;
  };
  const stages: Stage[] = [
    {
      name: 'Collect', gist: 'gather (x, y) pairs',
      does: 'Gather examples: inputs x together with their labels y, from records, sensors, surveys or human labellers. Decide first what x and y are and which loss and metric fit the goal.',
      out: 'A raw table of examples.',
      house: 'Sale records: size, bedrooms and age of each house, and the price it sold for.',
      titanic: 'A passenger list with a column that says who survived.',
      trap: 'Examples that do not look like the future inputs (the model will be used where the data was not collected), or noisy labels.',
      next: 'P12.2 (labels) and P12.1 (the whole project)',
    },
    {
      name: 'Split', gist: 'hide some data',
      does: 'Set some examples aside before looking at them. Training examples fit the model; held-out examples stand in for the future.',
      out: 'A training set and a test set (often also a validation set).',
      house: 'Keep 20% of the houses out of everything that follows.',
      titanic: 'Pick passengers at random for the test set (assuming they are i.i.d.).',
      trap: 'Letting the held-out data influence any choice, for example when filling missing values.',
      next: 'P3.A4',
    },
    {
      name: 'Features', gist: 'turn rows into vectors',
      does: 'Turn each raw example into a feature vector of numbers: pick columns, encode categories, fill missing values, scale. Any number learned from data in this step is computed on training rows only.',
      out: 'A feature matrix X (N rows, d columns) and a label vector y.',
      house: 'x = (area, bedrooms, age), so d = 3.',
      titanic: 'The P2.5 table: d = 7 numbers per passenger, and y is 0 or 1.',
      trap: 'A feature that secretly contains the answer, or a fill value computed from all rows.',
      next: 'P3.A11 and P2.5',
    },
    {
      name: 'Train', gist: 'minimize training loss',
      does: 'Choose a hypothesis class and a loss, then search for the parameters with the smallest average loss on the training set.',
      out: 'A fitted model: the function with its parameters fixed.',
      house: 'Fit a line by least squares, or gradient descent on mean squared error.',
      titanic: 'Fit logistic regression by minimizing cross-entropy.',
      trap: 'Treating a very low training loss as the result.',
      next: 'P3.A2, P3.A7 and P1.F3',
    },
    {
      name: 'Evaluate', gist: 'estimate the true risk',
      does: 'Compare models and settings on validation data. At the end, measure once on the test set with the metric that matches the goal. This is the estimate of how the model behaves on new data.',
      out: 'An estimate of performance on unseen data. If it is poor, go back to Features or Train.',
      house: 'Average price error in currency units on the held-out houses.',
      titanic: 'Fraction of held-out passengers classified correctly, and the kinds of mistake.',
      trap: 'Tuning against the test set until it is no longer unseen.',
      next: 'P3.A4 and P3.A9',
    },
    {
      name: 'Deploy', gist: 'predict on new inputs',
      does: 'Put the fitted model where new inputs arrive. This is inference: the parameters stay fixed and no labels are needed. The feature steps must be exactly the ones used in training.',
      out: 'Predictions used by people or other software.',
      house: 'A website that estimates a price from a form.',
      titanic: 'A function that scores a passenger record (a teaching example, not a real service).',
      trap: 'Computing features one way in training and another way in the live system.',
      next: 'P12.4',
    },
    {
      name: 'Monitor', gist: 'watch for change',
      does: 'Track the inputs, the predictions and, when the true labels arrive later, the real error. The world changes, and then the identically-distributed assumption stops holding.',
      out: 'Alerts, and fresh data for the next round. Go back to Collect.',
      house: 'Prices rise after a policy change, so old training examples mislead.',
      titanic: 'No monitoring here, since the event is in the past.',
      trap: 'Assuming that a model that worked at launch keeps working.',
      next: 'P12.5',
    },
  ];

  let active = $state(0);
  const s = $derived(stages[active]);
  let root: HTMLDivElement;

  async function pick(i: number, focus = false) {
    active = i;
    if (focus) {
      await tick();
      const els = Array.from(root.querySelectorAll<SVGGElement>(`[data-stage="${i}"]`));
      const vis = els.find((e) => (e.ownerSVGElement as SVGSVGElement).getClientRects().length > 0);
      vis?.focus();
    }
  }
  function onKey(e: KeyboardEvent) {
    let n = active;
    const last = stages.length - 1;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') n = active === last ? 0 : active + 1;
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') n = active === 0 ? last : active - 1;
    else if (e.key === 'Home') n = 0;
    else if (e.key === 'End') n = last;
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); return; }
    else return;
    e.preventDefault();
    pick(n, true);
  }

  // Vertical layout: rows 52 px apart in a 320 x 400 box. Wide layout: 7 boxes in a 700 x 190 box.
  const vy = (i: number) => 8 + i * 54;
  const wx = (i: number) => 6 + i * 98;
</script>

<div class="widget pl-widget" bind:this={root} data-testid="pl-widget">
  <p class="widget-title">The supervised learning pipeline</p>
  <p class="hint">Pick a stage to see what happens in it.</p>

  <div class="diagrams" role="tablist" aria-label="Pipeline stages" tabindex="-1" onkeydown={onKey}>
    <!-- Tall layout (phones) -->
    <svg class="tall" viewBox="0 0 320 394" role="presentation">
      <defs>
        <marker id="pl-arrow-t" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" class="head" /></marker>
      </defs>
      {#each stages as st, i (st.name)}
        {#if i < stages.length - 1}
          <path d={`M126 ${vy(i) + 46} L126 ${vy(i + 1) - 1}`} class="link" marker-end="url(#pl-arrow-t)" />
        {/if}
        <g role="tab" tabindex={active === i ? 0 : -1} aria-selected={active === i} aria-label={`Stage ${i + 1}: ${st.name}. ${st.gist}.`}
          data-stage={i} data-testid={`pl-stage-${i}`} class="stage" class:on={active === i}
          onclick={() => pick(i)}>
          <rect x="4" y={vy(i)} width="250" height="46" rx="8" />
          <circle cx="26" cy={vy(i) + 23} r="12" class="num" />
          <text x="26" y={vy(i) + 28} text-anchor="middle" class="numt">{i + 1}</text>
          <text x="46" y={vy(i) + 20} class="nm">{st.name}</text>
          <text x="46" y={vy(i) + 36} class="gs">{st.gist}</text>
        </g>
      {/each}
      <!-- Loops: Evaluate (stage 5) back to Features (stage 3); Monitor (stage 7) back to Collect (stage 1). -->
      <path d={`M254 ${vy(4) + 23} H278 V${vy(2) + 23} H258`} class="loop" marker-end="url(#pl-arrow-t)" />
      <text transform={`translate(292 ${(vy(4) + vy(2)) / 2 + 23}) rotate(-90)`} text-anchor="middle" class="lp">iterate</text>
      <path d={`M254 ${vy(6) + 23} H304 V${vy(0) + 23} H258`} class="loop" marker-end="url(#pl-arrow-t)" />
      <text transform={`translate(316 ${(vy(6) + vy(0)) / 2 + 23}) rotate(-90)`} text-anchor="middle" class="lp">new data</text>
    </svg>

    <!-- Wide layout -->
    <svg class="wide" viewBox="0 0 700 190" role="presentation">
      <defs>
        <marker id="pl-arrow-w" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" class="head" /></marker>
      </defs>
      {#each stages as st, i (st.name)}
        {#if i < stages.length - 1}
          <path d={`M${wx(i) + 90} 40 L${wx(i + 1) - 1} 40`} class="link" marker-end="url(#pl-arrow-w)" />
        {/if}
        <g role="tab" tabindex={active === i ? 0 : -1} aria-selected={active === i} aria-label={`Stage ${i + 1}: ${st.name}. ${st.gist}.`}
          data-stage={i} data-testid={`pl-stage-w-${i}`} class="stage" class:on={active === i}
          onclick={() => pick(i)}>
          <rect x={wx(i)} y="8" width="90" height="64" rx="8" />
          <circle cx={wx(i) + 45} cy="25" r="10" class="num" />
          <text x={wx(i) + 45} y="29" text-anchor="middle" class="numt">{i + 1}</text>
          <text x={wx(i) + 45} y="55" text-anchor="middle" class="nm">{st.name}</text>
        </g>
      {/each}
      <path d={`M${wx(4) + 45} 74 V108 H${wx(2) + 45} V76`} class="loop" marker-end="url(#pl-arrow-w)" />
      <text x={(wx(4) + wx(2)) / 2 + 45} y="124" text-anchor="middle" class="lp">iterate: better features or model</text>
      <path d={`M${wx(6) + 45} 74 V150 H${wx(0) + 45} V76`} class="loop" marker-end="url(#pl-arrow-w)" />
      <text x={(wx(6) + wx(0)) / 2 + 45} y="168" text-anchor="middle" class="lp">new data, retrain</text>
    </svg>
  </div>

  <div class="panel" role="tabpanel" aria-live="polite" data-testid="pl-panel">
    <h3 class="sname" data-testid="pl-name">{active + 1}. {s.name}</h3>
    <p data-testid="pl-does">{s.does}</p>
    <dl class="facts">
      <dt>Output</dt><dd data-testid="pl-out">{s.out}</dd>
      <dt>House prices (regression)</dt><dd>{s.house}</dd>
      <dt>Titanic survival (classification)</dt><dd>{s.titanic}</dd>
      <dt>Common trap</dt><dd>{s.trap}</dd>
      <dt>Where this course goes deeper</dt><dd>{s.next}</dd>
    </dl>
  </div>
</div>

<style>
  .pl-widget { container-type: inline-size; }
  .hint { margin: 0 0 0.4rem; color: var(--text-muted); font-size: 0.9rem; }
  .diagrams { outline: none; }
  svg { display: block; width: 100%; height: auto; margin: 0 auto; background: var(--bg-sunken); border-radius: var(--radius-sm); }
  svg.tall { max-width: 340px; }
  svg.wide { display: none; }
  @container (min-width: 620px) {
    svg.tall { display: none; }
    svg.wide { display: block; }
  }
  .stage { cursor: pointer; outline: none; }
  .stage rect { fill: var(--bg-elev); stroke: var(--border-strong); stroke-width: 1.5; }
  .stage.on rect { fill: color-mix(in srgb, var(--c-value) 16%, var(--bg-elev)); stroke: var(--c-value); stroke-width: 3; }
  .stage:focus-visible rect { stroke: var(--text); stroke-width: 3; stroke-dasharray: 5 3; }
  .num { fill: var(--c-value); }
  .numt { font-size: 12px; font-weight: 800; fill: #fff; }
  .nm { font-size: 14px; font-weight: 800; fill: var(--text); }
  .gs { font-size: 12px; fill: var(--text-muted); }
  .link { fill: none; stroke: var(--text-muted); stroke-width: 2; }
  .head { fill: var(--text-muted); }
  .loop { fill: none; stroke: var(--c-second); stroke-width: 2; stroke-dasharray: 5 4; }
  .lp { font-size: 12px; fill: var(--text-muted); }
  .panel { margin-top: 0.7rem; }
  .sname { margin: 0 0 0.3rem; font-size: 1.05rem; }
  .panel p { margin: 0 0 0.3rem; font-size: 0.95rem; }
  .facts { margin: 0; }
  .facts dt { font-size: 0.78rem; font-weight: 800; text-transform: uppercase; letter-spacing: 0.03em; color: var(--text-muted); margin-top: 0.55rem; }
  .facts dd { margin: 0.1rem 0 0; font-size: 0.93rem; }
</style>
