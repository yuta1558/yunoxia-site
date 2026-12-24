// node --test tests/unit — front matter `phrases`: where a long work title may wrap.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { headlinePhrases, joinPhrases } from '../../src/lib/work-title.mjs';
import { worksFiles } from './helpers/works.mjs';

test('phrases join flush in Japanese and with spaces otherwise', () => {
  assert.equal(joinPhrases(['BLTouch トラブル', 'シューティング', '（多言語）'], 'ja'), 'BLTouch トラブルシューティング（多言語）');
  assert.equal(joinPhrases(['BLTouch', '문제 해결', '(다국어)'], 'ko'), 'BLTouch 문제 해결 (다국어)');
  assert.equal(joinPhrases(['Rebuilding', 'this site'], 'en'), 'Rebuilding this site');
  assert.equal(joinPhrases([' a ', 'b '], 'en'), 'a b');
});

test('the h1 gets the full stop of the title in its last phrase', () => {
  assert.deepEqual(headlinePhrases('BLTouch トラブルシューティング（多言語）', ['BLTouch トラブル', 'シューティング', '（多言語）'], 'ja'), [
    'BLTouch トラブル',
    'シューティング',
    '（多言語）。',
  ]);
  assert.deepEqual(headlinePhrases('BLTouch 문제 해결 (다국어)', ['BLTouch', '문제 해결', '(다국어)'], 'ko'), ['BLTouch', '문제 해결', '(다국어).']);
  // Names get no stop (headline.mjs), with or without phrases
  assert.deepEqual(headlinePhrases('LPD8 DMX Kit', ['LPD8', 'DMX Kit'], 'en'), ['LPD8', 'DMX Kit']);
  assert.deepEqual(headlinePhrases('進み具合の記録。', ['進み具合の', '記録。'], 'ja'), ['進み具合の', '記録。']);
});

test('in every Works file the phrases spell the title', () => {
  const withPhrases = worksFiles().filter((w) => w.phrases);
  // The long BLTouch title is the reason the field exists: Japanese and Korean set it
  assert.ok(withPhrases.some((w) => w.file === 'works/bltouch-troubleshooting.md'));
  assert.ok(withPhrases.some((w) => w.file === 'ko/works/bltouch-troubleshooting.md'));
  for (const w of withPhrases) {
    assert.ok(w.phrases.length >= 2, w.file);
    assert.equal(joinPhrases(w.phrases, w.lang), w.title, w.file);
  }
});
