import assert from 'node:assert/strict';
import { test } from 'node:test';
import { threeSteps } from '../../src/lib/sections.mjs';

test('three ## sections become the three steps', () => {
  const md = '\n## 分解。\n\nA\n\n## 理解。\n\nB\n\nB2\n\n## 作り替え。\n\nC [Log](/log/)\n';
  assert.deepEqual(threeSteps(md), [
    { heading: '分解。', body: 'A' },
    { heading: '理解。', body: 'B\n\nB2' },
    { heading: '作り替え。', body: 'C [Log](/log/)' },
  ]);
});

test('other shapes stay prose', () => {
  const ja = (a, b, c) => `## 分解。\n\n${a}\n\n## 理解。\n\n${b}\n\n## 作り替え。\n\n${c}`;
  assert.equal(threeSteps('intro\n\n' + ja('x', 'y', 'z')), null);
  // Three sections with other headings
  assert.equal(threeSteps('## 背景。\n\nx\n\n## 方法。\n\ny\n\n## 結果。\n\nz'), null);
  // Shapes the CMS renderer cannot draw
  assert.equal(threeSteps(ja('x', '| a | b |\n| - | - |\n| 1 | 2 |', 'z')), null);
  assert.equal(threeSteps(ja('x', '<kbd>Ctrl</kbd>', 'z')), null);
  assert.equal(threeSteps(ja('x', '[Log](../log/)', 'z')), null);
  assert.ok(threeSteps(ja('x', '[Log](/log/) [a](https://example.com) [b](#s1)', 'z')));
  // A "## " line inside a code fence
  assert.equal(threeSteps(ja('x', '```\n## not a heading\n```', 'z')), null);
  assert.deepEqual(
    threeSteps('## Take it apart.\n\nx\n\n## Understand it.\n\ny\n\n## Remake it.\n\nz').map((s) => s.heading),
    ['Take it apart.', 'Understand it.', 'Remake it.'],
  );
  assert.equal(threeSteps('## a\n\nx\n\n## b\n\ny'), null);
  assert.equal(threeSteps('## a\n\nx\n\n## b\n\ny\n\n## c\n\nz\n\n## d\n\nw'), null);
  assert.equal(threeSteps('## a\n\n## b\n\ny\n\n## c\n\nz'), null);
  assert.equal(threeSteps('## a\n\nx\n\n### sub\n\n## b\n\ny\n\n## c\n\nz'), null);
});

test('a heading without its full stop is the same step, and the band prints it with the stop', () => {
  assert.deepEqual(
    threeSteps('## 分解\n\nx\n\n## 理解。\n\ny\n\n## 作り替え\n\nz').map((s) => s.heading),
    ['分解。', '理解。', '作り替え。'],
  );
  assert.deepEqual(
    threeSteps('## Take it apart\n\nx\n\n## Understand it\n\ny\n\n## Remake it\n\nz').map((s) => s.heading),
    ['Take it apart.', 'Understand it.', 'Remake it.'],
  );
  assert.deepEqual(
    threeSteps('## 분해\n\nx\n\n## 이해.\n\ny\n\n## 다시 만들기\n\nz').map((s) => s.heading),
    ['분해.', '이해.', '다시 만들기.'],
  );
  // Still the three steps in their order, and nothing else
  assert.equal(threeSteps('## 理解\n\nx\n\n## 分解\n\ny\n\n## 作り替え\n\nz'), null);
  assert.equal(threeSteps('## 分解。。\n\nx\n\n## 理解。\n\ny\n\n## 作り替え。\n\nz'), null);
  assert.equal(threeSteps('## 分解\n\nx\n\n## 理解\n\ny\n\n## 作り替え\n\nz\n\n## 使い方\n\nw'), null);
});

// A small edit to a work (a fourth section, a table, a relative link) silently turns its page from the
// band into plain prose. Every work is written as the three steps today: fail here when one stops being so.
// Prose is a shape the site supports (lib/sections.mjs), so a work that is prose on purpose is named
// here, by the path this test prints (for example 'works/hevort-lite.md'), and the test passes again.
const ALLOW_PROSE = [];

test('every Works file renders as the three steps, unless it is prose on purpose', async () => {
  const { worksFiles } = await import('./helpers/works.mjs');
  const files = worksFiles();
  assert.ok(files.length >= 9, `found only ${files.length} Works files`);
  for (const { file, body } of files) {
    if (ALLOW_PROSE.includes(file)) {
      assert.equal(threeSteps(body), null, `${file} is in the three-step shape again: take it out of ALLOW_PROSE`);
    } else {
      assert.equal(threeSteps(body)?.length, 3, `${file} is not in the three-step shape; if that is meant, add it to ALLOW_PROSE in this test`);
    }
  }
  for (const file of ALLOW_PROSE) assert.ok(files.some((f) => f.file === file), `ALLOW_PROSE names ${file}, which is not a Works file`);
});
