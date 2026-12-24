import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nowrapHtml, escapeHtml } from '../../src/lib/nowrap.mjs';
import { seamSpace, partText } from '../../src/lib/phrases.mjs';

const nw = (s) => `<span class="nw">${s}</span>`;
const runs = (html) => [...html.matchAll(/<span class="nw">(.*?)<\/span>/g)].map((m) => m[1]);
const text = (html) => html.replace(/<\/?span[^>]*>/g, '');

test('nowrapHtml keeps a number with its counter in the four top-page captions (ja)', () => {
  const cases = [
    ['分析した公開プロファイル。公開元は 4 系統、2026 年 7 月時点。', ['4 系統', '2026 年 7 月時点']],
    ['同じフィラメントの公式設定で、最大体積流量が 4 系統のあいだでずれる最大の幅。', ['4 系統']],
    ['温度は方言をまたいで一致する。Prusa 34 件中 20 件、Bambu 21 件中 20 件。', ['34 件中 20 件', '21 件中 20 件']],
    ['既存プロファイルと、変換したプロファイルの造形時間。差の 8 割超は冷却の閾値から。', ['8 割超']],
  ];
  for (const [input, expected] of cases) {
    const html = nowrapHtml(input);
    assert.deepEqual(runs(html), expected, input);
    assert.equal(text(html), input, 'the text itself is unchanged');
  }
});

test('nowrapHtml leaves the four English captions as they are (no unit follows a space there)', () => {
  const cases = [
    'Public profiles analysed, from four sources, as of July 2026.',
    'Largest gap in the official max volumetric flow for the same filament across the four sources.',
    'Temperature agrees across dialects: 20 of 34 Prusa profiles, 20 of 21 Bambu.',
    'Existing profile to converted profile. Over 80% of the gap comes from the cooling threshold.',
  ];
  for (const input of cases) assert.equal(nowrapHtml(input), input);
});

test('nowrapHtml keeps a number with a unit set after a space', () => {
  assert.equal(nowrapHtml('造形範囲は 180 mm 角クラス。'), `造形範囲は ${nw('180 mm')} 角クラス。`);
  assert.equal(nowrapHtml('A 180 mm-class build area.'), `A ${nw('180 mm')}-class build area.`);
  assert.equal(nowrapHtml('一致する（220 °C：Prusa）'), `一致する（${nw('220 °C')}：Prusa）`);
  assert.equal(nowrapHtml('部品代 500 ドル以下'), `部品代 ${nw('500 ドル')}以下`);
  assert.equal(nowrapHtml('7,000 件を超える'), `${nw('7,000 件')}を超える`);
  assert.equal(nowrapHtml('最大 2.5 倍ずれる'), `最大 ${nw('2.5 倍')}ずれる`);
});

test('nowrapHtml does not take a unit that is the start of a word, or a number without a unit', () => {
  assert.equal(nowrapHtml('20 of 34 Prusa profiles'), '20 of 34 Prusa profiles');
  assert.equal(nowrapHtml('5 minutes, 3 Amps, 2 grams'), '5 minutes, 3 Amps, 2 grams');
  assert.equal(nowrapHtml('場面を割り当てる AKAI LPD8 のパッド。'), '場面を割り当てる AKAI LPD8 のパッド。');
});

test('nowrapHtml escapes markup before it adds its own', () => {
  assert.equal(nowrapHtml('<b>4 系統</b> & "x"'), `&lt;b&gt;${nw('4 系統')}&lt;/b&gt; &amp; &quot;x&quot;`);
  assert.equal(escapeHtml(undefined), '');
  assert.equal(nowrapHtml(''), '');
});

test('seamSpace: Japanese phrases are flush, except where a digit or Latin letter meets Japanese text', () => {
  assert.equal(seamSpace('最大体積流量は', '2.5 倍までずれる。', 'ja'), true);
  assert.equal(seamSpace('BLTouch', 'トラブルシューティング', 'ja'), true);
  assert.equal(seamSpace('7,000 件を超える', '公開プロファイルを読んだ。', 'ja'), false);
  assert.equal(seamSpace('同じフィラメントでも、', '公式設定の', 'ja'), false, 'no space after a comma');
  assert.equal(seamSpace('読んだ。', '2.5 倍', 'ja'), false, 'no space after a full stop');
  assert.equal(seamSpace('トラブルシューティング', '（多言語）', 'ja'), false, 'no space before a bracket');
  assert.equal(seamSpace('（2026 年 9 月、', 'PLA）。', 'ja'), false);
  assert.equal(seamSpace('プリンター', '3 台', 'ja'), true, 'a long vowel mark is Japanese text');
});

test('seamSpace: a nested phrase is judged by its outer characters; other languages always take a space', () => {
  assert.equal(partText(['公式設定の', '最大体積流量は']), '公式設定の最大体積流量は');
  assert.equal(seamSpace(['公式設定の', '最大体積流量は'], '2.5 倍までずれる。', 'ja'), true);
  assert.equal(seamSpace('同じフィラメントでも、', ['公式設定の', '最大体積流量は'], 'ja'), false);
  assert.equal(seamSpace('I read more than', '7,000 public profiles.', 'en'), true);
  assert.equal(seamSpace('슬라이서', '방언', 'ko'), true);
});
