// P11.5 signature diagram: the data behind the five families. Boxes are drawn in the component; this file holds what each family puts
// in the boxes and what the text under the diagram says.
export type FamilyId = 'contrastive' | 'redundancy' | 'asymmetric' | 'jepa' | 'mae';
export type Link = 'shared' | 'stopgrad' | 'ema' | 'none';

export type Family = {
  id: FamilyId;
  name: string;
  short: string;
  inL: string;
  inR: string;
  encL: string;
  encR: string;
  link: Link;
  linkLabel?: string; // text on the tie between the branches
  predL: string | null; // an extra box on the left branch (predictor or decoder)
  outL: string;
  outR: string;
  loss: string[]; // the text inside the loss box (two short lines)
  lossText: string;
  stops: string;
  examples: string;
};

export const FAMILIES: Family[] = [
  {
    id: 'contrastive', name: 'Contrastive', short: 'Contrastive',
    inL: 'view 1', inR: 'view 2', encL: 'encoder f', encR: 'encoder f', link: 'shared', predL: null, outL: 'embedding z', outR: 'embedding z\u2032',
    loss: ['InfoNCE', 'pull z, z\u2032 together; push other items away'],
    lossText: 'Pull the two views of one item together and push the embeddings of the other items in the batch away (the InfoNCE loss).',
    stops: 'Negatives. If every embedding sat at one point, the partner would be no closer than any other item, and the loss would stay at its highest value, the logarithm of the number of candidates.',
    examples: 'CPC, SimCLR, MoCo; CLIP uses the same loss between images and captions (P8.13).',
  },
  {
    id: 'redundancy', name: 'Redundancy reduction', short: 'Batch statistics',
    inL: 'view 1', inR: 'view 2', encL: 'encoder f', encR: 'encoder f', link: 'shared', predL: null, outL: 'embedding z', outR: 'embedding z\u2032',
    loss: ['invariance + batch statistics', 'variance, covariance (VICReg)'],
    lossText: 'Pull the two views together, and add terms on the whole batch: keep the spread of every dimension up (variance) and make different dimensions uncorrelated (covariance in VICReg, cross-correlation equal to the identity in Barlow Twins).',
    stops: 'Explicit terms on the batch statistics: a single point breaks the variance term, and a line breaks the covariance term.',
    examples: 'Barlow Twins, VICReg.',
  },
  {
    id: 'asymmetric', name: 'Asymmetric and distillation', short: 'Asymmetric',
    inL: 'view 1', inR: 'view 2', encL: 'online encoder', encR: 'target encoder', link: 'ema', linkLabel: 'EMA or stop-gradient copy', predL: 'predictor (not DINO)', outL: 'prediction', outR: 'target',
    loss: ['match prediction to target', 'no gradient into the target'],
    lossText: 'One branch (online) predicts the embedding made by the other (target). The target gets no gradient: it is a stop-gradient copy in SimSiam and a slowly moving average (EMA) of the online encoder in BYOL and DINO.',
    stops: 'No single proven mechanism. Ablations show that the predictor, the stop-gradient and the moving average each matter; theory so far covers simplified, mostly linear, models. DINO has no predictor and adds centring and sharpening of the teacher output.',
    examples: 'BYOL, SimSiam, DINO (P5.16).',
  },
  {
    id: 'jepa', name: 'Predictive (JEPA)', short: 'JEPA',
    inL: 'context block', inR: 'whole image', encL: 'context encoder', encR: 'target encoder', link: 'ema', linkLabel: 'EMA copy', predL: 'predictor', outL: 'predicted z', outR: 'target z',
    loss: ['L2 distance in embedding space', 'for the hidden blocks only'],
    lossText: 'From one visible block of an image, a predictor (told where the hidden blocks are) predicts the embeddings of those blocks, cut from the output of a target encoder that sees the whole image, and the loss is the L2 distance between predicted and actual embeddings.',
    stops: 'A hybrid: it predicts in embedding space, and collapse is avoided by the EMA asymmetry that BYOL uses plus design choices that the I-JEPA paper tests: an EMA target encoder (called essential), large target blocks, an informative context block, and a target in embedding space instead of pixels. The paper gives no proof.',
    examples: 'I-JEPA (images).',
  },
  {
    id: 'mae', name: 'Reconstructive (for contrast)', short: 'Reconstruct',
    inL: 'visible patches', inR: 'hidden patches', encL: 'encoder', encR: 'no encoder', link: 'none', predL: 'decoder', outL: 'predicted pixels', outR: 'true pixels',
    loss: ['squared error in pixel space', 'on the hidden patches only'],
    lossText: 'Predict the pixels of the hidden patches from the visible ones, and measure the error in input space (mean squared error on the hidden patches).',
    stops: 'Nothing has to be prevented: the target is the input itself, so the embedding cannot collapse to a constant and still predict it.',
    examples: 'MAE (P5.16); BERT-style masked language models (P7.10) are the same idea with tokens as targets.',
  },
];

export const byId = (id: FamilyId): Family => FAMILIES.find((f) => f.id === id)!;
