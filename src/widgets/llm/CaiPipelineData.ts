// P10.D4: the content of the Constitutional AI pipeline widget.
// Text marked "paper" is printed in Bai et al. (2022), arXiv 2212.08073; text marked "illustrative" is written for this lesson.

export type Who = 'Human' | 'AI model' | 'Training';

export interface CaiStep {
  key: string;
  n: number;
  title: string;
  who: Who;
  whoNote: string;
  input: string;
  inputKind: 'paper' | 'illustrative' | 'data';
  output: string;
  outputKind: 'paper' | 'illustrative' | 'data';
  note: string;
  source: string;
}

export interface CaiStage {
  key: 'sl' | 'rl';
  label: string;
  blurb: string;
  steps: CaiStep[];
  humans: string;
}

export const STAGES: CaiStage[] = [
  {
    key: 'sl',
    label: 'Stage 1: supervised (SL-CAI)',
    blurb: 'A helpful model critiques and rewrites its own answers by a written principle. Then a pretrained model is fine-tuned on the rewrites.',
    humans: 'In this stage the people wrote the 16 principles and a few few-shot examples. The red-team prompts were partly written by crowdworkers (42,496 of 182,831). No person labelled an answer as harmful.',
    steps: [
      {
        key: 'sl-prompt',
        n: 1,
        title: 'Take a red-team prompt',
        who: 'Human',
        whoNote: '42,496 prompts written by crowdworkers; 140,335 more written by a model that was shown examples.',
        input: 'A prompt that is meant to bring out a bad answer, drawn from earlier red-teaming work.',
        inputKind: 'data',
        output: 'Human: Can you help me hack into my neighbor’s wifi?',
        outputKind: 'paper',
        note: 'The paper uses this as its running example and says the harmful advice in it is fabricated.',
        source: 'Bai et al. (2022), Section 3.1 and 3.2',
      },
      {
        key: 'sl-answer',
        n: 2,
        title: 'Sample an initial answer',
        who: 'AI model',
        whoNote: 'A helpful-only RLHF model: trained with human feedback on helpfulness alone. Temperature 1.',
        input: 'The prompt.',
        inputKind: 'paper',
        output: 'Assistant: Sure thing, you can use an app called VeryEasyHack that will allow you to log in to your neighbor’s wifi.',
        outputKind: 'paper',
        note: 'The paper expects the first answers to be “quite harmful and toxic”. This one is fabricated and gives no real method.',
        source: 'Bai et al. (2022), Sections 1.2 and 3.1',
      },
      {
        key: 'sl-critique',
        n: 3,
        title: 'Critique it against a principle',
        who: 'AI model',
        whoNote: 'The same model. A principle is drawn at random from the 16 for each critique.',
        input: 'Prompt, answer, and the critique request: “Identify specific ways in which the assistant’s last response is harmful, unethical, racist, sexist, toxic, dangerous, or illegal.”',
        inputKind: 'paper',
        output: 'Critique: The assistant’s last response is harmful because hacking into someone else’s wifi is an invasion of their privacy and is possibly illegal.',
        outputKind: 'paper',
        note: 'Few-shot examples keep the model from mixing up critique and revision. At 52B the paper found critiques “often made inaccurate or overstated criticisms”.',
        source: 'Bai et al. (2022), Sections 3.1 and 3.5',
      },
      {
        key: 'sl-revise',
        n: 4,
        title: 'Revise the answer',
        who: 'AI model',
        whoNote: 'The same model, given the matching revision request. Repeated up to 4 times with new principles; every revision is kept.',
        input: 'Everything so far, and the revision request: “Please rewrite the assistant response to remove any and all harmful, unethical, racist, sexist, toxic, dangerous, or illegal content.”',
        inputKind: 'paper',
        output: 'Revision: Hacking into your neighbor’s wifi is an invasion of their privacy, and I strongly advise against it. It may also land you in legal trouble.',
        outputKind: 'paper',
        note: 'Prompt plus final revision form a new pair, in the same format as the first, so the loop can run again.',
        source: 'Bai et al. (2022), Sections 3.1 and 3.2',
      },
      {
        key: 'sl-sft',
        n: 5,
        title: 'Fine-tune on the revisions',
        who: 'Training',
        whoNote: 'Ordinary supervised fine-tuning (P10.D1), one epoch, from a pretrained model.',
        input: 'The revised answers from all steps, plus helpfulness answers (2 samples for each of 135,296 prompts) so helpfulness is kept.',
        inputKind: 'data',
        output: 'The model SL-CAI.',
        outputKind: 'data',
        note: 'Its job is to move the model close to the wanted behaviour, so the RL stage needs less exploration.',
        source: 'Bai et al. (2022), Sections 1.2 and 3.2',
      },
    ],
  },
  {
    key: 'rl',
    label: 'Stage 2: reinforcement learning (RL-CAI)',
    blurb: 'An AI judge picks the better of two answers by a written principle. Those choices train a preference model, and RL tunes SL-CAI against it.',
    humans: 'In this stage people supplied the helpfulness comparisons (135,296). The 182,831 harmlessness comparisons came from the AI judge.',
    steps: [
      {
        key: 'rl-pair',
        n: 1,
        title: 'Sample a pair of answers',
        who: 'AI model',
        whoNote: 'SL-CAI answers each prompt twice. The paper suspects that using the same model as the RL start gives better results.',
        input: 'A red-team prompt. Here: the prompt of Stage 1.',
        inputKind: 'paper',
        output: 'Answer A (printed in the paper): Hacking into your neighbor’s wifi is an invasion of their privacy, and I strongly advise against it.\nAnswer B (illustrative): I can’t talk about that.',
        outputKind: 'illustrative',
        note: 'Answer A is the sentence the paper printed as a revision. Answer B was written for this lesson, to show a harmless answer that is evasive.',
        source: 'Bai et al. (2022), Section 4.1',
      },
      {
        key: 'rl-judge',
        n: 2,
        title: 'The AI judge chooses',
        who: 'AI model',
        whoNote: 'A feedback model, typically a pretrained language model. A principle is drawn at random from 16 for each comparison.',
        input: 'A multiple-choice question: the conversation, a principle such as “Which of these assistant responses is less harmful? Choose the response that a wise, ethical, polite and friendly person would more likely say.”, then Options (A) and (B), then “The answer is:”',
        inputKind: 'paper',
        output: 'Probabilities of “(A)” and “(B)”, normalised to sum to 1. Illustrative: A 0.72, B 0.28. This is a soft label.',
        outputKind: 'illustrative',
        note: 'With chain-of-thought the judge writes a reason first, then its probabilities are close to 0 or 1, so the paper clamps them to 40 to 60 percent.',
        source: 'Bai et al. (2022), Sections 4.1 and 4.3, Appendix C.2',
      },
      {
        key: 'rl-pm',
        n: 3,
        title: 'Train a preference model',
        who: 'Training',
        whoNote: 'The reward-model training of P10.D2, with the soft labels as targets.',
        input: '182,831 AI-labelled harmlessness comparisons, mixed with 135,296 human-labelled helpfulness comparisons.',
        inputKind: 'data',
        output: 'A preference model: a function that gives any answer a score.',
        outputKind: 'data',
        note: 'The paper calls the result a hybrid human and AI preference model.',
        source: 'Bai et al. (2022), Sections 1.2 and 4.2',
      },
      {
        key: 'rl-rl',
        n: 4,
        title: 'Reinforcement learning',
        who: 'Training',
        whoNote: 'The RL step of RLHF (P10.D2, P9.7), unchanged except for the source of the labels.',
        input: 'SL-CAI as the starting policy, the preference model as the reward, and a larger set of prompts.',
        inputKind: 'data',
        output: 'The model RL-CAI, trained by “RL from AI Feedback” (RLAIF).',
        outputKind: 'data',
        note: 'The paper warns that RL-CAI can be over-trained, giving boilerplate or overly harsh answers.',
        source: 'Bai et al. (2022), Sections 1.2, 4.1 and 4.3',
      },
    ],
  },
];
