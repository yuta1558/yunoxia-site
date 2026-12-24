import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';
import { joinPhrases } from './lib/work-title.mjs';

// Optional `phrases`: the title in parts, for a long title that may wrap only between them (the h1
// and the card name). The parts must spell the title, so the two cannot drift apart.
const phrases = z.array(z.string().min(1)).min(2).optional();
const phrasesSpellTitle = (lang: 'ja' | 'en' | 'ko') =>
  [
    (data: { title: string; phrases?: string[] }) => !data.phrases || joinPhrases(data.phrases, lang) === data.title,
    { message: 'phrases must spell the title (flush in Japanese, a space between them otherwise)', path: ['phrases'] },
  ] as const;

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
    // Numbers for the SpecList: label, value as written, unit, one line. Only real, checked values.
    specs: z.array(z.object({ l: z.string(), v: z.string(), u: z.string().optional(), t: z.string().optional() })).optional(),
  }).refine(...phrasesSpellTitle('ja')),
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
    // Numbers for the SpecList: label, value as written, unit, one line. Only real, checked values.
    specs: z.array(z.object({ l: z.string(), v: z.string(), u: z.string().optional(), t: z.string().optional() })).optional(),
  }).refine(...phrasesSpellTitle('en')),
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
  }).refine(...phrasesSpellTitle('ko')),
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
