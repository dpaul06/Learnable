# Learnable

*Machine learning and deep learning, explained visually, from basic math to LLMs.* (Repository: [`dpaul06/Learnable`](https://github.com/dpaul06/Learnable).)

**Read it here: [learnable.d4dummies.com](https://learnable.d4dummies.com/)**


A free, visual, mobile-friendly website that teaches machine learning and deep learning, from basic math to advanced LLM concepts, through interactive widgets, animations, diagrams, short videos and clear text.

## Run it locally

Requires Node.js 22.12 or newer.

```bash
npm install
npm run dev        # http://localhost:4321, live reload
npm run build      # production build into dist/ (plus the search index)
npm run preview    # serve the production build
npm test           # browser tests at phone and desktop sizes (needs Google Chrome)
```

## Project documents

| Document | What's in it |
|---|---|
| [PLAN.md](PLAN.md) | Vision, teaching principles, lesson template, tech stack, mobile, affordability, funding, roadmap |
| [CURRICULUM.md](CURRICULUM.md) | The full lesson plan (~255 lessons). **The site's navigation is generated from this file.** |
| [MODEL_GALLERY.md](MODEL_GALLERY.md) | Architecture cards for ~60 influential models |
| [docs/WRITING_A_LESSON.md](docs/WRITING_A_LESSON.md) | How to add a lesson, widget or animation |
| [docs/STYLE_GUIDE.md](docs/STYLE_GUIDE.md) | Colors and visual rules |

## Where things are

```
src/content/lessons/     one folder per lesson (MDX)
src/widgets/kit/         reusable widget building blocks (plot, slider, dragging)
src/widgets/<topic>/     interactive widgets (Svelte)
src/components/          lesson building blocks (tabs, quiz, callouts, code runner, animation player)
src/pages/               site pages
src/site.config.mjs      site name, URL, repository link
animations/scenes/       Manim animation sources
scripts/                 curriculum generator, animation renderer
tests/                   Playwright browser tests
```

## License

Lesson content: CC BY-NC-SA 4.0. Code: MIT.
