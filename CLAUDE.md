# Learnable: instructions for Claude

The site is called **Learnable** (set in `src/site.config.mjs`; internal storage keys keep the old `lml-` prefix so saved progress is not lost). A free, visual, mobile-first website teaching ML and deep learning from basic math to advanced LLMs. Built with Astro 7 + MDX + Svelte 5 + KaTeX. Read [PLAN.md](PLAN.md) for the vision and [CURRICULUM.md](CURRICULUM.md) for the course (the site's navigation is generated from it).

## Working on a lesson: always follow this

Whenever you create, extend or revise a lesson, the goal is a **comprehensive** lesson: it covers every aspect of its topic that a student needs, explained as simply as possible. Work on lessons **one at a time**; don't bulk-generate.

1. **Plan first.** Write (or update) `lesson-plans/<ID>.md` using the template in [lesson-plans/README.md](lesson-plans/README.md). Match the depth of the example plan, [lesson-plans/P1.B3.md](lesson-plans/P1.B3.md).
   - **Concepts to cover** must be a complete checklist of everything about the topic: every definition, property, special case, common variant and practical detail a student needs, each tagged `[core]` or `[deeper]`. Before writing it, ask: "What would a strong student still be confused about after this lesson? What would an exam or interview ask?" Add those.
   - Say explicitly what is **out of scope** and which lesson covers it. Read the neighbouring lessons in CURRICULUM.md so nothing falls between two lessons and nothing is taught twice.
   - **Teaching sequence**: the easiest path. Concrete small-number example, then a picture, then the general rule, then the formula, then edge cases. Use everyday analogies and say where they break.
   - **Why this matters for ML** first: one sentence plus at least two concrete uses, each with the lesson ID that teaches it. Required for every lesson; the build enforces it for math lessons.
2. **Verify every number** in the plan and lesson by running code (`python3` has NumPy). Never write a number you haven't computed.
3. **Build the lesson from the plan** following [docs/WRITING_A_LESSON.md](docs/WRITING_A_LESSON.md): frontmatter (including `whyItMatters`), hook, signature visual, Intuition/Math/Code tabs, worked example, Try it, misconceptions, quiz, exercises, summary.
4. **Coverage audit before finishing.** Go through the plan's Concepts checklist item by item and confirm each `[core]` item is taught in the main text and each `[deeper]` item is in a Go-deeper box. If the lesson deliberately changed from the plan, update the plan so the two match.
5. **Misinformation review (required before a lesson is finished).**
   1. *Self-check:* list every factual claim in the lesson (frontmatter, text, tables, equations, quiz answers and explanations, exercise answers, code-cell outputs, claims about what a widget shows, dates, names, model and paper details). Check each one: recompute numbers in `python3`, re-derive equations, re-run code cells, compare widget claims with the widget's code, and check historical or research facts against the original paper or official documentation (search the web when needed). Record every claim in the plan's **Fact-check** table.
   2. *Independent review:* send the lesson files (not your conclusions) to a fresh-context reviewer subagent whose only job is to find errors and misleading statements, including quiz options that are also arguably correct and statements that are true but would mislead a beginner. The reviewer must check the **rendered** page as well as the source: build the site and read the lesson's HTML in `dist/` (or screenshots of it), because text that is correct in the source can still display wrongly (e.g. math in frontmatter fields shown as raw `$…$`). Fix everything it finds, re-check the fixes, and record the date and outcome on the plan's `Independent review:` line.
   3. If a claim can't be verified, rewrite it more generally or remove it. Never publish a claim you couldn't check.
   4. Set the lesson's `reviewed:` frontmatter date to the date of this review.
6. **Check it works.** Look at the **whole rendered lesson** (full-page screenshots at 360 px and desktop width, light and dark), not just the widgets: header, "Why this matters", objectives, body, quiz, exercises and Key takeaways. Widgets at 360 px wide, by keyboard, in dark mode and in Lite Mode. Then run `npm run build` (also checks plans, including the fact-check record) and `npm run test:ci-fonts` (the tests with the wider DejaVu Sans font that the GitHub runner uses; a test can pass with local fonts and fail in CI) (it also fails if any `$…$` is left unrendered or KaTeX cannot parse a formula, anywhere on a lesson page, and if a display equation is wider than its box on a 360 px phone: a too-wide display scrolls inside its own box and hides its end, so break long ones with `\begin{aligned}`, and if a formula in the lesson body has a doubled backslash such as `\\sigma`, which shows as the plain word "sigma": doubled backslashes belong only inside quoted frontmatter and quiz strings). Add a test for any new widget behaviour that the lesson text depends on. Quiz options are shuffled at build time, so a quiz explanation must name each option by its content, never by position ("the last option", "the second"); `npm run build` rejects position words.

When **editing** an existing lesson, re-check every claim you touched and update the Fact-check table; for substantial changes, run the independent review again.

## Content rules

- **Accuracy first.** Only state facts you're confident of. For dates, model details and paper results, check the source or phrase generally and note "Verify: …" in the plan's Author notes. Never invent statistics or benchmark numbers. Closed models' architectures are not public: never guess them.
- **Plain English.** Short sentences; define every term on first use; readers may be reading in a second language.
- **Notation** follows the table in lesson-plans/README.md. **Colors** follow [docs/STYLE_GUIDE.md](docs/STYLE_GUIDE.md): forward values blue, gradients always orange.
- **Affordability** (PLAN.md §15): no lesson may require a paid API key or GPU. In-browser code uses the standard library and NumPy; the toolkit lessons may also run Matplotlib (P2.4) and pandas (P2.5) in the browser as opt-in downloads, with pre-rendered outputs so the page reads without running anything. Heavier work (PyTorch, models) goes in Colab. Downloads over ~1 MB must be opt-in with their real size shown before the first run.
- **Mobile first.** Everything must work on a 360 px phone with touch, and on slow connections.
- Don't change lesson IDs or part slugs in CURRICULUM.md casually: they're used in URLs, plans and cross-links.

## Commands

```bash
npm run dev            # dev server (Astro 7 runs it in the background: `npx astro dev stop` to stop)
npm run build          # regenerates curriculum data, checks lesson plans, builds, indexes search
npm test               # Playwright tests at phone and desktop sizes (uses installed Chrome)
npm run test:ci-fonts  # the same tests with the DejaVu Sans font of the GitHub runner: run before pushing
npm run deploy         # build for https://learnable-3wf.pages.dev, check links, deploy with wrangler (needs `npx wrangler login`)
npm run check:plans    # lesson plans only
scripts/render-animation.sh <scene.py> <SceneClass> <output-name>   # Manim → MP4/WebM/poster
```

## Environment notes

- Manim lives in `animations/.venv` (built from the conda Python). The render script preloads the system fontconfig, which ManimPango needs on this machine.
- Astro 7 runs `astro dev` and `astro preview` as background daemons; use `astro dev stop` / `astro preview stop`.
- KaTeX must be **one version** everywhere: `package.json` `overrides` forces rehype-katex to use the same `katex` as the stylesheet. KaTeX 0.19 renamed CSS classes, so a mismatch silently shows subscripts and superscripts at full size (the math test checks this).
