// P7.15: the numbers and cards of the "Everything is tokens" figure. Kept in a plain module so a test can check them.

/** Number of windows of P steps with stride S that fit in L steps (no padding). */
export function windowCount(L: number, P: number, S: number): number {
  return Math.floor((L - P) / S) + 1;
}

/** Output length of a 1-D convolution with filter width k, stride s and padding pad. */
export function convLength(n: number, k: number, s: number, pad: number): number {
  return Math.floor((n + 2 * pad - k) / s) + 1;
}

export const IMAGE_T = windowCount(224, 16, 16) ** 2; // 196
export const VIDEO_T = windowCount(32, 2, 2) * windowCount(224, 16, 16) ** 2; // 16 * 196 = 3136
export const AUDIO_FRAMES = 30 * 100; // 30 s at one frame per 10 ms
export const AUDIO_T = convLength(convLength(AUDIO_FRAMES, 3, 1, 1), 3, 2, 1); // 1500
export const SERIES_T = Math.floor((512 - 16) / 8) + 2; // PatchTST: N = floor((L - P) / S) + 2 = 64
export const PROTEIN_N = 300;

export type DomainId = 'image' | 'video' | 'audio' | 'series' | 'protein';

export interface Domain {
  id: DomainId;
  name: string;
  cut: string; // short description of the cut step (drawn in the figure)
  tText: string; // T as drawn in the figure
  card: { label: string; text: string }[];
}

// Plain text only: the widget does not render KaTeX.
export const DOMAINS: Domain[] = [
  {
    id: 'image',
    name: 'Image',
    cut: '16×16 patches',
    tText: 'T = 196',
    card: [
      { label: 'One token', text: 'one 16×16 patch with 3 colour channels: 768 numbers, mapped by one linear layer.' },
      { label: 'T', text: '196 patches for a 224×224 image, 197 with the class token (ViT-B/16, P5.15).' },
      { label: 'Width', text: 'model width 768 in ViT-B/16.' },
      { label: 'Position', text: 'a learned table with one row per place.' },
      { label: 'Mask', text: 'none: every patch sees every patch.' },
      { label: 'Objective', text: 'predict the class from the class token (ViT paper); self-supervised variants are P5.16.' },
    ],
  },
  {
    id: 'video',
    name: 'Video',
    cut: '2×16×16 tubes',
    tText: 'T = 3,136',
    card: [
      { label: 'One token', text: 'one tubelet, a block of 2 frames of 16×16 pixels: 2·16·16·3 = 1,536 numbers.' },
      { label: 'T', text: '16·14·14 = 3,136 for 32 frames of 224×224 (ViViT-B/16x2), without the optional class token.' },
      { label: 'Width', text: 'model width 768 in ViViT-B.' },
      { label: 'Position', text: 'a learned position embedding added to every token.' },
      { label: 'Mask', text: 'none in the plain model: every tube sees every tube.' },
      { label: 'Objective', text: 'classify the clip, for example the action in it.' },
    ],
  },
  {
    id: 'audio',
    name: 'Audio',
    cut: '25 ms windows',
    tText: 'T = 1,500',
    card: [
      { label: 'One token', text: 'one 20 ms step: the 80-channel log-Mel frames (one per 10 ms) pass two convolutions, the second with stride 2.' },
      { label: 'T', text: '3,000 frames for 30 s, 1,500 positions in the encoder (Whisper).' },
      { label: 'Width', text: 'model width 768 for Whisper Small, 1,280 for Large.' },
      { label: 'Position', text: 'sinusoidal in the encoder, learned in the decoder.' },
      { label: 'Mask', text: 'none in the encoder; causal in the decoder, which also cross-attends to the audio.' },
      { label: 'Objective', text: 'predict the transcript token by token, after special tokens for language and task.' },
    ],
  },
  {
    id: 'series',
    name: 'Series',
    cut: 'windows of 16',
    tText: 'T = 64',
    card: [
      { label: 'One token', text: 'a window of 16 steps of one channel, mapped by one linear layer.' },
      { label: 'T', text: '64 for 512 steps with patch length 16 and stride 8 (PatchTST), per channel.' },
      { label: 'Width', text: 'not given in the paper’s text used here.' },
      { label: 'Position', text: 'a learnable table added to every patch.' },
      { label: 'Mask', text: 'none in the encoder: every window sees every window.' },
      { label: 'Objective', text: 'forecast the next steps with a linear head; a self-supervised variant rebuilds hidden patches.' },
    ],
  },
  {
    id: 'protein',
    name: 'Protein',
    cut: 'one letter each',
    tText: 'T = n',
    card: [
      { label: 'One token', text: 'one amino acid from a 20-letter alphabet, looked up in an embedding table (P4.21).' },
      { label: 'T', text: 'about the length n of the protein, plus a few special tokens such as the mask token: about 300 for a 300-residue protein.' },
      { label: 'Width', text: 'ESM-1b has 33 layers and about 650 million parameters; the width is not given in the paper’s text used here.' },
      { label: 'Position', text: 'not given in the paper’s text used here (the options are in P7.6 and P7.14).' },
      { label: 'Mask', text: 'none: every residue sees every residue, as in BERT (P7.10).' },
      { label: 'Objective', text: 'fill in hidden amino acids (masked language modelling).' },
    ],
  },
];
