// node --test tests/unit — share cards (src/lib/cards.mjs, src/data/cards.json, public/assets/cards/).
// Whether a card still shows what its page says needs a build: node scripts/cards.mjs --check.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CARD_HEIGHT, CARD_WIDTH, cardId, cardInput, reaching, sha, shareCard } from '../../src/lib/cards.mjs';
import { PAGE_HEADS } from '../../src/lib/page-heads.mjs';

const manifest = JSON.parse(readFileSync(new URL('../../src/data/cards.json', import.meta.url), 'utf8'));

test('a card is called after the path of its page', () => {
  assert.equal(cardId('/'), 'top');
  assert.equal(cardId('/en/'), 'en');
  assert.equal(cardId('/en/works/hevort-lite/'), 'en-works-hevort-lite');
});

test('shareCard: the page’s own card, with the hash of the picture in the address', () => {
  const { file, v, alt } = manifest['/works/hevort-lite/'];
  const card = { url: `${file}?v=${v}`, width: 1200, height: 630, type: 'image/png', alt };
  assert.deepEqual(shareCard('/works/hevort-lite/', 'ja'), card);
  assert.deepEqual(shareCard('/works/hevort-lite', 'ja'), card, 'without the slash');
});

test('shareCard: a page without a card shows the top page’s, in its language where there is one', () => {
  const [ja, en] = [shareCard('/', 'ja'), shareCard('/en/', 'en')];
  assert.notEqual(ja.url, en.url);
  assert.deepEqual(shareCard('/404/', 'ja'), ja);
  assert.deepEqual(shareCard('/en/404/', 'en'), en);
  assert.deepEqual(shareCard('/lab/components/', 'ja'), ja);
  assert.deepEqual(shareCard('/ko/works/not-there/', 'ko'), ja, 'Korean has no top page of its own');
});

test('every card in the manifest is a 1200 × 630 PNG with the bytes the script wrote', () => {
  for (const [page, { file, v, alt, input }] of Object.entries(manifest)) {
    assert.equal(file, `/assets/cards/${cardId(page)}.png`, page);
    const png = readFileSync(new URL(`../../public${file}`, import.meta.url));
    assert.equal(png.subarray(1, 4).toString(), 'PNG', file);
    assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [CARD_WIDTH, CARD_HEIGHT], file);
    assert.equal(sha(png), v, `public${file} is not the picture npm run cards made: make the cards with that command, never by hand`);
    assert.ok(alt.trim(), `${page} has no alt text`);
    assert.match(input, /^[0-9a-f]{16}$/);
  }
  for (const page of Object.keys(PAGE_HEADS)) assert.ok(manifest[page], `${page} has no card: npm run build, npm run cards, npm run build`);
});

const page = { classes: new Set(['meta', 'card']), attributes: new Set(['class', 'data-x']), elements: new Set(['html', 'body', 'p']), chars: [0x41, 0x3042] };

test('reaching: keeps what can touch the card', () => {
  for (const css of [
    ':root{--paper:#fff}',
    '*,*::before{box-sizing:border-box}',
    'p{margin:0}',
    '.eyebrow,.meta{font-size:1rem}',
    'p.meta[data-x]:hover{color:red}',
    // A bracket is not looked into: too much is kept rather than too little
    '.card :is(p,.not-here){color:red}',
    ':is(html[lang="ko"],[lang="ko"]){--font-sans:x}',
    '@media (min-width:48rem){.meta{color:red}}',
    '@media not print{.meta{color:red}}',
    '@font-face{font-family:A;src:url(a);unicode-range:U+3040-309F}',
    '@font-face{font-family:A;src:url(a)}',
  ]) {
    assert.equal(reaching(css, page), css);
  }
});

test('reaching: drops what cannot', () => {
  for (const css of [
    '.site-footer{color:red}',
    'h1{margin:0}',
    'a:hover{color:red}',
    ".prose p,.meta a{color:red}",
    ":root[data-theme='dark']{--paper:#000}",
    '@media print{.meta{color:red}}',
    '@media (prefers-color-scheme:dark){.meta{color:red}}',
    '@media (min-width:48rem){.site-footer{color:red}}',
    '@keyframes spin{to{opacity:0}}',
    '@font-face{font-family:A;src:url(a);unicode-range:U+AC00-D7AF}',
    '/* .meta{color:red} */',
  ]) {
    assert.equal(reaching(css, page), '', css);
  }
});

test('cardInput: changes with the headline, a rule that reaches the card and the bytes of its picture, and with nothing else', () => {
  const html = (name) => `<html><head><link rel="stylesheet" href="/_astro/${name}.css"></head><body class="card"><img src="/assets/works/x.jpg" alt=""><p>Headline.</p></body></html>`;
  const site = (css, picture = 'photo') => (path) => (path.endsWith('.css') ? css : picture);
  const base = cardInput(html('Base.1'), site('.card{color:red}'));
  assert.equal(cardInput(html('Base.2'), site('.card{color:red}')), base, 'the name of the stylesheet');
  assert.equal(cardInput(html('Base.1'), site('.card{color:red}.site-footer{color:blue}')), base, 'a rule no card uses');
  assert.notEqual(cardInput(html('Base.1').replace('Headline', 'Other'), site('.card{color:red}')), base, 'the headline');
  assert.notEqual(cardInput(html('Base.1'), site('.card{color:blue}')), base, 'a rule of the card');
  assert.notEqual(cardInput(html('Base.1'), site('.card{color:red}', 'other photo')), base, 'the picture');
});
