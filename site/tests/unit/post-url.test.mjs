// node --test tests/unit — one address per CMS post: the site's origin and the trailing slash.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { SITE_ORIGIN, siteOrigin } from '../../functions/_lib/site.js';
import { onRequestGet } from '../../functions/log/p/[slug].js';
import { createD1 } from './helpers/d1.mjs';

test('the origin is the one of astro.config.mjs, the request’s own only on a local server', () => {
  assert.ok(readFileSync(new URL('../../astro.config.mjs', import.meta.url), 'utf8').includes(`const site = '${SITE_ORIGIN}';`));
  assert.equal(siteOrigin('https://yunoxia.one/log/p/a/'), SITE_ORIGIN);
  assert.equal(siteOrigin('https://yunoxia-next.pages.dev/log/p/a/'), SITE_ORIGIN);
  assert.equal(siteOrigin('https://localhost.example/x'), SITE_ORIGIN);
  assert.equal(siteOrigin('http://localhost:8788/log/p/a/'), 'http://localhost:8788');
  assert.equal(siteOrigin('http://127.0.0.1:8788/'), 'http://127.0.0.1:8788');
});

test('a post without the trailing slash redirects; a missing one is a 404', async () => {
  const DB = createD1();
  DB.raw.prepare("INSERT INTO posts (id, slug, title, content, status, created_at, updated_at, published_at) VALUES ('1', 'a', 't', 'c', 'published', 'x', 'x', '2026-01-01T00:00:00Z')").run();
  const get = (slug, search = '') =>
    onRequestGet({
      request: new Request(`https://yunoxia.one/log/p/${slug}${search}`),
      params: { slug },
      env: { DB, ASSETS: { fetch: async () => new Response('404 page') } },
    });
  const res = await get('a', '?ref=x');
  assert.equal(res.status, 308);
  assert.equal(res.headers.get('Location'), '/log/p/a/?ref=x');
  assert.equal(res.headers.get('X-Content-Type-Options'), 'nosniff');
  assert.equal((await get('b')).status, 404);
});
