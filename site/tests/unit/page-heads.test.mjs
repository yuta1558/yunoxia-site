// node --test tests/unit — the headlines and titles of the fixed pages (src/lib/page-heads.mjs)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { PAGE_HEADS } from '../../src/lib/page-heads.mjs';
import { NAV_SECTIONS } from '../../src/lib/sheet.mjs';

const src = new URL('../../src/', import.meta.url);
const read = (file) => readFileSync(new URL(file, src), 'utf8');
const pages = Object.entries(PAGE_HEADS);
const langOf = (path) => (path.startsWith('/en/') ? 'en' : 'ja');

test('every fixed page has an entry, and takes its title and its h1 from it', () => {
  // The pages with one address each: no [slug], no 404, no lab
  const files = readdirSync(new URL('pages/', src), { recursive: true }).filter((f) => f.endsWith('.astro') && !/\[|404|^lab\//.test(f));
  const pathOf = (f) => `/${f.replace(/(index)?\.astro$/, '')}/`.replace(/\/+/g, '/');
  assert.deepEqual(files.map(pathOf).sort(), Object.keys(PAGE_HEADS).sort(), 'a fixed page and src/lib/page-heads.mjs go together: add or remove the entry');
  for (const f of files) {
    const path = pathOf(f);
    if (!PAGE_HEADS[path].title) continue; // the top pages: components/Home.astro, checked below
    const text = read(`pages/${f}`);
    assert.ok(text.includes(`PAGE_HEADS['${path}']`), `src/pages/${f} does not read PAGE_HEADS['${path}']`);
    assert.match(text, /<Base title=\{title\}/, `src/pages/${f}: the title belongs in src/lib/page-heads.mjs`);
    assert.match(text, /<h1 [^>]*>\{head/, `src/pages/${f}: the headline belongs in src/lib/page-heads.mjs, or its share card goes out of date unseen`);
  }
  for (const path of ['/', '/en/']) assert.ok(read('components/Home.astro').includes(`h1: PAGE_HEADS['${path}'].head`), `Home.astro does not read the motto of ${path}`);
});

test('a title says more than the name of its section, once per language', () => {
  const seen = new Set();
  for (const [path, { title }] of pages) {
    if (path === '/' || path === '/en/') continue;
    assert.ok(title, `${path} has no title`);
    assert.ok(!NAV_SECTIONS.some((s) => s.label === title), `${path}: "${title}" is only the section's name; a search result shows it without the page around it`);
    assert.ok(Buffer.byteLength(title) <= 70, `${path}: the title has ${Buffer.byteLength(title)} bytes, and Discord cuts a link's title at 70`);
    const key = `${langOf(path)} ${title}`;
    assert.ok(!seen.has(key), `two pages are called "${title}"`);
    seen.add(key);
  }
});

test('a headline ends in a full stop, and the served fonts have its characters', () => {
  const css = read('styles/fonts.generated.css');
  const covers = (weight) => {
    const ranges = (css.match(/@font-face\s*\{[^}]*\}/g) ?? [])
      .filter((f) => f.includes(`font-weight: ${weight};`))
      .flatMap((f) => /unicode-range:\s*([^;]+);/.exec(f)[1].split(','))
      .map((r) => r.trim().slice(2).split('-').map((x) => parseInt(x, 16)));
    return (ch) => ranges.some(([lo, hi = lo]) => ch.codePointAt(0) >= lo && ch.codePointAt(0) <= hi);
  };
  for (const [path, { head }] of pages) {
    assert.match(head.at(-1), /[。.]$/, `${path}: a headline ends in a full stop`);
    // Only the motto is heavy
    const weight = path === '/' || path === '/en/' ? 700 : 300;
    const missing = [...head.join('')].filter((ch) => ch > '\x7f' && !covers(weight)(ch));
    assert.deepEqual(missing, [], `${path}: the page and its card would show ${missing.join('')} in a system font. ` +
      'Run `npm run fonts`: scripts/font-subsets.mjs reads src/lib/page-heads.mjs, and takes the heavy weight from the Japanese motto there. If this stays, the font itself lacks the character.');
  }
});
