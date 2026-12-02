// P5.10 helpers: ResNet-18 block sizes (real numbers, counted with PyTorch 2.9.1 / torchvision 0.24.1), the freeze arithmetic and the
// rule-of-thumb ladder. Parameters include the BatchNorm weights and biases (not the running statistics, which are buffers).
// MACs are multiply-adds of the convolution and linear layers for one 224x224 image.

export type Block = { id: string; name: string; params: number; macs: number };

export const BACKBONE: Block[] = [
  { id: 'stem', name: 'stem (conv1, bn1)', params: 9536, macs: 118013952 },
  { id: 'layer1', name: 'layer1', params: 147968, macs: 462422016 },
  { id: 'layer2', name: 'layer2', params: 525568, macs: 411041792 },
  { id: 'layer3', name: 'layer3', params: 2099712, macs: 411041792 },
  { id: 'layer4', name: 'layer4', params: 8393728, macs: 411041792 },
];

/** The new classification layer: Linear(512, classes). */
export function head(classes: number): Block {
  return { id: 'head', name: `new head (${classes} classes)`, params: 512 * classes + classes, macs: 512 * classes };
}

export function blocks(classes: number): Block[] {
  return [...BACKBONE, head(classes)];
}

export type Freeze = {
  frozen: number; // number of frozen backbone blocks, 0 to 5
  trainable: number;
  total: number;
  forward: number; // multiply-adds of one forward pass (every block always runs)
  backward: number; // rough multiply-adds of the backward pass
  backwardFull: number; // the same when nothing is frozen
  stepShare: number; // (forward + backward) / (forward + backwardFull)
  backwardShare: number; // backward / backwardFull
  firstTrainable: number; // index of the first block that is trained (5 = only the head)
  gradFlows: boolean[]; // per block: does the backward pass pass through it?
};

/**
 * Rough cost model. Every block runs forward. The backward pass starts at the loss and goes back only as far as the first
 * trainable block. A block it passes through costs about twice its forward multiply-adds (one product for the weight gradient and one for
 * the gradient sent further back), except the first trainable block, which does not send a gradient back, so about once its forward cost.
 */
export function freeze(frozen: number, classes: number): Freeze {
  const bl = blocks(classes);
  const f = Math.max(0, Math.min(5, Math.round(frozen)));
  const total = bl.reduce((s, b) => s + b.params, 0);
  const trainable = bl.reduce((s, b, i) => s + (i >= f ? b.params : 0), 0);
  const forward = bl.reduce((s, b) => s + b.macs, 0);
  const back = (t: number) => bl.reduce((s, b, i) => s + (i < t ? 0 : i === t ? b.macs : 2 * b.macs), 0);
  const backward = back(f);
  const backwardFull = back(0);
  return {
    frozen: f,
    trainable,
    total,
    forward,
    backward,
    backwardFull,
    stepShare: (forward + backward) / (forward + backwardFull),
    backwardShare: backward / backwardFull,
    firstTrainable: f,
    gradFlows: bl.map((_, i) => i >= f),
  };
}

export type Size = 'small' | 'medium' | 'large';
export type Similar = 'similar' | 'different';

/** Rule-of-thumb ladder: the more data and the more different the task, the fewer blocks you freeze. A starting point, not a law. */
export const LADDER: Record<Size, Record<Similar, number>> = {
  small: { similar: 5, different: 3 },
  medium: { similar: 4, different: 2 },
  large: { similar: 1, different: 0 },
};

export function recommended(size: Size, sim: Similar): number {
  return LADDER[size][sim];
}

export const SIZE_TEXT: Record<Size, string> = {
  small: 'small (about 100 to 1,000 images)',
  medium: 'medium (about a few thousand)',
  large: 'large (tens of thousands or more)',
};

export function fmtInt(n: number): string {
  return Math.round(n).toLocaleString('en-US');
}

export function fmtMacs(n: number): string {
  return n >= 1e9 ? `${(n / 1e9).toFixed(2)} G` : `${(n / 1e6).toFixed(0)} M`;
}
