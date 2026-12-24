// Seams between phrase spans (.phrases, components/Phrases.astro).
// English and Korean set a word space at every seam. Japanese sets phrases flush, except where a
// digit or Latin letter meets Japanese text: there the site writes a space (「流量は 2.5 倍」,
// 「BLTouch トラブルシューティング」), and a seam must not swallow it. Punctuation and brackets take none.

const ALNUM = /[0-9A-Za-z]/;
const JAPANESE = /[぀-ゟ゠-ヿ㐀-鿿豈-﫿々〆]/;
const JA_PUNCTUATION = /[・゠]/; // inside the katakana block, but punctuation

/** The flat text of one part (a phrase, or a phrase made of smaller phrases). */
export function partText(part) {
  return (Array.isArray(part) ? part.map(partText).join('') : String(part)).trim();
}

/** True when the seam between two phrases needs a space. */
export function seamSpace(before, after, lang) {
  if (lang !== 'ja') return true;
  const a = partText(before).at(-1) ?? '';
  const b = partText(after).at(0) ?? '';
  const ja = (c) => JAPANESE.test(c) && !JA_PUNCTUATION.test(c);
  return (ALNUM.test(a) && ja(b)) || (ja(a) && ALNUM.test(b));
}
