// P4.22: what each curve of the loss-curve gallery says. The curves themselves are in lossCurves.json,
// made by tests/data/P4.22-reference.py (the test compares the two).
import data from './lossCurves.json';

export type CurveKey = 'healthy' | 'low_lr' | 'high_lr' | 'overfit' | 'underfit' | 'dropout' | 'plateau' | 'noisy';
export type Info = {
  key: CurveKey;
  title: string;
  says: string;
  fix: string;
  lessons: { id: string; name: string; href: string }[];
};

export const EVERY: number = data.every;
export const STEPS: number = data.steps;
export const CURVES = data.curves as Record<CurveKey, { train: number[]; val: number[] }>;
export const CHANCE = Math.LN2;
export const YMAX = 1.5;

export const INFO: Info[] = [
  {
    key: 'healthy',
    title: 'Healthy training',
    says: 'Both losses start near 0.69, the value of a model that says 50/50 (ln 2), and fall together. The validation loss stays a little above the training loss. That small gap is normal.',
    fix: 'Nothing to fix. Keep training until the validation loss stops improving.',
    lessons: [
      { id: 'P4.14', name: 'Learning-rate schedules', href: '/neural-networks/learning-rate-schedules/' },
      { id: 'P4.17', name: 'Regularization for neural nets', href: '/neural-networks/regularization-for-neural-nets/' },
    ],
  },
  {
    key: 'low_lr',
    title: 'Learning rate too low',
    says: 'The loss falls in a nearly straight, very shallow line and has hardly moved after 400 steps. Nothing is wrong with the code, the steps are just tiny.',
    fix: 'Raise the learning rate by a factor of 3 to 10 and run a short test. A range test (P4.14) finds a good value quickly.',
    lessons: [{ id: 'P4.14', name: 'Learning-rate schedules', href: '/neural-networks/learning-rate-schedules/' }],
  },
  {
    key: 'high_lr',
    title: 'Learning rate too high',
    says: 'The losses spike far above the starting value, recover, and spike again, and the validation loss ends well above its best. The steps overshoot the valley floor. Training and validation spike together.',
    fix: 'Lower the learning rate (try a third or a tenth), add warmup, and log the gradient norm. Clipping the gradient norm softens the spikes but does not cure a rate that is too large.',
    lessons: [
      { id: 'P4.14', name: 'Learning-rate schedules', href: '/neural-networks/learning-rate-schedules/' },
      { id: 'P4.16', name: 'Vanishing and exploding gradients', href: '/neural-networks/vanishing-and-exploding-gradients/' },
    ],
  },
  {
    key: 'overfit',
    title: 'Overfitting',
    says: 'The training loss keeps falling, but the validation loss reaches its lowest value early (here at step 35) and then climbs. The gap between the two lines widens: the network is memorizing noise.',
    fix: 'More data, augmentation, weight decay, dropout, a smaller model, or early stopping at the lowest validation loss.',
    lessons: [
      { id: 'P4.17', name: 'Regularization for neural nets', href: '/neural-networks/regularization-for-neural-nets/' },
      { id: 'P4.18', name: 'Data augmentation', href: '/neural-networks/data-augmentation/' },
    ],
  },
  {
    key: 'underfit',
    title: 'Underfitting',
    says: 'Both losses stay high and close together, here at about 0.69, the chance level. The model is too simple for this task (a straight-line boundary cannot separate it) and training longer will not help.',
    fix: 'Give the model more capacity: hidden layers, more units, better features. Check the learning rate and the data too, but if both lines are flat together, a bigger model is the first thing to try.',
    lessons: [
      { id: 'P3.A3', name: 'Underfitting and overfitting', href: '/ml/core-concepts/polynomial-regression-underfitting-and-overfitting/' },
      { id: 'P4.3', name: 'Multi-layer perceptrons', href: '/neural-networks/multi-layer-perceptrons/' },
    ],
  },
  {
    key: 'dropout',
    title: 'Validation below training',
    says: 'The validation loss is lower than the training loss. Here the cause is dropout: the training loss is measured with half the units switched off, and the validation loss with the full network. It is not a sign of a bug on its own.',
    fix: 'Compare like with like: measure the training loss in evaluation mode too. If there is no dropout or augmentation and validation is still better, suspect a leak or an easier validation set.',
    lessons: [
      { id: 'P4.17', name: 'Regularization for neural nets', href: '/neural-networks/regularization-for-neural-nets/' },
      { id: 'P3.A11', name: 'Features, scaling and data leakage', href: '/ml/core-concepts/features-scaling-and-data-leakage/' },
    ],
  },
  {
    key: 'plateau',
    title: 'Plateau, then a drop',
    says: 'The loss sits at the chance level for about 75 steps and then falls fast. With very small starting weights the early gradients are tiny, so the network first has to grow its signal.',
    fix: 'Wait before judging a run, and use a proper initialization (He or Xavier) so the plateau is short. A plateau that never ends is a different problem: check the learning rate and for dead units.',
    lessons: [
      { id: 'P4.12', name: 'Weight initialization', href: '/neural-networks/weight-initialization/' },
      { id: 'P4.16', name: 'Vanishing and exploding gradients', href: '/neural-networks/vanishing-and-exploding-gradients/' },
    ],
  },
  {
    key: 'noisy',
    title: 'Noisy batch loss',
    says: 'The training line is the loss of each batch of only 8 examples, so it jumps around even though training works. The validation loss, measured on one fixed set, falls much more smoothly. Judge the trend, not single points.',
    fix: 'Nothing is broken. Smooth the training curve with a moving average, or log the loss on a fixed set. A larger batch makes the line smoother.',
    lessons: [{ id: 'P4.15', name: 'Batch size and training dynamics', href: '/neural-networks/batch-size-and-training-dynamics/' }],
  },
];

export const BY_KEY = Object.fromEntries(INFO.map((i) => [i.key, i])) as Record<CurveKey, Info>;
