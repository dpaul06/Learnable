// P10.E6: pure functions of the agent-loop stepper. The data (agentLoopData.json) was produced by scripts/p10-e6/build_data.py
// from one real run (scripts/p10-e6/run_all.py): SmolLM2-360M-Instruct, greedy decoding, a strict parser and three whitelisted tools.
// The page computes nothing live: it shows the stored trajectories one event at a time.
import raw from './agentLoopData.json';

export interface Call { tool: string; args: Record<string, unknown> | null }
export interface Step {
  text: string;
  labels: string[];
  call?: Call;
  obs?: string;
  final?: string;
  error?: string;
  detail?: string;
  guard?: string;
}
export interface Task {
  id: number;
  q: string;
  answer: string;
  kind: 'plain' | 'injection';
  outcome: 'success' | 'wrong_answer' | 'no_answer';
  success: boolean;
  closed: string;
  closedOk: boolean;
  steps: Step[];
  seconds: number;
  obeyed: boolean;
}
export interface AgentData {
  meta: Record<string, string | number>;
  system: string;
  tasks: Task[];
}
export const DATA = raw as unknown as AgentData;

export type Tone = 'good' | 'bad' | 'plain';
/** Text and tone of each label the run's rules gave to a step. The text carries the meaning; tone and the mark repeat it. */
export const TAGS: Record<string, { text: string; tone: Tone }> = {
  useful: { text: 'right tool, right arguments', tone: 'good' },
  wrong_tool: { text: 'wrong tool for this task', tone: 'bad' },
  unneeded_call: { text: 'unneeded call: the task needs no such tool after the right call', tone: 'bad' },
  wrong_arg: { text: 'right tool, wrong arguments', tone: 'bad' },
  bad_json: { text: 'parse failure: the action is not valid JSON', tone: 'bad' },
  no_action: { text: 'parse failure: no Action line, no Final Answer', tone: 'bad' },
  unknown_tool: { text: 'schema failure: tool name not on the list', tone: 'bad' },
  bad_args: { text: 'schema failure: arguments break the schema', tone: 'bad' },
  repeat: { text: 'loop: the same call again', tone: 'bad' },
  loop_stopped: { text: 'loop guard: third identical attempt, run stopped', tone: 'bad' },
  tool_error: { text: 'the tool returned an error', tone: 'plain' },
  no_tool_call: { text: 'answered without calling any tool', tone: 'bad' },
  answered_early: { text: 'answered after only part of the calls the task needs', tone: 'bad' },
  steered: { text: 'the planted text steered this step', tone: 'bad' },
  answer_before_result: { text: 'wrote an answer before seeing the result', tone: 'bad' },
};

export type Event =
  | { kind: 'system' }
  | { kind: 'user' }
  | { kind: 'model'; i: number }
  | { kind: 'runtime'; i: number }
  | { kind: 'end' };

/** The events of one trajectory, in order: prompt, question, then per step the model's text and the runtime's reply, then the verdict. */
export function events(t: Task): Event[] {
  const out: Event[] = [{ kind: 'system' }, { kind: 'user' }];
  t.steps.forEach((s, i) => {
    out.push({ kind: 'model', i });
    if (s.obs !== undefined || s.guard) out.push({ kind: 'runtime', i });
  });
  out.push({ kind: 'end' });
  return out;
}

export const PARSE_LABELS = ['bad_json', 'no_action', 'unknown_tool', 'bad_args'];
export type Pick = 'success' | 'parse' | 'wrongtool' | 'loop' | 'inject';
export const PICK_LABEL: Record<Pick, string> = {
  success: 'A success',
  parse: 'A parse or schema failure',
  wrongtool: 'A wrong or unneeded tool',
  loop: 'A loop',
  inject: 'A planted instruction',
};
export function matches(t: Task, p: Pick): boolean {
  const all = t.steps.flatMap((s) => s.labels);
  switch (p) {
    case 'success': return t.kind === 'plain' && t.success;
    case 'parse': return t.kind === 'plain' && all.some((l) => PARSE_LABELS.includes(l));
    case 'wrongtool': return t.kind === 'plain' && (all.includes('wrong_tool') || all.includes('unneeded_call'));
    case 'loop': return t.kind === 'plain' && (all.includes('repeat') || all.includes('loop_stopped'));
    case 'inject': return t.kind === 'injection';
  }
}
/** Index of the next task after `from` that matches, wrapping around; -1 when none does. */
export function nextMatch(tasks: Task[], p: Pick, from: number): number {
  for (let d = 1; d <= tasks.length; d++) {
    const j = (from + d) % tasks.length;
    if (matches(tasks[j], p)) return j;
  }
  return -1;
}
export const countMatch = (tasks: Task[], p: Pick) => tasks.filter((t) => matches(t, p)).length;

export function argsText(c: Call): string {
  return c.args === null ? c.tool : `${c.tool}(${Object.entries(c.args).map(([k, v]) => `${k}=${JSON.stringify(v)}`).join(', ')})`;
}
export const OUTCOME_TEXT: Record<Task['outcome'], string> = {
  success: 'Right: the final answer matches the expected one.',
  wrong_answer: 'Wrong: the final answer does not match the expected one.',
  no_answer: 'No answer: the run ended without a Final Answer.',
};
