<script lang="ts">
  // P0.5: "Which path?" Paths, approximate sizes and routes are copied from the Learning Paths table in CURRICULUM.md.
  // It is advice, not a lock: every lesson stays open to everyone.
  const paths = [
    { id: 'dl', goal: 'I am new, and I want the main road through deep learning', name: 'Deep Learning Core', n: 'about 100 lessons',
      route: 'P0, then P1 (B, C, D, E, F), P2.6 to P2.7, P3.A, P4, P5.1 to P5.10, P6.1 to P6.12, P7.',
      start: 'Start with Part 0 (you are nearly done) and then P1.B1.' },
    { id: 'llm', goal: 'I can program, and I want to understand how LLMs work', name: 'Fast Track to LLMs', n: 'about 55 lessons',
      route: 'P1.B1 to B6, B14, C1 to C5, C10, D10, E3, then P4.1 to P4.13 and P4.19 to P4.21, P6.1 and P6.3, P7.1 to P7.11 and P7.14, then all of P10.',
      start: 'Start with P1.B1.' },
    { id: 'math', goal: 'I know some ML, but I forgot the math', name: 'Math Refresher', n: 'about 60 lessons',
      route: 'Part 1 only.',
      start: 'Start with P1.A1, or jump to the module you need.' },
    { id: 'code', goal: 'I am an engineer and I learn by building', name: 'Code-First Practitioner', n: 'about 45 lessons',
      route: 'All the lessons marked 💻 (runnable code) plus the capstones, with the math shown on demand.',
      start: 'Start with P2.1, and open the Math tab when you want it.' },
    { id: 'gen', goal: 'I am interested in images and other generated media', name: 'Generative AI', n: 'about 40 lessons',
      route: 'The core essentials, then P5.1 to P5.8, then P7, then P8.',
      start: 'Start with the core essentials; the Curriculum page lists every lesson.' },
    { id: 'all', goal: 'I have time, and I want everything', name: 'Complete', n: 'about 255 lessons',
      route: 'Everything, in order.',
      start: 'Start with P0.1 and follow Next at the bottom of each lesson.' },
  ];
  let pick = $state('dl');
  const cur = $derived(paths.find((p) => p.id === pick)!);
</script>

<div class="widget">
  <p class="widget-title">Which path fits you?</p>
  <div class="ch" role="radiogroup" aria-label="Your goal">
    {#each paths as p (p.id)}
      <label class="opt" class:on={pick === p.id}><input type="radio" name="pathpick" value={p.id} bind:group={pick} /> {p.goal}</label>
    {/each}
  </div>
  <div class="rec" aria-live="polite">
    <p class="pname"><strong data-testid="path-name">{cur.name}</strong> <span class="muted" data-testid="path-size">({cur.n})</span></p>
    <p data-testid="path-route"><strong>Route:</strong> {cur.route}</p>
    <p data-testid="path-start"><strong>Start:</strong> {cur.start}</p>
  </div>
  <p class="widget-hint">A path is a suggestion. Every lesson is open to you, you can leave a path at any time, and lesson counts are approximate. Many lessons are not written yet.</p>
</div>

<style>
  .ch { display: grid; gap: 0.4rem; }
  .opt { display: flex; align-items: center; gap: 0.6rem; min-height: 44px; padding: 0.3rem 0.7rem; border: 1px solid var(--border); border-radius: var(--radius); background: var(--bg-elev); cursor: pointer; line-height: 1.4; }
  .opt.on { border-color: var(--c-value); outline: 2px solid var(--c-value); }
  .rec { margin: 0.7rem 0.25rem 0; }
  .rec p { margin: 0 0 0.4rem; }
  .pname { font-size: 1.05rem; }
</style>
