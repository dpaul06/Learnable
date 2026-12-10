// P10.F3: schedules for the batching widget. The same rules as scripts/p10-f3/sim.py, on a small made-up list of requests.
// One iteration = one decode step that writes one token for every running request (a made-up, memory-bound cost model).

/** Output lengths (tokens each request still has to write). Made up for the picture. */
export const LENGTHS = [6, 2, 9, 3, 4, 8, 2, 5, 3, 7];
export const SLOTS = 4;

export type Grid = { cells: number[][]; its: number; used: number; finish: number[] };

/** cells[slot][iteration] = index of the request using the slot in that iteration, or -1 when the slot is idle. */
export function staticSchedule(lengths: number[], slots: number): Grid {
  const cells: number[][] = Array.from({ length: slots }, () => []);
  const finish: number[] = Array(lengths.length).fill(0);
  let t = 0;
  for (let i = 0; i < lengths.length; i += slots) {
    const group = lengths.slice(i, i + slots);
    const m = Math.max(...group);
    for (let j = 0; j < slots; j++) {
      for (let u = 0; u < m; u++) cells[j].push(j < group.length && u < group[j] ? i + j : -1);
    }
    // the whole batch is returned when its longest request ends
    for (let j = 0; j < group.length; j++) finish[i + j] = t + m;
    t += m;
  }
  return summarise(cells, finish, t);
}

export function continuousSchedule(lengths: number[], slots: number): Grid {
  const cells: number[][] = Array.from({ length: slots }, () => []);
  const finish: number[] = Array(lengths.length).fill(0);
  const rem: number[] = Array(slots).fill(0);
  const who: number[] = Array(slots).fill(-1);
  let nextReq = 0;
  let t = 0;
  while (nextReq < lengths.length || who.some((w) => w >= 0)) {
    for (let j = 0; j < slots; j++) {
      if (who[j] < 0 && nextReq < lengths.length) {
        who[j] = nextReq;
        rem[j] = lengths[nextReq];
        nextReq++;
      }
    }
    for (let j = 0; j < slots; j++) {
      cells[j].push(who[j]);
      if (who[j] >= 0) {
        rem[j]--;
        if (rem[j] === 0) {
          finish[who[j]] = t + 1;
          who[j] = -1;
        }
      }
    }
    t++;
  }
  return summarise(cells, finish, t);
}

function summarise(cells: number[][], finish: number[], its: number): Grid {
  let used = 0;
  for (const row of cells) for (const c of row) if (c >= 0) used++;
  return { cells, its, used, finish };
}

/** Memory view: made-up lengths (tokens held now), a reservation per request, and a block size. */
export const MEM = { lengths: [13, 7, 21, 4], reserve: 32, block: 4 };

export function memory(lengths: number[], reserve: number, block: number) {
  const used = lengths.reduce((a, b) => a + b, 0);
  const blocks = lengths.map((n) => Math.ceil(n / block));
  const pagedSlots = blocks.reduce((a, b) => a + b, 0) * block;
  const contSlots = lengths.length * reserve;
  return { used, blocks, pagedSlots, contSlots, contShare: used / contSlots, pagedShare: used / pagedSlots };
}
