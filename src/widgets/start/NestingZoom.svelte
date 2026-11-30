<script lang="ts">
  // P0.1: a Venn-style picture that zooms in: AI > machine learning > deep learning > LLMs.
  import { Tween } from 'svelte/motion';

  const circles = [
    { id: 'ai', name: 'Artificial intelligence', r: 150, fill: 'var(--c-grad)' },
    { id: 'ml', name: 'Machine learning', r: 100, fill: 'var(--c-value)' },
    { id: 'dl', name: 'Deep learning', r: 60, fill: 'var(--c-second)' },
    { id: 'llm', name: 'LLMs', r: 30, fill: 'var(--c-good)' },
  ];
  const levels = [
    { tab: 'AI', scale: 1, title: 'Artificial intelligence (AI)', text: 'The broad goal: computer systems that do things we would call intelligent when a person does them, such as playing chess, recognizing speech or writing text. It includes systems built entirely from hand-written rules.' },
    { tab: 'ML', scale: 1.5, title: 'Machine learning (ML)', text: 'A way of building AI: instead of writing the rules, you give the computer examples (data) and it finds the pattern itself. Everything inside this circle learns from data. Not all AI does.' },
    { tab: 'DL', scale: 2.5, title: 'Deep learning (DL)', text: 'Machine learning that uses neural networks with many layers. The layers learn their own features: no one tells the network to look for edges, then eyes, then faces. It is one kind of machine learning, not the only kind.' },
    { tab: 'LLMs', scale: 5, title: 'Large language models (LLMs)', text: 'Very large deep-learning models, usually built on the Transformer design, trained on huge amounts of text to predict what comes next, then usually tuned further to follow instructions. Chatbots such as ChatGPT run on LLMs. "Generative AI" is the wider family of systems that create new text, images or audio. Today most are deep learning, but "generative" says what a system does, not how it is built, so it is not a circle of its own.' },
  ];

  let level = $state(0);
  const reduce = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const s = new Tween(1, { duration: reduce ? 0 : 600 });
  function go(i: number) {
    level = Math.max(0, Math.min(levels.length - 1, i));
    s.set(levels[level].scale);
  }

  // Circles are tangent at the bottom of the picture (y = 310), so zooming about that point keeps them nested.
  const geo = $derived(circles.map((c) => {
    const r = c.r * s.current;
    return { ...c, rr: r, cy: 310 - r, labelY: 310 - 2 * r + 20 };
  }));
  const inside = $derived(levels.slice(0, level + 1).map((l) => l.tab).join(' › '));
</script>

<div class="widget zoom-widget">
  <p class="widget-title">Zoom in: each circle sits inside the one before</p>
  <div class="square">
    <svg viewBox="0 0 320 320" role="img" aria-label={`Nested circles: AI contains machine learning, which contains deep learning, which contains large language models. Zoomed to: ${levels[level].title}.`}>
      {#each geo as c (c.id)}
        <circle cx="160" cy={c.cy} r={c.rr} fill={`color-mix(in srgb, ${c.fill} 22%, var(--bg-elev))`} stroke="var(--border-strong)" stroke-width="1.5" />
      {/each}
      {#each geo as c (c.id)}
        {#if c.rr >= 40 && c.labelY > 14 && c.labelY < 300}
          <text x="160" y={c.labelY} text-anchor="middle" class="lbl">{c.name}</text>
        {/if}
      {/each}
    </svg>
  </div>
  <div class="widget-row steps" role="group" aria-label="Zoom level">
    {#each levels as l, i (i)}
      <button type="button" class="btn btn-small" class:btn-primary={level === i} aria-pressed={level === i} onclick={() => go(i)}>{l.tab}</button>
    {/each}
  </div>
  <div class="widget-row">
    <button type="button" class="btn btn-small" disabled={level === 0} onclick={() => go(level - 1)}>Zoom out</button>
    <button type="button" class="btn btn-small btn-primary" disabled={level === levels.length - 1} onclick={() => go(level + 1)}>Zoom in</button>
  </div>
  <p class="nest" aria-live="polite"><strong>You are inside:</strong> <span class="where">{inside}</span></p>
  <p class="desc"><strong>{levels[level].title}.</strong> {levels[level].text}</p>
</div>

<style>
  .square { max-width: 380px; margin: 0 auto; }
  svg { display: block; width: 100%; height: auto; overflow: hidden; border-radius: var(--radius-sm); }
  .lbl { font-size: 14px; font-weight: 700; fill: var(--text); }
  .steps .btn { flex: 1 1 4rem; }
  .nest { margin: 0.7rem 0.25rem 0; font-size: 0.95rem; }
  .desc { margin: 0.4rem 0.25rem 0; font-size: 0.95rem; }
</style>
