// node --test tests/unit — front matter `phrases`: where a long work title may wrap.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { headlinePhrases, joinPhrases, phrasesProblem } from '../../src/lib/work-title.mjs';
import { readPhrases, worksFiles } from './helpers/works.mjs';

test('without a title, phrases join flush in Japanese and with spaces otherwise', () => {
  assert.equal(joinPhrases(['BLTouch トラブル', 'シューティング', '（多言語）'], 'ja'), 'BLTouch トラブルシューティング（多言語）');
  assert.equal(joinPhrases(['BLTouch', '문제 해결', '(다국어)'], 'ko'), 'BLTouch 문제 해결 (다국어)');
  assert.equal(joinPhrases(['Rebuilding', 'this site'], 'en'), 'Rebuilding this site');
  assert.equal(joinPhrases([' a ', 'b '], 'en'), 'a b');
  // The seam rule is the one Phrases.astro renders with: Latin or a digit next to Japanese gets a space
  assert.equal(joinPhrases(['BLTouch', 'トラブルシューティング', '（多言語）'], 'ja'), 'BLTouch トラブルシューティング（多言語）');
  assert.equal(joinPhrases(['流量は', '2.5 倍'], 'ja'), '流量は 2.5 倍');
});

test('the h1 gets the full stop of the title in its last phrase', () => {
  assert.deepEqual(headlinePhrases('BLTouch トラブルシューティング（多言語）', ['BLTouch トラブル', 'シューティング', '（多言語）'], 'ja'), [
    'BLTouch トラブル',
    'シューティング',
    '（多言語）。',
  ]);
  assert.deepEqual(headlinePhrases('BLTouch 문제 해결 (다국어)', ['BLTouch', '문제 해결', '(다국어)'], 'ko'), ['BLTouch', '문제 해결', '(다국어).']);
  // A group (a nested list) stays a group; the stop goes into the last phrase, also inside a group
  const nested = ['BLTouch', ['トラブル', 'シューティング'], '（多言語）'];
  assert.deepEqual(headlinePhrases('BLTouch トラブルシューティング（多言語）', nested, 'ja'), ['BLTouch', ['トラブル', 'シューティング'], '（多言語）。']);
  assert.deepEqual(headlinePhrases('調整のトラブルシューティング', ['調整の', ['トラブル', ' シューティング ']], 'ja'), ['調整の', ['トラブル', 'シューティング。']]);
  assert.deepEqual(nested, ['BLTouch', ['トラブル', 'シューティング'], '（多言語）'], 'the front matter list is not changed');
  // Names get no stop (headline.mjs), with or without phrases
  assert.deepEqual(headlinePhrases('LPD8 DMX Kit', ['LPD8', 'DMX Kit'], 'en'), ['LPD8', 'DMX Kit']);
  assert.deepEqual(headlinePhrases('進み具合の記録。', ['進み具合の', '記録。'], 'ja'), ['進み具合の', '記録。']);
});

test('the test reader takes `phrases` as written in the Works files, and refuses what it cannot read', () => {
  assert.deepEqual(readPhrases("['A', 'B']"), ['A', 'B']);
  assert.deepEqual(readPhrases(`['BLTouch', ['トラブル', "シューティング"], '（多言語）']`), ['BLTouch', ['トラブル', 'シューティング'], '（多言語）']);
  assert.deepEqual(readPhrases(`[ 'it''s' , "a \\"b\\"" ]`), ["it's", 'a "b"']);
  // Forms YAML and the site accept, which used to come back as a shorter list: now an error that says so
  for (const other of ['', "- 'A'", '[A, B]', "['A', B]", "['A', 'B'", "['A', 'B'] x", "'A', 'B'", "['A', ['B', ['C', 'D']]]", "['A' 'B']"]) {
    assert.throws(() => readPhrases(other, 'works/x.md'), /works\/x\.md: this reader takes `phrases` only as one line of quoted strings/, other);
  }
});

test('in every Works file the phrases spell the title', () => {
  const withPhrases = worksFiles().filter((w) => w.phrases);
  // The Japanese BLTouch title holds a group (a nested list), and the reader keeps it one
  assert.deepEqual(withPhrases.find((w) => w.file === 'works/bltouch-troubleshooting.md')?.phrases, ['BLTouch', ['トラブル', 'シューティング'], '（多言語）']);
  // The long BLTouch title is the reason the field exists: Japanese and Korean set it
  assert.ok(withPhrases.some((w) => w.file === 'works/bltouch-troubleshooting.md'));
  assert.ok(withPhrases.some((w) => w.file === 'ko/works/bltouch-troubleshooting.md'));
  for (const w of withPhrases) {
    assert.ok(w.phrases.length >= 2, w.file);
    assert.equal(phrasesProblem(w.title, w.phrases), undefined, w.file);
    assert.equal(joinPhrases(w.phrases, w.lang, w.title), w.title, w.file);
  }
});
