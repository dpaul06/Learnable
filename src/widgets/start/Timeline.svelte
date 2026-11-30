<script lang="ts">
  // P0.1: a vertical, scrollable timeline of AI from 1950, with the two "AI winters" marked as bands.
  type Kind = 'idea' | 'win' | 'tool';
  type Ev = { year: string; title: string; short: string; more: string; kind: Kind } | { winter: true; year: string; title: string; short: string; more: string };

  const kindLabel: Record<Kind, string> = { idea: 'Idea', win: 'Milestone', tool: 'Ingredient' };

  const events: Ev[] = [
    { year: '1950', title: 'Turing asks "Can machines think?"', kind: 'idea',
      short: 'Alan Turing publishes "Computing Machinery and Intelligence" in the journal Mind.',
      more: 'He proposes replacing the vague question "Can machines think?" with a test he calls the imitation game, now often called the Turing test: could a machine, answering written questions, be mistaken for a person? The words "artificial intelligence" had not been coined yet.' },
    { year: '1956', title: 'The Dartmouth workshop names the field', kind: 'idea',
      short: 'A summer research project at Dartmouth College, proposed in 1955 by John McCarthy, Marvin Minsky, Nathaniel Rochester and Claude Shannon.',
      more: 'The 1955 proposal used the phrase "artificial intelligence"; McCarthy is usually credited with the name. The workshop is widely seen as the start of AI as a research field. The proposal planned a two-month study by ten people. It was optimistic about how quickly progress would come.' },
    { year: '1958', title: 'Rosenblatt\'s perceptron', kind: 'idea',
      short: 'Frank Rosenblatt describes the perceptron: a simple artificial neuron whose connection strengths are adjusted from examples.',
      more: 'It is an early example of a machine that learns from data instead of being given rules. A single perceptron can only separate data with a straight line. You will build one in P4.1.' },
    { year: '1959', title: 'Samuel\'s checkers program learns', kind: 'win',
      short: 'Arthur Samuel (IBM) publishes studies of a checkers program that improves with experience.',
      more: 'His paper reports that a computer can be programmed to learn to play a better game of checkers than the person who wrote the program. He is credited with popularizing the term "machine learning".' },
    { year: '1969', title: 'Perceptrons: the limits of one layer', kind: 'idea',
      short: 'Marvin Minsky and Seymour Papert publish a book analysing what single-layer perceptrons cannot compute, such as XOR.',
      more: 'The result is about single layers. The book was widely read as bad news for neural networks in general, and many link it to the fall in neural-network research that followed. Networks with several layers were not ruled out, but nobody yet had a widely used method to train them.' },
    { winter: true, year: 'About 1974 to 1980', title: 'First AI winter', short: 'Funding and enthusiasm fall.',
      more: 'In 1973 a report by Sir James Lighthill criticised AI for failing to reach its "grandiose objectives", and UK support was cut back sharply. Around the same time US government funding for academic AI was also reduced. Dates differ between historians. The pattern is the lesson: promises ran ahead of results, and money followed.' },
    { year: 'Early 1980s', title: 'Expert systems boom', kind: 'idea',
      short: 'Companies buy AI systems built from if-then rules written by human experts.',
      more: 'Expert systems are AI without machine learning: people typed in the knowledge. They were commercially popular for a time, but they were costly to build and to keep up to date.' },
    { year: '1986', title: 'Backpropagation is popularized', kind: 'tool',
      short: 'David Rumelhart, Geoffrey Hinton and Ronald Williams publish "Learning representations by back-propagating errors" in Nature.',
      more: 'Backpropagation works out how much each weight in a many-layered network contributed to the error, so that a training method such as gradient descent can nudge it. It was not invented in 1986: earlier versions exist. This paper showed that it could make networks learn useful internal features, and it made the method widely known. You will learn it in P4.7 and P4.8.' },
    { winter: true, year: 'About late 1980s to mid-1990s', title: 'Second AI winter', short: 'The expert-system boom ends.',
      more: 'Expert systems proved expensive to maintain, and the special-purpose computers many of them ran on were overtaken by cheaper general-purpose machines. Funding fell again. Neural-network and machine-learning research did continue through both winters, mostly in smaller groups.' },
    { year: '1989 to 1998', title: 'LeNet reads handwriting', kind: 'win',
      short: 'Yann LeCun and colleagues train convolutional neural networks with backpropagation to read handwritten digits (1989) and, in LeNet-5, documents such as bank cheques (1998).',
      more: 'A real, working deep-learning system, years before the boom. The 1989 work read handwritten zip-code digits from the US Postal Service. Convolutional networks are the subject of Part 5.' },
    { year: '1997', title: 'Deep Blue beats the world chess champion', kind: 'win',
      short: 'IBM\'s Deep Blue defeats Garry Kasparov, 3.5 to 2.5, in a six-game match.',
      more: 'A landmark for AI, won with special-purpose hardware and very large amounts of search through possible moves.' },
    { year: '2009', title: 'ImageNet', kind: 'tool',
      short: 'A large, labelled image dataset is presented at the CVPR conference.',
      more: 'ImageNet gave researchers a big, shared set of labelled pictures. From 2010 it was used for a yearly contest, the ImageNet Large Scale Visual Recognition Challenge. ImageNet has since grown to over 14 million labelled images. The contest used a 1,000-class subset with about 1.28 million training images.' },
    { year: '2012', title: 'AlexNet wins ImageNet', kind: 'win',
      short: 'Alex Krizhevsky, Ilya Sutskever and Geoffrey Hinton\'s deep network, trained on GPUs, wins the 2012 contest by a wide margin.',
      more: 'Its top-5 error was 15.3%, against 26.2% for the second-best entry. Many people treat this as the moment deep learning took off in computer vision.' },
    { year: '2016', title: 'AlphaGo beats Lee Sedol at Go', kind: 'win',
      short: 'DeepMind\'s AlphaGo wins 4 games to 1 against Lee Sedol in Seoul (March 2016).',
      more: 'Go has far too many positions to search like chess. AlphaGo combined deep neural networks, which learned from human games and from playing itself, with search.' },
    { year: '2017', title: 'The Transformer', kind: 'tool',
      short: 'Researchers at Google publish "Attention Is All You Need", introducing the Transformer.',
      more: 'A network design built on attention instead of recurrence. It trains well on GPUs and is the basis of most of today\'s large language models. You will build one in Part 7.' },
    { year: '2022', title: 'ChatGPT reaches the public', kind: 'win',
      short: 'On 30 November 2022 OpenAI releases ChatGPT, a chatbot built on a large language model, as a free research preview.',
      more: 'Large language models existed before it. What changed was that millions of people could try one in a chat window. Where things go next is not something this timeline can tell you: the field moves fast, and parts of this lesson will date.' },
  ];

  let open = $state<Record<number, boolean>>({});

  // Fade items in as they scroll into view. Everything is visible without JavaScript or with reduced motion.
  function reveal(node: HTMLElement) {
    if (typeof IntersectionObserver === 'undefined' || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const items = [...node.querySelectorAll<HTMLElement>('.ev')];
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) if (e.isIntersecting) { (e.target as HTMLElement).classList.remove('hid'); io.unobserve(e.target); }
    }, { threshold: 0.15 });
    for (const el of items) {
      if (el.getBoundingClientRect().top > window.innerHeight) { el.classList.add('hid'); io.observe(el); }
    }
    return () => io.disconnect();
  }
</script>

<div class="widget timeline-widget">
  <p class="widget-title">AI from 1950 to today (scroll down; tap an event for more)</p>
  <ol class="tl" {@attach reveal}>
    {#each events as e, i (i)}
      {#if 'winter' in e}
        <li class="ev winter">
          <button type="button" class="head" aria-expanded={!!open[i]} onclick={() => (open[i] = !open[i])}>
            <span class="snow" aria-hidden="true">❄</span>
            <span class="body"><span class="yr">{e.year}</span><span class="ttl">{e.title}</span><span class="sh">{e.short}</span></span>
          </button>
          {#if open[i]}<p class="more">{e.more}</p>{/if}
        </li>
      {:else}
        <li class={`ev ${e.kind}`}>
          <span class="pin" aria-hidden="true"></span>
          <button type="button" class="head" aria-expanded={!!open[i]} onclick={() => (open[i] = !open[i])}>
            <span class="body"><span class="yr">{e.year} <span class="kind">{kindLabel[e.kind]}</span></span><span class="ttl">{e.title}</span><span class="sh">{e.short}</span></span>
          </button>
          {#if open[i]}<p class="more">{e.more}</p>{/if}
        </li>
      {/if}
    {/each}
  </ol>
  <p class="widget-hint">Blue-edged cards are ideas, green are milestones, orange are ingredients (data, methods) that later systems relied on. Shaded cards with a snowflake are the "AI winters": periods when interest and funding fell. Each label is also written in words, so colour is not needed.</p>
</div>

<style>
  .tl { list-style: none; margin: 0; padding: 0 0 0 1.6rem; position: relative; }
  .tl::before { content: ''; position: absolute; left: 0.55rem; top: 0.5rem; bottom: 0.5rem; width: 3px; background: var(--border-strong); border-radius: 2px; }
  .ev { position: relative; margin: 0 0 0.6rem; transition: opacity 0.4s, transform 0.4s; }
  .ev.hid { opacity: 0; transform: translateY(12px); }
  .pin { position: absolute; left: -1.62rem; top: 0.9rem; width: 14px; height: 14px; border-radius: 50%; background: var(--bg-elev); border: 3px solid var(--c-value); }
  .ev.win .pin { border-color: var(--c-good); }
  .ev.tool .pin { border-color: var(--c-grad); }
  .head { display: flex; gap: 0.5rem; width: 100%; text-align: left; padding: 0.55rem 0.7rem; min-height: 44px; font: inherit; color: var(--text); background: var(--bg-elev); border: 1px solid var(--border); border-left-width: 4px; border-radius: var(--radius-sm); cursor: pointer; }
  .ev.idea .head { border-left-color: var(--c-value); }
  .ev.win .head { border-left-color: var(--c-good); }
  .ev.tool .head { border-left-color: var(--c-grad); }
  .winter .head { background: color-mix(in srgb, var(--c-neutral) 16%, var(--bg-elev)); border-left-color: var(--c-neutral); border-style: dashed; border-left-style: solid; }
  .snow { font-size: 1.3rem; line-height: 1.2; }
  .body { display: grid; gap: 0.1rem; }
  .yr { font-weight: 800; font-size: 0.85rem; color: var(--text-muted); }
  .kind { font-weight: 600; margin-left: 0.4rem; padding: 0 0.4rem; border: 1px solid var(--border-strong); border-radius: 999px; font-size: 0.72rem; }
  .ttl { font-weight: 700; }
  .sh { font-size: 0.9rem; color: var(--text); }
  .more { margin: 0.3rem 0.2rem 0.2rem; padding: 0.5rem 0.7rem; font-size: 0.9rem; background: var(--bg-sunken); border-radius: var(--radius-sm); }
  @media (prefers-reduced-motion: reduce) { .ev { transition: none; } }
</style>
