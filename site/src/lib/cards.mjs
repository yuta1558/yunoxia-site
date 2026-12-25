// Share cards (og:image): one PNG per page, /assets/cards/<id>.png, made from the card page
// /lab/cards/<id>/ of the built site by scripts/cards.mjs and committed. src/data/cards.json says for
// each page: `file`; `v`, the first 8 hex digits of the PNG's SHA-256; `alt`, the headline on the card;
// `input`, a hash of what the card was made from. /assets/* is cached for a year, so the address in
// og:image carries `v` as a query: a card made again gets a new address, and the address of an old
// share still answers.
// Plain JS with no Astro imports: Base.astro, the card pages, the script and the tests share it.
import { createHash } from 'node:crypto';
import cards from '../data/cards.json' with { type: 'json' };

export const CARD_WIDTH = 1200;
export const CARD_HEIGHT = 630;

/** '/works/hevort-lite/' → 'works-hevort-lite', '/' → 'top', '/en/' → 'en' */
export const cardId = (pathname) => pathname.replace(/^\/|\/$/g, '').replaceAll('/', '-') || 'top';

/**
 * What the head of a page says about its card. A page without a card of its own (404, lab) shows the top
 * page's, in English on an English page. Korean has no top page: a Korean page without a card gets the
 * Japanese one, where its links lead too.
 * @param {string} pathname
 * @param {string} lang
 * @param {Record<string, { file: string, v: string, alt: string, input: string }>} [manifest]  src/data/cards.json
 */
export function shareCard(pathname, lang, manifest = cards) {
  const own = manifest[pathname.endsWith('/') ? pathname : `${pathname}/`];
  const { file, v, alt } = own ?? manifest[lang === 'en' ? '/en/' : '/'];
  return { url: `${file}?v=${v}`, width: CARD_WIDTH, height: CARD_HEIGHT, type: 'image/png', alt };
}

/** The first `length` hex digits of a SHA-256 */
export const sha = (data, length = 8) => createHash('sha256').update(data).digest('hex').slice(0, length);

/** The top-level rules of a stylesheet: [prelude, body] */
function rules(css) {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const out = [];
  let depth = 0;
  let start = 0;
  let open = 0;
  for (let i = 0; i < text.length; i++) {
    if (text[i] === ';' && depth === 0) start = i + 1; // @import, @layer a, b;
    else if (text[i] === '{' && depth++ === 0) open = i;
    else if (text[i] === '}' && --depth === 0) {
      out.push([text.slice(start, open).trim(), text.slice(open + 1, i).trim()]);
      start = i + 1;
    }
  }
  return out;
}

const inRange = (spec, chars) =>
  spec.split(',').some((r) => {
    const [lo, hi = lo] = r.trim().replace(/^U\+/i, '').split('-').map((x) => parseInt(x, 16));
    return chars.some((c) => c >= lo && c <= hi);
  });

/**
 * The part of a stylesheet that can reach a page: the font faces whose range holds one of its characters,
 * and the rules whose classes, attributes and elements all occur in it. What stands in the brackets of
 * :is(), :not() and the like is not looked at, so a rule is kept too often, never dropped by mistake.
 * @param {string} css
 * @param {{ classes: Set<string>, attributes: Set<string>, elements: Set<string>, chars: number[] }} page
 */
export function reaching(css, page) {
  const all = (text, pattern, set) => [...text.matchAll(pattern)].every((m) => set.has(m[1]));
  const canMatch = (prelude) => {
    let selector = prelude;
    while (/\([^()]*\)/.test(selector)) selector = selector.replace(/\([^()]*\)/g, '');
    return selector.split(',').some(
      (s) =>
        all(s, /\.(-?[A-Za-z_][\w-]*)/g, page.classes) &&
        all(s, /\[([\w-]+)/g, page.attributes) &&
        all(s.replace(/\[[^\]]*\]/g, ''), /(?:^|[\s>+~])([a-z][\w-]*)/g, page.elements),
    );
  };
  const kept = [];
  for (const [prelude, body] of rules(css)) {
    if (prelude === '@font-face') {
      const range = /unicode-range:\s*([^;}]+)/i.exec(body)?.[1];
      if (!range || inRange(range, page.chars)) kept.push(`${prelude}{${body}}`);
    } else if (/^@(media|supports|layer|container)\b/.test(prelude)) {
      // A card is taken on a light screen, without forced colours
      if (/^@media print\b|prefers-color-scheme:\s*dark|forced-colors:\s*active/.test(prelude)) continue;
      const inner = reaching(body, page);
      if (inner) kept.push(`${prelude}{${inner}}`);
    } else if (!prelude.startsWith('@') && canMatch(prelude)) {
      kept.push(`${prelude}{${body}}`);
    }
  }
  return kept.join('\n');
}

/**
 * What a card is made from, as one short hash: its page as built, the CSS that can reach it and the bytes
 * of its pictures. A changed headline, drawing, token or font marks the cards it can show on as stale; an
 * edit to a rule no card uses, or a new character elsewhere on the site, marks none.
 * @param {string} html  the card page
 * @param {(path: string) => string | Uint8Array} read  a file of the built site by its path ('/_astro/….css')
 */
export function cardInput(html, read) {
  const links = [...html.matchAll(/<link\b[^>]*>/g)].map((m) => m[0]).filter((l) => /rel="stylesheet"/.test(l));
  const css = [
    ...links.map((l) => String(read(/href="([^"]+)"/.exec(l)[1]))),
    ...[...html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]),
  ];
  // The stylesheets are looked at by what they hold: their file names change with any edit to any page
  const bare = html.replace(/<style\b[\s\S]*?<\/style>/g, '').replace(/<link\b[^>]*rel="stylesheet"[^>]*>/g, '');
  const markup = bare.replace(/<script\b[\s\S]*?<\/script>/g, '');
  const tags = [...markup.matchAll(/<([a-z][\w-]*)([^>]*)>/gi)];
  const text = markup.replace(/<[^>]+>/g, '');
  const page = {
    elements: new Set(tags.map((m) => m[1].toLowerCase())),
    attributes: new Set(tags.flatMap((m) => [...m[2].matchAll(/(?:^|\s)([a-z][\w-]*)/gi)].map((a) => a[1]))),
    classes: new Set([...markup.matchAll(/\bclass="([^"]+)"/g)].flatMap((m) => m[1].split(/\s+/))),
    // Labels are set in upper case by CSS
    chars: [...new Set(text + text.toUpperCase())].map((c) => c.codePointAt(0)),
  };
  const pictures = [...markup.matchAll(/<img\b[^>]*?\ssrc="(\/[^"]+)"/g)].map((m) => sha(read(m[1]), 16));
  return sha([bare, ...css.map((c) => reaching(c, page)), ...pictures].join('\n'), 16);
}
