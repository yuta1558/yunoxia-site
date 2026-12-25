import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';
import { phrasesProblem } from './lib/work-title.mjs';

// Optional `phrases`: the title in parts, for a long title that may wrap only between them (the h1
// and the card name). A part may be a list of its own, one level deep: a group (a long compound
// word). On the Work's own page the group stays whole where the title has 11em of room and breaks
// between its phrases where it does not (WorkPage.astro); in a card it always flows with the other
// phrases, so the name breaks at the group's seam (WorkCards.astro).
// The parts must spell the title, so the two cannot drift apart: they are read off the title in
// order, and the title decides where a space stands between two of them.
const phrase = z.string().min(1);
const phrases = z.array(z.union([phrase, z.array(phrase).min(2)])).min(2).optional();
const phrasesSpellTitle = (data: { title: string; phrases?: (string | string[])[] }, ctx: z.RefinementCtx) => {
  const problem = data.phrases && phrasesProblem(data.title, data.phrases);
  if (problem) ctx.addIssue({ code: 'custom', message: problem, path: ['phrases'] });
};

const works = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/works' }),
  schema: z.object({
    title: z.string(),
    phrases,
    summary: z.string(),
    // Meta description only (falls back to summary)
    description: z.string().optional(),
    status: z.enum(['進行中', '完了', '構想']),
    updated: z.coerce.date(),
    tags: z.array(z.string()).default([]),
    // Card picture: a photo, screenshot or drawing under /assets/works/ (new file name on change)
    cover: z.string().optional(),
    coverAlt: z.string().optional(),
    // Numbers for the SpecList: label (English in every language: SpecList marks it lang="en"), value as
    // written, unit, one line. Only real, checked values.
    specs: z.array(z.object({ l: z.string(), v: z.string(), u: z.string().optional(), t: z.string().optional() })).optional(),
  }).superRefine(phrasesSpellTitle),
});

// English versions of Works. File names (ids) match the Japanese entries one to one.
const worksEn = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/en/works' }),
  schema: z.object({
    title: z.string(),
    phrases,
    summary: z.string(),
    // Meta description only (falls back to summary)
    description: z.string().optional(),
    status: z.enum(['In progress', 'Done', 'Planned']),
    updated: z.coerce.date(),
    tags: z.array(z.string()).default([]),
    cover: z.string().optional(),
    coverAlt: z.string().optional(),
    // Numbers for the SpecList: label (English in every language: SpecList marks it lang="en"), value as
    // written, unit, one line. Only real, checked values.
    specs: z.array(z.object({ l: z.string(), v: z.string(), u: z.string().optional(), t: z.string().optional() })).optional(),
  }).superRefine(phrasesSpellTitle),
});

// Korean versions of Works (only some have one). File names (ids) match the Japanese entries.
const worksKo = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/ko/works' }),
  schema: z.object({
    title: z.string(),
    phrases,
    summary: z.string(),
    description: z.string().optional(),
    status: z.enum(['진행 중', '완료', '계획']),
    updated: z.coerce.date(),
    tags: z.array(z.string()).default([]),
    cover: z.string().optional(),
    coverAlt: z.string().optional(),
    specs: z.array(z.object({ l: z.string(), v: z.string(), u: z.string().optional(), t: z.string().optional() })).optional(),
  }).superRefine(phrasesSpellTitle),
});

const log = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/log' }),
  schema: z.object({
    title: z.string(),
    date: z.coerce.date(),
    tags: z.array(z.string()).default([]),
  }),
});

export const collections = { works, worksEn, worksKo, log };
