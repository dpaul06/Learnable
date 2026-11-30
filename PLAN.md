# Project Plan: A Free, Visual Machine Learning and Deep Learning School

> Companion documents: [`CURRICULUM.md`](CURRICULUM.md) (the full lesson plan) and [`MODEL_GALLERY.md`](MODEL_GALLERY.md) (architecture cards for popular models).

---

## 1. Vision

A free website that takes a student from basic math to advanced LLM concepts. Animations, interactive widgets, diagrams and short videos carry every concept, and clear text supports them. It should work well on a phone.

**Audience:**
- University students (CS, engineering, science) studying ML or DL
- Self-taught programmers moving into AI
- Professionals who need to understand LLMs beyond the hype

**What makes it different from existing resources:**
1. **One continuous path** from math through classical ML and deep learning to LLMs, with explicit prerequisite links
2. **Interactive first:** students *move* things (sliders, drag, step-through) rather than only watching
3. **Three depths per lesson:** Intuition, Math and Code tabs, so beginners and advanced readers share the same page
4. **Model Gallery:** real architectures explained with their *design rationale*, not just their diagrams
5. **Mobile-first and lightweight:** usable on a mid-range phone on a slow connection

---

## 2. Teaching Principles

1. **Intuition before formalism.** Show the picture, then the numbers, then the equation, then the general proof.
2. **Concrete before abstract.** Do every new idea with small real numbers first (a 2×2 matrix, 3 tokens) before using symbols.
3. **One idea per lesson.** If a lesson needs two signature visuals, split it.
4. **Active learning.** Every lesson has something to manipulate and something to answer.
5. **Progressive disclosure.** Derivations, proofs and edge cases sit inside expandable "Go deeper" boxes.
6. **Relevance first, then math.** Every math lesson opens with "Why this matters for machine learning": a one-line reason plus at least two concrete places the topic is used, linked to those lessons. Students should know what a math topic is *for* before they learn it. The build refuses a math lesson without it.
7. **Point forward and back.** Later lessons link back to the exact math they rely on.
8. **Build it from scratch once, then use the library.** Students implement backprop, attention and a tiny GPT by hand before using PyTorch built-ins.
9. **Spaced review.** Key ideas become flashcards that resurface later.
10. **Honest about uncertainty.** Mark what's empirical folklore vs. theory, and date-stamp fast-moving LLM content.

---

## 3. Anatomy of a Lesson

Every lesson follows the same template, so students always know where they are.

| # | Section | Purpose |
|---|---|---|
| 1 | **Header** | Title, estimated time, difficulty (●○○), "last reviewed" date |
| 1b | **Why this matters for ML** | **Required for every math lesson; recommended for all others.** One-sentence reason plus 2+ concrete uses, each linked to the lesson that teaches it. Comes before prerequisites, objectives and any math. |
| 1c | **Prerequisites** | Linked lessons to read first |
| 2 | **Learning objectives** | 2–4 "After this lesson you can…" statements |
| 3 | **Hook** | A question or puzzle that motivates the lesson (1 paragraph) |
| 4 | **Core explanation** | Text interleaved with the **signature visual** |
| 5 | **Depth tabs** | *Intuition* (default) / *Math* (formal, with KaTeX) / *Code* (NumPy and PyTorch) |
| 6 | **Worked example** | Step-by-step with real numbers |
| 7 | **Try it** | Interactive widget or runnable code cell |
| 8 | **Common misconceptions** | 2–3 "It's tempting to think… but…" boxes |
| 9 | **Where this shows up** | Non-math lessons only (math lessons cover this at the top): links forward to lessons and Model Gallery cards |
| 10 | **Quiz** | 3–5 questions with instant feedback and explanations |
| 11 | **Exercises** | Pen-and-paper and coding problems, solutions hidden |
| 12 | **Summary** | 5 bullet takeaways (these become flashcards) |
| 13 | **Further reading** | Papers, books and videos |
| 14 | **Video** (optional) | Embedded narrated video for lessons that benefit from one |

### Example lesson source (MDX)

````mdx
---
id: P1.B3
title: Dot Product and Cosine Similarity
part: math
module: linear-algebra
time: 15
difficulty: 1
prerequisites: [P1.B1, P1.B2]
reviewed: 2026-11-30
---
import DotProductWidget from '@widgets/linear-algebra/DotProduct.svelte';
import { Depth, Tab, Misconception, Quiz, Video } from '@components';

## How similar are two arrows?

<DotProductWidget client:visible />

<Depth>
  <Tab name="Intuition">The dot product measures how much two vectors point the same way…</Tab>
  <Tab name="Math">$$\mathbf{a}\cdot\mathbf{b} = \sum_i a_i b_i = \|\mathbf{a}\|\|\mathbf{b}\|\cos\theta$$</Tab>
  <Tab name="Code">```python
import numpy as np
np.dot(a, b)
```</Tab>
</Depth>

<Misconception>A dot product of 0 doesn't mean the vectors are "small". It means they're perpendicular.</Misconception>

<Quiz src="./quiz.yaml" />
````

---

## 4. Content Formats: When to Use Which

| Format | Best for | Tool | Mobile behavior | Production cost |
|---|---|---|---|---|
| 🎛️ **Interactive widget** | Concepts with a parameter to vary (learning rate, kernel, temperature) | Svelte + D3 / Canvas / Three.js | Touch-friendly, layout simplified on narrow screens | High (8–30 h), but widgets are reusable |
| 🎞️ **Pre-rendered animation** | Processes that unfold over time (backprop flow, diffusion) | Manim Community Edition or Motion Canvas → MP4/WebM loop | Plays inline, muted, looped, with poster image | Medium (4–15 h) |
| 🎥 **Narrated video** | Big-picture overviews, code-alongs, paper walkthroughs | Manim + voiceover, OBS for screen capture | YouTube embed, loads on tap | High (10–25 h) |
| 🖼️ **Static diagram** | Architectures, comparisons, cheat sheets | Hand-made SVG, Excalidraw, Figma | Responsive SVG, zoomable | Low (1–3 h) |
| 💻 **Runnable code** | Implementing from scratch | Pyodide (in-browser) or Colab | Pyodide is fine for small cells; Colab for heavy ones | Low–Medium |
| ✍️ **Text + math** | Everything else | MDX + KaTeX | Equations scroll sideways if too wide | Low |

**Use video files, not GIFs.** A 10-second MP4/WebM loop is usually 5–10× smaller than the same GIF, and looks better. Use `<video autoplay muted loop playsinline poster="…">`.

**Respect reduced motion.** If the user has `prefers-reduced-motion` set, show the poster frame with a play button instead of autoplaying.

---

## 5. Technology Stack

Everything here has a free tier or is open source, so the site can run at close to zero cost.

| Layer | Choice | Why | Alternative |
|---|---|---|---|
| **Site framework** | **Astro** | Built for content sites: pages ship as static HTML with zero JavaScript by default, and only interactive widgets load JS ("islands"). Ideal for mobile performance. | Next.js (heavier), Docusaurus (less flexible) |
| **Lesson authoring** | **MDX** + Astro Content Collections | Markdown for writing, components for widgets, typed frontmatter | Markdoc |
| **Interactive widgets** | **Svelte** | Small bundles, built-in tweened/spring animation, easy to learn | React (choose it if you already know React well; Astro supports both) |
| **Visualization** | **D3.js** (scales, axes, shapes), **Canvas 2D** for many points, **Three.js** (via Threlte) for 3D loss surfaces | Industry-standard, flexible | Observable Plot for simple charts |
| **Scroll-driven animation** | CSS scroll-driven animations + **GSAP** (free) | "Scrollytelling" step-by-step explanations that work well on phones | Scrollama |
| **Math rendering** | **KaTeX** via remark-math + rehype-katex, rendered at build time | Fast, no client-side JS | MathJax (slower) |
| **Pre-rendered animation** | **Manim Community Edition** (Python) | Built for math animations; free; same style family as 3Blue1Brown | Motion Canvas (TypeScript) |
| **Diagrams** | Hand-made **SVG**, **Excalidraw**, **Mermaid** (build-time) | Crisp at any size | Figma exports |
| **In-browser Python** | **Pyodide** (NumPy, small PyTorch-free exercises) | Run code with no install or server | JupyterLite |
| **In-browser models** | **Transformers.js** / **ONNX Runtime Web** | Real tokenizers and small models (e.g. GPT-2-small, CLIP) running on the student's device | TensorFlow.js |
| **Heavy notebooks** | **Google Colab** links to notebooks stored in the GitHub repo | Free GPU for students | Kaggle Notebooks |
| **Video hosting** | **YouTube** (narrated videos), embedded with `lite-youtube-embed` | Free hosting, discoverability, optional ad revenue | Cloudflare Stream (paid) |
| **Short loop hosting** | In the repo, or **Cloudflare R2** if it gets large | R2 has no egress fees | Bunny CDN |
| **Hosting** | **Cloudflare Pages** | Free, fast global CDN, generous limits | GitHub Pages, Netlify, Vercel |
| **Search** | **Pagefind** | Static search index, no server, works offline | Algolia DocSearch (free for open-source docs) |
| **Progress tracking** | **localStorage**, with export/import of progress as a file | No accounts, no database, private by design | Supabase (later, for optional sync across devices) |
| **Comments / Q&A** | **Giscus** (GitHub Discussions) | Free, no ads, moderated through GitHub | Discord community |
| **Analytics** | **Cloudflare Web Analytics** or self-hosted **Umami** | Free, cookie-less, no consent banner needed | Plausible (paid) |
| **Offline support** | PWA via `@vite-pwa/astro` | Students can save lessons for offline reading | none |
| **CI/CD** | **GitHub Actions** | Build, test and deploy on every push | none |
| **Testing** | **Playwright** (mobile viewport screenshots), **Lighthouse CI**, link checker, notebook execution tests | Catches broken widgets and slow pages | none |

---

## 6. Site Structure and Features

### Information architecture
```
/                         Home: what it is, start buttons per learning path
/start                    Part 0
/math/<module>/<lesson>   Part 1
/tools/…                  Part 2
/ml/…                     Part 3
/neural-networks/…        Part 4
/vision/…                 Part 5
/sequences/…              Part 6
/transformers/…           Part 7
/generative/…             Part 8
/rl/…                     Part 9
/llm/<module>/<lesson>    Part 10
/electives/…              Part 11
/engineering/…            Part 12
/models                   Model Gallery index (timeline, filters)
/models/<model>           Model card
/paths                    Learning paths
/map                      Interactive concept/prerequisite map
/glossary                 Glossary
/cheatsheets              Printable cheat sheets
/review                   Flashcards due for review
/support                  Donations / sponsors
/about, /contribute       About, how to contribute, licenses
```

### Features by priority

**Must have (launch):**
- Lesson pages following the template, with Intuition/Math/Code tabs
- Sidebar navigation (collapses into a bottom drawer on phones), previous/next lesson buttons
- Dark mode
- Search (Pagefind)
- Progress tracking (lesson complete ✓, quiz scores) in localStorage
- Quizzes with explanations
- Glossary with hover/tap definitions
- Responsive layout and touch-friendly widgets

**Should have (within 6 months):**
- Interactive concept map (prerequisite graph)
- Model Gallery with timeline
- Flashcards with spaced repetition
- Printable cheat sheets (PDF generated at build time)
- Offline mode (PWA)
- Lite Mode and downloadable offline packs (§15)
- Comments per lesson (Giscus)

**Nice to have (later):**
- Optional accounts to sync progress across devices
- Translations into other languages
- Completion certificates (free, self-issued, clearly not accredited)
- Community-contributed exercises

### Progress tracking design

**Decision: learning stays fully open (no sign-up, ever), and progress is tracked on the student's own device.**

| Stage | What | Why |
|---|---|---|
| **Launch** | **On-device progress** (IndexedDB/localStorage): lessons completed, quiz scores, flashcard schedule, "continue where you left off" | Powers quizzes, spaced repetition and motivation with no server, no cost and no personal data |
| **Launch** | **Backup and transfer without accounts**: export/import a progress file, and a **QR code** that moves progress from laptop to phone (the data is only a few KB) | Covers the main cross-device need with zero infrastructure |
| **Launch** | **Shareable progress report**: a page or PDF a student can send to a teacher | Lets teachers follow a class without the site storing anything |
| **Later, only if students ask for it** | **Optional sign-in** (e.g. Supabase with Google/GitHub login) that stores only lesson IDs, scores and dates | Automatic sync; never required to use anything |

**Rules**
- Never require an account to read, interact, take quizzes or track progress
- Personal progress never leaves the device unless the student chooses export, QR transfer or (later) sign-in
- Site analytics stay aggregate and cookie-less, and are never linked to an individual's progress
- Call `navigator.storage.persist()` to reduce the chance of the browser deleting saved progress
- **iPhone caveat:** Safari can erase a website's saved data after about 7 days without a visit, unless the site is added to the home screen. Prompt iPhone users to install the app or keep a backup, and show a gentle "back up your progress" reminder.
- If optional accounts are added, students may include minors, so collect the bare minimum, publish a privacy policy, and check child-privacy rules (e.g. COPPA in the US, GDPR in the EU) before launch

---

## 7. Mobile-First Design

Design every lesson and widget for a **360 px wide phone first**, then enhance it for larger screens.

**Layout**
- Single column on phones; on desktop, an optional right-hand column for "Go deeper" notes
- Reading width capped at ~70 characters per line
- Navigation sidebar becomes a slide-up drawer; sticky "Next lesson" bar at the bottom
- Wide tables scroll horizontally inside their container; wide equations scroll sideways and never overflow the page

**Widgets**
- Touch targets at least 44×44 px; sliders with large thumbs
- No hover-only interactions: every hover has a tap equivalent
- Use pointer events, so one code path works for mouse, touch and pen
- On narrow screens, widgets switch to stacked layouts (controls under the visual, not beside it)
- Widgets load only when scrolled into view (`client:visible`)
- 3D widgets have a 2D fallback (contour plot) on low-power devices
- Heavy in-browser models are **opt-in** with a size warning ("This demo downloads 120 MB")

**Performance budget (per lesson page, on a mid-range phone over 4G)**
| Metric | Target |
|---|---|
| Largest Contentful Paint | < 2.5 s |
| JavaScript before interaction | < 100 KB gzipped (widgets load lazily) |
| Total page weight before scrolling | < 500 KB |
| Each animation loop | < 1.5 MB, with poster image |
| Lighthouse mobile performance | ≥ 90 |

Images: use Astro's `<Image>` to serve AVIF/WebP at responsive sizes. Videos: provide WebM (AV1/VP9) + MP4 (H.264) fallback, and a smaller version for phones.

---

## 8. Accessibility

- Every animation and video has a text description, and videos have captions (YouTube auto-captions, hand-corrected)
- Every widget can be operated by keyboard, with ARIA labels on controls
- Color-blind-safe palette; never encode meaning by color alone (add shapes or labels)
- Honor `prefers-reduced-motion`
- KaTeX output includes MathML for screen readers
- Minimum contrast ratio 4.5:1; user-adjustable font size
- Target: WCAG 2.2 AA

---

## 9. Repository Structure

```
LearnMachineLearning/
├── src/
│   ├── content/
│   │   ├── lessons/                 # one folder per lesson
│   │   │   └── math/linear-algebra/dot-product/
│   │   │       ├── index.mdx
│   │   │       ├── quiz.yaml
│   │   │       └── assets/          # images, poster frames
│   │   ├── models/                  # model gallery cards (MDX)
│   │   └── glossary/                # one entry per term
│   ├── widgets/                     # interactive Svelte widgets
│   │   ├── kit/                     # reusable primitives (see §10)
│   │   └── linear-algebra/ ...
│   ├── components/                  # Depth tabs, Quiz, Misconception, Video, etc.
│   ├── layouts/
│   └── pages/
├── animations/                      # Manim / Motion Canvas source scripts
│   └── P4.7-backprop-flow.py
├── notebooks/                       # Colab notebooks, one per coding lesson
├── public/media/                    # rendered animation loops (or on R2)
├── scripts/                         # build helpers (render animations, check links)
├── tests/                           # Playwright, notebook tests
└── docs/                            # style guide, contributor guide
```

Each lesson keeps its **source** (Manim script, widget code, notebook) in the repo, so anyone can fix or remix it.

---

## 10. Reusable Widget Kit (build this first)

Most widgets are combinations of a few primitives. Building these once cuts the cost of every later lesson.

| Primitive | Used in |
|---|---|
| **Slider / stepper / play-pause controls** | Everywhere |
| **2D plot** (axes, function curves, points you can drag) | Functions, regression, decision boundaries, activations |
| **Vector canvas** (arrows, grid warping) | Linear algebra, embeddings, RoPE |
| **Matrix / tensor view** (editable cells, heatmap coloring, shape labels) | Matrix multiplication, attention, convolution |
| **Loss surface** (3D surface + 2D contour toggle, optimizer path) | Optimization, optimizers |
| **Network diagram** (nodes and edges with values and gradients) | Perceptron, MLP, backprop |
| **Computation graph stepper** | Autodiff, backprop |
| **Probability bars** (editable distribution) | Softmax, entropy, decoding |
| **Token strip** (text split into colored tokens) | Tokenization, attention, LLM lessons |
| **Attention matrix** (heatmap with hover-to-highlight tokens) | Attention, masking, interpretability |
| **Image grid / pixel view** | CNNs, diffusion, augmentation |
| **Pipeline flow** (boxes and animated arrows) | RAG, RLHF, architectures |

One shared **visual style guide** (colors, fonts, arrow styles, color meanings, e.g. "gradients are always orange") keeps every lesson looking like one product.

---

## 11. Content Production Workflow

### Per-lesson pipeline
1. **Outline:** objectives, prerequisites, signature visual idea, misconceptions (1 h)
2. **Draft text:** all three depth tabs and a worked example (3–6 h)
3. **Build visuals:** widget from the kit, Manim render, or diagram (2–30 h)
4. **Code:** in-browser cells and/or Colab notebook, tested (1–4 h)
5. **Quiz and exercises** (1–2 h)
6. **Technical review:** a second person, or careful self-review after a few days, checking every equation and claim (1–2 h)
7. **Mobile check:** test on a real phone, both themes (0.5 h)
8. **Publish**, then add the summary bullets to flashcards

**Rough cost per lesson:** 8 h (text + static diagrams) to 40 h (custom widget + video). With a mature widget kit, aim for **12–15 h average**.

### Realistic total effort
~255 lessons × ~13 h ≈ **3,300 hours**, plus ~60 model cards × ~6 h ≈ 360 hours. At 15–20 hours/week solo, that's **3–4 years** for everything. So:
- **Launch early** with a small, polished core and keep adding to it
- **Prioritize the Deep Learning Core path** (~100 lessons) before breadth
- **Recruit contributors**, since the open-source repo and clear templates make this possible
- **Use AI assistance** for first drafts, widget code and Manim scripts, but **a human verifies every fact, equation and number**. AI-drafted math is a common source of subtle errors.

### Quality checklist (every lesson)
- [ ] Every equation checked by hand or with code
- [ ] Every number in a worked example reproduced by a script
- [ ] Notation matches the site-wide notation guide
- [ ] Widget works at 360 px, in dark mode, by keyboard and with reduced motion
- [ ] All images are our own or properly licensed and credited
- [ ] Quiz explanations explain *why*, not just "correct"
- [ ] Prerequisite and "shows up in" links are correct

---

## 12. Video Strategy

- **Not every lesson needs a video.** Interactive widgets usually teach better. Make videos for: module overviews, backprop, attention, "Attention Is All You Need" walkthrough, build-a-GPT code-along, diffusion, RLHF, and paper walkthroughs.
- **Keep them short:** 5–12 minutes per concept; longer code-alongs split into chapters.
- **Host on YouTube** and embed with a lightweight facade, so the page doesn't load YouTube's ~1 MB player until tapped.
- **The YouTube channel is a second front door.** Many students will find the site through videos, so every video links to its lesson.
- **Tooling:** Manim for visuals, a decent USB microphone, free editing software (DaVinci Resolve or Kdenlive), and hand-corrected captions.

---

## 13. Roadmap

Assumes one main author working part-time. Adjust the dates to your actual hours.

### Phase 0: Foundation (weeks 1–4)
- Set up the Astro project, CI and Cloudflare Pages deployment
- Design system: typography, colors, dark mode, lesson layout, mobile navigation
- Lesson components: Depth tabs, Quiz, Misconception, Video, Glossary term
- First widget-kit primitives: slider, 2D plot, vector canvas
- **3 pilot lessons** in different styles: P1.B3 Dot Product (widget), P1.F3 Gradient Descent (widget), P4.7 Backprop intuition (Manim animation)
- **Test the pilots with 5–10 real students on their phones**, and revise the template based on what confuses them

### Phase 1: MVP launch (months 2–5) · ~40 lessons
- Part 0; Part 1 modules B (linear algebra), C (calculus) and F (optimization); Part 4 lessons P4.1–P4.13
- Glossary, search, progress tracking, donation page
- 10 model cards (Perceptron, LeNet, AlexNet, VGG, ResNet, LSTM, Transformer, BERT, GPT-2, Llama)
- **Public launch** (Reddit ML communities, Hacker News "Show HN", university groups, YouTube)

### Phase 2: Deep learning core (months 6–10) · +45 lessons
- Rest of Part 1 (probability, information theory, numerics), Part 2 essentials, Part 3A, rest of Part 4, Part 5 (CNNs)
- Concept map, flashcards, cheat sheets, PWA offline mode

### Phase 3: Sequences and Transformers (months 11–15) · +30 lessons
- Parts 6 and 7, including the build-a-GPT capstone and its video series
- Model Gallery timeline and family tree

### Phase 4: LLMs and generative AI (months 16–24) · +55 lessons
- Part 10 (all LLM modules), Part 8 (generative), Part 9 (RL essentials)
- Remaining model cards

### Phase 5: Breadth and community (year 3+)
- Parts 3B/3C, 11, 12; translations; contributor program; optional accounts
- **Ongoing:** quarterly review of all LLM content and model cards

---

## 14. Costs

| Item | Cost |
|---|---|
| Domain name | ~$10–15 / year |
| Hosting (Cloudflare Pages), search, analytics, comments | $0 |
| Video hosting (YouTube) | $0 |
| Media storage (Cloudflare R2, if needed) | $0 at small scale (free tier) |
| Software (Astro, Svelte, Manim, Kdenlive/DaVinci Resolve) | $0 |
| Optional: microphone | ~$50–100 one-time |
| Optional: GPU time for rendering demos or training example models | Colab/Kaggle free tiers are usually enough |

**Expected total: about $15/year** plus your time.

---

## 15. Global Affordability and Funding

The goal is that **no student anywhere is excluded because of money**, and that includes the hidden costs of learning, not just the price tag. Free content is only the starting point.

### 15.1 What learning really costs a student, and how we remove each cost

| Hidden cost | Who it hits | What we do |
|---|---|---|
| **Price / paywall** | Everyone | Everything is free forever: no paywall, no "premium" lessons, no sign-up required to learn, take quizzes or track progress. Certificates (later) are free too. |
| **Mobile data** | Students on prepaid mobile data, where 1 GB can be a real expense | **Lite Mode** (below); a per-lesson data budget; no ads or heavy trackers for data-saving users; downloadable offline packs to fetch once on Wi-Fi |
| **Cheap or old phones** | Students with low-end Android phones (2–3 GB RAM) | Widgets tested on a low-end Android phone before publishing; no feature requires WebGPU or a powerful device; 2D fallbacks for 3D widgets; in-browser AI models are opt-in |
| **Unreliable internet** | Rural students, regions with outages | Installable offline app (PWA); offline packs; every animation has a text and still-image explanation, so nothing is lost if a video won't load |
| **Paid computing (GPUs, cloud)** | Anyone without a GPU | Every exercise runs in the browser (Pyodide), on a laptop CPU in minutes, or on free Colab/Kaggle tiers. Every model we train has a "tiny" version. **No lesson ever requires a paid API key or paid GPU.** Prompting lessons use pre-computed outputs or small open models. |
| **Language** | Non-native English speakers | Plain English (short sentences, defined terms, glossary on tap); community translations prioritized by where visitors actually come from; translated glossary first, since it gives the most help per hour of work |
| **Textbooks** | Everyone | Not needed. The site is self-contained, and further-reading links prefer free sources (free online books, arXiv papers, open course notes). |
| **No internet at all** | Schools and libraries with no connectivity | The site is static, so it can be copied to a USB drive or a school's local server. We also publish an offline archive in Kiwix's ZIM format, which some offline school libraries already use. The license permits teachers to mirror it. |

### 15.2 Lite Mode

A toggle in the header (remembered on the device), switched on automatically when the browser sends the **Save-Data** signal (Chrome's "Lite mode" / data-saver setting) or reports a slow connection.

In Lite Mode:
- Animations show a poster image with a "Play (1.2 MB)" button instead of autoplaying; the file size is always shown
- Videos are replaced by a still image, a link and a text summary
- Interactive widgets still work (they are small), but 3D and in-browser AI demos stay off until tapped
- Images are served at lower resolution
- **No ads and no third-party scripts load at all**

**Data budget per lesson:** under **300 KB** in Lite Mode, and under 1.5 MB in full mode before the student chooses to play any video.

### 15.3 Offline packs

- **Per module:** a ZIP containing every lesson as HTML (widgets work offline), the animation loops in low resolution, and a printable PDF. Typically 10–40 MB.
- **Per module PDF only:** a few MB, for students who want to read or print.
- **Low-resolution video downloads** (360p/480p MP4), so students can download videos once on Wi-Fi instead of streaming them repeatedly.
- **Where they're hosted:** Cloudflare R2 (no bandwidth fees) and mirrored on the Internet Archive (free, permanent). Downloads cost the project almost nothing.

### 15.4 How the project is funded

The approach: **anyone who can afford to pays voluntarily, and nobody is required to.** Running costs are only ~$15/year, so the site survives with zero revenue. Any money raised pays for things that improve learning: reviewers, translators, better recording equipment, and eventually the author's time.

**Funding sources, in the order to introduce them**

| Stage | Source | How it works | Effect on students |
|---|---|---|---|
| **Launch** | **Donations**: one-time and monthly, through several platforms (GitHub Sponsors, Ko-fi, Open Collective, Liberapay, plus a local option for your own country) | One quiet "Support this project" link in the footer and at the end of each module, never mid-lesson | None |
| **Launch** | **Transparency page** | Open Collective shows every dollar in and out; "Here's what your donation paid for" updates | Builds trust, which increases donations |
| **First videos** | **YouTube channel revenue** | Ad revenue once the channel qualifies; video sponsorship mentions | Ads appear on YouTube, not on the site |
| **Steady traffic** | **Ethical, contextual ads** (EthicalAds or Carbon Ads) | One small ad per page in the sidebar or footer. No tracking, no personal data. **Never shown in Lite Mode or to data-saving visitors.** Readers can hide ads in settings. | Minimal, and zero for students on limited data |
| **Meaningful audience** | **Sponsors** | Companies sponsor a module ("Transformers module supported by X") or the whole site. Best of all: **sponsors who donate free GPU or cloud credits for students**, which directly removes a cost. | A logo on a module page; sponsors never influence content |
| **Established** | **Grants** | Open-source, open-education and AI-literacy grant programs; university partnerships. A free, open-licensed curriculum is a strong grant candidate. | None |
| **Established** | **Paid things for organizations** (not students) | Companies pay for team workshops, private cohorts or a custom-branded internal version. Students stay free; businesses pay. | None |
| **Optional** | **Printed book and merchandise** | A print-on-demand book of the curriculum, sold with **regional pricing** (purchasing-power parity) so it's affordable in lower-income countries. The PDF stays free. | Optional purchase |

**What we will not do**
- No paywalls, "premium" tiers or locked lessons
- No selling student data, and no tracking-based ad networks
- No ads inside lessons, widgets or quizzes; no pop-ups or autoplaying ad video
- No donation nag screens or guilt messaging
- No "early access" that holds back content from students who don't pay
- Google AdSense only as a last resort, and if ever used, never in Lite Mode and never inside lessons

### 15.5 Where the money goes (published on the transparency page)

1. Running costs (domain, any storage beyond free tiers)
2. Paying expert reviewers to check lessons for errors
3. Paying translators for the most-needed languages
4. Recording equipment and software, if needed
5. Free GPU credits or offline-pack distribution for schools in low-resource areas
6. The author's and contributors' time, once the above are covered

### 15.6 A practical note on receiving money

Which donation platforms can pay you depends on **your country**: GitHub Sponsors, Ko-fi and others rely on Stripe or PayPal, which aren't available everywhere. Check payout support for your country before launch, and set up at least one platform that works locally plus one that international donors already use. Open Collective can also hold funds through a "fiscal host" (an organization that receives money on a project's behalf), which helps when direct payouts aren't possible.

---

## 16. Licensing

| What | License | Why |
|---|---|---|
| **Lesson text, diagrams, animations** | **CC BY-NC-SA 4.0** | Others can share and adapt with credit for non-commercial use. As the copyright holder, you can still monetize your own site. Switch to CC BY-SA if you want commercial reuse allowed too. |
| **Code** (widgets, notebooks, site) | **MIT** | Maximum reuse |
| **Third-party material** | Credit and link | Redraw paper figures in your own style rather than copying them. Check dataset licenses (MNIST, CIFAR-10 and similar are fine for education). |

Require contributors to agree that their contributions are released under these licenses (a simple note in `CONTRIBUTING.md`).

---

## 17. Growth and Community

- **Open-source the repo** on GitHub from day one; label "good first issue" tasks (typos, quizzes, translations)
- **Launch posts:** r/MachineLearning, r/learnmachinelearning, Hacker News "Show HN", relevant Discord servers, university student groups
- **YouTube Shorts / reels:** 30–60 second clips of the best animations, linking to the lesson
- **SEO:** each lesson targets one clear question ("what is the dot product", "how does attention work"); add structured data for courses
- **Newsletter (optional):** monthly "new lessons" email via a free tier service
- **Feedback loop:** a "Was this clear? 👍 👎" button on every lesson section, reviewed monthly

---

## 18. Risks and Mitigations

| Risk | Mitigation |
|---|---|
| **Scope too large → burnout** (the biggest risk) | Launch with ~40 lessons; follow the Core path first; use the widget kit; recruit contributors |
| **Technical errors in content** | Review checklist, scripts that reproduce every number, corrections via GitHub issues |
| **LLM content goes stale quickly** | "Last reviewed" dates; quarterly review; teach principles over product details |
| **Widgets slow on phones** | Performance budget enforced in CI; lazy loading; 2D fallbacks |
| **AI-drafted content with subtle errors** | Human verification of every fact; never publish unreviewed drafts |
| **Copyright problems with figures** | Redraw everything; credit sources |
| **No revenue to cover costs** | Costs are ~$15/year, so the project survives regardless |
| **Students priced out by data, devices or compute** | Lite Mode, offline packs, CPU/free-tier-only exercises, low-end phone testing (§15) |

---

## 19. Decisions to Make Before Starting

1. **Site name and domain**: name decided, **Learnable** (2026-11-30); domain still to choose
2. **Svelte or React** for widgets (pick the one you're more comfortable with)
3. **Language(s)**: English first, and which translation(s) matter most to your audience
4. **Solo or team**: whether to recruit co-authors or reviewers early
5. **Content license**: CC BY-NC-SA (recommended) or CC BY-SA
6. **Pilot audience**: which students you can test the first lessons with

---

## 20. Immediate Next Steps

1. Decide items 1–2 above
2. Scaffold the Astro + MDX + Svelte + KaTeX project and deploy a "hello world" to Cloudflare Pages
3. Build the lesson layout and core components (Depth tabs, Quiz, Misconception)
4. Build the first three widget-kit primitives
5. Write the three pilot lessons and test them on phones with real students
