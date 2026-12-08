// P10.B2: the seven notes of the loss-curve widget. Every number in a note is computed from lossCurves.json, so the text
// cannot disagree with the curves.
import { fmt } from '../kit/math';
import { D, noiseSd, trailingMean, bestVal, evalAt, nearestEval, lrAt, type RunKey } from './lossCurveFns';

export const BATCH_SIZES = [4, 16, 64, 256];
export const SPIKE_KEYS = ['bad600_3', 'bad600_10'];
export const SPIKE_LABEL: Record<string, string> = { bad600_3: '3 bad batches', bad600_10: '10 bad batches' };

export type Note = {
  run: RunKey;
  title: string;
  band?: [number, number];
  cursor: number;
  set?: { spike?: string; zoom?: boolean };
  text: () => string;
};

const run = (k: string) => D.runs[k];
const f3 = (v: number) => fmt(v, 3);
const f2 = (v: number) => fmt(v, 2);
const valAt = (k: string, s: number) => evalAt(run(k), s)![2];
const firstBelow = (k: string, level: number) => run(k).eval.find((e) => e[2] < level)![0];
const thousands = (n: number) => n.toLocaleString('en-US');

export const NOTES: Note[] = [
  {
    run: 'main',
    title: 'The start: about ln V',
    band: [0, 30],
    cursor: 0,
    text: () => {
      const e = run('main').eval[0];
      return `Before training the weights are small random numbers, so the model gives all ${D.meta.V} characters almost the same probability. The loss is then about ln ${D.meta.V} = ${f3(D.meta.lnV)}. The first logged values are ${f3(e[1])} (training) and ${f3(e[2])} (validation). A model with 50,257 tokens would start near ln 50,257 = 10.82.`;
    },
  },
  {
    run: 'main',
    title: 'A fast early drop',
    band: [0, 500],
    cursor: 500,
    text: () => {
      const r = run('main');
      const v0 = r.eval[0][2], v500 = valAt('main', 500), vEnd = r.eval[r.eval.length - 1][2];
      const share = Math.round((100 * (v0 - v500)) / (v0 - vEnd));
      return `In 500 of the 6,000 steps the validation loss falls from ${f2(v0)} to ${f2(v500)}: ${share} % of the whole fall of the run (to ${f2(vEnd)}). The dotted lines are what simple counting models reach on this validation text. The network passes letter frequencies (${f2(D.meta.baselines.unigram)}) by step ${firstBelow('main', D.meta.baselines.unigram)}, one letter of context (${f2(D.meta.baselines.bigram)}) by step ${firstBelow('main', D.meta.baselines.bigram)} and two letters (${f2(D.meta.baselines.trigram)}) by step ${thousands(firstBelow('main', D.meta.baselines.trigram))}.`;
    },
  },
  {
    run: 'main',
    title: 'A slow tail',
    band: [2000, 6000],
    cursor: 6000,
    text: () => {
      const a = valAt('main', 2000), b = valAt('main', 6000);
      return `From step 2,000 to step 6,000 (8 times as many steps as the fast drop) the validation loss falls only from ${f3(a)} to ${f3(b)}. Each further 0.01 costs more steps than the one before. Part of this is the learning rate, which shrinks all the way (strip below the chart). Try the log axis: it spreads the early steps out and squeezes the tail.`;
    },
  },
  {
    run: 'lr',
    title: 'The learning-rate schedule matters',
    band: [4000, 6000],
    cursor: 6000,
    text: () => {
      const c = (s: number) => valAt('const', s) - valAt('main', s);
      return `Same model, same data, same seed, same 6,000 steps; only the learning rate differs: a constant 3×10⁻³ (same 100-step warm-up, no decay) against the cosine decay of the main run. The gap in validation loss is ${f3(c(2000))} at step 2,000, ${f3(c(4000))} at step 4,000 and ${f3(c(6000))} at step 6,000: the decay pays off late, probably because the steps are then small enough to settle. One run per setting, so this shows what happened here, not how large the gap is in general.`;
    },
  },
  {
    run: 'batch',
    title: 'Noise falls with batch size',
    cursor: 1000,
    text: () => {
      const sd = (B: number) => noiseSd(run(`B${B}`).raw!, 1000, 1500);
      return `Four runs differ only in the batch (4, 16, 64 or 256 windows of 64 characters), at the same learning rate. The jitter of the loss around its 50-step average (steps 1,000 to 1,500) is ${f3(sd(4))}, ${f3(sd(16))}, ${f3(sd(64))} and ${f3(sd(256))} nats: about halved for each fourfold batch, the 1/√B rule. Turn on “Average of 50 steps” to see the trend under the noise. The larger batches also read more text in 1,500 steps and end lower.`;
    },
  },
  {
    run: 'repeat',
    title: 'Train and validation part when text repeats',
    band: [1150, 3000],
    cursor: 3000,
    text: () => {
      const r = run('repeat0');
      const b = bestVal(r);
      const last = r.eval[r.eval.length - 1];
      const epochs = (s: number) => (s * D.meta.repeat.positionsPerStep) / D.meta.repeat.ntrain;
      const r2 = run('repeat2');
      const l2 = r2.eval[r2.eval.length - 1];
      return `A bigger model (${thousands(r.params)} numbers) reads a text of only ${thousands(D.meta.repeat.ntrain)} characters over and over: ${fmt(epochs(3000), 0)} passes in 3,000 steps. The validation loss is lowest, ${f3(b.loss)}, at step ${thousands(b.step)} (about ${fmt(epochs(b.step), 0)} passes) and then rises to ${f3(last[2])}, while the training loss keeps falling to ${f3(last[1])}: the model is memorizing. With dropout 0.2 (use the buttons) the validation loss was still falling at the end (${f3(l2[2])}).`;
    },
  },
  {
    run: 'spike',
    title: 'A spike (caused on purpose)',
    band: [600, 650],
    cursor: 600,
    set: { spike: 'bad600_10', zoom: false },
    text: () => {
      const r3 = run('bad600_3'), r10 = run('bad600_10');
      const mx = (r: typeof r3) => Math.max(...r.raw!.slice(595, 640));
      const ctl = (s: number) => valAt('B64', s);
      return `These runs repeat the 1,500-step recipe (same seed) but at steps 600 to 602 (or 600 to 609) every target is replaced by a random character. The loss of a bad batch is up to ${fmt(mx(r10), 1)}, far above ln ${D.meta.V}, because the model is confidently wrong. With 10 bad batches the validation loss is ${f3(valAt('bad600_10', 650))} at step 650 (it was ${f3(valAt('bad600_10', 600))} at step 600; it is logged every 50 steps) and is back at ${f3(valAt('bad600_10', 700))} by step 700, when the run without bad batches has moved on to ${f3(ctl(700))}. Switch on the zoom to see the validation bump. Real spikes have many causes (P10.B7); here the cause is known because it was put there.`;
    },
  },
];

export const firstNoteOf = (r: RunKey) => NOTES.findIndex((n) => n.run === r);
export const VIEW: Record<RunKey, { x: [number, number]; y: [number, number] }> = {
  main: { x: [0, 6000], y: [1.5, 4.6] },
  lr: { x: [1000, 6000], y: [1.75, 2.1] },
  batch: { x: [0, 1500], y: [1.6, 4.6] },
  repeat: { x: [0, 3000], y: [0.4, 4.6] },
  spike: { x: [0, 1500], y: [1.5, 10] },
};
// keep imports used by tooling
void trailingMean;
void nearestEval;
void lrAt;
