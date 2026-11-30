// Progress is stored only on the student's device. Nothing is sent to a server.
// See PLAN.md §6 "Progress tracking design".

const KEY = 'lml-progress-v1';
export const PROGRESS_EVENT = 'lml-progress';

export type LessonProgress = {
  completedAt?: string;
  quiz?: { correct: number; total: number; at: string };
};
export type Progress = {
  version: 1;
  lessons: Record<string, LessonProgress>;
  lastLesson?: { id: string; url: string; title: string };
};

const empty = (): Progress => ({ version: 1, lessons: {} });

export function loadProgress(): Progress {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return empty();
    const parsed = JSON.parse(raw);
    return parsed?.version === 1 && typeof parsed.lessons === 'object' ? parsed : empty();
  } catch {
    return empty();
  }
}

function save(p: Progress) {
  try {
    localStorage.setItem(KEY, JSON.stringify(p));
  } catch {
    /* storage full or blocked (e.g. some private modes): progress just won't persist */
  }
  window.dispatchEvent(new CustomEvent(PROGRESS_EVENT, { detail: p }));
}

function update(fn: (p: Progress) => void) {
  const p = loadProgress();
  fn(p);
  save(p);
  return p;
}

/** Ask the browser not to evict our storage. Harmless if refused. */
async function requestPersist() {
  try {
    if (navigator.storage?.persist && !(await navigator.storage.persisted())) await navigator.storage.persist();
  } catch { /* not supported */ }
}

export const isComplete = (id: string) => Boolean(loadProgress().lessons[id]?.completedAt);

export function setComplete(id: string, done: boolean) {
  update((p) => {
    p.lessons[id] ??= {};
    if (done) p.lessons[id].completedAt = new Date().toISOString();
    else delete p.lessons[id].completedAt;
  });
  if (done) requestPersist();
}

export function recordQuiz(id: string, correct: number, total: number) {
  update((p) => {
    p.lessons[id] ??= {};
    const prev = p.lessons[id].quiz;
    // Keep the best score.
    if (!prev || correct >= prev.correct) p.lessons[id].quiz = { correct, total, at: new Date().toISOString() };
  });
}

export function setLastLesson(id: string, url: string, title: string) {
  update((p) => { p.lastLesson = { id, url, title }; });
}

export function completedCount(p = loadProgress()) {
  return Object.values(p.lessons).filter((l) => l.completedAt).length;
}

export function exportProgress(): string {
  return JSON.stringify(loadProgress(), null, 2);
}

/** Merge an exported file into current progress (never loses local completions). */
export function importProgress(json: string): number {
  const incoming = JSON.parse(json) as Progress;
  if (incoming?.version !== 1 || typeof incoming.lessons !== 'object') throw new Error('This is not a progress file from this site.');
  let added = 0;
  update((p) => {
    for (const [id, lp] of Object.entries(incoming.lessons)) {
      const cur = (p.lessons[id] ??= {});
      if (lp.completedAt && !cur.completedAt) { cur.completedAt = lp.completedAt; added++; }
      if (lp.quiz && (!cur.quiz || lp.quiz.correct > cur.quiz.correct)) cur.quiz = lp.quiz;
    }
    p.lastLesson ??= incoming.lastLesson;
  });
  return added;
}

export function resetProgress() {
  save(empty());
}

// ---------- Compact transfer code (for QR codes and links between devices) ----------
// Format: "1:" + comma-separated "ID[+][~correct/total]", e.g. "1:P1.B3+~4/4,P1.F3+"
// It travels in the URL fragment (#), which browsers never send to the server.

export function toTransferCode(p = loadProgress()): string {
  const items = Object.entries(p.lessons)
    .filter(([, l]) => l.completedAt || l.quiz)
    .map(([id, l]) => `${id}${l.completedAt ? '+' : ''}${l.quiz ? `~${l.quiz.correct}/${l.quiz.total}` : ''}`);
  return `1:${items.join(',')}`;
}

export function fromTransferCode(code: string): Progress {
  const m = code.match(/^1:(.*)$/);
  if (!m) throw new Error('This transfer code is not from this site.');
  const now = new Date().toISOString();
  const p: Progress = { version: 1, lessons: {} };
  for (const item of m[1].split(',').filter(Boolean)) {
    const r = item.match(/^(P\d+\.[A-Z]?\d+)(\+)?(?:~(\d+)\/(\d+))?$/);
    if (!r) continue;
    const lp: LessonProgress = {};
    if (r[2]) lp.completedAt = now;
    if (r[3]) lp.quiz = { correct: Number(r[3]), total: Number(r[4]), at: now };
    p.lessons[r[1]] = lp;
  }
  return p;
}
