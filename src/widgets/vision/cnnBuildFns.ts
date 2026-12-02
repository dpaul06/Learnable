// P5.7: shapes and parameter counts of a small CNN for 3 x 32 x 32 inputs (PyTorch order (C, H, W), one image).
// Convolution size uses the P5.4 formula (stride 1, dilation 1); a 2 x 2 max pool with stride 2 halves H and W and rounds down.

import { outSize } from './paddingStrideFns';

export const WIDTHS = [8, 16, 32, 64, 128, 256];

export type NetCfg = {
  widths: number[]; // channels of each block (one entry per block, 1 to 4)
  convs: number; // convolution layers per block (1 to 3)
  k: number; // kernel size (3 or 5)
  pad: 'same' | 'valid';
  bn: boolean; // BatchNorm after every convolution (then the convolution has no bias)
  head: 'gap' | 'flatten';
};

export type Row = {
  name: string;
  detail: string;
  shape: number[]; // [C, H, W] or [N]
  params: number;
  macs: number; // multiply-adds for one image
};

export type NetSummary = {
  rows: Row[];
  total: number;
  macs: number;
  error: string; // empty when the network is valid
  mlp: number;
  final: number[]; // shape before the head
};

export const CLASSES = 10;
export const INPUT = [3, 32, 32];

/** Parameters of the MLP of the lesson: 3072 -> 512 -> 256 -> 10 on the flattened image. */
export const mlpParams = (): number => 3072 * 512 + 512 + 512 * 256 + 256 + 256 * 10 + 10;

export const shapeText = (s: number[]): string => '(' + s.join(',') + ')';

export function summarize(c: NetCfg): NetSummary {
  const rows: Row[] = [{ name: 'Input', detail: 'one image', shape: [...INPUT], params: 0, macs: 0 }];
  let [ch, h, w] = INPUT;
  let total = 0;
  let macs = 0;
  let error = '';
  const p = c.pad === 'same' ? (c.k - 1) / 2 : 0;
  outer: for (let b = 0; b < c.widths.length; b++) {
    for (let j = 0; j < c.convs; j++) {
      const co = c.widths[b];
      const oh = outSize({ H: h, k: c.k, p, s: 1, d: 1 });
      const ow = outSize({ H: w, k: c.k, p, s: 1, d: 1 });
      if (oh < 1 || ow < 1) {
        error = `Block ${b + 1}, convolution ${j + 1}: the ${c.k}×${c.k} kernel does not fit in the ${h}×${w} map, so PyTorch raises an error.`;
        break outer;
      }
      const convParams = c.k * c.k * ch * co + (c.bn ? 0 : co);
      const bnParams = c.bn ? 2 * co : 0;
      const m = oh * ow * c.k * c.k * ch * co;
      rows.push({
        name: `Conv ${ch}→${co}`,
        detail: c.bn ? `${c.k}×${c.k}, BN, ReLU` : `${c.k}×${c.k}, ReLU`,
        shape: [co, oh, ow],
        params: convParams + bnParams,
        macs: m,
      });
      total += convParams + bnParams;
      macs += m;
      ch = co;
      h = oh;
      w = ow;
    }
    if (h < 2 || w < 2) {
      error = `Block ${b + 1}: the map is ${h}×${w}, too small for a 2×2 max pool, so PyTorch raises an error.`;
      break;
    }
    h = Math.floor(h / 2);
    w = Math.floor(w / 2);
    rows.push({ name: 'MaxPool 2×2', detail: 'stride 2', shape: [ch, h, w], params: 0, macs: 0 });
  }
  const final = [ch, h, w];
  if (!error) {
    if (c.head === 'gap') {
      rows.push({ name: 'Global avg pool', detail: 'mean of each map', shape: [ch, 1, 1], params: 0, macs: 0 });
      const lp = ch * CLASSES + CLASSES;
      rows.push({ name: `Linear ${ch}→${CLASSES}`, detail: 'logits', shape: [CLASSES], params: lp, macs: ch * CLASSES });
      total += lp;
      macs += ch * CLASSES;
    } else {
      const flat = ch * h * w;
      rows.push({ name: 'Flatten', detail: `${ch}·${h}·${w}`, shape: [flat], params: 0, macs: 0 });
      const lp = flat * CLASSES + CLASSES;
      rows.push({ name: `Linear ${flat}→${CLASSES}`, detail: 'logits', shape: [CLASSES], params: lp, macs: flat * CLASSES });
      total += lp;
      macs += flat * CLASSES;
    }
  }
  return { rows, total, macs, error, mlp: mlpParams(), final };
}

export const fmtInt = (v: number): string => v.toLocaleString('en-US');
