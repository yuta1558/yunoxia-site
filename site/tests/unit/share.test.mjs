// node --test tests/unit — when a CMS post's own picture is its share card, and what happens to the shell's tags.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cardTags, pictureCard } from '../../functions/_lib/share.js';
import { KEY_RE } from '../../functions/_lib/posts.js';

const ORIGIN = 'https://yunoxia.one';
const at = (name) => `/api/upload?key=${encodeURIComponent(`blog/1-0123abcd${name}`)}`;

test('a large landscape picture is the card, with its size and type from the key', () => {
  assert.deepEqual(pictureCard(at('-1600x900.webp'), ORIGIN), {
    'og:image': 'https://yunoxia.one/api/upload?key=blog%2F1-0123abcd-1600x900.webp',
    'og:image:width': '1600',
    'og:image:height': '900',
    'og:image:type': 'image/webp',
  });
});

test('at least 1200 px wide, and between 1.45:1 and 2.1:1', () => {
  for (const size of ['1200x630', '1200x800', '1450x1000', '2100x1000', '2000x1125']) assert.ok(pictureCard(at(`-${size}.jpg`), ORIGIN), size);
  for (const size of ['1199x630', '180x180', '1200x1200', '1600x1200', '1449x1000', '2101x1000', '900x1600']) assert.equal(pictureCard(at(`-${size}.jpg`), ORIGIN), null, size);
});

test('no picture, a key without a size and a foreign address are no card', () => {
  for (const value of ['', null, undefined, at('.png'), 'https://example.com/a-1600x900.png', '/api/upload?key=%E0%A4%A']) assert.equal(pictureCard(value, ORIGIN), null, String(value));
});

test('every kind of picture the CMS stores has a type', () => {
  const extensions = /\(((?:\w+\|)+\w+)\)\$/.exec(KEY_RE.source)[1].split('|');
  assert.ok(extensions.length >= 5);
  for (const ext of extensions) assert.match(pictureCard(at(`-1600x900.${ext}`), ORIGIN)['og:image:type'], /^image\/\w+$/, `${ext}: add it to TYPES in functions/_lib/share.js`);
});

/** The shell's tags after the handler: [property, content] of those that are left */
const rewrite = (card) => {
  const shell = [['og:image', 'log.png'], ['og:image:width', '1200'], ['og:image:height', '630'], ['og:image:type', 'image/png'], ['og:image:alt', 'the Log card'], ['og:image:secure_url', 'log.png']];
  return shell.flatMap(([property, content]) => {
    const tag = { property, content };
    let gone = false;
    cardTags(card).element?.({ getAttribute: (name) => tag[name], setAttribute: (name, value) => (tag[name] = value), remove: () => (gone = true) });
    return gone ? [] : [[tag.property, tag.content]];
  });
};

test('the image tags of the shell change together or not at all', () => {
  assert.deepEqual(Object.fromEntries(rewrite(null)), {
    'og:image': 'log.png', 'og:image:width': '1200', 'og:image:height': '630', 'og:image:type': 'image/png', 'og:image:alt': 'the Log card', 'og:image:secure_url': 'log.png',
  });
  const card = pictureCard(at('-1600x900.webp'), ORIGIN);
  // Nothing of the Log's card is left beside the picture: no alt, no type, no tag added to the shell later
  assert.deepEqual(Object.fromEntries(rewrite(card)), card);
  assert.deepEqual(Object.fromEntries(rewrite({ ...card, 'og:image:type': undefined })), { 'og:image': card['og:image'], 'og:image:width': '1600', 'og:image:height': '900' });
});
