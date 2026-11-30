# Writing a Lesson

This is the practical guide. The reasoning behind it is in [PLAN.md](../PLAN.md) §2–4 and §11.

## 0. Plan first

Every lesson starts as a plan: `lesson-plans/<ID>.md`, written with the template in [lesson-plans/README.md](../lesson-plans/README.md). The plan lists **every** concept the lesson must cover, the easiest order to teach them, the worked example (numbers verified by code) and the full widget design. Lessons are planned one at a time, when they are worked on. `npm run build` fails if a published lesson has no complete plan.

## 1. Create the file

Find the lesson's ID in [CURRICULUM.md](../CURRICULUM.md) (e.g. `P1.B4`), then create one folder per lesson:

```
src/content/lessons/<part>/<module>/<short-name>/index.mdx
```

The folder path becomes the URL, so keep it short and stable: `src/content/lessons/math/linear-algebra/norms/index.mdx` → `/math/linear-algebra/norms/`. Part folders: `start`, `math`, `tools`, `ml`, `neural-networks`, `vision`, `sequences`, `transformers`, `generative`, `rl`, `llm`, `electives`, `engineering`.

The lesson appears in the navigation, curriculum page and home page automatically, in its curriculum position. Lessons not written yet show as "coming soon".

## 2. Frontmatter

```yaml
---
id: P1.B4                     # must exist in CURRICULUM.md
title: Norms and distances
description: One or two sentences for search results and cards.
minutes: 15
difficulty: 1                 # 1 beginner, 2 intermediate, 3 advanced
prerequisites: [P1.B1, P1.B3] # lesson IDs; shown as links (or "coming soon")
whyItMatters:                 # REQUIRED for every math lesson (Part 1)
  summary: "One sentence: what this topic is for in machine learning."
  uses:                       # at least 2 concrete uses, linked to the lesson that teaches each
    - text: "L2 regularization penalizes the squared length of the weight vector."
      lesson: P3.A6
    - text: "k-nearest neighbors classifies points by their distance to training examples."
      lesson: P3.B1
objectives:                   # 2–4 "After this lesson you can…" statements
  - ...
summary:                      # ~5 key takeaways; these become flashcards later
  - ...
reviewed: 2026-11-30          # date you last checked every fact in the lesson
---
```

### The "why this matters" rule

**Every math lesson must explain why it matters for ML before teaching any math.** The site build fails if a Part 1 lesson has no `whyItMatters` block. It is optional but encouraged for other lessons.

Good uses are **specific and concrete**: "Attention scores are dot products of queries and keys" (good), not "Linear algebra is used everywhere in ML" (too vague). Link each use to the lesson where it is taught, even if that lesson isn't written yet; the link turns live once it is.

Because the top section already says where the topic is used, math lessons don't need a "Where this shows up" box at the end.

## 3. Lesson body

Follow the template in PLAN.md §3. Components available in every lesson without importing:

| Component | Use |
|---|---|
| `<Depth>` with `<Tab name="Intuition">`, `<Tab name="Math">`, `<Tab name="Code">` | The three depths. Leave blank lines around Markdown inside a tab. |
| `<Figure caption="…">` | Wraps a widget or image. The caption doubles as the text description. |
| `<Misconception>` | "It's tempting to think… but…" |
| `<KeyIdea>` | The one sentence to remember |
| `<GoDeeper title="…">` | Derivations and proofs, closed by default |
| `<ShowsUp>` | Forward links (non-math lessons) |
| `<Quiz questions={[…]} />` | 3–5 questions; each needs `q`, `options`, `answer` (index, as written) and `explain` (say *why*). Options are shuffled at build time so the right answer isn't always in the same place; add `fixedOrder: true` to a question whose option order matters (e.g. "all of the above"). Never refer to options by letter. |
| `<AnimLoop src poster description sizeMB />` | A rendered animation loop (see §5) |
| `<Answer>…</Answer>` | An exercise answer, hidden behind a **Show answer** button. Put it right after the exercise: `1. Compute … <Answer>12, because …</Answer>` |

Widgets and the Python runner are imported at the top of the MDX file and need `client:visible`:

```mdx
import DotProduct from '../../../../../widgets/linear-algebra/DotProduct.svelte';
import CodeRunner from '../../../../../components/CodeRunner.svelte';

<DotProduct client:visible />
<CodeRunner client:visible code={`print("hello")`} />
```

Math: `$inline$` and `$$display$$` (KaTeX). In quiz strings, escape backslashes: `'$\\mathbf{a}$'`. Avoid `<` and `{` in plain text (MDX treats them as code); write "less than" or use math.

## 4. Widgets

Widgets live in `src/widgets/<topic>/` and are built from the kit in `src/widgets/kit/`:

- `Plot.svelte`: responsive 2D plot. Its coordinates equal real screen pixels, so text stays readable on phones. Draw inside it with a snippet that receives scales (`sx`, `sy`, `toData`, …).
- `Slider.svelte`: labelled slider with a big touch target.
- `drag.ts`: `{@attach draggable(() => scales, (x, y) => …)}` for mouse, touch and pen dragging.
- `math.ts`: `fmt` (student-friendly numbers), `niceTicks`, `arrowGeometry`, `clamp`, `snap`.

Rules: works at 360 px wide; every drag target is also keyboard-operable; never rely on hover; colors follow [STYLE_GUIDE.md](STYLE_GUIDE.md) and are never the only signal.

## 5. Animations

Write a Manim scene in `animations/scenes/`, then render web-ready files:

```bash
scripts/render-animation.sh animations/scenes/my_scene.py MyScene P1.B4-norms
```

This writes an MP4, a WebM and a poster JPG to `public/media/P1.B4-norms/` and prints their sizes. Use the printed size for `sizeMB`: readers in Lite Mode see it before downloading. Keep loops under ~1.5 MB.

## 6. Fact-check: no misinformation

Before a lesson is published:

1. **List every factual claim**: frontmatter, text, tables, equations, quiz answers and explanations, exercise answers, code-cell outputs, what widgets show, dates, names, model and paper details.
2. **Check each one** and record it in the plan's **Fact-check** table: recompute numbers in Python, re-derive equations, re-run code cells, compare widget claims with the widget code, and check history and research facts against the original paper or official documentation.
3. **Independent review**: someone (or a fresh-context AI reviewer) who did not write the lesson checks it for errors and for statements that are true but misleading. Fix everything, then record the date on the plan's `Independent review:` line and in the lesson's `reviewed:` date.
4. If something can't be verified, say it more generally or remove it.

When editing a published lesson, re-check what you changed; for big changes, repeat the independent review.

## 7. Before publishing (checklist)

- [ ] Plan exists in `lesson-plans/<ID>.md`, and every `[core]` concept in it is taught in the lesson (coverage audit)
- [ ] `whyItMatters` is specific, and its links point to the right lessons
- [ ] Fact-check table complete; independent review done and recorded; `reviewed` date updated
- [ ] Widget works at 360 px, in dark mode, by keyboard, and with Lite Mode on
- [ ] Quiz explanations say *why*, and no wrong option is also arguably correct
- [ ] `npm run build` passes (includes the plan and fact-check checks), and `npm test` passes
