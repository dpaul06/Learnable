<script lang="ts">
  // P9.11 signature figure: the pipeline from a pretrained language model to a tuned assistant, as a column of boxes, each labelled
  // with the lesson that teaches it. The first two boxes and the last are fixed; three buttons swap what the middle two boxes say
  // (RLHF with PPO, DPO, verifiable rewards). Static content, no animation.
  type Box = { title: string; text: string; ids: string[] };
  type Path = { id: string; name: string; reward: Box; update: Box; foot: string };

  const PATHS: Path[] = [
    {
      id: 'rlhf', name: 'RLHF with PPO',
      reward: { title: '3. Reward model', text: 'Fit a score r(x, y) to human comparisons of two answers (Bradley–Terry).', ids: ['P9.11 (here)', 'P10.D2'] },
      update: { title: '4. RL with a KL penalty', text: 'Policy gradient or PPO on the score, with a per-token KL penalty to a frozen copy of the SFT model.', ids: ['P9.6', 'P9.7', 'P9.11 (here)', 'P10.D2'] },
      foot: 'Humans can be replaced by an AI judge following written rules: P10.D4.',
    },
    {
      id: 'dpo', name: 'DPO shortcut',
      reward: { title: '3. Preference pairs, no reward model', text: 'Keep the (preferred, rejected) pairs. The policy’s own log-ratio to the reference plays the part of the reward.', ids: ['P9.11 (here)', 'P10.D3'] },
      update: { title: '4. One classification-style loss', text: 'No sampling from the model during training and no RL loop. A frozen reference still appears in the loss.', ids: ['P10.D3'] },
      foot: 'Variants of the same idea: IPO, KTO, ORPO (P10.D3).',
    },
    {
      id: 'rlvr', name: 'Verifiable rewards',
      reward: { title: '3. A checker', text: 'Unit tests or an exact-answer match score each response. Nothing is learned from comparisons.', ids: ['P10.D5'] },
      update: { title: '4. RL on the checker’s score', text: 'PPO-style updates. GRPO drops the critic and uses a group of answers to one question as its baseline.', ids: ['P9.7', 'P10.D5'] },
      foot: 'Used to train models that think step by step before answering: P10.D5.',
    },
  ];

  let sel = $state('rlhf');
  const path = $derived(PATHS.find((p) => p.id === sel) ?? PATHS[0]);
</script>

<div class="widget br" role="group" aria-label="From a pretrained language model to a tuned assistant" data-testid="br-root" data-path={sel}>
  <div class="widget-row" role="group" aria-label="Choose a route through the pipeline">
    {#each PATHS as p (p.id)}
      <button type="button" class="btn btn-small" class:active={sel === p.id} aria-pressed={sel === p.id} data-testid={`br-${p.id}`} onclick={() => (sel = p.id)}>{p.name}</button>
    {/each}
  </div>

  <ol class="flow">
    <li class="box fixed">
      <b>1. Pretraining</b>
      <span>Predict the next token on a huge text collection.</span>
      <em>P7.10 · P7.11 · P10.A1</em>
    </li>
    <li class="arrow" aria-hidden="true">↓</li>
    <li class="box fixed">
      <b>2. Supervised fine-tuning (SFT)</b>
      <span>Copy human-written answers with the next-token loss: behaviour cloning. In RLHF, a frozen copy of the result becomes the reference model.</span>
      <em>P9.10 · P10.D1</em>
    </li>
    <li class="arrow" aria-hidden="true">↓</li>
    <li class="box var" data-testid="br-reward">
      <b>{path.reward.title}</b>
      <span>{path.reward.text}</span>
      <em>{path.reward.ids.join(' · ')}</em>
    </li>
    <li class="arrow" aria-hidden="true">↓</li>
    <li class="box var" data-testid="br-update">
      <b>{path.update.title}</b>
      <span>{path.update.text}</span>
      <em>{path.update.ids.join(' · ')}</em>
    </li>
    <li class="arrow" aria-hidden="true">↓</li>
    <li class="box fixed end"><b>Tuned model</b><span>{path.foot}</span></li>
  </ol>
</div>

<style>
  .br .widget-row .active { border-color: var(--accent); background: var(--accent-soft); }
  .flow { list-style: none; margin: 0.6rem 0 0; padding: 0; display: flex; flex-direction: column; gap: 0.15rem; }
  .box { display: flex; flex-direction: column; gap: 0.2rem; border: 1px solid var(--c-grid); border-left-width: 5px; border-radius: 8px; padding: 0.5rem 0.7rem; background: var(--bg); }
  .box.fixed { border-left-color: var(--c-neutral); }
  .box.var { border-left-color: var(--c-value); background: color-mix(in srgb, var(--c-value) 8%, transparent); }
  .box.end { border-left-color: var(--c-good); }
  .box b { font-size: 0.95rem; }
  .box span { font-size: 0.88rem; line-height: 1.4; }
  .box em { font-style: normal; font-size: 0.8rem; font-weight: 600; color: var(--text-muted); overflow-wrap: anywhere; }
  .arrow { text-align: center; color: var(--text-muted); line-height: 1; font-size: 1.1rem; }
</style>
