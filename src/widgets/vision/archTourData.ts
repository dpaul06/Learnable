// Data and layout for the P5.9 widget "The CNN architecture tour". Parameter counts were computed with PyTorch 2.9.1 and
// torchvision 0.24.1 (weights=None, sum of p.numel() over model.parameters()); LeNet-5 and MobileNet (v1) are not in
// torchvision and were built by hand (see lesson-plans/P5.9.md). Shapes in the diagrams are (C, H, W) for one image.

export type Tone = 'in' | 'conv' | 'pool' | 'norm' | 'dense' | 'op';
export interface Cell { label: string; shape?: string; tone: Tone }
export type Seg = { kind: 'row'; cell: Cell } | { kind: 'par'; cols: Cell[][] };
export interface Arch {
  id: string;
  name: string;
  short: string;
  year: number;
  authors: string;
  title: string;
  venue: string;
  idea: string;
  params: number;
  paramsSource: string;
  blockTitle: string;
  blockNote: string;
  segs: Seg[];
  skip?: { from: number; to: number; label: string };
}

const r = (label: string, tone: Tone, shape?: string): Seg => ({ kind: 'row', cell: { label, tone, shape } });
const c = (label: string, tone: Tone): Cell => ({ label, tone });

export const ARCHS: Arch[] = [
  {
    id: 'lenet', name: 'LeNet-5', short: 'LeNet-5', year: 1998,
    authors: 'LeCun, Bottou, Bengio, Haffner', title: 'Gradient-Based Learning Applied to Document Recognition', venue: 'Proceedings of the IEEE, November 1998',
    idea: 'Convolution and subsampling layers alternate, then dense layers classify: weight sharing makes a network for 32×32 digit images small enough to train.',
    params: 61706, paramsSource: 'a modern variant built for this lesson (the paper counts 60,000 trainable parameters)',
    blockTitle: 'The whole network', blockNote: 'A modern variant: tanh, average pooling, and a dense output layer. The paper uses a sparse connection table in the third convolution and a different output layer.',
    segs: [r('input image', 'in', '1×32×32'), r('conv 5×5, 6', 'conv', '6×28×28'), r('average pool 2×2', 'pool', '6×14×14'), r('conv 5×5, 16', 'conv', '16×10×10'), r('average pool 2×2', 'pool', '16×5×5'), r('conv 5×5, 120', 'conv', '120×1×1'), r('dense 84', 'dense', '84'), r('dense 10', 'dense', '10 digit scores')],
  },
  {
    id: 'alexnet', name: 'AlexNet', short: 'AlexNet', year: 2012,
    authors: 'Krizhevsky, Sutskever, Hinton', title: 'ImageNet Classification with Deep Convolutional Neural Networks', venue: 'NIPS 2012 (now NeurIPS)',
    idea: 'A deeper CNN trained on two GPUs, with ReLU units, dropout in the dense layers and heavy data augmentation, won ImageNet 2012 by a large margin.',
    params: 61100840, paramsSource: 'the torchvision version (the paper reports 60 million)',
    blockTitle: 'The whole network (torchvision version)', blockNote: 'Five convolutions and three dense layers. Each convolution is followed by ReLU. The torchvision channel counts (64, 192, 384, 256, 256) differ from the paper’s two-GPU network.',
    segs: [r('input image', 'in', '3×224×224'), r('conv 11×11/4, 64 + pool', 'conv', '64×27×27'), r('conv 5×5, 192 + pool', 'conv', '192×13×13'), r('conv 3×3, 384', 'conv', '384×13×13'), r('conv 3×3, 256', 'conv', '256×13×13'), r('conv 3×3, 256 + pool', 'conv', '256×6×6'), r('dropout, dense 4096', 'dense', '9216 → 4096'), r('dropout, dense 4096', 'dense', '4096'), r('dense 1000', 'dense', '1000 class scores')],
  },
  {
    id: 'vgg', name: 'VGG-16', short: 'VGG', year: 2014,
    authors: 'Simonyan, Zisserman', title: 'Very Deep Convolutional Networks for Large-Scale Image Recognition', venue: 'arXiv 2014, ICLR 2015',
    idea: 'Only 3×3 convolutions, stacked in stages: two or three 3×3 layers see as much as one large kernel, with fewer parameters and more nonlinearities.',
    params: 138357544, paramsSource: 'the torchvision version (the paper reports 138 million)',
    blockTitle: 'One stage, repeated five times', blockNote: 'Channels C are 64, 128, 256, 512, 512 with 2, 2, 3, 3, 3 convolutions. Thirteen convolutions plus three dense layers make 16 weight layers.',
    segs: [r('input maps', 'in', 'C_in×H×W'), r('conv 3×3, C', 'conv', 'C×H×W'), r('conv 3×3, C', 'conv', 'C×H×W'), r('conv 3×3, C (stages 3 to 5)', 'conv', 'C×H×W'), r('max pool 2×2', 'pool', 'C×H/2×W/2')],
  },
  {
    id: 'googlenet', name: 'GoogLeNet', short: 'GoogLeNet', year: 2014,
    authors: 'Szegedy, Liu, Jia, Sermanet, Reed, Anguelov, Erhan, Vanhoucke, Rabinovich', title: 'Going Deeper with Convolutions', venue: 'arXiv 2014, CVPR 2015',
    idea: 'The Inception module runs 1×1, 3×3, 5×5 and pooling branches side by side and joins them; 1×1 convolutions first shrink the channels to keep the cost low.',
    params: 6624904, paramsSource: 'the torchvision version without the auxiliary classifiers',
    blockTitle: 'One Inception module (paper’s module 3a)', blockNote: 'Branch widths 64, 96→128, 16→32, 32. The four outputs are concatenated along the channels: 64 + 128 + 32 + 32 = 256.',
    segs: [r('previous layer', 'in', '192×28×28'), { kind: 'par', cols: [[c('1×1, 64', 'conv')], [c('1×1, 96', 'conv'), c('3×3, 128', 'conv')], [c('1×1, 16', 'conv'), c('5×5, 32', 'conv')], [c('pool 3×3', 'pool'), c('1×1, 32', 'conv')]] }, r('concatenate', 'op', '256×28×28')],
  },
  {
    id: 'resnet', name: 'ResNet-50', short: 'ResNet', year: 2015,
    authors: 'He, Zhang, Ren, Sun', title: 'Deep Residual Learning for Image Recognition', venue: 'arXiv 2015, CVPR 2016',
    idea: 'Each block adds its input to its output, y = x + F(x), so very deep networks train without the training error getting worse. Deeper versions use 1×1, 3×3, 1×1 bottleneck blocks.',
    params: 25557032, paramsSource: 'the torchvision version',
    blockTitle: 'One bottleneck block (first stage)', blockNote: 'Each convolution is followed by batch normalization. ResNet-50 has 3, 4, 6, 3 such blocks in its four stages.',
    segs: [r('input x', 'in', '256×56×56'), r('conv 1×1, 64', 'conv', '64×56×56'), r('conv 3×3, 64', 'conv', '64×56×56'), r('conv 1×1, 256', 'conv', '256×56×56'), r('add, then ReLU', 'op', '256×56×56')],
    skip: { from: 0, to: 4, label: 'identity' },
  },
  {
    id: 'densenet', name: 'DenseNet-121', short: 'DenseNet', year: 2016,
    authors: 'Huang, Liu, van der Maaten, Weinberger', title: 'Densely Connected Convolutional Networks', venue: 'arXiv 2016, CVPR 2017',
    idea: 'Every layer receives the feature maps of all earlier layers in its block, joined by concatenation, and adds only a few new maps of its own.',
    params: 7978856, paramsSource: 'the torchvision version',
    blockTitle: 'One layer of a dense block (growth rate 32)', blockNote: 'The layer’s 32 new maps are appended to everything before them, so the channel count grows by 32 per layer: 64, 96, 128, and so on.',
    segs: [r('all earlier maps', 'in', 'c×H×W'), r('BN, ReLU, conv 1×1, 128', 'conv', '128×H×W'), r('BN, ReLU, conv 3×3, 32', 'conv', '32×H×W'), r('concatenate', 'op', '(c+32)×H×W')],
    skip: { from: 0, to: 3, label: 'copy' },
  },
  {
    id: 'mobilenet', name: 'MobileNet', short: 'MobileNet', year: 2017,
    authors: 'Howard, Zhu, Chen, Kalenichenko, Wang, Weyand, Andreetto, Adam', title: 'MobileNets: Efficient Convolutional Neural Networks for Mobile Vision Applications', venue: 'arXiv 2017',
    idea: 'Replace each ordinary convolution by a depthwise 3×3 convolution followed by a 1×1 convolution, which costs about 8 to 9 times less.',
    params: 4231976, paramsSource: 'version 1, built from Table 1 of the paper (the paper reports 4.2 million); it is not in torchvision',
    blockTitle: 'One depthwise-separable block', blockNote: 'Each convolution is followed by batch normalization and ReLU. MobileNet has 13 such blocks after its first full convolution.',
    segs: [r('input maps', 'in', '256×28×28'), r('depthwise conv 3×3', 'conv', '256×28×28'), r('pointwise conv 1×1, 256', 'conv', '256×28×28')],
  },
  {
    id: 'efficientnet', name: 'EfficientNet-B0', short: 'EfficientNet', year: 2019,
    authors: 'Tan, Le', title: 'EfficientNet: Rethinking Model Scaling for Convolutional Neural Networks', venue: 'ICML 2019',
    idea: 'Compound scaling grows depth, width and image resolution together with one coefficient, starting from a small base network found by architecture search.',
    params: 5288548, paramsSource: 'the torchvision version',
    blockTitle: 'One MBConv block (B0, stage 2)', blockNote: 'An inverted bottleneck: expand by 6, filter with a depthwise convolution, rescale channels with squeeze-and-excitation, project back down with no activation.',
    segs: [r('input x', 'in', '24×56×56'), r('conv 1×1, 144, SiLU', 'conv', '144×56×56'), r('depthwise 3×3, SiLU', 'conv', '144×56×56'), r('squeeze-and-excitation', 'norm', '144×56×56'), r('conv 1×1, 24 (linear)', 'conv', '24×56×56'), r('add', 'op', '24×56×56')],
    skip: { from: 0, to: 5, label: 'identity' },
  },
  {
    id: 'convnext', name: 'ConvNeXt-T', short: 'ConvNeXt', year: 2022,
    authors: 'Liu, Mao, Wu, Feichtenhofer, Darrell, Xie', title: 'A ConvNet for the 2020s', venue: 'CVPR 2022',
    idea: 'A ResNet modernized step by step with Transformer-style choices (7×7 depthwise kernels, an inverted bottleneck, GELU, LayerNorm) to match Vision Transformers.',
    params: 28589128, paramsSource: 'the torchvision version (ConvNeXt-Tiny)',
    blockTitle: 'One ConvNeXt block (first stage)', blockNote: 'ConvNeXt-Tiny has 3, 3, 9, 3 such blocks with 96, 192, 384, 768 channels. The two 1×1 layers are written as linear layers in the code.',
    segs: [r('input x', 'in', '96×56×56'), r('depthwise conv 7×7', 'conv', '96×56×56'), r('LayerNorm', 'norm', '96×56×56'), r('conv 1×1, 384', 'conv', '384×56×56'), r('GELU', 'norm', '384×56×56'), r('conv 1×1, 96', 'conv', '96×56×56'), r('add', 'op', '96×56×56')],
    skip: { from: 0, to: 6, label: 'identity' },
  },
];

export const fmtCount = (n: number): string => (n < 1e6 ? `${(n / 1e3).toFixed(1)}K` : `${(n / 1e6).toFixed(1)}M`);
export const fmtInt = (n: number): string => n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');

// Log scale for the compare view: 10^4 .. 3*10^8 mapped to 0..1
export const LOG_MIN = 4;
export const LOG_MAX = Math.log10(3e8);
export const logFrac = (n: number): number => Math.min(1, Math.max(0, (Math.log10(n) - LOG_MIN) / (LOG_MAX - LOG_MIN)));
export const LOG_TICKS = [1e4, 1e5, 1e6, 1e7, 1e8].map((v) => ({ v, label: v === 1e4 ? '10K' : v === 1e5 ? '100K' : v === 1e6 ? '1M' : v === 1e7 ? '10M' : '100M' }));

// ---- block diagram layout (pure, unit-tested) -------------------------------------------------------------------------
export interface Box { x: number; y: number; w: number; h: number; label: string; shape?: string; tone: Tone }
export interface Line { x1: number; y1: number; x2: number; y2: number }
export interface Layout { width: number; height: number; boxes: Box[]; lines: Line[]; skipPath?: string; skipLabel?: { x: number; y: number; text: string } }

export const CELL_H = 38;
const GAP = 18;
const INNER_GAP = 14;
const W = 320;
const X0 = 6;

export function layoutBlock(segs: Seg[], skip?: Arch['skip']): Layout {
  const xr = skip ? 278 : W - 6;
  const avail = xr - X0;
  const boxes: Box[] = [];
  const lines: Line[] = [];
  // per segment: top y, bottom y, attach points (x list at top and at bottom)
  const info: { top: number; bottom: number; tops: number[]; bottoms: number[]; mid: number; rightX: number }[] = [];
  let y = 4;
  segs.forEach((s, i) => {
    if (s.kind === 'row') {
      const w = avail;
      boxes.push({ x: X0, y, w, h: CELL_H, label: s.cell.label, shape: s.cell.shape, tone: s.cell.tone });
      info.push({ top: y, bottom: y + CELL_H, tops: [X0 + w / 2], bottoms: [X0 + w / 2], mid: y + CELL_H / 2, rightX: X0 + w });
      y += CELL_H;
    } else {
      const n = s.cols.length;
      const sp = 8;
      const cw = (avail - (n - 1) * sp) / n;
      const maxLen = Math.max(...s.cols.map((col) => col.length));
      const tops: number[] = [], bottoms: number[] = [];
      s.cols.forEach((col, k) => {
        const x = X0 + k * (cw + sp);
        col.forEach((cell, m) => {
          const cy = y + m * (CELL_H + INNER_GAP);
          boxes.push({ x, y: cy, w: cw, h: CELL_H, label: cell.label, shape: cell.shape, tone: cell.tone });
          if (m > 0) lines.push({ x1: x + cw / 2, y1: cy - INNER_GAP, x2: x + cw / 2, y2: cy });
        });
        tops.push(x + cw / 2);
        bottoms.push(x + cw / 2);
      });
      const h = maxLen * CELL_H + (maxLen - 1) * INNER_GAP;
      info.push({ top: y, bottom: y + h, tops, bottoms, mid: y + h / 2, rightX: xr });
      y += h;
    }
    if (i < segs.length - 1) y += GAP;
  });
  // connectors between consecutive segments
  for (let i = 0; i < segs.length - 1; i++) {
    const a = segs[i], b = segs[i + 1];
    const ia = info[i], ib = info[i + 1];
    if (a.kind === 'row' && b.kind === 'row') lines.push({ x1: ia.tops[0], y1: ia.bottom, x2: ib.tops[0], y2: ib.top });
    else if (a.kind === 'row' && b.kind === 'par') ib.tops.forEach((x) => lines.push({ x1: ia.tops[0], y1: ia.bottom, x2: x, y2: ib.top }));
    else if (a.kind === 'par' && b.kind === 'row') {
      a.cols.forEach((col, k) => {
        const colBottom = ia.top + col.length * CELL_H + (col.length - 1) * INNER_GAP;
        lines.push({ x1: ia.bottoms[k], y1: colBottom, x2: ib.tops[0], y2: ib.top });
      });
    }
  }
  const out: Layout = { width: W, height: y + 6, boxes, lines };
  if (skip) {
    const a = info[skip.from], b = info[skip.to];
    const xs = 300;
    out.skipPath = `M ${a.rightX} ${a.mid} H ${xs} V ${b.mid} H ${b.rightX + 1}`;
    out.skipLabel = { x: xs - 8, y: (a.mid + b.mid) / 2, text: skip.label };
  }
  return out;
}
