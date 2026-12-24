// node --test tests/unit — HEAD on a path a Function answers: the status and headers of its GET answer,
// no body. Pages routes by method, so a Function without onRequestHead leaves HEAD to the asset store:
// a 404 where no file exists, the static file's ETag where the Function adds posts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { PassThroughRewriter, staticContext, withPosts } from './helpers/pages.mjs';

globalThis.HTMLRewriter ??= PassThroughRewriter;

const ROOT = new URL('../../functions/', import.meta.url);
const load = (file) => import(new URL(file, ROOT));
// Every Function outside the API (JSON for the admin UI, read with GET and written with POST) and _lib
const files = readdirSync(ROOT, { recursive: true })
  .map((f) => f.replaceAll('\\', '/'))
  .filter((f) => f.endsWith('.js') && !f.startsWith('_lib/') && !f.startsWith('api/'))
  .sort();

test('every Function that answers GET for a page or a feed answers HEAD too', async () => {
  assert.deepEqual(files, [
    'en/index.js', 'index.js', 'log/[slug].js', 'log/index.js', 'log/p/[slug].js',
    'rss.xml.js', 'sitemap-posts.xml.js', 'updates.json.js',
  ]);
  for (const file of files) {
    const mod = await load(file);
    assert.equal(typeof mod.onRequestGet, 'function', file);
    assert.equal(typeof mod.onRequestHead, 'function', `${file} exports onRequestHead`);
  }
});

const PAGE = '<ol class="logs"></ol><nav class="wrap article-pager"><a href="/log/older/">older</a></nav>';
const posts = () => withPosts([['first', '2026-12-01T00:00:00Z'], ['second', '2026-12-02T00:00:00Z']]);

/** GET and HEAD of the same path, each with its own context from `make(method)` */
async function both(file, make) {
  const mod = await load(file);
  const get = make('GET');
  const head = make('HEAD');
  return { get: await mod.onRequestGet(get), head: await mod.onRequestHead(head), asked: head.asked };
}

function expectSame({ get, head }, label) {
  assert.equal(head.status, get.status, label);
  assert.deepEqual([...head.headers], [...get.headers], label);
  assert.equal(head.body, null, label);
}

// Paths with a static file behind them: [file, path, the file's body and type]
const STATIC = [
  ['rss.xml.js', '/rss.xml', '<rss><channel><item></item></channel></rss>', 'application/xml'],
  ['updates.json.js', '/updates.json', '{"/x/":"2026-01-01"}', 'application/json'],
  ['log/[slug].js', '/log/2026-10-18-renewal-start/', PAGE, 'text/html; charset=utf-8'],
  ['index.js', '/', PAGE, 'text/html; charset=utf-8'],
  ['en/index.js', '/en/', PAGE, 'text/html; charset=utf-8'],
  ['log/index.js', '/log/', PAGE, 'text/html; charset=utf-8'],
];

for (const [file, path, body, type] of STATIC) {
  test(`HEAD ${path} with CMS posts: the headers of the merged answer, not the static file’s`, async () => {
    const DB = posts();
    const r = await both(file, (method) => staticContext(`https://x.test${path}`, { body, type, DB, method, headers: { 'If-None-Match': '"static"' } }));
    assert.equal(r.get.status, 200);
    assert.equal(r.get.headers.get('ETag'), null);
    expectSame(r, path);
    // The file is asked for with GET (a HEAD answer has nothing to merge into), without the validators
    assert.deepEqual(r.asked.map((q) => [q.method, q.headers.has('If-None-Match')]), [['GET', false]]);
  });

  test(`HEAD ${path} without a database: the static file’s own headers`, async () => {
    const r = await both(file, (method) => staticContext(`https://x.test${path}`, { body, type, method }));
    assert.equal(r.head.status, 200);
    assert.equal(r.head.headers.get('ETag'), '"static"');
    assert.equal(r.head.headers.get('Content-Length'), String(new TextEncoder().encode(body).length));
    expectSame(r, path);
  });
}

// Paths with no file behind them
test('HEAD /sitemap-posts.xml: 200 and XML, with and without a database', async () => {
  for (const DB of [undefined, posts()]) {
    const r = await both('sitemap-posts.xml.js', (method) => ({ request: new Request('https://x.test/sitemap-posts.xml', { method }), env: { DB } }));
    assert.equal(r.head.status, 200);
    assert.equal(r.head.headers.get('Content-Type'), 'application/xml; charset=utf-8');
    assert.equal(r.head.headers.get('X-Content-Type-Options'), 'nosniff');
    expectSame(r, 'sitemap');
  }
});

test('HEAD on a CMS post: 200 for a post, 308 without the slash, 404 for a missing one', async () => {
  const DB = posts();
  const shell = () => new Response('<html><main></main></html>', { headers: { 'Content-Type': 'text/html', ETag: '"shell"', 'X-Frame-Options': 'DENY' } });
  const at = (path, slug) => (method) => ({
    request: new Request(`https://yunoxia.one${path}`, { method }),
    params: { slug },
    env: { DB, ASSETS: { fetch: async () => shell() } },
    next: async () => new Response(null, { status: 404 }),
  });

  const post = await both('log/p/[slug].js', at('/log/p/first/', 'first'));
  assert.equal(post.head.status, 200);
  // The headers of withHtmlHeaders: the shell's, revalidated, without its ETag
  assert.equal(post.head.headers.get('Content-Type'), 'text/html; charset=utf-8');
  assert.equal(post.head.headers.get('Cache-Control'), 'public, max-age=0, must-revalidate');
  assert.equal(post.head.headers.get('X-Frame-Options'), 'DENY');
  assert.equal(post.head.headers.get('ETag'), null);
  expectSame(post, 'post');

  const bare = await both('log/p/[slug].js', at('/log/p/first?ref=x', 'first'));
  assert.equal(bare.head.status, 308);
  assert.equal(bare.head.headers.get('Location'), '/log/p/first/?ref=x');
  expectSame(bare, 'without the slash');

  const missing = await both('log/p/[slug].js', at('/log/p/none/', 'none'));
  assert.equal(missing.head.status, 404);
  expectSame(missing, 'missing');
});
