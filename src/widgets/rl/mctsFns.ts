// P9.8: Monte Carlo tree search on tic-tac-toe, for the "search tree expanding" widget (MctsTree.svelte).
// Kept apart from the Svelte file so tests can compare it with the NumPy/Python reference (tests/data/P9.8-reference.py).
//
// Board: 9 cells in reading order, 0 empty, 1 = X, 2 = O. Cell n of the lesson is index n - 1. X moves first in the presets.
// One iteration of UCT (Kocsis and Szepesvari 2006; Sutton and Barto Sec. 8.11) uses random numbers of ONE stream, mulberry32(seed):
//   1. Selection: from the root, while the node has no untried move and is not terminal, go to the child that maximises
//        W/N + c sqrt(ln N_parent / N_child)   (ties: the first in move order). W counts wins for the player who made the move into the child
//        (win 1, draw 1/2, loss 0), so every parent maximises its own player's score.
//   2. Expansion: if the node is not terminal, take one untried move: index floor(u * (number of untried moves)) of the untried moves in
//        increasing cell order, one draw u. The new child is added to the tree.
//   3. Simulation: from there play uniformly random moves (index floor(u * empties), one draw each) to the end of the game. A terminal
//        node needs no draws.
//   4. Backup: every node on the path (root included) gets N += 1, and W += the reward of the player who moved into it (not the root).
// Flat mode (rollouts only, no tree): iteration i takes root move number (i mod number of root moves), plays it, and does the
//   simulation step; only the root's children store statistics.
// The move to play: UCT mode: most visits (ties: larger W/N, then first); flat mode: largest W/N (ties: first).
import { mulberry32 } from '../probability/dice';
export { mulberry32 };

export const LINES: ReadonlyArray<readonly [number, number, number]> = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6],
];
export type Board = readonly number[];
export type Mode = 'uct' | 'flat';
export const C_DEFAULT = 1.41;

export function winnerOf(b: Board): 0 | 1 | 2 {
  for (const [x, y, z] of LINES) if (b[x] !== 0 && b[x] === b[y] && b[y] === b[z]) return b[x] as 1 | 2;
  return 0;
}
export const legalMoves = (b: Board): number[] => {
  const out: number[] = [];
  for (let i = 0; i < 9; i++) if (b[i] === 0) out.push(i);
  return out;
};
export const isOver = (b: Board) => winnerOf(b) !== 0 || legalMoves(b).length === 0;
export const play = (b: Board, move: number, player: number): number[] => {
  const nb = b.slice();
  nb[move] = player;
  return nb;
};
/** Exact value for X by minimax: +1 X wins, 0 draw, -1 O wins, with `toMove` to play. */
export function minimax(b: Board, toMove: number): number {
  const w = winnerOf(b);
  if (w) return w === 1 ? 1 : -1;
  const moves = legalMoves(b);
  if (!moves.length) return 0;
  const vals = moves.map((m) => minimax(play(b, m, toMove), 3 - toMove));
  return toMove === 1 ? Math.max(...vals) : Math.min(...vals);
}

export type Preset = { id: string; name: string; board: number[]; toMove: number };
export const PRESETS: Preset[] = [
  { id: 'fork', name: 'Find the winning move', board: [1, 0, 2, 0, 0, 1, 0, 0, 2], toMove: 1 },
  { id: 'block', name: 'Find the only safe move', board: [1, 2, 0, 0, 2, 0, 0, 0, 1], toMove: 1 },
];

export class Node {
  readonly id: number;
  readonly move: number; // cell played to reach this node (-1 for the root)
  readonly mover: number; // player who played it (0 for the root)
  readonly parent: Node | null;
  readonly depth: number;
  readonly state: number[];
  readonly toMove: number;
  readonly terminal: boolean;
  untried: number[];
  children: Node[] = [];
  N = 0;
  W = 0;
  constructor(id: number, state: number[], toMove: number, move: number, mover: number, parent: Node | null) {
    this.id = id; this.state = state; this.toMove = toMove; this.move = move; this.mover = mover; this.parent = parent;
    this.depth = parent ? parent.depth + 1 : 0;
    this.terminal = isOver(state);
    this.untried = this.terminal ? [] : legalMoves(state);
  }
  get q() { return this.N ? this.W / this.N : 0; }
}

export type IterInfo = {
  n: number; // iteration number, 1-based
  path: number[]; // cells chosen from the root down to the new or last node
  pathIds: number[]; // node ids along the path (root first)
  added: number | null; // cell of the node added by expansion (UCT mode)
  rollout: number[]; // cells played at random after the tree part
  winner: 0 | 1 | 2; // 0 = draw
};

const rewardFor = (winner: number, player: number) => (winner === 0 ? 0.5 : winner === player ? 1 : 0);

export class Search {
  readonly rng: () => number;
  readonly seed: number;
  readonly board: number[];
  readonly toMove: number;
  mode: Mode;
  c: number;
  root: Node;
  iterations = 0;
  nextId = 1;
  last: IterInfo | null = null;
  constructor(board: number[], toMove: number, seed: number, mode: Mode = 'uct', c = C_DEFAULT) {
    this.board = board.slice(); this.toMove = toMove; this.seed = seed; this.mode = mode; this.c = c;
    this.rng = mulberry32(seed);
    this.root = new Node(0, board.slice(), toMove, -1, 0, null);
    if (mode === 'flat') {
      for (const m of this.root.untried) this.root.children.push(this.child(this.root, m));
      this.root.untried = [];
    }
  }
  private child(parent: Node, move: number): Node {
    return new Node(this.nextId++, play(parent.state, move, parent.toMove), 3 - parent.toMove, move, parent.toMove, parent);
  }
  private randomPlayout(state: number[], toMove: number): { winner: 0 | 1 | 2; cells: number[] } {
    let b = state;
    let p = toMove;
    const cells: number[] = [];
    while (!isOver(b)) {
      const em = legalMoves(b);
      const m = em[Math.floor(this.rng() * em.length)];
      cells.push(m);
      b = play(b, m, p);
      p = 3 - p;
    }
    return { winner: winnerOf(b), cells };
  }
  private ucb(parent: Node, ch: Node) {
    return ch.W / ch.N + this.c * Math.sqrt(Math.log(parent.N) / ch.N);
  }
  /** One iteration of the search. */
  step(): IterInfo {
    const it = ++this.iterations;
    const path: Node[] = [this.root];
    let added: number | null = null;
    let node = this.root;
    if (this.mode === 'flat') {
      node = this.root.children[(it - 1) % this.root.children.length];
      path.push(node);
    } else {
      while (!node.terminal && node.untried.length === 0) {
        let best = node.children[0];
        let bv = this.ucb(node, best);
        for (const ch of node.children.slice(1)) {
          const v = this.ucb(node, ch);
          if (v > bv) { bv = v; best = ch; }
        }
        node = best;
        path.push(node);
      }
      if (!node.terminal) {
        const i = Math.floor(this.rng() * node.untried.length);
        const [mv] = node.untried.splice(i, 1);
        const ch = this.child(node, mv);
        node.children.push(ch);
        node = ch;
        path.push(node);
        added = mv;
      }
    }
    let winner: 0 | 1 | 2;
    let cells: number[] = [];
    if (node.terminal) winner = winnerOf(node.state);
    else ({ winner, cells } = this.randomPlayout(node.state, node.toMove));
    for (const nd of path) {
      nd.N += 1;
      if (nd.parent) nd.W += rewardFor(winner, nd.mover);
    }
    this.last = { n: it, path: path.slice(1).map((x) => x.move), pathIds: path.map((x) => x.id), added, rollout: cells, winner };
    return this.last;
  }
  run(n: number) { for (let i = 0; i < n; i++) this.step(); }
  /** The move the search would play now (or null before any iteration). */
  best(): number | null {
    const ch = this.root.children.filter((x) => x.N > 0);
    if (!ch.length) return null;
    let best = ch[0];
    for (const x of ch.slice(1)) {
      if (this.mode === 'flat') { if (x.q > best.q) best = x; }
      else if (x.N > best.N || (x.N === best.N && x.q > best.q)) best = x;
    }
    return best.move;
  }
}

/** Exact minimax result of every move for the player to move at the root, as +1 win, 0 draw, -1 loss for THAT player. */
export function exactMoveValues(board: number[], toMove: number): Record<number, number> {
  const out: Record<number, number> = {};
  for (const m of legalMoves(board)) {
    const v = minimax(play(board, m, toMove), 3 - toMove);
    out[m] = toMove === 1 ? v : -v;
  }
  return out;
}
