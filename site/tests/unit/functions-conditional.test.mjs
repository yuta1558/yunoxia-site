// node --test tests/unit — a Function that adds CMS data to a static file asks the asset store for the
// whole file, whatever the visitor's cache holds: a 304 for the static part would hide a post published since.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createD1 } from './helpers/d1.mjs';
import { PassThroughRewriter, staticContext, withPosts } from './helpers/pages.mjs';
import { staticPage } from '../../functions/_lib/shell.js';
import { onRequestGet as rss } from '../../functions/rss.xml.js';
import { onRequestGet as updates } from '../../functions/updates.json.js';
import { onRequestGet as archiveEntry } from '../../functions/log/[slug].js';
import { onRequestGet as top } from '../../functions/index.js';
import { onRequestGet as topEn } from '../../functions/en/index.js';
import { onRequestGet as log } from '../../functions/log/index.js';

globalThis.HTMLRewriter ??= PassThroughRewriter;

const PAGE = '<ol class="logs"></ol><nav class="wrap article-pager"><a href="/log/older/">older</a></nav>';
// Every Function behind a static file: its path, the file, and what the merged answer must hold (null:
// the merge is HTMLRewriter's and not run here)
const MERGING = [
  ['/rss.xml', rss, '<rss><channel><item></item></channel></rss>', 'application/xml', '/log/p/first/'],
  ['/updates.json', updates, '{"/x/":"2026-01-01"}', 'application/json', '/log/p/first/'],
  ['/log/2026-10-18-renewal-start/', archiveEntry, PAGE, 'text/html; charset=utf-8', '/log/p/first/'],
  ['/', top, PAGE, 'text/html; charset=utf-8', null],
  ['/en/', topEn, PAGE, 'text/html; charset=utf-8', null],
  ['/log/', log, PAGE, 'text/html; charset=utf-8', null],
];
const VALIDATORS = [
  { 'If-None-Match': '"static"' },
  { 'If-Modified-Since': 'Sat, 18 Oct 2026 00:00:00 GMT' },
  { 'If-None-Match': 'W/"static"', 'If-Modified-Since': 'Sat, 18 Oct 2026 00:00:00 GMT' },
];

test('staticPage asks without the visitor’s validators and keeps the rest of the request', async () => {
  const context = staticContext('https://x.test/log/?a=1', {
    body: PAGE,
    type: 'text/html',
    headers: { 'If-None-Match': '"static"', 'If-Modified-Since': 'Sat, 18 Oct 2026 00:00:00 GMT', 'Accept-Language': 'ja' },
  });
  const res = await staticPage(context);
  assert.equal(res.status, 200);
  assert.equal(await res.text(), PAGE);
  const [asked] = context.asked;
  assert.equal(asked.url, 'https://x.test/log/?a=1');
  assert.equal(asked.method, 'GET');
  assert.deepEqual([...asked.headers], [['accept-language', 'ja']]);
});

for (const [path, fn, body, type, merged] of MERGING) {
  test(`${path}: a reader that holds the static file still gets the CMS posts`, async () => {
    for (const headers of VALIDATORS) {
      const context = staticContext(`https://x.test${path}`, {
        body,
        type,
        headers,
        DB: withPosts([['first', '2026-12-01T00:00:00Z']]),
      });
      const res = await fn(context);
      const text = await res.text();
      assert.equal(res.status, 200, JSON.stringify(headers));
      assert.equal(context.asked.length, 1);
      assert.equal(context.asked[0].headers.has('If-None-Match'), false);
      assert.equal(context.asked[0].headers.has('If-Modified-Since'), false);
      // The merged answer is not the static file: it must not carry that file's ETag
      assert.equal(res.headers.get('ETag'), null);
      if (merged) assert.ok(text.includes(merged), `${path} holds ${merged}`);
    }
  });

  test(`${path}: without a database or posts the static file comes back whole, with its own ETag`, async () => {
    for (const DB of [undefined, createD1()]) {
      const context = staticContext(`https://x.test${path}`, { body, type, DB, headers: VALIDATORS[0] });
      const res = await fn(context);
      assert.equal(res.status, 200);
      // Passed on as it is; only updates.json is written again whenever there is a database
      if (!(DB && path === '/updates.json')) assert.equal(res.headers.get('ETag'), '"static"');
      assert.equal(await res.text(), body);
    }
  });
}
