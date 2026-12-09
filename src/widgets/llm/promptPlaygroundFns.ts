// P10.E1 prompt playground: helpers shared by the widget and its tests.
// The data file (promptPlaygroundData.json) holds REAL greedy outputs of SmolLM2-360M-Instruct, computed offline.

export type TaskId = 'sent' | 'json' | 'math';
export type Seg = [string, string];
export interface Config {
  s: Seg[]; // prompt blocks: [kind, text]; the last block has {ITEM}
  o: string[]; // model output per test item
  k: string; // '1' = correct, '0' = wrong, per item
  v?: string; // JSON task only: '1' = the output parsed as JSON
}
export interface Task {
  items: string[];
  gold: string[];
  configs: Record<string, Config>;
}
export interface Setting {
  instr: 0 | 1;
  ex: string;
  fmt: 0 | 1;
  con: 0 | 1;
  reason: string;
}

export interface TaskInfo {
  id: TaskId;
  name: string;
  exOptions: { id: string; label: string }[];
  hasFmt: boolean;
  hasCon: boolean;
  hasReason: boolean;
}

export const TASK_INFO: TaskInfo[] = [
  {
    id: 'sent',
    name: 'Sentiment label',
    exOptions: [
      { id: '0', label: '0' },
      { id: '1', label: '1' },
      { id: '3a', label: '3, order A' },
      { id: '3b', label: '3, order B' },
      { id: '3p', label: '3, all positive' },
    ],
    hasFmt: true,
    hasCon: true,
    hasReason: false,
  },
  {
    id: 'json',
    name: 'JSON extraction',
    exOptions: [
      { id: '0', label: '0' },
      { id: '1', label: '1' },
      { id: '3', label: '3' },
    ],
    hasFmt: true,
    hasCon: true,
    hasReason: false,
  },
  {
    id: 'math',
    name: 'Word problem',
    exOptions: [
      { id: '0', label: '0' },
      { id: '1', label: '1' },
      { id: '3', label: '3' },
    ],
    hasFmt: false,
    hasCon: false,
    hasReason: true,
  },
];

export const ORDER_NOTE: Record<string, string> = {
  '3a': 'Order A shows the labels positive, negative, negative.',
  '3b': 'Order B shows the same three examples as A in the order negative, negative, positive.',
  '3p': 'Three examples, all labelled positive.',
};
// Order B uses the same three reviews as order A; only the order differs.

export const REASON_OPTIONS = [
  { id: 'none', label: 'Direct answer' },
  { id: 'phrase', label: '“Let’s think step by step.”' },
  { id: 'steps', label: 'Worked steps in the examples' },
];

export function keyOf(task: TaskId, s: Setting): string {
  if (task === 'math') return `i${s.instr}e${s.ex}r${s.reason}`;
  return `i${s.instr}e${s.ex}f${s.fmt}c${s.con}`;
}

export const PLAIN: Setting = { instr: 0, ex: '0', fmt: 0, con: 0, reason: 'none' };

export function count(str: string): number {
  let n = 0;
  for (const c of str) if (c === '1') n += 1;
  return n;
}

// Wilson 95% interval for k successes out of n.
export function wilson(k: number, n: number): [number, number] {
  const z = 1.959964;
  const p = k / n;
  const d = 1 + (z * z) / n;
  const c = (p + (z * z) / (2 * n)) / d;
  const h = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / d;
  return [Math.max(0, c - h), Math.min(1, c + h)];
}

export function pct(x: number): string {
  return `${Math.round(x * 100)}%`;
}

export function visible(text: string): string {
  return text.replace(/ /g, '␣').replace(/\n/g, '↵');
}
