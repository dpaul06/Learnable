// P10.D1: helpers for the two SFT widgets (SftBaseVsInstruct and SftLossMask).
// The data (sftData.json) was produced by scripts/p10-d1-smollm2-outputs.py with the real models, on a CPU.
import data from './sftData.json';

export type Tok = { s: string; sp: boolean };
export type Gen = { text: string; n: number; stop: string | null };
export type CellKey = 'baseRaw' | 'instTmpl' | 'baseTmpl' | 'instRaw';
export type SftPrompt = {
  key: string; label: string; raw: string; templated: string;
  tokTmpl: Tok[]; tokRaw: Tok[]; out: Record<CellKey, Gen>;
};
export type SftLoss = {
  text: string; tokens: Tok[]; nPrompt: number; respEnd: number; lossBase: number[]; lossInst: number[];
};

export const PROMPTS = data.prompts as SftPrompt[];
export const LOSS = data.loss as SftLoss;
export const MAX_NEW = data.meta.maxNew as number;
export const TEMPLATE = data.meta.template as string;

/** Split a text so that the two chat special tokens can be drawn as marks. */
export function splitSpecial(text: string): { t: string; sp: boolean }[] {
  return text
    .split(/(<\|im_start\|>|<\|im_end\|>|<\|endoftext\|>)/)
    .filter((x) => x.length > 0)
    .map((t) => ({ t, sp: /^<\|.*\|>$/.test(t) }));
}

/** Visible form of a token: a dot for a space, a return arrow for a new line. */
export function showTok(s: string): string {
  return s.replace(/ /g, '·').replace(/\n/g, '↵');
}

export const nf = (v: number, d = 3) => v.toFixed(d);

/** Mean loss over the target tokens whose index (in `tokens`) lies in [from, to). Target i+1 uses loss[i]. */
export function meanLoss(loss: number[], from: number, to: number): { mean: number; count: number; sum: number } {
  let sum = 0;
  let count = 0;
  for (let t = Math.max(from, 1); t < to; t++) {
    sum += loss[t - 1];
    count++;
  }
  return { mean: count > 0 ? sum / count : 0, count, sum };
}
