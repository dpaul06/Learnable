# Visual Style Guide

One visual language across every lesson, widget and animation, so students learn the meaning of a color once.

## Color meanings (fixed site-wide)

| Token | Light | Dark | Means |
|---|---|---|---|
| `--c-value` | #1f6fd1 | #5aa2ff | Values computed going forward; the first vector; the "current position" |
| `--c-grad` | #d86a00 | #ff9a3c | **Gradients, always.** Slopes, gradient arrows, backward-pass numbers |
| `--c-second` | #c2307a | #f06fae | A second vector or thing being compared |
| `--c-good` | #18864b | #4cc584 | Positive, correct, converged |
| `--c-bad` | #c62f2f | #ff6b6b | Negative, wrong, diverging |
| `--c-neutral` | #7a7f8a | #8d929d | Zero, inactive, not yet computed |

Never use color as the only signal: add a label, a shape, a sign or a text status as well.

Manim scenes use the dark values on the dark background (`#121317`), so loops look right in both site themes.

## Typography

- System font stack (no web fonts to download: saves data on phones).
- Variables and vector names in widgets: italic, bold, labelled next to the object.
- Numbers: use `fmt()` from `src/widgets/kit/math.ts` (max 2–3 decimals, real minus sign "−").

## Layout

- Design at 360 px wide first. Widgets stack controls under the visual on phones.
- Touch targets at least 44 × 44 px.
- Every widget sits in `<Figure caption>` with a caption that describes what it shows.
