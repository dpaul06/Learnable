<script lang="ts">
  // P0.3: four-panel comparison of the kinds of learning, as a tab strip (phone friendly).
  // Keyboard: Tab to the strip, Left/Right (or Home/End) to change panel.
  type Kind = {
    id: 'sup' | 'unsup' | 'self' | 'rl';
    name: string;
    tagline: string;
    data: string;
    signal: string;
    output: string;
    answer: string;
    loss: string;
    examples: string[];
    lessons: string;
  };
  const kinds: Kind[] = [
    {
      id: 'sup', name: 'Supervised', tagline: 'Learn from examples that come with the right answer.',
      data: 'Inputs, each paired with a label (a person or a record supplied the answer).',
      signal: 'The gap between the prediction and the label.',
      output: 'A label (classification) or a number (regression) for a new input.',
      answer: 'The label that came with the example.',
      loss: 'How far the prediction is from the label (for example, mean squared error from P0.2).',
      examples: ['Spam or not spam for an email (classification).', 'The price of a house from its size and location (regression).'],
      lessons: 'P3.A1 (setup), P3.A2 (regression), P3.A7 (classification)',
    },
    {
      id: 'unsup', name: 'Unsupervised', tagline: 'No answers given. Find structure in the data.',
      data: 'Inputs only. No labels.',
      signal: 'A score computed from the data alone, such as how tightly points sit around their group centre.',
      output: 'Groups (clustering), a simpler summary of each example (dimensionality reduction), or a "this looks unusual" flag (anomaly detection).',
      answer: 'None. There is no right answer to compare with.',
      loss: 'Often a measure of how well the structure fits the data (for example, distance from each point to its group centre in k-means).',
      examples: ['Grouping customers with similar buying habits.', 'Flagging unusual readings from a machine that is normally healthy.'],
      lessons: 'P3.C1 (clustering), P3.C3 (PCA), P3.C5 (anomaly detection)',
    },
    {
      id: 'self', name: 'Self-supervised', tagline: 'The labels are cut out of the data itself.',
      data: 'Raw, unlabelled data (text, images, audio). Nobody labels it by hand.',
      signal: 'Hide part of the data, predict it, and compare with the part that was hidden.',
      output: 'A model that predicts the hidden part (next word, missing word, missing patch). Its inner numbers are useful for many later tasks.',
      answer: 'The hidden piece of the data, which the computer knows because it hid it.',
      loss: 'How surprised the model is by the real hidden piece (for words, a cross-entropy loss; P10.B2).',
      examples: ['A language model trained to predict the next word of web text.', 'An image model trained to fill in hidden patches of photos.'],
      lessons: 'P6.3 (word vectors), P7.10 (BERT and GPT), P10.B2 (LLM pretraining), P5.16 (vision)',
    },
    {
      id: 'rl', name: 'Reinforcement', tagline: 'Act, get a reward, learn from trial and error.',
      data: 'Experience the agent creates itself: what it saw, what it did, what reward followed.',
      signal: 'Rewards, which may arrive late, after many actions.',
      output: 'A policy: a rule that picks an action in each situation.',
      answer: 'None. The environment only says how good the result was, not which action was right.',
      loss: 'Built from rewards: policy-gradient methods (P9.6) make rewarded actions more likely; value methods fit a value to a target (P9.4).',
      examples: ['A program that learns to play a video game from its score.', 'A robot that learns to walk, rewarded for moving forward and penalised for falling.'],
      lessons: 'P9.1 to P9.11 (RL essentials), P10.D2 (RLHF), P10.D5 (reasoning models)',
    },
  ];

  let active = $state(0);
  const k = $derived(kinds[active]);
  let tabEls: HTMLButtonElement[] = [];

  function onKey(e: KeyboardEvent) {
    let n = active;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') n = (active + 1) % kinds.length;
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') n = (active + kinds.length - 1) % kinds.length;
    else if (e.key === 'Home') n = 0;
    else if (e.key === 'End') n = kinds.length - 1;
    else return;
    e.preventDefault();
    active = n;
    tabEls[n]?.focus();
  }

  // Dot positions for the illustrations (viewBox 0 0 300 130).
  const supPts: [number, number, 0 | 1][] = [[40, 40, 0], [60, 80, 0], [85, 55, 0], [50, 105, 0], [100, 95, 0], [190, 35, 1], [225, 70, 1], [250, 40, 1], [210, 105, 1], [260, 95, 1]];
  const blobs: [number, number][][] = [
    [[40, 40], [58, 52], [48, 66], [66, 36]],
    [[150, 90], [168, 104], [136, 108], [160, 78]],
    [[238, 38], [256, 54], [226, 56], [250, 76]],
  ];
  // Grid for RL: 5 columns x 3 rows, cell 40 px, origin (50, 5).
  const cx = (c: number) => 50 + c * 40 + 20;
  const cy = (r: number) => 5 + r * 40 + 20;
</script>

<div class="widget kinds-widget">
  <p class="widget-title">Four kinds of learning</p>
  <div class="tabs" role="tablist" aria-label="Kinds of learning" onkeydown={onKey}>
    {#each kinds as x, i (x.id)}
      <button type="button" role="tab" id={`kt-${x.id}`} aria-selected={active === i} aria-controls="kp" tabindex={active === i ? 0 : -1}
        class="tab" class:on={active === i} bind:this={tabEls[i]} onclick={() => (active = i)}>{x.name}</button>
    {/each}
  </div>

  <div id="kp" role="tabpanel" aria-labelledby={`kt-${k.id}`} class="panel">
    <h3 class="kname">{k.name} learning</h3>
    <p class="tag">{k.tagline}</p>

    <svg viewBox="0 0 300 130" role="img" aria-label={
      k.id === 'sup' ? 'Ten dots: five labelled as circles on the left and five labelled as squares on the right, with a dashed line between them and one unlabelled new dot marked with a question mark.' :
      k.id === 'unsup' ? 'Twelve grey dots with no labels. They form three loose groups, and the learner has drawn a dashed ring around each group.' :
      k.id === 'self' ? 'The sentence "the cat sat on the" followed by an empty box with a question mark. A note says the hidden word "mat" comes from the text itself.' :
      'A small grid. An agent in the left cell moves towards a star worth plus one reward on the right. A red cell worth minus one is a pit to avoid.'}>
      {#if k.id === 'sup'}
        <line x1="150" y1="8" x2="150" y2="122" class="dash" />
        {#each supPts as p}
          {#if p[2] === 0}<circle cx={p[0]} cy={p[1]} r="8" fill="var(--c-value)" />{:else}<rect x={p[0] - 8} y={p[1] - 8} width="16" height="16" fill="var(--c-second)" />{/if}
        {/each}
        <circle cx="148" cy="64" r="9" class="newdot" /><text x="148" y="69" text-anchor="middle" class="q">?</text>
        <text x="8" y="14" class="cap">labels: ● circle  ■ square</text>
      {:else if k.id === 'unsup'}
        {#each blobs as b}{#each b as p}<circle cx={p[0]} cy={p[1]} r="7" fill="var(--c-neutral)" />{/each}{/each}
        <ellipse cx="53" cy="52" rx="36" ry="30" class="dash" />
        <ellipse cx="153" cy="92" rx="36" ry="30" class="dash" />
        <ellipse cx="242" cy="55" rx="36" ry="30" class="dash" />
        <text x="8" y="12" class="cap">no labels: the groups are found, not given</text>
      {:else if k.id === 'self'}
        <text x="10" y="50" class="sent">the cat sat on the</text>
        <rect x="222" y="26" width="64" height="34" rx="6" class="hole" />
        <text x="254" y="50" text-anchor="middle" class="q">?</text>
        <path d="M254 62 L254 92" class="arrow" /><path d="M248 86 L254 94 L260 86" class="arrow" />
        <text x="254" y="112" text-anchor="middle" class="ans">mat</text>
        <text x="10" y="112" class="cap">answer = the word that was hidden</text>
      {:else}
        {#each [0, 1, 2] as r}{#each [0, 1, 2, 3, 4] as c}
          <rect x={50 + c * 40} y={5 + r * 40} width="40" height="40" class="cell" class:pit={r === 1 && c === 3} class:goal={r === 1 && c === 4} />
        {/each}{/each}
        <text x={cx(4)} y={cy(1) + 7} text-anchor="middle" class="big">★</text>
        <text x={cx(4)} y={cy(1) + 27} text-anchor="middle" class="cap">+1</text>
        <text x={cx(3)} y={cy(1) + 5} text-anchor="middle" class="big bad">✕</text>
        <text x={cx(3)} y={cy(1) + 27} text-anchor="middle" class="cap">−1</text>
        <path d={`M${cx(0) + 10} ${cy(1) - 8} L${cx(1)} ${cy(0)} L${cx(3)} ${cy(0)} L${cx(4) - 4} ${cy(1) - 14}`} class="route" />
        <circle cx={cx(0)} cy={cy(1)} r="12" fill="var(--c-value)" /><text x={cx(0)} y={cy(1) + 4} text-anchor="middle" class="ag">agent</text>
      {/if}
    </svg>

    <dl class="facts">
      <dt>What the data looks like</dt><dd>{k.data}</dd>
      <dt>What it learns from</dt><dd>{k.signal}</dd>
      <dt>What it outputs</dt><dd>{k.output}</dd>
      <dt>Two examples</dt><dd><ul>{#each k.examples as e}<li>{e}</li>{/each}</ul></dd>
      <dt>In the loop of P0.2</dt>
      <dd><strong>Right answer:</strong> {k.answer}<br /><strong>Loss:</strong> {k.loss}</dd>
      <dt>Where this course teaches it</dt><dd>{k.lessons}</dd>
    </dl>
  </div>
</div>

<style>
  .tabs { display: grid; grid-template-columns: repeat(4, 1fr); gap: 0.25rem; margin-bottom: 0.6rem; }
  .tab { min-height: 44px; padding: 0.2rem 0.15rem; font: inherit; font-size: 0.78rem; font-weight: 700; border: 1px solid var(--border-strong); border-radius: var(--radius-sm); background: var(--bg-elev); color: var(--text); cursor: pointer; overflow-wrap: anywhere; }
  .tab.on { background: var(--accent); color: #fff; border-color: var(--accent); }
  .kname { margin: 0.2rem 0 0; font-size: 1.05rem; }
  .tag { margin: 0.1rem 0 0.5rem; color: var(--text-muted); font-size: 0.92rem; }
  svg { display: block; width: 100%; max-width: 420px; height: auto; margin: 0 auto 0.6rem; background: var(--bg-sunken); border-radius: var(--radius-sm); }
  .dash { fill: none; stroke: var(--text-muted); stroke-width: 1.5; stroke-dasharray: 5 4; }
  .newdot { fill: var(--bg-elev); stroke: var(--text); stroke-width: 1.5; }
  .q { font-size: 16px; font-weight: 800; fill: var(--text); }
  .cap { font-size: 10px; fill: var(--text-muted); }
  .sent { font-size: 18px; font-weight: 700; fill: var(--text); }
  .hole { fill: var(--bg-elev); stroke: var(--c-grad); stroke-width: 2; stroke-dasharray: 5 3; }
  .arrow { fill: none; stroke: var(--c-good); stroke-width: 2; }
  .ans { font-size: 16px; font-weight: 800; fill: var(--c-good); }
  .cell { fill: var(--bg-elev); stroke: var(--border-strong); }
  .cell.goal { fill: color-mix(in srgb, var(--c-good) 25%, var(--bg-elev)); }
  .cell.pit { fill: color-mix(in srgb, var(--c-bad) 25%, var(--bg-elev)); }
  .big { font-size: 22px; fill: var(--c-good); }
  .big.bad { fill: var(--c-bad); }
  .route { fill: none; stroke: var(--c-value); stroke-width: 2; stroke-dasharray: 4 3; }
  .ag { font-size: 7px; font-weight: 700; fill: #fff; }
  .facts { margin: 0; }
  .facts dt { font-size: 0.78rem; font-weight: 800; text-transform: uppercase; letter-spacing: 0.03em; color: var(--text-muted); margin-top: 0.6rem; }
  .facts dd { margin: 0.1rem 0 0; font-size: 0.93rem; }
  .facts ul { margin: 0; padding-left: 1.1rem; }
</style>
