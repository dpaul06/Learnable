<script lang="ts">
  // P0.3: "Which kind of learning is this?" Tap a scenario's answer button; get an explanation. No drag, keyboard friendly.
  type K = 'sup' | 'unsup' | 'self' | 'rl';
  const opts: { id: K; label: string }[] = [
    { id: 'sup', label: 'Supervised' },
    { id: 'unsup', label: 'Unsupervised' },
    { id: 'self', label: 'Self-supervised' },
    { id: 'rl', label: 'Reinforcement' },
  ];
  const nameOf = (k: K) => opts.find((o) => o.id === k)!.label;
  type Sc = { text: string; kind: K; why: string; hint: string };
  const scenarios: Sc[] = [
    { text: 'An email filter is trained on 50,000 emails that people marked "spam" or "not spam", then labels new emails.', kind: 'sup',
      why: 'Every training example comes with a human-supplied label, and the model learns to match it. A label with a few categories makes this classification.',
      hint: 'Look for the right answer attached to each training example.' },
    { text: 'A model is trained on past house sales (size, location, sale price) to predict the price of a house not yet sold.', kind: 'sup',
      why: 'The sale price is the label. Because the label is a number, this is the regression kind of supervised learning.',
      hint: 'Is there a known answer for each past example?' },
    { text: 'A shop has purchase histories for 10,000 customers and no other information. A program groups customers who buy similar things.', kind: 'unsup',
      why: 'There are no labels at all. The program finds groups (clustering) from the data alone, and a person decides afterwards what the groups mean.',
      hint: 'Is anything telling the program which group is "right"?' },
    { text: 'A language model reads huge amounts of web text. For each stretch of text it must predict the next word, and it is checked against the word that really came next.', kind: 'self',
      why: 'The "label" (the next word) is taken from the text itself, so no person labels anything. It is the self-supervised kind: supervised-style training with labels made automatically.',
      hint: 'Where does the right answer come from, and did a person write it? (Some people call this "unsupervised" too; this course says self-supervised when the answer is taken from the data itself.)' },
    { text: 'An image model is shown photos with 75% of the small patches hidden and is trained to rebuild the hidden patches.', kind: 'self',
      why: 'The hidden patches are the answer, and the computer knows them because it hid them. The photos need no human labels.',
      hint: 'The answer is part of the photo itself. (Some people call this "unsupervised" too; this course says self-supervised when the answer is taken from the data itself.)' },
    { text: 'A program plays a video game many times. It is never told the right move. It only sees its score going up or down, and it learns which choices lead to higher scores.', kind: 'rl',
      why: 'An agent acts, gets a reward (the score), and improves by trial and error. No one tells it the correct action.',
      hint: 'There is no correct move given, only a score afterwards.' },
    { text: 'A robot learns to walk in a simulator. It gets a reward for moving forward and a penalty each time it falls over.', kind: 'rl',
      why: 'Actions, rewards and trial and error. The reward often arrives late: a stumble may be caused by a move made several steps before.',
      hint: 'Rewards and penalties, no labelled examples of walking.' },
    { text: 'A factory has sensor readings from healthy machines only, with no labels. A program learns what normal looks like and flags readings that look very different.', kind: 'unsup',
      why: 'No labels are used. The program models the data itself and flags what does not fit (anomaly detection), which is usually called an unsupervised task. (Because the training data is known to be normal, some experts call this set-up semi-supervised.)',
      hint: 'No labels, and the structure is learned from the data alone.' },
  ];

  let i = $state(0);
  let picked = $state<K | null>(null);
  let correct = $state<Record<number, boolean>>({});   // got it on the first try
  let done = $state<Record<number, boolean>>({});
  let status = $state<{ cls: string; text: string }>({ cls: '', text: 'Pick the kind of learning that fits.' });

  const sc = $derived(scenarios[i]);
  const nDone = $derived(Object.keys(done).length);
  const nFirst = $derived(Object.keys(correct).length);
  let tried = $state<Record<number, boolean>>({});

  function answer(k: K) {
    if (done[i]) { status = { cls: '', text: `Already solved: ${nameOf(sc.kind)}. ${sc.why}` }; return; }
    picked = k;
    if (k === sc.kind) {
      done[i] = true;
      if (!tried[i]) correct[i] = true;
      status = { cls: 'good', text: `Correct: ${nameOf(k)}. ${sc.why}` };
    } else {
      tried[i] = true;
      status = { cls: 'bad', text: `Not ${nameOf(k)}. ${sc.hint} Try another answer.` };
    }
  }
  function go(n: number) {
    i = (n + scenarios.length) % scenarios.length;
    picked = null;
    status = done[i] ? { cls: 'good', text: `Solved: ${nameOf(sc.kind)}. ${sc.why}` } : { cls: '', text: 'Pick the kind of learning that fits.' };
  }
  function reset() { done = {}; correct = {}; tried = {}; go(0); }
</script>

<div class="widget which-widget">
  <p class="widget-title">Which kind of learning is this?</p>
  <p class="count" data-testid="count">Scenario {i + 1} of {scenarios.length}</p>
  <p class="scenario" data-testid="scenario">{sc.text}</p>
  <div class="opts" role="group" aria-label="Kinds of learning">
    {#each opts as o (o.id)}
      <button type="button" class="btn opt" class:wrong={picked === o.id && picked !== sc.kind} class:right={done[i] && o.id === sc.kind} onclick={() => answer(o.id)}>{o.label}</button>
    {/each}
  </div>
  <p class={`status ${status.cls}`} aria-live="polite" data-testid="status">{status.text}</p>
  <div class="widget-row">
    <button type="button" class="btn btn-small" onclick={() => go(i - 1)}>Previous</button>
    <button type="button" class="btn btn-small" data-testid="next" onclick={() => go(i + 1)}>Next scenario</button>
    <span class="score" data-testid="score">Solved {nDone} of {scenarios.length}{nDone > 0 ? ` (${nFirst} on the first try)` : ''}</span>
    <button type="button" class="btn btn-small" onclick={reset}>Start over</button>
  </div>
</div>

<style>
  .count { margin: 0; font-size: 0.82rem; color: var(--text-muted); font-weight: 700; }
  .scenario { margin: 0.2rem 0 0.7rem; font-size: 1rem; font-weight: 600; }
  .opts { display: grid; grid-template-columns: 1fr 1fr; gap: 0.4rem; margin-bottom: 0.6rem; }
  .opt { min-height: 44px; }
  .opt.wrong { border-color: var(--c-bad); outline: 2px solid var(--c-bad); }
  .opt.right { border-color: var(--c-good); outline: 2px solid var(--c-good); }
  .score { font-size: 0.9rem; color: var(--text-muted); margin-left: auto; }
</style>
