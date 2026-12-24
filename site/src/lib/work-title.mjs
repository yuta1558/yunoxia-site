// A work whose title is too long for one line can say where it may break: front matter `phrases`
// lists the title in parts, and the h1 and the card name wrap only between them (.phrases in
// global.css; the design system: a name never breaks in the middle of a phrase). `title` stays the
// one source for <title>, the breadcrumb, cards without phrases and RSS, so the parts must spell it.
import { withFullStop } from './headline.mjs';

/** The parts as Phrases.astro sets them: flush in Japanese, a space between them otherwise. */
export function joinPhrases(phrases, lang = 'ja') {
  return phrases.map((p) => String(p).trim()).join(lang === 'ja' ? '' : ' ');
}

/** The parts for an h1: the full stop headline.mjs gives the title goes into the last one. */
export function headlinePhrases(title, phrases, lang = 'ja') {
  const bare = String(title ?? '').trimEnd();
  const stop = withFullStop(bare, lang).slice(bare.length);
  return phrases.map((p, i) => String(p).trim() + (i === phrases.length - 1 ? stop : ''));
}
