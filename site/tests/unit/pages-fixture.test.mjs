// node --test tests/unit — the posts `npm run test:pages` serves: tests/fixtures/posts.json as D1 rows.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createD1 } from './helpers/d1.mjs';
import { seedSql } from '../../scripts/lib/pages-fixture.mjs';
import { getPublishedBySlug, listPublished, SLUG_RE, validatePost } from '../../functions/_lib/posts.js';
import { pictureCard } from '../../functions/_lib/share.js';
import { onRequestGet as sitemap } from '../../functions/sitemap-posts.xml.js';

const posts = JSON.parse(readFileSync(new URL('../fixtures/posts.json', import.meta.url), 'utf8'));

test('the fixture is four published posts and a draft, with slugs and pictures the CMS accepts', () => {
  assert.deepEqual(posts.map((p) => p.status).sort(), ['draft', 'published', 'published', 'published', 'published']);
  for (const p of posts) {
    assert.match(p.slug, SLUG_RE);
    assert.doesNotThrow(() => validatePost(p), p.slug);
  }
  // The share tags need all three: a picture that is the post's card, one that is not, and none
  const kinds = posts.filter((p) => p.status === 'published').map((p) => (!p.featured_image ? 'none' : pictureCard(p.featured_image, 'https://yunoxia.one') ? 'card' : 'too small'));
  assert.deepEqual([...new Set(kinds)].sort(), ['card', 'none', 'too small']);
  // The contents test needs a post with at least two sections
  assert.ok(posts.some((p) => p.status === 'published' && (p.content.match(/^## /gm) || []).length >= 2));
});

// A post taken back to draft keeps its published_at (api/posts.js). As the newest of all it would lead every
// list a draft leaks into, also the top pages', which show three rows only.
test('the draft is dated after every published fixture post', () => {
  const at = (status) => posts.filter((p) => p.status === status).map((p) => p.published_at).sort();
  assert.ok(at('draft')[0] > at('published').at(-1));
});

// The Log assumes it (functions/log/index.js): the pager chain runs from the CMS posts into the archive
test('the published fixture posts are newer than the Markdown archive', () => {
  const dir = new URL('../../src/content/log/', import.meta.url);
  const newest = readdirSync(dir)
    .filter((f) => f.endsWith('.md'))
    .map((f) => /^date:\s*(\S+)/m.exec(readFileSync(new URL(f, dir), 'utf8'))[1])
    .sort()
    .at(-1);
  for (const p of posts.filter((q) => q.status === 'published')) assert.ok(p.published_at.slice(0, 10) > newest, p.slug);
});

test('seedSql fills the posts table of the migrations, quotes included', async () => {
  const db = createD1();
  db.raw.exec(seedSql([...posts, { slug: 'q', title: "it's", content: "a 'b';\n-- c", status: 'published', published_at: '2026-11-05T00:00:00.000Z' }]));
  const listed = await listPublished(db, 10, { withContent: true });
  assert.deepEqual(listed.map((p) => p.slug), ['q', 'fixture-short', 'fixture-picture-small', 'fixture-picture-card', 'fixture-long']);
  assert.equal(listed[0].title, "it's");
  assert.equal(listed[0].content, "a 'b';\n-- c");
  assert.equal(listed[4].content, posts.find((p) => p.slug === 'fixture-long').content);
  assert.deepEqual(listed[4].tags, ['fixture']);
  const row = await getPublishedBySlug(db, 'fixture-picture-card');
  assert.equal(row.featured_image, posts.find((p) => p.slug === 'fixture-picture-card').featured_image);
  assert.equal((await getPublishedBySlug(db, 'fixture-short')).featured_image, '');
  const body = await (await sitemap({ request: new Request('http://localhost:8788/sitemap-posts.xml'), env: { DB: db } })).text();
  assert.equal(body.includes('/log/p/fixture-draft/'), false);
  assert.equal((body.match(/<loc>/g) || []).length, 5);
});
