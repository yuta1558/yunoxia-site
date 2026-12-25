// node --test tests/unit — VOICE.md teaches by quoting the site, so what it quotes has to be there.
// Which quotations are the site's own is said at the top of that file ("Quotations").
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const src = new URL('../../src/', import.meta.url);
const voice = readFileSync(new URL('../../../VOICE.md', import.meta.url), 'utf8');

const oneSpace = (text) => text.replace(/\s+/g, ' ');
const withoutLinks = (text) => text.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1');

/** The texts VOICE.md quotes as the site's own, each with its line number */
function quotations(markdown) {
  const found = [];
  markdown.split('\n').forEach((whole, i) => {
    const add = (text) => text && found.push({ line: i + 1, text });
    const line = withoutLinks(whole).replace(/~~.*?~~/g, '').replace(/Made up:.*/, '');
    if (line.startsWith('> ')) add(line.slice(2));
    let depth = 0;
    let start = 0;
    let rest = ''; // what stands outside 「」
    [...line].forEach((ch, at, all) => {
      if (ch === '「' && depth++ === 0) start = at + 1;
      if (!depth) rest += ch;
      if (ch === '」' && depth && --depth === 0) add(all.slice(start, at).join(''));
    });
    assert.equal(depth, 0, `VOICE.md:${i + 1}: a 「 is not closed on its line, so the quotation cannot be checked`);
    // One or two words in "" are a word spoken about or a heading, unless they are a sentence ("Remake it.")
    for (const [, text] of rest.matchAll(/"([^"]+)"/g)) if (/\.$/.test(text) || text.split(' ').length > 2) add(text);
  });
  return found;
}

/** Every file that holds words a visitor reads. pages/lab/ is a workbench, not the site. */
const files = readdirSync(src, { recursive: true })
  .filter((f) => /^content\/.+\.md$|\.astro$|^i18n\/ui\.ts$/.test(f) && !f.startsWith('pages/lab/'))
  .map((f) => readFileSync(new URL(f, src), 'utf8')
    // Comments; a glob such as '…/works/*.md' opens none
    .replace(/<!--.*?-->|(?<=^|[\s{])\/\*.*?\*\/|^\s*\/\/[^\n]*$/gms, '')
    .replace(/<style>.*?<\/style>/gs, '')
    .replace(/\\u00a0|&nbsp;/g, ' ')
    .replace(/\\(['"])/g, '$1'))
  .map((text) => ({
    // As read on the page, and as typed (a description or an aria-label is an attribute of a tag)
    texts: [withoutLinks(text).replace(/<[^>]+>/g, ''), text].map(oneSpace),
    // A sentence with values filled in, as a pattern: `…の ${n} 件。`
    templates: [...text.matchAll(/`([^`\n]*)`/g)]
      .map(([, t]) => t.split(/\$\{(?:[^{}]|\{[^{}]*\})*\}/))
      .filter((parts) => parts.length > 1 && parts.join('').length > 10)
      .map((parts) => new RegExp(`^${parts.map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('.*')}$`)),
  }));

/** The pieces between the … of a quotation, in this order, in one text */
const holds = (text, pieces) => {
  let from = 0;
  return pieces.every((piece) => {
    const at = text.indexOf(piece, from);
    from = at + piece.length;
    return at >= 0;
  });
};
const onTheSite = (quotation) => {
  const pieces = oneSpace(quotation).split('…').map((p) => p.trim()).filter(Boolean);
  return files.some(({ texts, templates }) => texts.some((t) => holds(t, pieces)) || templates.some((t) => t.test(quotation)));
};

test('every sentence VOICE.md quotes from the site is on the site', () => {
  const quoted = quotations(voice);
  // Counted so that a change of its marks cannot empty the check
  assert.ok(quoted.length > 60, `only ${quoted.length} quotations read`);
  const gone = quoted.filter(({ text }) => !onTheSite(text)).map(({ line, text }) => `  VOICE.md:${line}: ${text}`);
  assert.equal(
    gone.length,
    0,
    `VOICE.md quotes text that is not under site/src:\n${gone.join('\n')}\n` +
      'Change the quotation or the site, in the same pull request. A made-up sentence is marked as "Quotations" at the top of VOICE.md says.',
  );
});

test('what is struck out or made up is not taken for a quotation, and what is quoted is found', () => {
  const sample = '- Never ~~「こちら」~~: 「[演出](/a/)は「層」を…増えた。」 "one two" "one two three" "Stop."\n- Made up: 「無い文。」\n> 引用。';
  assert.deepEqual(quotations(sample).map((q) => `${q.line} ${q.text}`), ['1 演出は「層」を…増えた。', '1 one two three', '1 Stop.', '3 引用。']);
  assert.equal(onTheSite('このサイトには無い文です。'), false);
});

// The alt text of a figure is put together from its data, so its numbers are checked there
test('the alt text VOICE.md quotes has the numbers of the figure', () => {
  const { x, y, sources } = JSON.parse(readFileSync(new URL('research/data/profile-density.json', src), 'utf8'));
  const [i, j, n] = sources.orca.cells.reduce((a, b) => (b[2] > a[2] ? b : a));
  const range = (axis, bin) => [bin, bin + 1].map((k) => axis.min + (k * (axis.max - axis.min)) / axis.bins);
  const [temp, flow] = [range(x, i), range(y, j)];
  for (const text of [`最も多いのは ${temp.join('〜')} °C、${flow.join('〜')} mm³/s の ${n} 件。`, `Most common: ${temp.join(' to ')} °C at ${flow.join(' to ')} mm³/s, ${n} profiles.`]) {
    assert.ok(voice.includes(text), `the figure on Research now says "${text}": put it into the example under "Alt text" in VOICE.md`);
  }
});
