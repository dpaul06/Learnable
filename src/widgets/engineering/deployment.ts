// P12.4: the rules behind the deployment chooser, kept apart from the widget so a test can call them.
// The rules are rules of thumb written for this lesson, not laws. The numbers are made up.

export type When = 'bulk' | 'live';
export type Traffic = 'steady' | 'spiky';
export type Where = 'server' | 'device';
export type Level = 'fit' | 'maybe' | 'hard';
export type OptionId = 'batch' | 'api' | 'serverless' | 'device' | 'browser';

export interface Req {
  when: When;
  budgetMs: number; // latency budget for one answer, in ms
  rps: number; // peak requests per second
  traffic: Traffic;
  sizeMb: number; // model file size in MB
  stay: boolean; // data must stay on the device, or the app must work offline
  modelMs: number; // time for the model to score one request on one server, in ms
  busy: number; // target share of time each replica is busy, 0 to 1
}

export const NETWORK_MS = 40; // made-up round trip between the user and the server
export const PREPOST_MS = 5; // made-up time for validation, preprocessing and postprocessing
export const LN100 = Math.log(100);
export const BATCH_ROWS = 1_000_000;

export interface Sizing {
  load: number; // busy-servers needed: requests per second x seconds per request
  replicas: number;
  rho: number; // share of time each replica is busy once the load is split evenly
  meanMs: number; // mean time in the model stage (queue + scoring), M/M/1 per replica
  p99Ms: number; // 99th percentile of the same
  totalP99: number; // plus network and pre/post
  overBudget: boolean;
  batchHours: number; // hours for BATCH_ROWS rows on one worker
}

export function size(r: Req): Sizing {
  const load = (r.rps * r.modelMs) / 1000;
  const replicas = Math.max(1, Math.ceil(load / r.busy - 1e-9));
  const rho = load / replicas;
  const meanMs = r.modelMs / (1 - rho);
  const p99Ms = (r.modelMs * LN100) / (1 - rho);
  const totalP99 = NETWORK_MS + PREPOST_MS + p99Ms;
  return { load, replicas, rho, meanMs, p99Ms, totalP99, overBudget: totalP99 > r.budgetMs, batchHours: (BATCH_ROWS * r.modelMs) / 1000 / 3600 };
}

export interface Verdict { id: OptionId; name: string; level: Level; reasons: string[] }

const f0 = (x: number) => Math.round(x).toLocaleString('en-US');
const mb = (x: number) => (x >= 1000 ? `${x / 1000} GB` : `${x} MB`);

export function evaluate(r: Req): Verdict[] {
  const s = size(r);
  const idleP99 = p99Total(r.modelMs, 0);
  const out: Verdict[] = [];
  const push = (id: OptionId, name: string, level: Level, reasons: string[]) => out.push({ id, name, level, reasons });
  const live = r.when === 'live';
  const rank: Level[] = ['fit', 'maybe', 'hard'];
  const worst = (a: Level, b: Level): Level => (rank.indexOf(a) >= rank.indexOf(b) ? a : b);

  // 1. batch scoring job
  {
    let lv: Level = 'fit';
    const rs: string[] = [];
    if (live) { lv = 'hard'; rs.push('The score must exist when the request arrives. A job that ran last night cannot score an input it has not seen (unless every possible input was scored ahead).'); }
    else rs.push('Scores are made ahead and stored in a table, so no one waits for a model. Only the total time matters: rows divided by rows per second.');
    if (!live && r.stay) { lv = 'hard'; rs.push('The job runs on a server, so the data would have to leave the device.'); }
    if (!live) rs.push(`One worker at ${r.modelMs} ms per row needs ${s.batchHours.toFixed(1)} hours for ${f0(BATCH_ROWS)} rows; more workers divide that.`);
    push('batch', 'Batch scoring job', lv, rs);
  }
  // 2. online API on always-on servers
  {
    let lv: Level = 'fit';
    const rs: string[] = [];
    if (r.stay) { lv = 'hard'; rs.push('The request travels to a server, so the data leaves the device, and there is no answer without a connection.'); }
    if (!live) { lv = worst(lv, 'maybe'); rs.push('Works, but servers sit idle between jobs. A batch job is simpler when no one is waiting.'); }
    if (live && !r.stay) {
      rs.push(`At ${f0(r.rps)} requests per second and ${r.modelMs} ms per request you need ${s.replicas} replica${s.replicas === 1 ? '' : 's'} to stay at ${Math.round(100 * r.busy)}% busy or less.`);
      if (s.overBudget) { lv = worst(lv, 'maybe'); rs.push(`The estimated p99 is about ${f0(s.totalP99)} ms, over the ${f0(r.budgetMs)} ms budget. ${idleP99 > r.budgetMs ? `Even idle replicas would give about ${f0(idleP99)} ms (the exponential assumption puts p99 near 4.6 times the mean, pessimistic for a near-constant model time), so only a faster model or no network trip (on-device) can help.` : 'Try less busy replicas (more of them), a faster model, or no network trip (on-device).'}`); }
      else rs.push(`The estimated p99 is about ${f0(s.totalP99)} ms, inside the ${f0(r.budgetMs)} ms budget.`);
      if (r.traffic === 'spiky') { lv = worst(lv, 'maybe'); rs.push('Replicas must be ready for the peak, so most of them sit idle between bursts, and autoscaling takes time to react.'); }
      if (r.sizeMb >= 1000) rs.push(`Each replica holds its own copy: ${s.replicas} replicas need ${mb(s.replicas * r.sizeMb)} of memory for weights alone.`);
    }
    push('api', 'Online API on always-on servers', lv, rs);
  }
  // 3. serverless function
  {
    let lv: Level = 'fit';
    const rs: string[] = [];
    if (r.stay) { lv = 'hard'; rs.push('The request travels to a server, so the data leaves the device, and there is no answer without a connection.'); }
    if (!live) { lv = worst(lv, 'maybe'); rs.push('A scheduled batch job is simpler than starting a function for each row.'); }
    if (live && !r.stay) {
      if (r.traffic === 'spiky' || r.rps <= 1) rs.push('With no requests there is no running instance, which suits long quiet gaps and bursts.');
      else { lv = worst(lv, 'maybe'); rs.push('Steady heavy traffic keeps instances busy all the time, so the on-demand advantage is gone.'); }
      if (r.budgetMs <= 100) { lv = worst(lv, 'maybe'); rs.push('The first request after a quiet spell waits for an instance to start and load the model (a cold start). That can break a 100 ms budget.'); }
      else rs.push('The first request after a quiet spell waits for a cold start: an instance starts and loads the model.');
      if (r.sizeMb >= 1000) { lv = worst(lv, 'maybe'); rs.push(`A ${mb(r.sizeMb)} model makes cold starts slower, and platforms limit memory and package size. Check your platform's limits.`); }
      if (r.rps >= 1000) { lv = worst(lv, 'maybe'); rs.push(`At ${f0(r.rps)} requests per second, check the platform’s limit on instances running at once.`); }
    }
    push('serverless', 'Serverless function', lv, rs);
  }
  // 4. on-device
  {
    let lv: Level = 'fit';
    const rs: string[] = [];
    if (r.sizeMb >= 1000) { lv = 'hard'; rs.push(`A ${mb(r.sizeMb)} model is still ${mb(r.sizeMb / 4)} after 8-bit quantization if it was stored as 32-bit floats (a 4x cut, P10.F1), more than many phones can spare.`); }
    else if (r.sizeMb >= 100) { lv = 'maybe'; rs.push(`A ${mb(r.sizeMb)} file must fit in the app download and in memory beside the app. Compress first: quantization (P10.F1), pruning (P11.8), distillation (P10.F2).`); }
    else rs.push(`${mb(r.sizeMb)} is small enough for most devices.`);
    if (r.stay) rs.push('The data never leaves the device, and the model works without a connection.');
    if (live) rs.push('No network trip: the answer time is only the model time on that device, which varies between devices.');
    if (!live) { lv = worst(lv, 'maybe'); rs.push('Possible, but a server job is simpler unless the data must stay on the device.'); }
    rs.push('Each device serves one user, so there is no central load to scale. Updating the model means shipping a new file, and failures are harder to see (P12.5).');
    push('device', 'On-device (phone or edge)', lv, rs);
  }
  // 5. in the browser
  {
    let lv: Level = 'fit';
    const rs: string[] = [];
    if (r.sizeMb >= 1000) { lv = 'hard'; rs.push(`Every visitor would download ${mb(r.sizeMb)} before the first answer.`); }
    else if (r.sizeMb >= 100) { lv = 'maybe'; rs.push(`The page downloads ${mb(r.sizeMb)} on the first visit. Browsers can keep it for later visits, so show the size before downloading.`); }
    else rs.push(`A ${mb(r.sizeMb)} download is fine on most connections.`);
    if (r.stay) rs.push('The data stays in the tab. It works offline only once the page and model are stored in the browser.');
    else rs.push('No server is needed to run the model, and every visitor brings their own compute, so speed varies.');
    if (!live) { lv = worst(lv, 'maybe'); rs.push('Possible, but a server job is simpler unless the data must stay.'); }
    push('browser', 'In the browser', lv, rs);
  }
  return out;
}

export const LEVEL_LABEL: Record<Level, string> = { fit: 'Fits', maybe: 'Maybe', hard: 'Hard' };
export const LEVEL_MARK: Record<Level, string> = { fit: '✓', maybe: '▲', hard: '✕' };

// p99 in the model stage as a function of the busy share, for the plot
export function p99Total(modelMs: number, rho: number): number {
  return NETWORK_MS + PREPOST_MS + (modelMs * LN100) / (1 - rho);
}
