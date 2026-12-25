// The mechanical part of VOICE.md, for scripts/cms.mjs: what a program can tell about a post without
// judging it. `push` prints these as warnings and sends the post all the same. No I/O.
import { mapOutsideCode } from './images.mjs';

// Kana, kanji and 々. The middle dot ・ is punctuation: it takes no space on either side.
const JA = '\\u3005\\u3041-\\u309f\\u30a1-\\u30fa\\u30fc-\\u30ff\\u3400-\\u4dbf\\u4e00-\\u9fff';
const GAP = '\ufffc'; // stands in for code, URLs and the edges of a picture: touches nothing

const RULES = [
  // A half-width ! ? or ... counts when it closes Japanese text
  [new RegExp(`[！？…]|(?<=[${JA}」）])(?:[!?]|\\.{3})`, 'g'), '！, ？ or … (VOICE.md, "Never")'],
  // Marks that belong to the Latin side: 220 °C, 90%, QLC+, C#, 2.5×, mm³
  [new RegExp(`[${JA}](?=[A-Za-z0-9])|[A-Za-z0-9][%°+#×²³]*(?=[${JA}])`, 'g'), 'no half-width space between Japanese and a Latin word or a digit (VOICE.md, "Numbers")'],
  [/[０-９Ａ-Ｚａ-ｚ]+/g, 'full-width letters or digits (VOICE.md, "Numbers")'],
  [new RegExp(`\\([^()]*[${JA}][^()]*\\)|(?<=[${JA}])\\([^()]*\\)|\\([^()]*\\)(?=[${JA}])`, 'g'), 'half-width brackets in Japanese, which takes （） (VOICE.md, "Numbers")'],
];
const BOLD = /\*\*[^\s*](?:[^*]*[^\s*])?\*\*/g;

/** Up to three of the places a rule found, each with a few characters around it */
function places(found) {
  const shown = found.slice(0, 3).map(({ block, at, size }) => `「${block.slice(Math.max(0, at - 5), at + size + 5).replaceAll(GAP, '').trim()}」`);
  return `${shown.join(', ')}${found.length > 3 ? ` and ${found.length - 3} more` : ''}`;
}

/**
 * Warnings for the body of a post: Markdown without its front matter. One line for each kind of slip.
 * Code (blocks and spans) and URLs are not read.
 */
export function voiceWarnings(content) {
  const blocks = [];
  mapOutsideCode(content, (text) => {
    blocks.push(
      ...text
        .replace(/``[^\n]*?``|`[^`\n]*`/g, GAP)
        .replace(/!\[([^\]]*)\]\((?:[^()\s]|\([^()\s]*\))+\)/g, `${GAP}$1${GAP}`)
        .replace(/\[([^\]]*)\]\((?:[^()\s]|\([^()\s]*\))+\)/g, '$1')
        .replace(/https?:\/\/[\x21-\x7e]+/g, GAP)
        .split(/\n\s*\n/),
    );
    return text;
  }, { inline: false }); // spans are taken out above: the text around them stays one piece

  const find = (texts, pattern) => texts.flatMap((block) => [...block.matchAll(pattern)].map((m) => ({ block, at: m.index, size: m[0].length })));
  const out = [];
  // Emphasis marks go before the other rules read the text: 「**LPD8**を」 lacks a space too
  const plain = blocks.map((block) => block.replace(/\*+/g, ''));
  for (const [pattern, what] of RULES) {
    const found = find(plain, pattern);
    if (found.length) out.push(`${what}: ${places(found)}`);
  }
  const bold = find(blocks, BOLD);
  if (bold.length) out.push(`bold in running text (VOICE.md, "Never"; code goes in backticks): ${places(bold)}`);
  return out;
}

const TITLE_BYTES = 70;

/** A title too long for the link preview that cuts first, or null */
export function titleWarning(title) {
  const bytes = Buffer.byteLength(title);
  return bytes > TITLE_BYTES ? `the title is ${bytes} bytes long in UTF-8, over ${TITLE_BYTES} (a Japanese character is three bytes): link previews in Discord cut the title there` : null;
}
