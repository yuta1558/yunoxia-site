// Seams between phrase spans (.phrases, components/Phrases.astro): what stands between two phrases.
//
// A list that spells a title (a Work's `phrases`) takes its seams from the title: the parts are
// read off the title in order, and a seam is the white space the title has at that place, or
// nothing. So no rule about scripts can set a title differently from how it was written.
//
// A free list (the top page's statement) has no such text, so a rule decides. English and Korean
// set a word space at every seam. Japanese sets phrases flush, except where a digit or Latin letter
// meets Japanese text or another digit or Latin letter: there the site writes a space
// (「流量は 2.5 倍」, "LPD8 DMX Kit"), and a seam must not swallow it. Punctuation and brackets take none.

const ALNUM = /[0-9A-Za-z]/;
const JAPANESE = /[぀-ゟ゠-ヿ㐀-鿿豈-﫿々〆]/;
const JA_PUNCTUATION = /[・゠]/; // inside the katakana block, but punctuation

/** The flat text of one part (a phrase, or a group of phrases). */
export function partText(part) {
  return (Array.isArray(part) ? part.map(partText).join('') : String(part)).trim();
}

/**
 * True when the seam between two phrases of a free list needs a space. setPhrases asks phrase by
 * phrase (groups opened); asked about a group, the answer goes by its outer characters.
 */
export function seamSpace(before, after, lang) {
  if (lang !== 'ja') return true;
  const a = partText(before).at(-1) ?? '';
  const b = partText(after).at(0) ?? '';
  const ja = (c) => JAPANESE.test(c) && !JA_PUNCTUATION.test(c);
  return (ALNUM.test(a) && (ja(b) || ALNUM.test(b))) || (ja(a) && ALNUM.test(b));
}

/** The phrases in reading order, groups opened, white space around each removed. */
const leaves = (parts) => parts.flat().map((p) => String(p).trim());

const quote = (s) => JSON.stringify(s);

/**
 * Reads the parts off the title. `{ seams }` holds what the title has between each phrase and the
 * next (white space or ''); `{ error }` says which phrase does not follow, when they do not spell it.
 * Phrases are counted with groups opened ("phrase 3" may stand in the second part of the list), so
 * the message calls them phrases and never numbers a part.
 */
export function titleSeams(title, parts) {
  const text = String(title ?? '').trim();
  const seams = [];
  let at = 0;
  for (const [i, leaf] of leaves(parts).entries()) {
    const gap = /^\s*/.exec(text.slice(at))[0];
    const rest = text.slice(at + gap.length);
    if (!leaf || !rest.startsWith(leaf)) {
      const after = at === 0 ? 'the start of the title' : quote(text.slice(0, at));
      return { error: `phrase ${i + 1} ${quote(leaf)} does not follow ${after}: the title ${rest ? `goes on with ${quote(rest)}` : 'ends there'}` };
    }
    if (i > 0) seams.push(gap);
    at += gap.length + leaf.length;
  }
  const left = text.slice(at).trim();
  return left ? { error: `the title goes on after the last part: ${quote(left)}` } : { seams };
}

/**
 * The list as Phrases.astro sets it: every phrase with what stands before it (`before`: '' or
 * white space). A group keeps its phrases under `parts`. With a `title` the seams are the title's
 * (and parts that do not spell it throw); without one the seamSpace rule decides.
 */
export function setPhrases(parts, lang, title) {
  const flat = leaves(parts);
  let seams;
  if (title === undefined) {
    seams = flat.slice(1).map((leaf, i) => (seamSpace(flat[i], leaf, lang) ? ' ' : ''));
  } else {
    const read = titleSeams(title, parts);
    if (read.error) throw new Error(`${read.error} (title ${quote(title)})`);
    seams = read.seams;
  }
  let n = 0;
  const phrase = () => ({ before: n === 0 ? '' : seams[n - 1], text: flat[n++] });
  return parts.map((part) => {
    if (!Array.isArray(part)) return phrase();
    const [first, ...others] = part.map(phrase);
    return { before: first.before, parts: [{ ...first, before: '' }, ...others] };
  });
}
