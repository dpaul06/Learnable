<script lang="ts">
  // P0.5: an annotated mock of a lesson page, drawn with HTML so it costs almost no data (no screenshots).
  // Tap (or press Enter/Space on) a numbered part to read what it is and how to use it.
  // Every statement here describes the code in src/pages/[...slug].astro and the shared components.
  type Part = { n: number; name: string; what: string; tip: string };
  const parts: Part[] = [
    { n: 1, name: 'Top bar',
      what: 'On every page. On a lesson page on a phone or tablet, the menu button (three lines, at the left) opens Course contents: every lesson in order, a filled circle on the ones you completed, and lessons that are not written yet dimmed. On a wide screen the contents are a column at the left instead. Then: Curriculum (the whole course), My progress (hidden on very narrow phones: open it from Settings instead), Search, and Settings (theme, Lite Mode, text size).',
      tip: 'Press Escape or tap outside the drawer to close Course contents.' },
    { n: 2, name: 'Title and details',
      what: 'The part and module, the title, then the lesson ID (such as P0.5), the estimated minutes, the difficulty (one filled dot is Beginner) and "Reviewed", the date the lesson\'s facts were last checked and independently reviewed.',
      tip: 'The minutes are an estimate for reading and playing, not a promise. Take your own time.' },
    { n: 3, name: 'Why this matters',
      what: 'One sentence on what the topic is for, then real uses, each pointing to the lesson that teaches it. It comes first on purpose: knowing what a topic is for makes it easier to learn and easier to decide whether you need it now.',
      tip: 'If a linked lesson is not written yet, it is shown as "coming soon" and is not a link.' },
    { n: 4, name: 'Before this',
      what: 'The lessons this one builds on, as links. A lesson that is not written yet says "(coming soon)".',
      tip: 'These are suggestions, not locks: nothing stops you opening any lesson. If a lesson feels too hard, go back to these first.' },
    { n: 5, name: 'After this lesson you can',
      what: 'A short list of things you will be able to do. Each is something you can test yourself on.',
      tip: 'Read it before you start, and read it again at the end: can you do each one without looking?' },
    { n: 6, name: 'Intuition, Math and Code tabs',
      what: 'The same idea at three depths. Intuition uses pictures and everyday examples. Math gives the exact formulas. Code shows how it looks in Python. Tap a tab to switch. Your last choice is remembered on this device and used in later lessons.',
      tip: 'You do not have to read all three. Start with Intuition, and open the others when you want them.' },
    { n: 7, name: 'A widget you can move',
      what: 'An interactive picture: drag a point, move a slider, tap a button. Under it is a caption that describes what it shows, in words.',
      tip: 'Guess what will happen before you move anything. Then check your guess.' },
    { n: 8, name: 'Go deeper',
      what: 'A box that starts closed. Tap its title to open it. It holds derivations, proofs and side stories.',
      tip: 'Optional. Skip it on a first read; the main text never depends on it.' },
    { n: 9, name: 'Common misconception',
      what: 'A red-edged box that states a wrong belief people often hold, then says why it is wrong.',
      tip: 'If the belief sounds right to you, that is exactly why it is in the lesson.' },
    { n: 10, name: 'Check your understanding (quiz)',
      what: 'Tap an answer to get feedback straight away, with an explanation of why. The order of the answers is usually shuffled when the site is built. When you have answered every question, your score is shown and saved on this device. "Try again" lets you go through the quiz again; the best score is kept.',
      tip: 'It is low stakes. The explanations teach more than the score does.' },
    { n: 11, name: 'Key takeaways',
      what: 'About five sentences that sum up the lesson.',
      tip: 'A good test: close the page and try to say each one in your own words.' },
    { n: 12, name: 'Mark complete, and Found a mistake?',
      what: '"Mark lesson as complete" saves a tick on this device (tap again to undo). "Found a mistake? Tell us" opens a pre-filled issue on GitHub, so you can say what is wrong.',
      tip: 'Reporting needs a GitHub account and is entirely optional.' },
    { n: 13, name: 'Previous and Next',
      what: 'Links to the lessons before and after this one. Next skips lessons that are not written yet and goes to the next one that exists. If there is none, a dashed box names the next lesson in the course as coming soon.',
      tip: 'You can also jump anywhere from Course contents or from the Curriculum page.' },
  ];

  let sel = $state(1);
  const cur = $derived(parts.find((p) => p.n === sel)!);
  const go = (d: number) => { sel = ((sel - 1 + d + parts.length) % parts.length) + 1; };
</script>

<div class="widget tour">
  <p class="widget-title">Tap a numbered part of this lesson page</p>
  <p class="widget-hint" style="margin-top:0">A simplified mock-up, drawn in HTML (no screenshot, so it costs almost no data).</p>

  <div class="mock" role="group" aria-label="Mock-up of a lesson page. Thirteen numbered parts.">
    {#snippet part(n: number, label: string)}
      <button type="button" class="hot" class:on={sel === n} aria-pressed={sel === n} aria-label={`Part ${n}: ${parts[n - 1].name}`} data-testid={`hot-${n}`} onclick={() => (sel = n)}>
        <span class="num" aria-hidden="true">{n}</span>
        <span class="lbl" aria-hidden="true">{@html label}</span>
      </button>
    {/snippet}

    {@render part(1, '<b>☰</b> &nbsp; Learnable &nbsp; · &nbsp; Curriculum &nbsp; My progress &nbsp; 🔍 &nbsp; ⚙')}
    {@render part(2, '<span class="small">Part name › module name</span><br><b class="h">Lesson title</b><br><span class="small">P#.# · 15 min · ●○○ Beginner · Reviewed (date)</span>')}
    {@render part(3, '<b>? Why this matters</b><br><span class="small">One sentence, then real uses with lesson IDs</span>')}
    {@render part(4, '<b>Before this:</b> <span class="link">An earlier lesson</span>')}
    {@render part(5, '<b>After this lesson you can</b><br><span class="small">• do a thing you can test • do another</span>')}
    <div class="bar" aria-hidden="true"></div><div class="bar short" aria-hidden="true"></div>
    {@render part(6, '<span class="tabs"><b class="tab on">Intuition</b><span class="tab">Math</span><span class="tab">Code</span></span>')}
    {@render part(7, '<b>⇄ Widget</b> <span class="small">drag, slide or tap</span><br><span class="small">caption: what it shows, in words</span>')}
    {@render part(8, '<b>▸ Go deeper:</b> <span class="small">a derivation (closed)</span>')}
    {@render part(9, '<b>⚠ Common misconception</b>')}
    {@render part(10, '<b>Check your understanding</b><br><span class="small">1. question &nbsp; ○ answer &nbsp; ○ answer</span>')}
    {@render part(11, '<b>Key takeaways</b><br><span class="small">• five short sentences</span>')}
    {@render part(12, '<b class="btnlike">Mark lesson as complete</b> &nbsp; <span class="link">Found a mistake? Tell us</span>')}
    {@render part(13, '<span class="small">← Previous</span> &nbsp; &nbsp; &nbsp; <span class="small">Next →</span>')}
  </div>

  <div class="info" aria-live="polite" data-testid="info">
    <p class="iname"><span class="num2" aria-hidden="true">{cur.n}</span> <strong data-testid="info-name">{cur.name}</strong></p>
    <p>{cur.what}</p>
    <p><strong>Tip:</strong> {cur.tip}</p>
  </div>
  <div class="widget-row">
    <button type="button" class="btn btn-small" onclick={() => go(-1)}>Previous part</button>
    <button type="button" class="btn btn-small" data-testid="next-part" onclick={() => go(1)}>Next part</button>
    <span class="count">Part {sel} of {parts.length}</span>
  </div>
</div>

<style>
  .mock { display: grid; gap: 0.4rem; padding: 0.5rem; border: 2px solid var(--border-strong); border-radius: var(--radius); background: var(--bg); }
  .hot { position: relative; display: block; width: 100%; min-height: 44px; padding: 0.5rem 0.6rem 0.5rem 2.4rem; text-align: left; font: inherit; font-size: 0.88rem; line-height: 1.4; color: var(--text); background: var(--bg-elev); border: 1.5px solid var(--border); border-radius: var(--radius-sm); cursor: pointer; }
  .hot:hover { border-color: var(--accent); }
  .hot.on { border-color: var(--c-value); outline: 2px solid var(--c-value); background: var(--accent-soft); }
  .num { position: absolute; left: 0.5rem; top: 0.5rem; display: inline-grid; place-items: center; width: 1.45rem; height: 1.45rem; border-radius: 50%; background: var(--text); color: var(--bg); font-size: 0.78rem; font-weight: 800; }
  .hot.on .num { background: var(--c-value); }
  .lbl :global(.small) { font-size: 0.78rem; color: var(--text-muted); }
  .lbl :global(.h) { font-size: 1.1rem; }
  .lbl :global(.link) { color: var(--accent); text-decoration: underline; }
  .lbl :global(.btnlike) { display: inline-block; padding: 0.15rem 0.6rem; border-radius: var(--radius-sm); background: var(--accent); color: var(--bg); }
  .lbl :global(.tabs) { display: inline-flex; gap: 0.25rem; }
  .lbl :global(.tab) { padding: 0.15rem 0.6rem; border-radius: var(--radius-sm); color: var(--text-muted); font-weight: 600; }
  .lbl :global(.tab.on) { background: var(--bg-sunken); color: var(--text); box-shadow: var(--shadow); }
  .bar { height: 0.55rem; border-radius: 3px; background: var(--bg-sunken); margin: 0.1rem 0.4rem; }
  .bar.short { width: 60%; }
  .info { margin-top: 0.7rem; padding: 0.6rem 0.8rem; border-radius: var(--radius-sm); background: var(--bg-sunken); font-size: 0.95rem; }
  .info p { margin: 0 0 0.4rem; }
  .iname { font-size: 1.02rem; }
  .num2 { display: inline-grid; place-items: center; width: 1.5rem; height: 1.5rem; border-radius: 50%; background: var(--c-value); color: var(--bg); font-size: 0.8rem; font-weight: 800; margin-right: 0.3rem; }
  .count { font-size: 0.9rem; color: var(--text-muted); margin-left: auto; }
</style>
