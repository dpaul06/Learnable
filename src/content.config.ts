import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

// One folder per lesson: src/content/lessons/<part>/<module>/<lesson>/index.mdx
// The folder path becomes the URL, e.g. /math/linear-algebra/dot-product
// "Why this matters": shown at the top of the lesson, before any math. Required for every
// math lesson (Part 1), so students always know what a math topic is for before they learn it.
const whyItMatters = z.object({
  summary: z.string(),
  uses: z.array(z.object({
    text: z.string(),
    lesson: z.string().optional(), // lesson ID where this use is taught, e.g. P7.3
  })).min(2, 'List at least two concrete places this is used in ML'),
});

const lessons = defineCollection({
  loader: glob({
    pattern: '**/index.mdx',
    base: './src/content/lessons',
    generateId: ({ entry }) => entry.replace(/\/index\.mdx$/, ''),
  }),
  schema: z.object({
    id: z.string().regex(/^P\d+\.[A-Z]?\d+$/, 'Use the lesson ID from CURRICULUM.md, e.g. P1.B3'),
    title: z.string(),
    description: z.string(),
    minutes: z.number().int().positive(),
    difficulty: z.union([z.literal(1), z.literal(2), z.literal(3)]),
    prerequisites: z.array(z.string()).default([]),
    objectives: z.array(z.string()).min(1),
    summary: z.array(z.string()).min(1), // becomes flashcards later
    reviewed: z.coerce.date(),
    draft: z.boolean().default(false),
    whyItMatters: whyItMatters.optional(),
  }).superRefine((d, ctx) => {
    if (d.id.startsWith('P1.') && !d.whyItMatters)
      ctx.addIssue({
        code: 'custom',
        path: ['whyItMatters'],
        message: 'Math lessons (Part 1) must say why the topic matters for ML before teaching it. Add a whyItMatters block.',
      });
  }),
});

export const collections = { lessons };
