import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { topWorks, ABOUT_THIS_SITE } from '../../src/lib/top-works.mjs';

const work = (id, updated) => ({ id, data: { updated: new Date(updated) } });
const ids = (list) => list.map((w) => w.id);

test('topWorks: newest first, three at most, and the input is left as it was', () => {
  const works = [work('a', '2026-01-01'), work('b', '2026-03-01'), work('c', '2026-02-01'), work('d', '2025-12-01')];
  assert.deepEqual(ids(topWorks(works)), ['b', 'c', 'a']);
  assert.deepEqual(ids(works), ['a', 'b', 'c', 'd']);
  assert.deepEqual(ids(topWorks(works.slice(0, 2))), ['b', 'a']);
});

test('topWorks: a work about this site comes after every other work, however new it is', () => {
  const site = ABOUT_THIS_SITE[0];
  const works = [work(site, '2026-10-18'), work('a', '2026-10-18'), work('b', '2026-09-01'), work('c', '2026-09-01')];
  assert.deepEqual(ids(topWorks(works)), ['a', 'b', 'c']);
  // It still shows when there are fewer than three others
  assert.deepEqual(ids(topWorks(works.slice(0, 3))), ['a', 'b', site]);
});

test('topWorks: a new work appears without anyone editing a list, and a tie is settled by id', () => {
  const works = [work('old-1', '2026-09-01'), work('old-2', '2026-09-01'), work('old-0', '2026-09-01'), work('new', '2026-12-01')];
  assert.deepEqual(ids(topWorks(works)), ['new', 'old-0', 'old-1']);
});

test('ABOUT_THIS_SITE names works that exist in both languages', () => {
  for (const id of ABOUT_THIS_SITE) {
    for (const dir of ['works', 'en/works']) {
      assert.ok(existsSync(new URL(`../../src/content/${dir}/${id}.md`, import.meta.url)), `${dir}/${id}.md`);
    }
  }
});
