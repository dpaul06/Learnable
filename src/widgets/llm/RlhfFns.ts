// P10.D2: data and helpers for the two RLHF widgets (RlhfPipeline and RlhfMemory).
// Every number in STAGES comes from Ouyang et al. (2022, arXiv 2203.02155): Table 6 (prompt counts),
// Section 3.4 (about 40 contractors), Section 3.5 and Appendix C.2 and C.4 (training details).

export type ModelState = 'train' | 'frozen' | 'kept' | 'off';
export type ModelKey = 'policy' | 'ref' | 'rm' | 'value';

export const MODEL_LABEL: Record<ModelKey, string> = {
  policy: 'Policy',
  ref: 'Reference (SFT copy)',
  rm: 'Reward model',
  value: 'Value model',
};

export type Stage = {
  key: string;
  short: string;
  title: string;
  takes: string;
  gives: string;
  note: string;
  models: Record<ModelKey, ModelState>;
  /** What the models of this stage are called in this stage (used for the SFT and sampling stages). */
  modelNote: string;
  paper: string;
};

export const STAGES: Stage[] = [
  {
    key: 'sft',
    short: '1 SFT',
    title: 'Fine-tune on demonstrations (P10.D1)',
    takes: 'A pretrained model and prompts with human-written answers.',
    gives: 'The SFT model. It becomes the starting point of the policy and, later, the frozen reference.',
    note: 'The loss is the next-token cross-entropy on the answer tokens. One model is trained.',
    models: { policy: 'train', ref: 'off', rm: 'off', value: 'off' },
    modelNote: 'The model being trained is the future policy.',
    paper: 'InstructGPT: about 13k training prompts (12,725 in Table 6). The evaluated SFT baseline ran 16 epochs; the PPO start was a 2-epoch run with 10% pretraining data (Appendix C.3).',
  },
  {
    key: 'sample',
    short: '2 Sample',
    title: 'Sample several answers per prompt',
    takes: 'Prompts, and the SFT model (not changed in this stage).',
    gives: 'For each prompt, K different answers, written by sampling.',
    note: 'Nothing is trained. The answers differ because sampling is random (P10.A5).',
    models: { policy: 'off', ref: 'frozen', rm: 'off', value: 'off' },
    modelNote: 'The SFT model only generates text here. The future policy and the reference are both this SFT model.',
    paper: 'InstructGPT: 33k training prompts for the reward model, K from 4 to 9.',
  },
  {
    key: 'compare',
    short: '3 Compare',
    title: 'People rank the answers',
    takes: 'A prompt and its K answers, shown to a labeler.',
    gives: 'A ranking. A ranking of K answers gives K(K-1)/2 comparisons (pairs).',
    note: 'No model is trained and no model is used. This is the costly, slow step.',
    models: { policy: 'off', ref: 'off', rm: 'off', value: 'off' },
    modelNote: 'Only people work in this stage.',
    paper: 'InstructGPT: about 40 contractors; labelers agreed on about 73% of comparisons.',
  },
  {
    key: 'rm',
    short: '4 Reward model',
    title: 'Train the reward model',
    takes: 'All the comparisons of a prompt, treated as one batch element.',
    gives: 'A network that reads a prompt and an answer and gives one number, the reward.',
    note: 'The loss is the Bradley-Terry loss. After training, the reward model is frozen.',
    models: { policy: 'off', ref: 'off', rm: 'train', value: 'off' },
    modelNote: 'The reward model is a language model with a scalar head.',
    paper: 'InstructGPT: a 6B model, 1 epoch, batch of 64 prompts, learning rate 9e-6.',
  },
  {
    key: 'ppo',
    short: '5 PPO',
    title: 'PPO against the reward model, with a KL penalty',
    takes: 'Prompts only (no new human labels), four models in memory, and for PPO-ptx batches of pretraining text (8 times as many examples as episodes).',
    gives: 'Updates to the policy, and to the value model that helps PPO.',
    note: 'The policy writes answers, the reward model scores each one, the reference gives the KL penalty, the value model predicts the return.',
    models: { policy: 'train', ref: 'frozen', rm: 'frozen', value: 'train' },
    modelNote: 'Two models change and two stay fixed.',
    paper: 'InstructGPT: 31k prompts, 256k episodes, KL weight 0.02, PPO clip 0.2.',
  },
  {
    key: 'policy',
    short: '6 Policy',
    title: 'The tuned policy',
    takes: 'The policy after PPO.',
    gives: 'The assistant that is kept and used. The reference, reward model and value model were scaffolding.',
    note: 'Steps 2 to 5 can be repeated with new comparisons collected on the current policy.',
    models: { policy: 'kept', ref: 'off', rm: 'off', value: 'off' },
    modelNote: 'One model is kept.',
    paper: 'InstructGPT: steps 2 and 3 can be iterated; most comparisons came from the SFT policies.',
  },
];

export const MODEL_KEYS: ModelKey[] = ['policy', 'ref', 'rm', 'value'];

/** Pairs from K ranked answers, and forward passes of the reward model with and without the shared batch. */
export function pairsOf(k: number): number {
  return (k * (k - 1)) / 2;
}

/** Memory of the weights in GB for P billion policy parameters and V billion reward and value parameters.
 *  Trained models: 16 bytes per parameter (mixed precision with Adam, P10.B4). Frozen models: 2 bytes (16-bit weights). */
export function memoryGb(p: number, v: number) {
  const policy = 16 * p;
  const ref = 2 * p;
  const value = 16 * v;
  const rm = 2 * v;
  return { policy, ref, value, rm, total: policy + ref + value + rm };
}

export function gpus80(gb: number): number {
  return Math.ceil(gb / 80);
}

export function fmtGb(x: number): string {
  if (x >= 100) return Math.round(x).toLocaleString('en-US');
  return (Math.round(x * 10) / 10).toString();
}
