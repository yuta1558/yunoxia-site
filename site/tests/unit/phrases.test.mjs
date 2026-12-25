// node --test tests/unit — seams between phrase spans: read off the title where there is one,
// by the seamSpace rule for free lists (the top page's statement).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { seamSpace, setPhrases, titleSeams } from '../../src/lib/phrases.mjs';
import { joinPhrases, phrasesProblem } from '../../src/lib/work-title.mjs';
import { readFileSync } from 'node:fs';
import { readPhrases } from './helpers/works.mjs';

// Titles the old check (join the parts by the seam rule, compare with the title) refused though
// they are right, or would have set wrong: [title, phrases, language].
const VALID = [
  ['LPD8 DMX Kit', ['LPD8', 'DMX Kit'], 'ja'], // Latin next to Latin on a Japanese page
  ['100% 再現', ['100%', '再現'], 'ja'], // a space after a sign that is neither a letter nor a digit
  ['分解 理解', ['分解', '理解'], 'ja'], // a space between two Japanese words
  ['3Dプリンタの調整', ['3D', 'プリンタの調整'], 'ja'], // a digit and Japanese text set flush
  ['3D 프린터(자작)', ['3D 프린터', '(자작)'], 'ko'], // a bracket set flush in Korean
  ['Self-made printer', ['Self-', 'made printer'], 'en'], // a seam after a hyphen
  ['BLTouch トラブルシューティング（多言語）', ['BLTouch トラブル', 'シューティング', '（多言語）'], 'ja'],
  ['BLTouch トラブルシューティング（多言語）', ['BLTouch', ['トラブル', 'シューティング'], '（多言語）'], 'ja'],
  ['BLTouch 문제 해결 (다국어)', ['BLTouch', '문제 해결', '(다국어)'], 'ko'],
  ['Rebuilding this site', ['Rebuilding', 'this site'], 'en'],
];

test('the title is the source of the seams: a space exactly where the title has one', () => {
  for (const [title, phrases, lang] of VALID) {
    assert.equal(phrasesProblem(title, phrases), undefined, title);
    assert.equal(joinPhrases(phrases, lang, title), title, title);
  }
  assert.deepEqual(titleSeams('LPD8 DMX Kit', ['LPD8', 'DMX Kit']), { seams: [' '] });
  assert.deepEqual(titleSeams('3Dプリンタの調整', ['3D', 'プリンタの調整']), { seams: [''] });
  assert.deepEqual(titleSeams('BLTouch トラブルシューティング（多言語）', ['BLTouch', ['トラブル', 'シューティング'], '（多言語）']), { seams: [' ', '', ''] });
  // White space around a part is not part of it, and the title's own white space is what gets set
  assert.deepEqual(titleSeams(' a b ', [' a ', 'b ']), { seams: [' '] });
  assert.deepEqual(titleSeams('分解　理解', ['分解', '理解']), { seams: ['　'] });
});

test('parts that do not spell the title are refused, and the message says where', () => {
  const cases = [
    ['LPD8 DMX Kit', ['LPD8', 'DMX'], /goes on after the last part: "Kit"/],
    ['LPD8 DMX Kit', ['LPD8', 'Kit'], /phrase 2 "Kit" does not follow "LPD8": the title goes on with "DMX Kit"/],
    ['LPD8 DMX Kit', ['DMX Kit', 'LPD8'], /phrase 1 "DMX Kit" does not follow the start of the title/],
    ['LPD8 DMX Kit', ['LPD8', 'DMX Kit', 'v2'], /phrase 3 "v2" does not follow "LPD8 DMX Kit": the title ends there/],
    // Phrases are counted with groups opened: the list has two parts, the third phrase is at fault
    ['3Dプリンタ', ['3D', ['プリ', 'ンター']], /phrase 3 "ンター" does not follow "3Dプリ": the title goes on with "ンタ"/],
    // White space inside a part has to be the title's
    ['3D 프린터', ['3D프린터', '(자작)'], /phrase 1/],
  ];
  for (const [title, phrases, expected] of cases) {
    const problem = phrasesProblem(title, phrases);
    assert.match(problem, expected, title);
    // The rule as built, in every message; "part" is the word for an entry of the list, never for a number
    assert.doesNotMatch(problem, /part \d/);
    assert.match(problem, /^phrases must spell the title: its parts in order, with nothing between two parts but the white space the title has there/);
    assert.throws(() => joinPhrases(phrases, 'ja', title), expected);
  }
});

test('setPhrases: each phrase with what stands before it, groups kept', () => {
  assert.deepEqual(setPhrases(['BLTouch', ['トラブル', 'シューティング'], '（多言語）。'], 'ja', 'BLTouch トラブルシューティング（多言語）。'), [
    { before: '', text: 'BLTouch' },
    { before: ' ', parts: [{ before: '', text: 'トラブル' }, { before: '', text: 'シューティング' }] },
    { before: '', text: '（多言語）。' },
  ]);
  // No title: the seam rule decides, as on the top page
  assert.deepEqual(setPhrases(['7,000 件を超える', ['公開プロファイルを', '読んだ。'], ['公式設定の', '最大体積流量は'], ' 2.5 倍までずれる。'], 'ja'), [
    { before: '', text: '7,000 件を超える' },
    { before: '', parts: [{ before: '', text: '公開プロファイルを' }, { before: '', text: '読んだ。' }] },
    { before: '', parts: [{ before: '', text: '公式設定の' }, { before: '', text: '最大体積流量は' }] },
    { before: ' ', text: '2.5 倍までずれる。' },
  ]);
  assert.deepEqual(setPhrases(['For the same filament,', ['the official', 'max volumetric flow']], 'en'), [
    { before: '', text: 'For the same filament,' },
    { before: ' ', parts: [{ before: '', text: 'the official' }, { before: ' ', text: 'max volumetric flow' }] },
  ]);
});

test('seamSpace: in a Japanese list two Latin words or numbers are not set flush', () => {
  assert.equal(seamSpace('LPD8', 'DMX Kit', 'ja'), true);
  assert.equal(seamSpace('Klipper', '3 台', 'ja'), true);
  assert.equal(joinPhrases(['LPD8', 'DMX Kit'], 'ja'), 'LPD8 DMX Kit');
  // Signs and brackets still take none
  assert.equal(seamSpace('Self-', 'made', 'ja'), false);
  assert.equal(seamSpace('BLTouch', '（多言語）', 'ja'), false);
});

test('the top page statement joins as before', () => {
  // The lists the page has now, read from Home.astro: a copy kept here once fell behind the page
  const home = readFileSync(new URL('../../src/components/Home.astro', import.meta.url), 'utf8');
  const lists = [...home.matchAll(/^ *statement: (\[.*\]),$/gm)].map((m) => readPhrases(m[1], 'Home.astro'));
  assert.equal(lists.length, 2, 'Home.astro has two statements: Japanese, then English');
  const [ja, en] = lists;
  assert.ok(ja.some(Array.isArray) && en.some(Array.isArray), 'both hold a group');
  assert.equal(joinPhrases(ja, 'ja'), '7,000 件を超える公開プロファイルを読んだ。同じフィラメントでも、公式設定の最大体積流量は 2.5 倍までずれる。');
  assert.equal(joinPhrases(en, 'en'), 'I read more than 7,000 public profiles. For the same filament, the official max volumetric flow differs by up to 2.5×.');
});
