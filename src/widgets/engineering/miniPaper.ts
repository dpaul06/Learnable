// P12.8: the made-up mini-paper, its three reading passes and the claim checker.
// Everything here is invented for the lesson (the paper, the data set, the numbers). Nothing is copied from a real paper.

export type PassId = 1 | 2 | 3;

// per-seed test accuracies (%), three seeds per row (invented)
export const ROWS = [
  { id: 'plain', name: 'Plain', paramsK: 310, seeds: [81.8, 80.6, 81.2] },
  { id: 'skip', name: 'Skip', paramsK: 310, seeds: [82.0, 82.7, 81.3] },
  { id: 'grs', name: 'GRS (ours)', paramsK: 330, seeds: [83.7, 82.1, 82.9] },
] as const;

export const T95_2DF = 4.303; // t value for 95%, 2 degrees of freedom (3 seeds)
export const T95_4DF = 2.776; // t value for 95%, 4 degrees of freedom (3 + 3 seeds, pooled)

export const mean = (a: readonly number[]) => a.reduce((s, x) => s + x, 0) / a.length;
export const sd = (a: readonly number[]) => {
  const m = mean(a);
  return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / (a.length - 1));
};
export const se = (a: readonly number[]) => sd(a) / Math.sqrt(a.length);
export const ci95 = (a: readonly number[]) => T95_2DF * se(a);
/** pooled 95% interval for the gap a - b with equal numbers of seeds */
export function gap(a: readonly number[], b: readonly number[]) {
  const d = mean(a) - mean(b);
  const s = Math.sqrt((sd(a) ** 2 + sd(b) ** 2) / a.length);
  return { d, se: s, lo: d - T95_4DF * s, hi: d + T95_4DF * s };
}
export const row = (id: string) => ROWS.find((r) => r.id === id)!;

export type Seg = { t: string; id?: string };
export type Block = {
  id: string;
  kind: 'title' | 'abstract' | 'heading' | 'para' | 'equation' | 'table' | 'figure';
  passes: PassId[];
  parts?: Seg[];
};

export const BLOCKS: Block[] = [
  { id: 'title', kind: 'title', passes: [1, 2, 3], parts: [{ t: 'Gated Residual Scaling Improves Small Image Classifiers', id: 'title' }] },
  {
    id: 'abstract', kind: 'abstract', passes: [1, 2, 3],
    parts: [
      { t: 'We introduce Gated Residual Scaling (GRS), a small change to residual blocks. On Pebbles-10, GRS ' },
      { t: 'raises test accuracy by 1.7 points over a plain network', id: 'c1' },
      { t: ' and ' },
      { t: 'beats a standard skip network', id: 'c2' },
      { t: '. It ' },
      { t: 'adds only 20,000 parameters', id: 'c3' },
      { t: ', ' },
      { t: 'trains twice as fast', id: 'c4' },
      { t: ' and ' },
      { t: 'works across image tasks', id: 'c5' },
      { t: '.' },
    ],
  },
  { id: 'h-method', kind: 'heading', passes: [1, 2, 3], parts: [{ t: '1 Method', id: 'h-method' }] },
  {
    id: 'method', kind: 'para', passes: [2, 3],
    parts: [
      { t: 'A residual block adds its input x to a learned change. GRS multiplies that change by a gate. Here x is the block input with d entries, W is a d \u00d7 d matrix and u has d entries (both learned), and \u03c3 is the logistic sigmoid.' },
    ],
  },
  { id: 'equation', kind: 'equation', passes: [3] },
  { id: 'h-exp', kind: 'heading', passes: [1, 2, 3], parts: [{ t: '2 Experiments', id: 'h-exp' }] },
  {
    id: 'setup', kind: 'para', passes: [2, 3],
    parts: [
      { t: 'We train on Pebbles-10, a set of small images in 10 classes. We compare a plain 8-layer network (Plain), the same network with ordinary skip connections (Skip), and GRS. ' },
      { t: 'Baselines use the default learning rate 0.1.', id: 'setup-default' },
      { t: ' ' },
      { t: 'For GRS we tried six learning rates', id: 'setup-tries' },
      { t: ' and report the one with ' },
      { t: 'the best test accuracy.', id: 'setup-split' },
      { t: ' ' },
      { t: 'We set \u03bb = 2 in all runs.', id: 'setup-lambda' },
      { t: ' ' },
      { t: 'Other training details follow common practice.', id: 'setup-details' },
    ],
  },
  { id: 'table', kind: 'table', passes: [2, 3] },
  { id: 'figure', kind: 'figure', passes: [2, 3] },
  { id: 'h-lim', kind: 'heading', passes: [1, 2, 3], parts: [{ t: '3 Limitations', id: 'h-lim' }] },
  {
    id: 'limits', kind: 'para', passes: [1, 2, 3],
    parts: [
      { t: 'Our experiments use one data set, Pebbles-10, and three seeds per row. Training time was measured on one laptop and is not reported here. GRS may behave differently in larger networks.', id: 'limits' },
    ],
  },
];

export type Note = { id: string; seg: string; also?: string[]; ask: string; see: string };

export const PASSES: { id: PassId; name: string; time: string; goal: string; notes: Note[] }[] = [
  {
    id: 1, name: 'Pass 1', time: 'about 5 to 10 minutes',
    goal: 'A quick scan: title, abstract, headings, conclusions. Then decide whether to read on.',
    notes: [
      { id: 'p1-cat', seg: 'title', ask: 'Category: what type of paper is this?', see: 'A method paper: it proposes one change (GRS) and tests it on one image data set.' },
      { id: 'p1-claims', seg: 'abstract', also: ['c1', 'c2', 'c3', 'c4', 'c5'], ask: 'What does the abstract claim? Count the claims.', see: 'Five claims: +1.7 points over a plain network; beats a skip network; adds only 20,000 parameters; trains twice as fast; works across image tasks. Write them down. Pass 2 looks for the evidence behind each.' },
      { id: 'p1-map', seg: 'h-method', also: ['h-exp', 'h-lim'], ask: 'Where would the evidence for each claim be?', see: 'The headings give the map: Method (1), Experiments (2), Limitations (3). Evidence for results can only be in Section 2.' },
      { id: 'p1-lim', seg: 'limits', ask: 'What do the conclusions admit?', see: 'One data set, three seeds, and no reported training time. That already limits "works across image tasks" and "trains twice as fast".' },
      { id: 'p1-5c', seg: 'title', also: ['abstract'], ask: 'The five Cs: category, context, correctness, contributions, clarity. Read on?', see: 'Category: method paper. Context: residual networks (P4.20). Contributions: five claims. Clarity: short and clear. Correctness: not yet known. The claims are specific, so this paper earns a second pass.' },
    ],
  },
  {
    id: 2, name: 'Pass 2', time: 'up to an hour',
    goal: 'Read with care, look hard at figures and tables, and skip details such as proofs.',
    notes: [
      { id: 'p2-base', seg: 'setup-default', ask: 'What is the baseline, and was it tuned as much as the new method?', see: 'No. The baselines use the default learning rate, while GRS got six tries. Part of any gain may come from the extra tuning, not from the idea.' },
      { id: 'p2-split', seg: 'setup-split', ask: 'Is this the test set or the validation set?', see: 'The learning rate was chosen by test accuracy, so the test set took part in the choice. A fair report chooses on validation data and opens the test set once (P3.A4, P12.3).' },
      { id: 'p2-seeds', seg: 'table-cap', ask: 'How many seeds are behind each row, and what does the \u00b1 mean?', see: 'Three seeds per row, and \u00b1 is the standard deviation of those three numbers. The standard error of a mean of 3 with s = 0.8 is 0.46, and a 95% interval is about \u00b12.0.' },
      { id: 'p2-bold', seg: 'table-grs', ask: 'Bold marks the best mean. Is it clearly best?', see: 'GRS is 0.9 above Skip, and each \u00b1 is 0.7 or 0.8. With 3 seeds, the rough 95% interval for that gap runs from \u22120.8 to 2.6, so it includes zero.' },
      { id: 'p2-params', seg: 'table-params', ask: 'Which claim does the Params column support?', see: '"Adds only 20,000 parameters": 330 \u2212 310 = 20 (thousands). It says nothing about speed or other tasks.' },
      { id: 'p2-axis', seg: 'fig-axis', ask: 'Where does the y-axis start?', see: 'At 80. The Plain bar is 1.2 tall and the GRS bar 2.9, so GRS looks 2.4 times as tall, though 81.2 and 82.9 differ by 1.7 points, about 2% of 81.2. Press "Start y-axis at 0" to see both bars.' },
      { id: 'p2-bars', seg: 'fig-bars', ask: 'What do the error bars show?', see: 'The caption does not say. They have the length of the \u00b1 in Table 1, so they are probably one standard deviation. A 95% interval for 3 seeds is 2.48 times longer (t = 4.30 divided by \u221a3).' },
    ],
  },
  {
    id: 3, name: 'Pass 3', time: 'about 4 to 5 hours for beginners, about 1 hour for experienced readers',
    goal: 'Re-create the work in your head or in code, and question every assumption.',
    notes: [
      { id: 'p3-sym', seg: 'eq-lambda', also: ['setup-lambda'], ask: 'What does this symbol mean? Find its definition.', see: 'The paper gives the value of \u03bb only in Section 2 ("We set \u03bb = 2 in all runs.") and never says what \u03bb does or why 2. Keep a list of symbols while reading, and note the ones that are not explained.' },
      { id: 'p3-shape', seg: 'equation', ask: 'Do the shapes fit?', see: 'x and y have d entries. W is d \u00d7 d, so Wx has d entries. The product u\u22a4x is one number, so the gate is one number between 0 and 1 that scales all of Wx. Adding it to x is allowed because both have d entries.' },
      { id: 'p3-num', seg: 'equation', ask: 'Plug in small numbers. What happens?', see: 'The paper gives none, so take d = 2, x = (2, 1), u = (0.5, 0.25), \u03bb = 2 and W with rows (0.5, \u22121) and (1, 0.5). Then u\u22a4x = 1.25, the gate is \u03c3(2.5) = 0.924, Wx = (0, 2.5) and y = (2, 3.31). A gate near 0 gives y = x, a gate near 1 gives x + Wx.' },
      { id: 'p3-repro', seg: 'setup-details', ask: 'Could you re-implement the experiment from this text?', see: 'No. The text gives no epochs, split sizes, augmentation, the six learning rates or the seeds. The third pass is a re-creation, so missing details are a finding.' },
      { id: 'p3-tries', seg: 'setup-tries', ask: 'How many things were tried before this number was chosen?', see: 'Six learning rates for GRS and one for each baseline. Whether other ideas were tried before and dropped is not stated, and neither is the compute.' },
      { id: 'p3-claims', seg: 'abstract', also: ['c4', 'c5'], ask: 'Which abstract claims have no evidence anywhere in the paper?', see: '"Trains twice as fast" has no timing result, and "works across image tasks" rests on one data set. The claim checker below matches each claim to its evidence.' },
    ],
  },
];

// Figure 1: bars with error bars (one standard deviation)
export const FIG = { yMinTruncated: 80, yMaxTruncated: 84, yMinZero: 0, yMaxZero: 100 };

// ---------- claim checker ----------
export type EvidenceId = 'plain' | 'skip' | 'params' | 'fig' | 'none';
export const EVIDENCE: { id: EvidenceId; label: string }[] = [
  { id: 'plain', label: 'Table 1: Plain against GRS' },
  { id: 'skip', label: 'Table 1: Skip against GRS' },
  { id: 'params', label: 'Table 1: the Params column' },
  { id: 'fig', label: 'Figure 1' },
  { id: 'none', label: 'Nothing in the paper' },
];

export type Verdict = 'supported' | 'weak' | 'not-shown' | 'no-evidence';
export const VERDICT_TEXT: Record<Verdict, string> = {
  supported: 'Supported',
  weak: 'Weakly supported',
  'not-shown': 'Not shown',
  'no-evidence': 'No evidence',
};

export const CLAIMS: { id: string; text: string; best: EvidenceId; verdict: Verdict; why: string }[] = [
  { id: 'c1', text: 'GRS raises test accuracy by 1.7 points over a plain network.', best: 'plain', verdict: 'weak', why: 'The means are 82.9 and 81.2, a gap of 1.7. With 3 seeds the rough 95% interval for the gap is 0.1 to 3.3. It only just excludes zero, and it allows neither for choosing the learning rate on the test set (about 0.6 points) nor for testing two gaps. The gain may be small or absent, and its size is very uncertain.' },
  { id: 'c2', text: 'GRS beats a standard skip network.', best: 'skip', verdict: 'not-shown', why: 'The means are 82.9 and 82.0, a gap of 0.9. The rough 95% interval runs from \u22120.8 to 2.6, so three seeds cannot tell GRS from Skip. Bold type does not make the gap clear.' },
  { id: 'c3', text: 'GRS adds only 20,000 parameters.', best: 'params', verdict: 'supported', why: 'The column shows 330 thousand against 310 thousand, a difference of 20 thousand. A count needs no seeds.' },
  { id: 'c4', text: 'GRS trains twice as fast.', best: 'none', verdict: 'no-evidence', why: 'Neither the table nor the figure reports time, and Section 3 says training time "is not reported here". The claim may be true, but this paper does not show it.' },
  { id: 'c5', text: 'GRS works across image tasks.', best: 'none', verdict: 'not-shown', why: 'Every result uses one data set, Pebbles-10, and Section 3 says so. Table 1 is one task, so the claim as worded is not shown.' },
];
