import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { newestArchiveEntry, pagerMarkup, postEntry, withNextEntry } from '../../functions/_lib/pager.js';
import { getNeighbours, getOldestPublished } from '../../functions/_lib/posts.js';
import { onRequestGet as archiveEntry } from '../../functions/log/[slug].js';
import { createD1 } from './helpers/d1.mjs';

function seed(db, rows) {
  const ins = db.raw.prepare(
    "INSERT INTO posts (id, slug, title, content, status, created_at, updated_at, published_at) VALUES (?, ?, ?, 'c', ?, 'x', 'x', ?)",
  );
  for (const [slug, status, at] of rows) ins.run(slug, slug, `T ${slug}`, status, at);
}

test('previous is the next older published post, next the next newer; drafts are skipped', async () => {
  const db = createD1();
  seed(db, [
    ['a', 'published', '2026-01-01T00:00:00Z'],
    ['b', 'draft', '2026-01-02T00:00:00Z'],
    ['c', 'published', '2026-01-03T00:00:00Z'],
    ['d', 'published', '2026-01-04T00:00:00Z'],
  ]);
  const { prev, next } = await getNeighbours(db, { slug: 'c', published_at: '2026-01-03T00:00:00Z' });
  assert.equal(prev.slug, 'a');
  assert.equal(next.slug, 'd');
  assert.deepEqual(await getNeighbours(db, { slug: 'a', published_at: '2026-01-01T00:00:00Z' }).then((n) => n.prev), null);
  assert.equal((await getNeighbours(db, { slug: 'd', published_at: '2026-01-04T00:00:00Z' })).next, null);
});

test('posts published at the same moment are ordered by slug', async () => {
  const db = createD1();
  const at = '2026-01-01T00:00:00Z';
  seed(db, [['x', 'published', at], ['y', 'published', at], ['z', 'published', at]]);
  const { prev, next } = await getNeighbours(db, { slug: 'y', published_at: at });
  assert.equal(prev.slug, 'x');
  assert.equal(next.slug, 'z');
});

// The bridge between the Markdown archive and the CMS posts

const LIST =
  '<ol class="logs" data-astro-cid-x><li data-astro-cid-x><a href="/log/2026-10-18-renewal-start/" data-astro-cid-x>' +
  '<time class="meta" datetime="2026-10-18T00:00:00.000Z" data-astro-cid-x>2026.10.18</time><span data-astro-cid-x>A &amp; B</span></a></li>' +
  '<li><a href="/log/2025-11-17-ux-ui/"><time>2025.11.17</time><span>older</span></a></li></ol>';
const ARCHIVE =
  '<article><nav class="wrap article-pager" aria-label="前後の記事"><a href="/log/2025-11-17-ux-ui/"><span class="meta">← 2025.11.17</span></a></nav></article><footer><nav></nav></footer>';

test('the oldest CMS post leads back to the newest archive entry', async () => {
  const db = createD1();
  seed(db, [['first', 'published', '2026-12-01T00:00:00Z'], ['second', 'published', '2026-12-02T00:00:00Z']]);
  const { prev, next } = await getNeighbours(db, { slug: 'first', published_at: '2026-12-01T00:00:00Z' });
  const nav = pagerMarkup(postEntry(prev) || newestArchiveEntry(LIST), postEntry(next));
  // The list's text is HTML already: it must not be escaped again
  assert.match(nav, /<a href="\/log\/2026-10-18-renewal-start\/"><span class="meta">← 2026\.10\.18<\/span><span class="article-pager__title">A &amp; B<\/span><\/a>/);
  assert.match(nav, /<a class="article-pager__next" href="\/log\/p\/second\/">/);
});

test('a list that does not look as expected gives no link, and no neighbours give no pager', () => {
  assert.equal(newestArchiveEntry('<ol class="logs"></ol>'), null);
  assert.equal(newestArchiveEntry('<ol class="logs"><li><a href="https://example.com/"><time>1</time><span>x</span></a></li></ol>'), null);
  assert.equal(pagerMarkup(null, null), '');
  assert.equal(postEntry(null), null);
});

test('CMS titles are escaped in the pager', () => {
  assert.match(pagerMarkup(null, postEntry({ slug: 'a', title: '<b>&', published_at: '2026-01-01T00:00:00Z' })), /<span><\/span><a class="article-pager__next".*&lt;b&gt;&amp;/);
});

test('the oldest published post: drafts are skipped, ties go by slug, none is null', async () => {
  const db = createD1();
  assert.equal(await getOldestPublished(db), null);
  const at = '2026-12-01T00:00:00Z';
  seed(db, [['draft', 'draft', '2026-11-01T00:00:00Z'], ['b', 'published', at], ['a', 'published', at], ['c', 'published', '2026-12-02T00:00:00Z']]);
  assert.equal((await getOldestPublished(db)).slug, 'a');
});

test('withNextEntry leaves a page without a pager, or with a next link, alone', () => {
  const next = postEntry({ slug: 'a', title: 'T', published_at: '2026-01-01T00:00:00Z' });
  assert.equal(withNextEntry('<article></article><nav></nav>', next), null);
  assert.equal(withNextEntry(withNextEntry(ARCHIVE, next), next), null);
});

const archive = (DB, status = 200) => {
  const page = new Response(ARCHIVE, { status, headers: { 'Content-Type': 'text/html', ETag: '"x"', 'X-Frame-Options': 'DENY' } });
  const request = new Request('https://x.test/log/2026-10-18-renewal-start/');
  return { page, res: archiveEntry({ request, env: { DB }, next: async () => page }) };
};

test('the newest archive entry leads on to the oldest CMS post', async () => {
  const db = createD1();
  seed(db, [['first', 'published', '2026-12-01T00:00:00Z'], ['second', 'published', '2026-12-02T00:00:00Z']]);
  const res = await archive(db).res;
  assert.equal(
    await res.text(),
    ARCHIVE.replace('</a></nav></article>', '</a><a class="article-pager__next" href="/log/p/first/"><span class="meta">2026.12.01 →</span><span class="article-pager__title">T first</span></a></nav></article>'),
  );
  // The headers of withHtmlHeaders: those of the static page, revalidated, without its ETag
  assert.equal(res.headers.get('Content-Type'), 'text/html; charset=utf-8');
  assert.equal(res.headers.get('Cache-Control'), 'public, max-age=0, must-revalidate');
  assert.equal(res.headers.get('X-Frame-Options'), 'DENY');
  assert.equal(res.headers.get('ETag'), null);
});

test('the archive entry stays the static page without a database, without posts, on an error and on a 404', async () => {
  const broken = { prepare: () => { throw new Error('db down'); } };
  const full = createD1();
  seed(full, [['first', 'published', '2026-12-01T00:00:00Z']]);
  for (const [db, status] of [[undefined, 200], [createD1(), 200], [broken, 200], [full, 404]]) {
    const { page, res } = archive(db, status);
    assert.equal(await res, page);
    assert.equal(await (await res).text(), ARCHIVE);
  }
});

// Adding a Markdown entry moves the bridge: change the path in public/_routes.json with it
test('_routes.json sends exactly the newest archive entry through its Function', () => {
  const { include } = JSON.parse(readFileSync(new URL('../../public/_routes.json', import.meta.url), 'utf8'));
  const dir = new URL('../../src/content/log/', import.meta.url);
  const dateOf = (f) => /^date:\s*(\S+)/m.exec(readFileSync(new URL(f, dir), 'utf8'))[1];
  const newest = readdirSync(dir).filter((f) => f.endsWith('.md')).sort((a, b) => dateOf(a).localeCompare(dateOf(b))).at(-1);
  assert.deepEqual(
    include.filter((p) => p.startsWith('/log/') && p !== '/log/' && p !== '/log/p/*'),
    [`/log/${newest.replace(/\.md$/, '')}/`],
  );
});
