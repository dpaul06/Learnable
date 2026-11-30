<script lang="ts">
  // P0.1: place example systems into the nested circles (not AI / AI only / ML / deep learning).
  // Works by tap (pick a system, tap a zone in the picture or a zone button) and by keyboard (buttons).
  type Zone = 'none' | 'ai' | 'ml' | 'dl';
  type Sys = { name: string; zone: Zone; why: string; hint: string };

  const zones: { id: Zone; label: string; short: string }[] = [
    { id: 'none', label: 'Not AI', short: 'Not AI' },
    { id: 'ai', label: 'AI, but not machine learning', short: 'AI only' },
    { id: 'ml', label: 'Machine learning, but not deep learning', short: 'ML only' },
    { id: 'dl', label: 'Deep learning', short: 'Deep learning' },
  ];
  const order: Zone[] = ['none', 'ai', 'ml', 'dl'];

  const systems: Sys[] = [
    {
      name: 'A chess program whose rules and scoring formula were all written by hand',
      zone: 'ai',
      why: 'Programmers wrote every rule and number, and nothing is learned from data. Looking ahead through possible moves is a classic AI technique. So it is AI, but not machine learning.',
      hint: 'Ask: did this program learn anything from data, or did people write all of it?',
    },
    {
      name: 'An expert system: if-then rules written by doctors to suggest a diagnosis',
      zone: 'ai',
      why: 'Expert systems were a major kind of AI in the 1980s. Their knowledge is typed in as rules by people, not learned from data. AI, but not machine learning.',
      hint: 'Who supplied the rules: the data or the doctors?',
    },
    {
      name: 'A spam filter that learns a score for each word from labelled emails',
      zone: 'ml',
      why: 'It learns from examples (emails labelled spam or not spam). Its model is just a table of word scores, with no layers of neurons, so it is machine learning but not deep learning.',
      hint: 'It learns from data. Is its model a many-layered neural network, or just a table of numbers?',
    },
    {
      name: 'A house-price predictor: a straight line fitted to past sales',
      zone: 'ml',
      why: 'A line fitted to data is learning from examples: the slope and offset are found from the data. It is not a neural network at all, so it is machine learning but not deep learning.',
      hint: 'The line is fitted to data. Is it a deep neural network?',
    },
    {
      name: 'A single artificial neuron (a perceptron) learning to separate two groups',
      zone: 'ml',
      why: 'It learns its weights from examples, so it is machine learning. But it has just one neuron and no hidden layers. "Deep" means many layers, so it is not deep learning.',
      hint: 'It does learn. But count the layers: is it deep?',
    },
    {
      name: 'A face recognizer built from a deep convolutional neural network',
      zone: 'dl',
      why: 'A neural network with many layers that learns its own features (edges, then parts, then faces) from many example images. That is deep learning, which is a kind of machine learning, which is a kind of AI.',
      hint: 'It is a many-layered neural network. Which circle is the smallest one?',
    },
    {
      name: 'A chatbot powered by a large language model (LLM)',
      zone: 'dl',
      why: 'LLMs are very large neural networks with many layers. They are deep learning, and they sit inside machine learning and AI too.',
      hint: 'LLMs are built from neural networks with many layers.',
    },
    {
      name: 'An image generator that turns a text prompt into a picture',
      zone: 'dl',
      why: 'Today\'s popular image generators are built from large, many-layered neural networks, so they are deep learning. "Generative" says what a system does (create new content), not how it is built.',
      hint: 'Popular image generators use large many-layered neural networks.',
    },
    {
      name: 'A calculator app adding up a shopping bill',
      zone: 'none',
      why: 'It does exact arithmetic, step by step, the same way every time. Nobody would call that intelligent behaviour, so it is not AI. (Some cases are genuinely borderline; see the box "Is there one official definition of AI?" further down.)',
      hint: 'It only does exact arithmetic it was told to do. Is that intelligent behaviour?',
    },
  ];

  // Where to draw the numbered dot for each zone (viewBox 0 0 320 320).
  const slots: Record<Zone, [number, number][]> = {
    none: [[26, 26], [294, 26], [26, 294], [294, 294]],
    ai: [[92, 78], [160, 70], [228, 78], [62, 124]],
    ml: [[108, 158], [160, 152], [212, 158], [70, 190]],
    dl: [[128, 256], [160, 256], [192, 256], [144, 284]],
  };

  let selected = $state<number | null>(null);
  let placed = $state<Record<number, boolean>>({});
  let firstTry = $state<Record<number, boolean>>({});
  let wrongOnce = $state<Record<number, boolean>>({});
  let flash = $state<Zone | null>(null);
  let message = $state<{ cls: string; text: string }>({ cls: '', text: 'Pick a system from the list, then tap where it belongs: in the picture or on a button.' });

  const nPlaced = $derived(Object.keys(placed).length);
  const nFirst = $derived(Object.keys(firstTry).length);

  function pick(i: number) {
    selected = i;
    if (placed[i]) {
      message = { cls: 'good', text: `${i + 1}. ${systems[i].name}: ${zoneLabel(systems[i].zone)}. ${systems[i].why}` };
    } else {
      message = { cls: '', text: `Selected number ${i + 1}. Where does it belong?` };
    }
  }
  const zoneLabel = (z: Zone) => zones.find((x) => x.id === z)!.label;

  function choose(z: Zone) {
    flash = z;
    if (selected === null) {
      message = { cls: 'warn', text: 'Pick a system from the list first.' };
      return;
    }
    const i = selected;
    const s = systems[i];
    if (placed[i]) {
      message = { cls: '', text: `Already placed. ${s.why}` };
      return;
    }
    if (z === s.zone) {
      placed[i] = true;
      if (!wrongOnce[i]) firstTry[i] = true;
      message = { cls: 'good', text: `Correct: ${zoneLabel(z)}. ${s.why}` };
    } else {
      wrongOnce[i] = true;
      const dir = order.indexOf(z) > order.indexOf(s.zone) ? 'Too far in.' : 'Not far enough in.';
      message = { cls: 'bad', text: `Not quite. ${dir} ${s.hint} Try again.` };
    }
  }

  function reset() {
    selected = null; placed = {}; firstTry = {}; wrongOnce = {}; flash = null;
    message = { cls: '', text: 'Pick a system from the list, then tap where it belongs.' };
  }

  // Slot index of system i inside its zone (by list order).
  const slotOf = (i: number) => systems.slice(0, i).filter((s) => s.zone === systems[i].zone).length;
  const dotFill: Record<Zone, string> = { none: 'var(--c-neutral)', ai: 'var(--c-grad)', ml: 'var(--c-value)', dl: 'var(--c-second)' };
</script>

<div class="widget sort-widget">
  <p class="widget-title">Where does each system belong?</p>

  <ol class="chips" aria-label="Example systems">
    {#each systems as s, i (i)}
      <li>
        <button type="button" class="chip" class:sel={selected === i} class:done={placed[i]} aria-pressed={selected === i} onclick={() => pick(i)}>
          <span class="num">{i + 1}</span>
          <span class="txt">{s.name}</span>
          {#if placed[i]}<span class="tag">{zones.find((z) => z.id === s.zone)!.short}</span>{/if}
        </button>
      </li>
    {/each}
  </ol>

  <p class="picked" aria-live="off">{selected === null ? 'No system selected yet.' : `Selected: ${selected + 1}. ${systems[selected].name}`}</p>

  <div class="square">
    <svg viewBox="0 0 320 320" role="img" aria-label="Nested circles. The outside is not AI. Inside the biggest circle is AI. Inside it is machine learning. Inside that is deep learning. Placed systems appear as numbered dots.">
      <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
      <rect x="0" y="0" width="320" height="320" class="z none" class:flash={flash === 'none'} onclick={() => choose('none')} />
      <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
      <circle cx="160" cy="160" r="150" class="z ai" class:flash={flash === 'ai'} onclick={() => choose('ai')} />
      <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
      <circle cx="160" cy="210" r="100" class="z ml" class:flash={flash === 'ml'} onclick={() => choose('ml')} />
      <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
      <circle cx="160" cy="250" r="60" class="z dl" class:flash={flash === 'dl'} onclick={() => choose('dl')} />
      <g class="labels" aria-hidden="true">
        <text x="160" y="30" text-anchor="middle">Artificial intelligence</text>
        <text x="160" y="130" text-anchor="middle">Machine learning</text>
        <text x="160" y="214" text-anchor="middle">Deep learning</text>
        <text x="62" y="304" text-anchor="start" class="out">Not AI</text>
      </g>
      {#each systems as s, i (i)}
        {#if placed[i]}
          {@const p = slots[s.zone][slotOf(i)]}
          <g class="dot" aria-hidden="true">
            <circle cx={p[0]} cy={p[1]} r="12" fill={dotFill[s.zone]} />
            <text x={p[0]} y={p[1] + 4.5} text-anchor="middle">{i + 1}</text>
          </g>
        {/if}
      {/each}
    </svg>
  </div>

  <div class="widget-row zones" role="group" aria-label="Choose a zone for the selected system">
    {#each zones as z (z.id)}
      <button type="button" class="btn btn-small" onclick={() => choose(z.id)}>{z.label}</button>
    {/each}
  </div>

  <p class={`status ${message.cls}`} aria-live="polite">{message.text}</p>
  <div class="widget-row">
    <span class="score">Placed {nPlaced} of {systems.length}{nPlaced > 0 ? ` (${nFirst} right on the first try)` : ''}</span>
    <button type="button" class="btn btn-small" onclick={reset}>Start over</button>
  </div>
</div>

<style>
  .chips { list-style: none; margin: 0 0 0.75rem; padding: 0; display: grid; gap: 0.4rem; }
  .chip {
    display: flex; align-items: center; gap: 0.6rem; width: 100%; min-height: 44px; padding: 0.4rem 0.6rem; text-align: left;
    border: 1px solid var(--border-strong); border-radius: var(--radius-sm); background: var(--bg-elev); color: var(--text); font: inherit; font-size: 0.9rem; cursor: pointer;
  }
  .chip.sel { border-color: var(--accent); outline: 2px solid var(--accent); }
  .chip.done { background: color-mix(in srgb, var(--c-good) 10%, var(--bg-elev)); }
  .num { flex: none; width: 1.6rem; height: 1.6rem; border-radius: 50%; background: var(--bg-sunken); display: grid; place-items: center; font-weight: 700; font-size: 0.85rem; }
  .txt { flex: 1; }
  .tag { flex: none; font-size: 0.75rem; font-weight: 700; color: var(--c-good); }
  .picked { margin: 0.2rem 0.25rem 0.5rem; font-size: 0.9rem; font-weight: 600; }
  .square { max-width: 380px; margin: 0 auto; }
  svg { display: block; width: 100%; height: auto; overflow: hidden; }
  .z { cursor: pointer; stroke: var(--border-strong); stroke-width: 1.5; }
  .z.none { fill: var(--bg-sunken); stroke: none; }
  .z.ai { fill: color-mix(in srgb, var(--c-grad) 16%, var(--bg-elev)); }
  .z.ml { fill: color-mix(in srgb, var(--c-value) 22%, var(--bg-elev)); }
  .z.dl { fill: color-mix(in srgb, var(--c-second) 24%, var(--bg-elev)); }
  .z.flash { stroke: var(--text); stroke-width: 3; }
  .labels text { font-size: 13px; font-weight: 700; fill: var(--text); pointer-events: none; }
  .labels .out { fill: var(--text-muted); }
  .dot { pointer-events: none; }
  .dot text { font-size: 13px; font-weight: 800; fill: #fff; }
  .zones .btn { flex: 1 1 8rem; }
  .score { font-size: 0.9rem; color: var(--text-muted); margin-right: auto; }
</style>
