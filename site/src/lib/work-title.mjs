// A work whose title is too long for one line can say where it may break: front matter `phrases`
// lists the title in parts, and the h1 and the card name wrap only between them (.phrases in
// global.css; the design system: a name never breaks in the middle of a phrase). `title` stays the
// one source for <title>, the breadcrumb, cards without phrases and RSS, so the parts must spell it.
import { withFullStop } from './headline.mjs';
import { seamSpace } from './phrases.mjs';

/**
 * The parts as Phrases.astro sets them, by the same seam rule (lib/phrases.mjs): a space between
 * them in English and Korean; flush in Japanese, except where a digit or Latin letter meets Japanese text.
 */
export function joinPhrases(phrases, lang = 'ja') {
  const parts = phrases.map((p) => String(p).trim());
  return parts.map((p, i) => (i > 0 && seamSpace(parts[i - 1], p, lang) ? ' ' : '') + p).join('');
}

/** The parts for an h1: the full stop headline.mjs gives the title goes into the last one. */
export function headlinePhrases(title, phrases, lang = 'ja') {
  const bare = String(title ?? '').trimEnd();
  const stop = withFullStop(bare, lang).slice(bare.length);
  return phrases.map((p, i) => String(p).trim() + (i === phrases.length - 1 ? stop : ''));
}
