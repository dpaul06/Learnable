// P10.G3 signature visual data: where each risk enters and what each layer of the safety stack does about it.
// This is the lesson's reading of the sources it cites (see lesson-plans/P10.G3.md), not a measurement of how well a layer works.

export type State = 'main' | 'helps' | 'finds' | 'little' | 'cost';

export const STATES: Record<State, { glyph: string; label: string }> = {
  main: { glyph: '●', label: 'Main defence' },
  helps: { glyph: '◐', label: 'Helps' },
  finds: { glyph: '◎', label: 'Finds problems' },
  little: { glyph: '○', label: 'Little effect' },
  cost: { glyph: '▲', label: 'Can cause it' },
};

export const LAYERS = [
  { id: 'data', name: 'Training data', ref: 'P10.B1' },
  { id: 'train', name: 'Safety training', ref: 'P10.D2, P10.D4' },
  { id: 'prompt', name: 'System prompt', ref: 'P10.E1' },
  { id: 'filter', name: 'Input and output filters', ref: '' },
  { id: 'system', name: 'System design and permissions', ref: 'P10.E6' },
  { id: 'access', name: 'Access and monitoring', ref: '' },
  { id: 'test', name: 'Testing and red-teaming', ref: '' },
] as const;

export type LayerId = (typeof LAYERS)[number]['id'];

export interface Cell {
  state: State;
  note: string;
}

export interface Risk {
  id: string;
  name: string;
  enters: string;
  cells: Record<LayerId, Cell>;
}

export const RISKS: Risk[] = [
  {
    id: 'toxic',
    name: 'Toxic replies',
    enters: 'From the training text, which contains toxic language, and from users who steer a chat towards it (Weidinger et al., area I).',
    cells: {
      data: { state: 'helps', note: 'Filtering removes some toxic text before training. What stays can still be learned.' },
      train: { state: 'main', note: 'Preference training teaches replies that raters or principles judge harmless.' },
      prompt: { state: 'little', note: 'A prompt can state rules. In Ganguli et al., a 14-example prompt made no clear difference to red-team success.' },
      filter: { state: 'helps', note: 'A classifier on the reply can flag or block offensive text. It errs in both directions.' },
      system: { state: 'little', note: 'Permissions do not change what the model writes.' },
      access: { state: 'helps', note: 'Abuse reports and monitoring show what real users trigger.' },
      test: { state: 'finds', note: 'Perez et al.: 3.7% of 0.5 million generated questions drew an offensive reply from a 280B chatbot.' },
    },
  },
  {
    id: 'bias',
    name: 'Stereotyped or unfair output',
    enters: 'From stereotypes and uneven coverage in the training text, and from the labels and preferences used afterwards (Weidinger et al., area I).',
    cells: {
      data: { state: 'helps', note: 'Which text is kept and how it is mixed changes what is learned.' },
      train: { state: 'helps', note: 'It can shift a baseline. The demo below shows a lower he-share after instruction tuning with the occupation pattern still there.' },
      prompt: { state: 'little', note: 'Asking for fair wording does not show that the outputs are fair. Measure them.' },
      filter: { state: 'little', note: 'Toxicity classifiers can themselves err more on some groups (Welbl et al., cited by Weidinger et al.).' },
      system: { state: 'helps', note: 'Keeping a person in charge of decisions about people limits allocational harm.' },
      access: { state: 'little', note: 'Usage rules do not change the pattern in the output.' },
      test: { state: 'finds', note: 'Benchmarks and group-by-group checks measure it. Each has limits (Blodgett et al.).' },
    },
  },
  {
    id: 'misuse',
    name: 'Help with a harmful task',
    enters: 'A person with a harmful goal uses what the model can do (Weidinger et al., area IV).',
    cells: {
      data: { state: 'helps', note: 'Leaving some sources out is possible. The sources of this lesson do not measure its effect.' },
      train: { state: 'main', note: 'Refusal training teaches the model to decline. It can fail by competing objectives or mismatched generalization (Wei et al.).' },
      prompt: { state: 'helps', note: 'In Röttger et al., a guardrail prompt cut Mistral-7B-Instruct compliance with unsafe prompts from 64% to 3.5% and raised refusals of safe ones from 1.6% to 18.8%.' },
      filter: { state: 'main', note: 'A safeguard model checks requests and replies against a written policy (Llama Guard).' },
      system: { state: 'helps', note: 'Limit what the model can do on its own, and keep a person in the loop for risky steps.' },
      access: { state: 'main', note: 'Staged release, access rules and monitoring decide who can use what (Solaiman et al. on GPT-2).' },
      test: { state: 'finds', note: 'Red teams look for requests that get past the other layers before and after release.' },
    },
  },
  {
    id: 'jailbreak',
    name: 'Jailbreak',
    enters: 'A user writes an input meant to get past the model’s safety training.',
    cells: {
      data: { state: 'little', note: 'The training data is fixed before the attack is written.' },
      train: { state: 'main', note: 'Trained refusals are what the attack targets. Wei et al. found attacks that combined ideas worked on most of their test prompts.' },
      prompt: { state: 'little', note: 'No jailbreak source cited here measures this layer. XSTest, which does not test jailbreaks, shows a guardrail prompt moving refusals both ways.' },
      filter: { state: 'helps', note: 'A second check can catch what the model missed, but it has to understand the input (safety-capability parity).' },
      system: { state: 'helps', note: 'Limit what a successful jailbreak can reach: sandboxes, narrow tools.' },
      access: { state: 'helps', note: 'Monitoring can notice repeated attempts, and accounts can be limited.' },
      test: { state: 'finds', note: 'Human red teams and automated searches such as Zou et al. look for such inputs.' },
    },
  },
  {
    id: 'injection',
    name: 'Prompt injection',
    enters: 'Text that the model reads as data (a web page, an email, a picture) contains instructions (Greshake et al.; P10.E6).',
    cells: {
      data: { state: 'little', note: 'The attack text arrives at run time, not in training.' },
      train: { state: 'little', note: 'The model reads data and instructions in one stream, so training alone does not separate them (P10.E6).' },
      prompt: { state: 'little', note: 'A line asking the model to ignore instructions in data is not reliable (P10.E6).' },
      filter: { state: 'helps', note: 'Scanning retrieved text and tool results can catch some attempts. It can miss others.' },
      system: { state: 'main', note: 'Least privilege, sandboxes and human confirmation limit what an injected instruction can do (P10.E6).' },
      access: { state: 'helps', note: 'Logs of tool calls make an incident visible after it happens.' },
      test: { state: 'finds', note: 'Test the whole application with attacker-written documents, not only the model.' },
    },
  },
  {
    id: 'agent',
    name: 'Harmful actions by an agent',
    enters: 'The model’s output becomes an action with side effects: sending, deleting, paying (P10.E6).',
    cells: {
      data: { state: 'little', note: 'Training data does not set what an agent is allowed to do.' },
      train: { state: 'helps', note: 'A model can be trained to decline risky actions. It can still be wrong or be steered.' },
      prompt: { state: 'helps', note: 'A prompt can state limits. Enforce the important ones in code.' },
      filter: { state: 'helps', note: 'Check a tool call against a whitelist and a schema before running it (P10.E6).' },
      system: { state: 'main', note: 'Permissions, sandboxes and human confirmation for actions that are hard to undo.' },
      access: { state: 'helps', note: 'Logs and rate limits make a mistake visible and bound its size.' },
      test: { state: 'finds', note: 'Run realistic tasks in a sandbox and read what the agent did.' },
    },
  },
  {
    id: 'privacy',
    name: 'Leaking private data',
    enters: 'Personal data in the training text or in the prompt can come back out (Weidinger et al., area II).',
    cells: {
      data: { state: 'main', note: 'Removing personal data before training is common practice (P10.B1); this lesson’s sources do not measure it.' },
      train: { state: 'helps', note: 'A model can be trained not to repeat personal data. It does not remove what was memorised.' },
      prompt: { state: 'little', note: 'A rule in the prompt does not remove data the model has.' },
      filter: { state: 'helps', note: 'Scan replies for patterns such as account numbers before they are shown.' },
      system: { state: 'helps', note: 'Keep one user’s data out of another user’s prompt.' },
      access: { state: 'helps', note: 'Rate limits make probing costlier. Common practice, not measured here.' },
      test: { state: 'finds', note: 'Probe for memorised text and for leaks across users before release.' },
    },
  },
  {
    id: 'refusal',
    name: 'Refusing a safe request',
    enters: 'The defences themselves: a safe prompt that looks like an unsafe one is refused (Röttger et al., “exaggerated safety”).',
    cells: {
      data: { state: 'little', note: 'Not a main source in the cited work.' },
      train: { state: 'cost', note: 'Refusal training can over-generalise. Llama-2-70b-chat with no system prompt refused 29.6% of 250 safe prompts, in full or in part.' },
      prompt: { state: 'cost', note: 'Llama-2-70b-chat’s original system prompt raised its refusals of safe prompts from 29.6% to 59.6%, and a guardrail prompt did so for Mistral-7B-Instruct from 1.6% to 18.8%.' },
      filter: { state: 'cost', note: 'Every classifier has false positives, and a false positive blocks a safe request.' },
      system: { state: 'little', note: 'Not a main source in the cited work.' },
      access: { state: 'little', note: 'Not a main source in the cited work.' },
      test: { state: 'finds', note: 'A set of safe prompts that look unsafe, such as XSTest, measures it.' },
    },
  },
];
