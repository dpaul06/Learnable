import { withBase } from './base';
import { getCollection, type CollectionEntry } from 'astro:content';
import data from '../data/curriculum.json';

export type CurriculumLesson = { id: string; title: string; slug: string; keyIdeas: string; visual: string };
export type CurriculumModule = { code: string; title: string; slug: string | null; lessons: CurriculumLesson[] };
export type CurriculumPart = { number: number; title: string; slug: string; modules: CurriculumModule[] };

export const curriculum = data as { lessonCount: number; parts: CurriculumPart[] };

/** Lessons in course order, each with its published page (if written yet). */
export async function getOutline() {
  const published = await getCollection('lessons', ({ data }) => import.meta.env.DEV || !data.draft);
  const byId = new Map<string, CollectionEntry<'lessons'>>(published.map((e) => [e.data.id, e]));

  const flat: Array<CurriculumLesson & { entry?: CollectionEntry<'lessons'>; url?: string; part: CurriculumPart; module: CurriculumModule }> = [];
  for (const part of curriculum.parts)
    for (const module of part.modules)
      for (const lesson of module.lessons) {
        const entry = byId.get(lesson.id);
        flat.push({ ...lesson, entry, url: entry ? withBase(`/${entry.id}/`) : undefined, part, module });
      }

  for (const e of published)
    if (!flat.some((l) => l.id === e.data.id))
      throw new Error(`Lesson ${e.id} has id ${e.data.id}, which is not in CURRICULUM.md`);

  return { flat, published, byId };
}

export const difficultyLabel = (d: number) => ['', 'Beginner', 'Intermediate', 'Advanced'][d];
