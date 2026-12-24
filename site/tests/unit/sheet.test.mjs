import assert from 'node:assert/strict';
import { test } from 'node:test';
import { NAV_SECTIONS, SECTIONS, SHEET_TOTAL, sectionOf, sheetOf } from '../../src/lib/sheet.mjs';

test('the total is the length of the list: the top page and the four header items', () => {
  assert.equal(SHEET_TOTAL, 5);
  assert.equal(SHEET_TOTAL, SECTIONS.length);
  assert.deepEqual(SECTIONS.map((s) => s.id), ['top', 'works', 'research', 'log', 'about']);
  assert.deepEqual(NAV_SECTIONS.map((s) => s.label), ['Works', 'Research', 'Log', 'About']);
});

test('a page carries the number of its section, in every language', () => {
  const cases = {
    '/': '01 / 05',
    '/en/': '01 / 05',
    '/en': '01 / 05',
    '/works/': '02 / 05',
    '/works/hevort-lite/': '02 / 05',
    '/en/works/hevort-lite/': '02 / 05',
    '/ko/works/bltouch-troubleshooting/': '02 / 05',
    '/research/': '03 / 05',
    '/en/research': '03 / 05',
    '/log/': '04 / 05',
    '/log/page/2/': '04 / 05',
    '/log/p/some-post/': '04 / 05',
    '/about/': '05 / 05',
    '/en/about/': '05 / 05',
  };
  for (const [path, sheet] of Object.entries(cases)) assert.equal(sheetOf(path), sheet, path);
});

test('pages outside the set carry no number', () => {
  for (const path of ['/404/', '/404.html', '/lab/d/', '/lab/components/', '/admin/', '/en/no-such-page/', '/ko/no-such-page/', '/workshop/', '/logbook/']) {
    assert.equal(sheetOf(path), null, path);
    assert.equal(sectionOf(path), null, path);
  }
});

test('sectionOf names the section, so the header can underline it', () => {
  assert.equal(sectionOf('/ko/works/bltouch-troubleshooting/')?.id, 'works');
  assert.equal(sectionOf('/log/p/x/')?.id, 'log');
  assert.equal(sectionOf('/en/')?.id, 'top');
});
