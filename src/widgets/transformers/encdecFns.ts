// P7.9: the steps of the 2017 encoder-decoder Transformer for the walk-through widget.
// A 4-token source and a 3-token target; base-model sizes (d_model 512, h 8, 6 blocks per stack, shared vocabulary of about 37,000).
// Nothing here is computed from a trained model: shapes and rules only.

export type Mode = 'train' | 'gen';
export type Part = 'src' | 'esemb' | 'eattn' | 'effn' | 'mem' | 'tgt' | 'demb' | 'dmask' | 'dcross' | 'dffn' | 'dout' | 'dnext';

export const T_SRC = 4;
export const T_TGT = 3;
export const D_MODEL = 512;
export const HEADS = 8;
export const D_K = 64;
export const VOCAB = 37000;

export interface Grid { rows: number; cols: number; kind: 'full' | 'causal'; rowName: string; colName: string }
export interface Step {
  id: string;
  part: Part;
  also?: Part;
  title: string;
  shape: string;
  note: string;
  grid?: Grid;
}

export const PARTS: { part: Part; side: 'enc' | 'dec'; label: string; tag?: string }[] = [
  { part: 'src', side: 'enc', label: 'Source tokens' },
  { part: 'esemb', side: 'enc', label: 'Embedding + position' },
  { part: 'eattn', side: 'enc', label: 'Self-attention (padding mask)', tag: '×6' },
  { part: 'effn', side: 'enc', label: 'Feed-forward, add and norm', tag: '×6' },
  { part: 'mem', side: 'enc', label: 'Memory M' },
  { part: 'tgt', side: 'dec', label: 'Target tokens, shifted right' },
  { part: 'demb', side: 'dec', label: 'Embedding + position' },
  { part: 'dmask', side: 'dec', label: 'Masked self-attention', tag: '×6' },
  { part: 'dcross', side: 'dec', label: 'Cross-attention (reads M)', tag: '×6' },
  { part: 'dffn', side: 'dec', label: 'Feed-forward, add and norm', tag: '×6' },
  { part: 'dout', side: 'dec', label: 'Linear + softmax' },
  { part: 'dnext', side: 'dec', label: 'Loss or next token' },
];

const words = (r: number) => ['<bos>', 'w1', 'w2'].slice(0, r).join(', ');

export function encoderSteps(): Step[] {
  return [
    { id: 'src', part: 'src', title: 'Source tokens', shape: `(${T_SRC},) integer ids`, note: 'The source sentence is cut into 4 tokens, each an integer id. If the batch has pad tokens, they are marked for the padding mask (P7.8).' },
    { id: 'esemb', part: 'esemb', title: 'Embed and add positions', shape: `(${T_SRC}, ${D_MODEL})`, note: 'Each id looks up a 512-number vector in the embedding table (multiplied by the square root of 512), and the position vector is added (P7.6). Rows are tokens.' },
    { id: 'eattn', part: 'eattn', title: 'Encoder self-attention', shape: `weights (${HEADS}, ${T_SRC}, ${T_SRC}) · output (${T_SRC}, ${D_MODEL})`, note: 'Every source token reads every real source token, in both directions: only the padding mask applies, no causal mask. Queries, keys and values all come from the same table.', grid: { rows: T_SRC, cols: T_SRC, kind: 'full', rowName: 'source token', colName: 'source token' } },
    { id: 'effn', part: 'effn', title: 'Feed-forward, add and norm, six times', shape: `(${T_SRC}, ${D_MODEL}) after every block`, note: 'Each of the 6 encoder blocks is attention, add and norm, feed-forward, add and norm (P7.7). The shape never changes, so the blocks stack.' },
    { id: 'mem', part: 'mem', title: 'The memory M', shape: `(${T_SRC}, ${D_MODEL})`, note: 'The output of the last encoder block is the memory M: one vector per source token. It is computed once for this source and then only read. Every decoder block reads this same M.' },
  ];
}

export function decoderSteps(mode: Mode, round: number): Step[] {
  const r = mode === 'train' ? T_TGT : round;
  const trainNote = 'The decoder input is the target shifted right: <bos>, w1, w2, and the wanted outputs are w1, w2, <eos>. All 3 positions are given at once (teacher forcing, P6.11).';
  const genNote = `Round ${round}: the decoder input is the tokens written so far: ${words(r)}. The next token is not known yet, so it is not in the input.`;
  return [
    { id: 'tgt', part: 'tgt', title: mode === 'train' ? 'Target tokens, shifted right' : `Tokens so far (round ${round})`, shape: `(${r},) integer ids`, note: mode === 'train' ? trainNote : genNote },
    { id: 'demb', part: 'demb', title: 'Embed and add positions', shape: `(${r}, ${D_MODEL})`, note: 'The same kind of lookup as on the source side, from the same shared table in the 2017 model, times the square root of 512, plus position vectors.' },
    { id: 'dmask', part: 'dmask', title: 'Masked self-attention', shape: `weights (${HEADS}, ${r}, ${r}) · output (${r}, ${D_MODEL})`, note: 'Each target position reads itself and the positions before it (causal mask, P7.8). Hatched cells are blocked. In generation the same table gives the same rows as in training.', grid: { rows: r, cols: r, kind: 'causal', rowName: 'target position', colName: 'target position' } },
    { id: 'dcross', part: 'dcross', also: 'mem', title: 'Cross-attention', shape: `Q (${r}, ${D_K}) · K, V (${T_SRC}, ${D_K}) · weights (${HEADS}, ${r}, ${T_SRC})`, note: 'Queries come from the decoder, keys and values from the memory M, so the weight table is rectangular: one row per target position, one column per source token. Each row adds up to 1. Only the source padding mask applies; no causal mask.', grid: { rows: r, cols: T_SRC, kind: 'full', rowName: 'target position', colName: 'source token' } },
    { id: 'dffn', part: 'dffn', title: 'Feed-forward, add and norm, six times', shape: `(${r}, ${D_MODEL}) after every block`, note: 'Each decoder block has three sublayers, masked self-attention, cross-attention and feed-forward, each with add and norm. All 6 decoder blocks read the same M.' },
    { id: 'dout', part: 'dout', title: 'Linear and softmax', shape: `(${r}, ${VOCAB.toLocaleString('en-US')})`, note: 'A linear layer, which in the 2017 model shares its weight matrix with the embedding table, gives a score for every token of the vocabulary at each position. A softmax makes each row a probability distribution.' },
    mode === 'train'
      ? { id: 'dnext', part: 'dnext', title: 'Loss on all positions at once', shape: `${T_TGT} rows compared with w1, w2, <eos>`, note: 'The 3 rows are scored against the 3 wanted tokens (cross-entropy with label smoothing 0.1 in the paper). One forward pass trains all 3 positions. The encoder ran once.' }
      : { id: 'dnext', part: 'dnext', title: 'Choose the next token', shape: `row ${r} of (${r}, ${VOCAB.toLocaleString('en-US')})`, note: round < T_TGT ? 'Only the last row is used to choose the next token (greedy or beam search, P6.11). The token is appended and the decoder runs again. The encoder does not run again: M is reused.' : 'Only the last row is used. Here the chosen token is <eos>, so generation stops. The encoder ran once, the decoder 3 times.' },
  ];
}

export function allSteps(mode: Mode, round: number): Step[] {
  return [...encoderSteps(), ...decoderSteps(mode, round)];
}

export function counter(mode: Mode, round: number): string {
  return mode === 'train'
    ? 'Encoder passes: 1 · decoder passes: 1 (all 3 target positions at once)'
    : `Encoder passes: 1 · decoder passes so far: ${round} of 3`;
}
