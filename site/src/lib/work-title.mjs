// A work whose title is too long for one line can say where it may break: front matter `phrases`
// lists the title in parts, and the h1 and the card name wrap only between them (.phrases in
// global.css; the design system: a name never breaks in the middle of a phrase). A part may be a
// list of its own: a group (a long compound word). On the Work's own page the group stays whole
// where the title has 11em of room and breaks between its phrases where it does not; in a card it
// always flows with the other phrases (WorkPage.astro, WorkCards.astro). `title` stays the one
// source for <title>, the breadcrumb, cards without phrases and RSS, so the parts must spell it.
import { withFullStop } from './headline.mjs';
import { setPhrases, titleSeams } from './phrases.mjs';

/**
 * What is wrong with `phrases` for this title, or undefined. The rule: the parts, read in order
 * (a group's phrases one after the other), are the title, with nothing between two parts but the
 * white space the title has there. The title decides where a space is set; the language does not.
 */
export function phrasesProblem(title, phrases) {
  const { error } = titleSeams(title, phrases);
  return error && `phrases must spell the title: its parts in order, with nothing between two parts but the white space the title has there. Here ${error}`;
}

/**
 * The text of the parts as Phrases.astro sets them (lib/phrases.mjs): with a `title`, its own white
 * space at each seam (parts that do not spell it throw); without one, by the seam rule for free lists.
 * No page calls this: it is the unit tests' oracle for the text a list sets.
 */
export function joinPhrases(phrases, lang = 'ja', title) {
  return setPhrases(phrases, lang, title)
    .flatMap((p) => (p.parts ? [p.before, ...p.parts.flatMap((s) => [s.before, s.text])] : [p.before, p.text]))
    .join('');
}

/** The parts for an h1: the full stop headline.mjs gives the title goes into the last phrase. */
export function headlinePhrases(title, phrases, lang = 'ja') {
  const bare = String(title ?? '').trimEnd();
  const stop = withFullStop(bare, lang).slice(bare.length);
  const trim = (p) => String(p).trim();
  const parts = phrases.map((p) => (Array.isArray(p) ? p.map(trim) : trim(p)));
  const last = parts.at(-1);
  if (Array.isArray(last)) last[last.length - 1] += stop;
  else parts[parts.length - 1] = last + stop;
  return parts;
}
