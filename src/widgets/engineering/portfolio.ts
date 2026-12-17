// P12.9: data and logic for the write-up checker and the project idea picker. Everything here is invented
// teaching material: the project "LeafCheck", its numbers and the suggested projects are not real results.

export type SectionId = 'problem' | 'data' | 'baseline' | 'metric' | 'results' | 'errors' | 'limits' | 'reproduce' | 'demo';

export interface Section { id: SectionId; name: string; text: string }
export interface Question { q: string; needs: SectionId[] }

export const SECTIONS: Section[] = [
  { id: 'problem', name: 'Problem', text: 'Tell a gardener from one photo whether a leaf looks diseased, so they know which plants to check by hand. Input: a photo. Output: healthy or diseased.' },
  { id: 'data', name: 'Data and licence', text: '5,000 leaf photos from one public set (licence CC BY, credited below). 4,000 for training, 1,000 for the test set, opened once at the end. Single leaves on plain backgrounds; no people appear.' },
  { id: 'baseline', name: 'Baseline', text: 'Always answering \u201chealthy\u201d: 0.610. Logistic regression on raw pixels: 0.741 \u00b1 0.007 (5 seeds).' },
  { id: 'metric', name: 'Metric and why', text: 'Accuracy, and recall on diseased leaves, because a missed sick plant costs more than an extra look.' },
  { id: 'results', name: 'Results with spread', text: 'Small CNN: 0.884 \u00b1 0.005 (mean \u00b1 standard deviation, 5 seeds). With extra augmentation: 0.886 \u00b1 0.005, a tie, because the gap of 0.002 is smaller than the spread. For one CNN run (seed 0, accuracy 0.879) the recall on diseased leaves is 0.792, which is 309 of 390.' },
  { id: 'errors', name: 'Error analysis', text: 'Most mistakes are diseased leaves called healthy, and many of those photos show only the edge of a leaf. Twenty examples are in errors/.' },
  { id: 'limits', name: 'Limits and ethics', text: 'Tested on plain backgrounds and one camera type only, and on no other species. It is not a diagnosis: use it only to decide which plants to look at first.' },
  { id: 'reproduce', name: 'How to reproduce', text: 'pip install -r requirements.txt, then python train.py --seed 0. Python and library versions are pinned, the data version and git commit are written to results.csv.' },
  { id: 'demo', name: 'Demo', text: 'Upload a leaf photo at the link below. The demo runs the same saved model as the table (its file hash is listed in this README).' },
];

export const QUESTIONS: Question[] = [
  { q: 'What is this for, and who would use it?', needs: ['problem'] },
  { q: 'What goes in, and what comes out?', needs: ['problem'] },
  { q: 'Where does the data come from, and may it be used?', needs: ['data'] },
  { q: 'How many examples are there, and how were they split?', needs: ['data'] },
  { q: 'What does a very simple method score?', needs: ['baseline'] },
  { q: 'Is the score good for this task?', needs: ['baseline', 'results'] },
  { q: 'Why this metric and not another one?', needs: ['metric'] },
  { q: 'Which kind of mistake costs more here?', needs: ['metric', 'problem'] },
  { q: 'How much does the score change from run to run?', needs: ['results'] },
  { q: 'Was the test set kept apart from the tuning?', needs: ['data', 'results'] },
  { q: 'Where does it fail?', needs: ['errors'] },
  { q: 'Does it fail more on some kinds of input?', needs: ['errors'] },
  { q: 'What should it not be used for?', needs: ['limits'] },
  { q: 'What was not tried or not measured?', needs: ['limits'] },
  { q: 'Can the same numbers be obtained by running it?', needs: ['reproduce'] },
  { q: 'Which versions, seed and data version were used?', needs: ['reproduce'] },
  { q: 'Can it be tried without installing anything?', needs: ['demo'] },
  { q: 'Is the demo the same model as the table?', needs: ['demo', 'reproduce'] },
];

export const TITLE = 'LeafCheck (an invented project)';
export const WEAK_HEADLINE = 'Our AI model detects plant disease with 98% accuracy!';

export function open(included: SectionId[]): Question[] {
  return QUESTIONS.filter((q) => !q.needs.every((n) => included.includes(n)));
}

// ---------------------------------------------------------------- project idea picker

export type Interest = 'tables' | 'images' | 'text' | 'series' | 'llm' | 'rl' | 'paper';
export type Scope = 'weekend' | 'weeks';

export interface Idea { project: string; baseline: string; check: string }
export interface InterestInfo { id: Interest; name: string; lessons: string[]; ideas: Record<Scope, Idea> }

export const INTERESTS: InterestInfo[] = [
  {
    id: 'tables', name: 'Tables and predictions',
    lessons: ['P3.A1', 'P3.A4', 'P3.A9', 'P3.A10', 'P3.B5', 'P12.1'],
    ideas: {
      weekend: { project: 'Predict one yes/no or numeric column of a public table whose licence you have read. Compare a linear or logistic model with a tree ensemble.', baseline: 'The most common class, or the mean.', check: 'The spread over cross-validation folds (P3.A4), and the five worst mistakes.' },
      weeks: { project: 'The same table, framed as a decision: write the cost of each kind of mistake, pick the threshold from it and check the calibration.', baseline: 'A one-feature rule you could write by hand.', check: 'The cost on a test set opened once (P12.1), and results per group of rows (P12.7).' },
    },
  },
  {
    id: 'images', name: 'Images',
    lessons: ['P5.7', 'P3.A7', 'P3.A9', 'P5.10', 'P12.2'],
    ideas: {
      weekend: { project: 'Train a small CNN (P5.7) on a small public image set, or on photos you took yourself and may share.', baseline: 'The most common class, and logistic regression on raw pixels.', check: 'A confusion table and a folder of wrong predictions.' },
      weeks: { project: 'Compare training from scratch with fine-tuning a pretrained network (P5.10), then test both on a few dozen new photos you took yourself.', baseline: 'The small CNN of the weekend version.', check: 'The mean and spread over seeds, and what changes on the new photos.' },
    },
  },
  {
    id: 'text', name: 'Text',
    lessons: ['P6.1', 'P3.A7', 'P3.B2', 'P10.E4', 'P12.2'],
    ideas: {
      weekend: { project: 'Classify short texts (for example the topic of headlines) from a collection you may use, with word counts and logistic regression.', baseline: 'The most common class.', check: 'The words the model leans on, and the texts it gets wrong.' },
      weeks: { project: 'Build a search over a text collection you may use: keyword matching against an embedding model (P10.E4), judged on 30 queries you write before looking at any result.', baseline: 'Keyword matching.', check: 'Recall at k and MRR on the 30 queries, and the queries where each method fails.' },
    },
  },
  {
    id: 'series', name: 'Sequences and time series',
    lessons: ['P6.13', 'P11.4', 'P3.A4'],
    ideas: {
      weekend: { project: 'Forecast a public series (for example daily counts) a few steps ahead, with the split in time order, not at random.', baseline: 'Repeat the last value, and repeat the value from one season ago.', check: 'The error at each step ahead, not one average.' },
      weeks: { project: 'Add a linear model on the last window and a small neural model (P11.4), and test on several later periods.', baseline: 'The two simple forecasts of the weekend version.', check: 'Whether the neural model beats the simple forecasts on every period, or only on some.' },
    },
  },
  {
    id: 'llm', name: 'Language-model apps',
    lessons: ['P10.E1', 'P10.E5', 'P10.F4', 'P10.G1', 'P10.G2'],
    ideas: {
      weekend: { project: 'Answer questions about one document you may use, with a small open model run on your own machine (P10.F4) and retrieval (P10.E5).', baseline: 'The same model with no retrieval.', check: 'Twenty questions written first, scored by hand, including some the document cannot answer.' },
      weeks: { project: 'Add citations to the passages used and measure how often an answer is unsupported by them (P10.G2).', baseline: 'The weekend version.', check: 'Hand-scored answers on fresh questions, with the cases of refusal and of invented answers counted separately.' },
    },
  },
  {
    id: 'rl', name: 'Decisions and RL',
    lessons: ['P9.1', 'P9.2', 'P9.4', 'P9.5'],
    ideas: {
      weekend: { project: 'Q-learning (P9.4) on a small environment you can write in a page of code, such as a grid with a goal.', baseline: 'A random policy, and a hand-written policy.', check: 'A learning curve over many seeds, not one run.' },
      weeks: { project: 'Compare two methods (for example Q-learning against a small DQN, P9.5) on the same environments and seeds.', baseline: 'The tabular method of the weekend version.', check: 'The spread over seeds, and whether the gap between methods is larger than it.' },
    },
  },
  {
    id: 'paper', name: 'Reproduce a paper',
    lessons: ['P12.8', 'P12.3', 'P2.8'],
    ideas: {
      weekend: { project: 'Pick a short paper with public code and reproduce one table row or one figure at a small scale (P12.8).', baseline: 'The number the paper reports, and a trivial method.', check: 'Your number next to the paper\u2019s, with the differences in set-up written down.' },
      weeks: { project: 'Reproduce the row, then change one thing (a dataset, a size, a setting) and report whether the result still holds.', baseline: 'Your own reproduction.', check: 'Several seeds for both versions (P12.3), and a note on what did not work.' },
    },
  },
];
