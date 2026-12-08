// P10.B1: stage-by-stage numbers published by three open pretraining-data pipelines, with the source of every number.
// Nothing here is mixed between pipelines. Example documents are written for this lesson (none is scraped text).

export type Stage = {
  id: string;
  name: string;
  /** share of the pipeline's start that is removed at this stage, as printed in the source (percent), or null if not published */
  removed: number | null;
  /** share of the pipeline's start that is left after this stage, as printed in the source (percent), or null */
  left: number | null;
  /** how to read the number, shown next to it */
  unit: string;
  what: string;
  exampleLabel?: string;
  example?: string;
  exampleWhy?: string;
  note?: string;
};

export type Pipeline = {
  id: 'rw' | 'fw' | 'dolma';
  button: string;
  title: string;
  /** true when `left` is a running total from the start, false when each stage is measured on its own input */
  cumulative: boolean;
  source: string;
  intro: string;
  stages: Stage[];
};

const MIX: Stage = {
  id: 'mix',
  name: 'Mixture with other sources',
  removed: null,
  left: null,
  unit: '',
  what: 'Not a filter. The cleaned web text becomes one ingredient. Books, code, papers and encyclopedias are cleaned separately, and training draws from each source with a chosen weight. The weights are not the sizes: see the mixture section below the widget.',
  note: 'RefinedWeb’s authors say they intend it to be used as part of an aggregate dataset along with curated corpora (Penedo et al. 2023, section 3.1).',
};

export const PIPELINES: Pipeline[] = [
  {
    id: 'rw',
    button: 'RefinedWeb',
    title: 'RefinedWeb (Penedo et al. 2023)',
    cumulative: true,
    source: 'Penedo et al. 2023, “The RefinedWeb dataset for Falcon LLM” (arXiv 2306.01116), Figure 2 and section 3. Figure 2 measures documents up to language identification and tokens after that.',
    intro: 'English web data from Common Crawl. The bar is the share of the original Common Crawl that is left, as printed in Figure 2 of the paper.',
    stages: [
      { id: 'cc', name: 'Common Crawl', removed: null, left: 100, unit: 'start', what: 'The starting point: pages from Common Crawl, a public web archive. The raw crawl comes as WARC files (the raw HTML response), and preprocessed WET files (plain text) also exist. This pipeline reads the WARC files.' },
      { id: 'url', name: 'URL filtering', removed: 2.24, left: 97.76, unit: 'of the crawl', what: 'A blocklist of 4.6 million domains plus a score from words in the address. It targets fraudulent and adult sites and looks only at the address, before any heavy processing.', exampleLabel: 'Example address', example: 'http://cheap-pills-casino.example/win-big', exampleWhy: 'Dropped from its address alone. No page text is read.' },
      { id: 'ext', name: 'Text extraction', removed: 1.49, left: 96.31, unit: 'of the previous stage', what: 'The HTML is turned into main text with the trafilatura library: menus, headers, footers and ads are dropped. The authors started from WARC and not WET files because the WET files still held navigation menus and ads.', exampleLabel: 'Before and after', example: 'Before: <nav>Home | Shop</nav> <h1>Repotting a cactus</h1> <p>Use a pot only a little larger.</p> <footer>We use cookies</footer>\nAfter: Repotting a cactus. Use a pot only a little larger.', exampleWhy: 'Most of the page is kept as text; the menu and footer are not.' },
      { id: 'lang', name: 'Language identification', removed: 50.66, left: 47.51, unit: 'of the previous stage', what: 'A fastText classifier (from CCNet, 176 languages) gives each document a language score. Documents whose top score is below 0.65 are removed, and because this dataset is English-only, documents in other languages go too. The paper says low scores usually mean pages without natural text, and that this step removes most of the documents dropped before filtering.', exampleLabel: 'Example text', example: 'Les cactus aiment la lumière et ont besoin de peu d’eau.', exampleWhy: 'Top language is French, so it leaves an English-only set (a multilingual set would keep it).' },
      { id: 'rep', name: 'Repetition removal', removed: 24.28, left: 35.97, unit: 'of the previous stage', what: 'Documents with too many repeated lines, paragraphs or n-grams are removed, using the heuristics of Rae et al. (2021). Doing this early is cheaper than leaving it to deduplication.', exampleLabel: 'Example text', example: 'Click here. Click here. Click here. Click here. Click here. Click here.', exampleWhy: 'Nearly all of it is one repeated sentence.' },
      { id: 'doc', name: 'Document-wise filtering', removed: 16.19, left: 30.15, unit: 'of the previous stage', what: 'Quality heuristics from Rae et al. (2021) remove outliers in length, symbol-to-word ratio and similar measures. They aim at machine-generated spam made of keyword lists, boilerplate or strings of special characters.', exampleLabel: 'Example text', example: 'cheap shoes best shoes buy shoes online shoes sale discount shoes …', exampleWhy: 'A keyword list with no real sentences. Try this kind of text in the filter playground below.' },
      { id: 'line', name: 'Line-wise corrections', removed: 22.59, left: 23.34, unit: 'of the previous stage', what: 'Lines such as calls to action, navigation buttons and social counters are removed from inside documents. If these corrections remove more than 5% of a document, the whole document is dropped. The result is called RW-Filtered.', exampleLabel: 'Example line', example: 'Share on Facebook 3 likes', exampleWhy: 'A good article can contain this line. The line goes, the article stays.' },
      { id: 'fuzzy', name: 'Fuzzy deduplication', removed: 37.88, left: 14.5, unit: 'of the previous stage', what: 'MinHash over word 5-grams finds near-duplicate documents (templated pages, licences with a few words changed, repeated SEO text). One document per cluster is kept. Settings: 9,000 hashes per document in 450 groups of 20.', exampleLabel: 'Two documents', example: 'Orders over 50 dollars get free delivery. Contact us by email.\nOrders over 40 dollars get free delivery. Contact us by phone.', exampleWhy: 'Similar, not identical. Whether a pair like this is flagged depends on its Jaccard similarity: see the tool below.' },
      { id: 'exact', name: 'Exact deduplication', removed: 18.47, left: 11.67, unit: 'of the previous stage', what: 'Exact substring matching with a suffix array removes any span of more than 50 consecutive tokens that appears word for word elsewhere (the tool of Lee et al. 2022). It cuts spans out of documents. Across Common Crawl dumps, URLs seen again are also removed.', exampleLabel: 'Example span', example: 'This text may be copied and shared provided that this notice stays with every copy … (60 tokens)', exampleWhy: 'A notice that sits inside thousands of different pages is cut out of each of them.', note: 'The two printed numbers do not multiply exactly: 14.50 × (1 − 0.1847) is 11.82, and the figure prints 11.67.' },
      MIX,
    ],
  },
  {
    id: 'fw',
    button: 'FineWeb',
    title: 'FineWeb (Penedo et al. 2024)',
    cumulative: true,
    source: 'Penedo et al. 2024, “The FineWeb datasets” (arXiv 2406.17557), sections 3.3 to 3.7 and appendix E. Sizes are in GPT-2 tokens, rounded as the paper rounds them (“roughly 36 trillion”, “20 trillion”, “15 trillion”). The percentages below are computed from those rounded sizes.',
    intro: '96 Common Crawl snapshots. The paper does not give a size for the raw crawl, so the bar starts at the output of its base filtering: about 36 trillion tokens.',
    stages: [
      { id: 'base', name: 'Base filtering', removed: null, left: 100, unit: 'about 36 trillion tokens', what: 'Text extracted from WARC files (not WET), then a URL blocklist for adult content, a fastText English filter (score at least 0.65) and the quality and repetition filters of Gopher with their original thresholds. The paper reports the output size (about 36 trillion tokens), not the size before.', note: 'Starting size shown as 100% here; the share removed by this step is not reported.' },
      { id: 'dedup', name: 'MinHash deduplication, one snapshot at a time', removed: 44.4, left: 55.6, unit: 'of the 36T tokens', what: 'Word 5-grams, 112 hashes in 14 groups of 8, aimed at documents at least 75% similar. Each of the 96 snapshots is deduplicated on its own. Sizes are rounded as the paper rounds them. Deduplicating across all snapshots at once left 4 trillion tokens and gave a model that scored far below one trained on RefinedWeb, so the authors did not use it.', exampleLabel: 'What the authors found', example: 'In the oldest crawl they tested, the data kept by global deduplication (10% of it) was of worse quality than the 90% it removed.', exampleWhy: 'More deduplication is not always better: it can remove the good copy and keep the junk.' },
      { id: 'c4', name: 'C4 filters and three custom filters', removed: 25, left: 41.7, unit: 'of the 20T tokens', what: 'Some C4 filters, then three filters the authors designed: lines ending in punctuation, characters in duplicated lines, and very short lines. In an ablation on one crawl the three custom filters together removed about 22% of tokens. The final dataset is 15 trillion tokens.', note: 'Percentages computed from the rounded sizes 20T and 15T.' },
      { id: 'pii', name: 'PII anonymisation (at release)', removed: null, left: null, unit: '', what: 'For the public release, email addresses and public IP addresses are anonymised. The paper does not report how many tokens this changes.' },
      MIX,
    ],
  },
  {
    id: 'dolma',
    button: 'Dolma (web)',
    title: 'Dolma web pipeline (Soldaini et al. 2024)',
    cumulative: false,
    source: 'Soldaini et al. 2024, “Dolma” (arXiv 2402.00159), section 5. Each number is what the paper reports for that stage, in the unit named next to it. The units differ (bytes, documents, characters, paragraphs), so the stages cannot be multiplied into one total.',
    intro: 'The web part of Dolma, built from 25 Common Crawl snapshots (2020-05 to 2023-06). Each bar shows only what that one stage removed, in the unit the paper uses.',
    stages: [
      { id: 'ccnet', name: 'CCNet: language ID and paragraph dedup', removed: 84.2, left: null, unit: 'of the bytes (175.1 TB to 27.7 TB)', what: 'The CCNet pipeline keeps pages with an English score of at least 0.5 (this alone removed 61.7% of the bytes) and removes paragraphs that are repeated within groups of shards (about 70% of paragraphs, mostly headers and navigation).' },
      { id: 'url', name: 'Exact URL deduplication', removed: 53.2, left: null, unit: 'of the documents', what: 'Keeps one document per URL, which removes re-crawls of the same page. It is cheap, so it runs first.' },
      { id: 'docdup', name: 'Exact document deduplication', removed: 14.9, left: null, unit: 'of the URL-deduplicated documents', what: 'Removes identical pages with different URLs (for example the same news article on several sites), including empty documents.' },
      { id: 'quality', name: 'Quality filters', removed: 22.73, left: null, unit: 'of the characters, one rule (C4 NoPunc)', what: 'The Gopher rules (alone they tagged 15.23% of the characters) plus “C4 NoPunc”, a document-level variant of a C4 rule (22.73%). The main text says it drops paragraphs that do not end in punctuation; the appendix says it drops a document when more than half its lines lack end punctuation. The two overlap and the combined figure is not given in this section.', note: 'The bar shows the larger of the two published figures.' },
      { id: 'toxic', name: 'Toxicity filter (hate and NSFW classifiers)', removed: 7.3, left: null, unit: 'of the content, up to (the range is 5.5 to 7.3%)', what: 'Two fastText classifiers trained on Jigsaw comments score each sentence. At the chosen high threshold (0.4) they remove 5.5 to 7.3% of the content. A low threshold removes 29.1 to 34.9% and gave better benchmark results, but the authors chose the high one to keep enough tokens.', exampleLabel: 'The trade-off', example: 'Low threshold: about a third of the content removed. High threshold: under a tenth.', exampleWhy: 'A stricter filter makes the data cleaner by one measure and much smaller.' },
      { id: 'pii', name: 'PII filter', removed: 0.02, left: null, unit: 'of the documents (spans replaced), 0.001% removed', what: 'Regular expressions find email addresses, IP addresses and phone numbers. With 5 or fewer matches the spans are replaced by a token such as an email placeholder (0.02% of documents); with more, the document is removed (0.001%).', note: 'Main text figures; the appendix lists slightly different ones.' },
      { id: 'para', name: 'Exact paragraph deduplication', removed: 18.7, left: null, unit: 'of the paragraphs', what: 'Removes common boilerplate such as the byline under every article of one author. It runs last, because removing paragraphs can break a document’s meaning.', note: 'Main text figure; the appendix gives 19.1% of the characters.' },
      MIX,
    ],
  },
];
