# Lesson Plans

A detailed teaching plan for every lesson in [CURRICULUM.md](../CURRICULUM.md). A plan is written **before** the lesson, and the lesson author follows it. The plans answer two questions for each lesson: *what exactly must be covered* (so nothing important is missed), and *what is the easiest path through it* (so students understand it the first time).

`npm run check:plans` verifies that every existing plan has every required section, and that every published lesson has a plan.

## How plans are made

Plans are written **one lesson at a time, when that lesson is being worked on**, not in bulk. The workflow is in [docs/WRITING_A_LESSON.md](../docs/WRITING_A_LESSON.md):

1. Write the plan: `lesson-plans/<lesson ID>.md`, e.g. `lesson-plans/P1.B4.md`, using the template below.
2. Build the lesson from the plan.
3. Check the finished lesson against the plan, and update the plan if the lesson changed.

Every published lesson must have a complete plan: `npm run build` fails otherwise.

---

## Principles for every plan

1. **Relevance first.** Every plan starts with *Why this matters for ML*: one sentence plus 2–4 concrete uses, each with the ID of the lesson that teaches it. Required for every lesson (the site enforces it for math lessons; the plans do it everywhere).
2. **Cover every aspect, explicitly.** The *Concepts to cover* checklist lists **everything** a student needs from this topic, so nothing gets forgotten. Each item is marked **core** (in the main text) or **deeper** (in a "Go deeper" box). Anything deliberately left out names the lesson that covers it instead.
3. **The easiest path.** The *Teaching sequence* is the order that makes the idea easiest: a concrete example with small numbers → a picture → the general rule → the formula → the edge cases. Use everyday analogies, but say where an analogy breaks.
4. **Small, real numbers.** Worked examples use small numbers that are easy to compute by hand (2–4 dimensions, 3–5 tokens, 2×2 matrices). **Every number must be verified by running code**, and the plan says so.
5. **One signature visual that does the teaching.** Specify exactly what is shown, what the student controls, and what they should notice. It must work on a 360 px phone and by keyboard.
6. **Honest scope.** Say what is empirical rule-of-thumb vs. proven. For fast-moving LLM topics, teach durable principles and name specific models only as dated examples.
7. **No misinformation.** Every factual claim is checked and recorded in the *Fact-check* section: numbers recomputed by code, equations re-derived, code cells re-run, widget claims checked against the widget's code, and dates, names and results checked against the original paper or official source. Then a reviewer who did **not** write the lesson checks it independently. If a claim can't be verified, rewrite it more generally or remove it.
8. **Plain English.** Short sentences. Define every term the first time it appears. Assume the reader is a motivated first-year university student, possibly reading in their second language.

## Notation (use consistently in every plan and lesson)

| Thing | Notation |
|---|---|
| Scalars | italic lowercase: $x$, $w$, $b$ |
| Vectors | bold lowercase: $\mathbf{x}$, $\mathbf{w}$; entries $x_i$ |
| Matrices | bold uppercase: $\mathbf{W}$, $\mathbf{X}$; entries $W_{ij}$ |
| Transpose | $\mathbf{x}^\top$ |
| Dot product | $\mathbf{a}\cdot\mathbf{b}$ or $\mathbf{a}^\top\mathbf{b}$ |
| Norm | $\lVert\mathbf{x}\rVert$ (L2 unless subscripted) |
| Input, target, prediction | $\mathbf{x}$, $y$, $\hat{y}$ |
| Parameters (all) | $\boldsymbol{\theta}$ |
| Weights, bias | $\mathbf{W}$ (or $\mathbf{w}$), $\mathbf{b}$ (or $b$) |
| Loss | $L$ (one example), $\mathcal{L}$ (average over data) |
| Learning rate | $\eta$ (in Part 9 the step size is $\alpha$, as in Sutton and Barto; P9.9 writes $\eta$ because $\alpha$ is SAC's temperature) |
| Gradient | $\nabla_{\boldsymbol{\theta}} L$; partial $\frac{\partial L}{\partial w}$ |
| Activation functions | $\sigma$ (sigmoid), $\tanh$, $\mathrm{ReLU}$, $\mathrm{softmax}$ |
| Probability | $p(x)$, $p(y \mid x)$; expectation $\mathbb{E}[X]$; variance $\mathrm{Var}(X)$ |
| Number of examples, features | $N$ examples, $d$ features |
| Batch size | $B$ |
| Sequence length, model width | $T$ tokens, $d_{\text{model}}$ |
| Queries, keys, values | $\mathbf{Q}, \mathbf{K}, \mathbf{V}$; head dimension $d_k$ |
| Images, convolution | image $\mathbf{X}$ with $H \times W$ pixels and $C$ channels (say whether $(H,W,C)$ or $(C,H,W)$); kernel $\mathbf{K}$ of size $k \times k$ (entries $K_{a,c}$; with channels, $K_{o,c,u,v}$ for output channel $o$, input channel $c$, kernel row $u$ and column $v$, and channel counts $C_{\text{in}}$, $C_{\text{out}}$); feature map $\mathbf{Y}$; padding $p$, stride $s$, dilation $d$ (only in Part 5; context separates the kernel $\mathbf{K}$ from attention keys) |
| Vocabulary size | $V$ (say "vocabulary size" in text to avoid confusion with values) |
| Layers | $\ell = 1 \dots L_{\text{layers}}$ (avoid clashing with loss $L$) |

Code: Python 3, NumPy as `np`, PyTorch as `torch`. In-browser cells (Pyodide) may only use the standard library and NumPy; anything needing PyTorch or a GPU goes in a Colab notebook.

Color meanings in visuals follow [docs/STYLE_GUIDE.md](../docs/STYLE_GUIDE.md): forward values blue, **gradients always orange**, second/compared item pink, positive/good green, negative/bad red.

---

## The template

Every lesson plan uses exactly these headings, in this order. Copy it.

```markdown
## <ID> · <Title exactly as in CURRICULUM.md>

**Level:** Beginner · **Time:** 15 min · **Prerequisites:** P#.#, P#.# · **Format:** 🎛️ widget, 💻 code

### Why this matters for ML
One sentence on what this topic is for.
- Concrete use 1 (P#.#)
- Concrete use 2 (P#.#)

### Learning objectives
- 2–4 "After this lesson you can…" statements, each testable.

### Hook
1–3 sentences: the question or puzzle that opens the lesson.

### Concepts to cover
- [core] …
- [deeper] …
- Out of scope: … (covered in P#.#)

### Teaching sequence
1. Step-by-step path through the idea, easiest first. Each step: what to show and what to say.

### Worked example
Fully computed example with small numbers. End with "Verified with code: yes".

### Signature visual
What is shown, what the student controls, what they should notice, phone layout and keyboard notes. Secondary visuals, if any.

### Depth tabs
- **Intuition:** …
- **Math:** key formulas and the derivation to include
- **Code:** what the snippet shows (NumPy or PyTorch)

### Try it
The hands-on activity: runnable cell, widget challenge or notebook.

### Misconceptions
- "Wrong belief." Why it's wrong and how the lesson corrects it.

### Quiz
1. Question → **answer**. One-line why.

### Exercises
1. Exercise. *(Answer: …)*

### Connections
- **Builds on:** …
- **Leads to:** …

### Author notes
Scope boundaries, notation decisions, pitfalls, sources to check facts against.

### Fact-check
Filled in after the lesson is written. Every factual claim in the lesson, and how it was checked.

| Claim | How checked | Result |
|---|---|---|
| a·b = 5.5 for (3,1)·(1,2.5) | recomputed in python3 | ✓ |
| "AlexNet won ImageNet 2012" | original paper (Krizhevsky et al. 2012) | ✓ |

Independent review: YYYY-MM-DD, fresh-context reviewer. N issues found: … (all fixed).
```

## Example of a complete plan

[P1.B3.md](P1.B3.md) (Dot product and cosine similarity) is the quality bar. It matches the published lesson at `src/content/lessons/math/linear-algebra/dot-product/`.
