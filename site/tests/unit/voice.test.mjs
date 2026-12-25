// node --test tests/unit — the warnings `cms.mjs push` prints about how a post is written (VOICE.md).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { parse } from '../../scripts/lib/frontmatter.mjs';
import { titleWarning, voiceWarnings } from '../../scripts/lib/voice.mjs';

/** The body gets exactly one warning, and it names the rule and the place */
const one = (body, what, place) => {
  const got = voiceWarnings(body);
  assert.equal(got.length, 1, `${body}\n${got.join('\n')}`);
  assert.match(got[0], what);
  if (place) assert.ok(got[0].includes(place), got[0]);
};

test('！, ？ and … are named, half-width ones only where they close Japanese', () => {
  for (const body of ['作り直しました！', '結果はどうだったでしょうか？', 'まだ途中です…', '作り直しました!', '速い?', '続きます...']) one(body, /^！, ？ or …/);
  assert.deepEqual(voiceWarnings('Ready? Set... go! と書いてあります。'), []);
});

test('Japanese that touches a Latin letter or a digit is named', () => {
  one('新しい3D プリンターです。', /no half-width space/, '新しい3D');
  one('造形時間は 57.7分でした。', /no half-width space/, '57.7分');
  for (const body of ['220 °Cで造形します。', '差の 90%が冷却です。', 'QLC+に割り当てました。', '[Log](/log/)に残します。', '*Klipper*で動かします。']) one(body, /no half-width space/);
  assert.deepEqual(voiceWarnings('Prusa、Bambu の 220 °C（PLA）と「QLC+」、設計・DMX。'), []);
});

test('full-width letters and digits are named', () => one('変換は ２ 段で行います。', /full-width letters or digits/, '２'));

test('half-width brackets around or against Japanese are named', () => {
  one('方言 (書き方) を変換します。', /half-width brackets/, '(書き方)');
  one('独自の方言(dialect) で公開しています。', /half-width brackets/, '(dialect)');
  assert.deepEqual(voiceWarnings('方言（書き方）を Klipper (firmware) で読みます。'), []);
});

test('bold is named', () => {
  one('これは **とても重要** です。', /bold in running text/, 'とても重要');
  assert.deepEqual(voiceWarnings('- 一つ目\n* 二つ目\n\n2 * 3 * 4 と *斜体* です。'), []);
});

test('each kind of slip is one line, with three places at most', () => {
  const got = voiceWarnings('一！\n\n二！\n\n三！\n\n四！\n\n五！\n\nAを使います。');
  assert.equal(got.length, 2);
  assert.match(got[0], /「一！」, 「二！」, 「三！」 and 2 more$/);
});

test('code, inline code and addresses are not read', () => {
  assert.deepEqual(
    voiceWarnings(
      [
        '`path!=値...` と `**x**` を https://example.com/a...?b=1! で見ます。',
        '![図の説明](./３.png)の下に [記録](/log/a1あ/) を置きます。',
        '```',
        'const 値=1; // **なぜ？**',
        '```',
      ].join('\n'),
    ),
    [],
  );
});

test('a title longer than 70 bytes is named, one of exactly 70 is not', () => {
  assert.equal(titleWarning('設'.repeat(23) + 'a'), null);
  assert.match(titleWarning('設'.repeat(24)), /^the title is 72 bytes long .*link previews in Discord cut the title there$/);
});

test('nothing to say about the Japanese pages the site has', () => {
  const files = ['works', 'log'].flatMap((dir) => {
    const url = new URL(`../../src/content/${dir}/`, import.meta.url);
    return readdirSync(url).filter((f) => f.endsWith('.md')).map((f) => new URL(f, url));
  });
  assert.ok(files.length >= 8, `${files.length} files`);
  for (const file of files) {
    const { meta, content } = parse(readFileSync(file, 'utf8'));
    assert.deepEqual([titleWarning(meta.title), voiceWarnings(content)], [null, []], file.pathname);
  }
});
