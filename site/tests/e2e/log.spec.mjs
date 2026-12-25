// Log posts and breadcrumbs of the built site (dist/), and, with PAGES_URL set to a Pages dev server of
// this checkout with published posts in its local D1, the parts that Functions and _redirects add.
// `npm run test:pages` starts such a server with the posts of tests/fixtures/posts.json and runs them
// (scripts/test-pages.mjs finds them by the title "on a Pages dev server"; see DEPLOY.md 4-5).
// Without PAGES_URL they are skipped: astro preview runs neither Functions nor _redirects.
import { expect, test } from '@playwright/test';
import { readFileSync, readdirSync } from 'node:fs';
import { request as httpRequest } from 'node:http';
import { pictureCard } from '../../functions/_lib/share.js';
import { newestArchiveEntry, postEntry, withNextEntry } from '../../functions/_lib/pager.js';
import { tocMarkup } from '../../src/lib/toc.mjs';

const routes = readdirSync('dist')
  .filter((f) => /^sitemap-\d+\.xml$/.test(f))
  .flatMap((f) => [...readFileSync(`dist/${f}`, 'utf8').matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]).pathname));
const details = routes.filter((p) => /\/(works|log)\/[^/]+\/$/.test(p));

/** The visible trail and the BreadcrumbList of the open page, in the same shape */
const trails = (page) =>
  page.evaluate(() => {
    const lists = [...document.querySelectorAll('script[type="application/ld+json"]')]
      .map((s) => JSON.parse(s.textContent))
      .filter((d) => d['@type'] === 'BreadcrumbList');
    return {
      count: lists.length,
      visible: [...document.querySelectorAll('.breadcrumb a, .breadcrumb [aria-current]')].map((e) => [e.textContent, e.getAttribute('href')]),
      data: lists[0]?.itemListElement.map((i) => [i.name, i.item ? new URL(i.item).pathname : null]),
    };
  });

test('works and log posts: the BreadcrumbList is the visible breadcrumb', async ({ page }) => {
  expect(details.length).toBeGreaterThan(8);
  for (const path of details) {
    await page.goto(path);
    const { count, visible, data } = await trails(page);
    expect(count, path).toBe(1);
    expect(visible.length, path).toBe(3);
    expect(data, path).toEqual(visible);
  }
});

// The markup the Functions read and extend: pager.js must still understand what the build writes
test('the bridge between the archive and the CMS posts fits the built pages', () => {
  const entry = newestArchiveEntry(readFileSync('dist/log/index.html', 'utf8'));
  const newest = routes.filter((p) => /^\/log\/\d/.test(p)).sort().at(-1);
  expect(entry?.href).toBe(newest);
  expect(entry.titleHtml).not.toBe('');
  const html = readFileSync(`dist${newest}index.html`, 'utf8');
  expect(withNextEntry(html, postEntry({ slug: 'a', title: 'T', published_at: '2027-01-01T00:00:00Z' }))).toContain('href="/log/p/a/"');
});

/** Contents first in the markup; above the body on phones, to its right at the top where both fit */
async function expectContentsPlaced(page) {
  for (const width of [320, 390, 768, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    const [toc, body] = await page.locator('.article-layout > *').evaluateAll((els) =>
      els.map((e) => ({ name: e.className, ...e.getBoundingClientRect().toJSON() })),
    );
    expect(toc.name).toBe('toc');
    if (width === 1280) {
      expect(toc.left).toBeGreaterThanOrEqual(body.right);
      expect(Math.abs(toc.top - body.top)).toBeLessThan(1);
    } else {
      expect(toc.bottom).toBeLessThanOrEqual(body.top);
      expect(Math.abs(toc.left - body.left)).toBeLessThan(1);
    }
  }
}

test('contents placed before the body: above it on phones, beside it on wide screens', async ({ page }) => {
  // No archive entry has two sections, so the block is put in by hand
  await page.goto('/log/2026-10-18-renewal-start/');
  await page.locator('.article-body').evaluate((el, toc) => el.insertAdjacentHTML('beforebegin', toc), tocMarkup([{ id: 'a', html: 'A' }, { id: 'b', html: 'B' }]));
  await expectContentsPlaced(page);
});

test.describe('on a Pages dev server', () => {
  const base = process.env.PAGES_URL;
  test.skip(!base, 'PAGES_URL is not set');
  test.use({ baseURL: base });

  /** Paths of the published posts, newest first */
  const posts = async (request) =>
    [...(await (await request.get('/sitemap-posts.xml')).text()).matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]).pathname);

  test('the pager is one chain from the newest post to the oldest archive entry', async ({ page, request }) => {
    const archive = routes.filter((p) => /^\/log\/\d/.test(p)).sort().reverse();
    const chain = [...(await posts(request)), ...archive];
    expect(chain.length).toBeGreaterThan(archive.length);
    for (const [i, path] of chain.entries()) {
      await page.goto(path);
      const links = await page.locator('.article-pager a').evaluateAll((els) => els.map((e) => [e.className, e.getAttribute('href')]));
      expect(links, path).toEqual([
        ...(chain[i + 1] ? [['', chain[i + 1]]] : []),
        ...(chain[i - 1] ? [['article-pager__next', chain[i - 1]]] : []),
      ]);
    }
  });

  test('a long post: contents first after the head, in the markup and with the keyboard', async ({ page, request }) => {
    for (const path of await posts(request)) {
      await page.goto(path);
      expect((await trails(page)).data, path).toEqual((await trails(page)).visible);
      if (!(await page.locator('.toc').count())) continue;
      await expectContentsPlaced(page);
      await page.setViewportSize({ width: 390, height: 900 });
      await page.locator('.article-head a').last().focus();
      await page.keyboard.press('Tab');
      expect(await page.evaluate(() => document.activeElement === document.querySelector('.toc a')), path).toBe(true);
    }
  });

  test('no parent level or old address is a 404, and a post has one address', async ({ request }) => {
    const expected = {
      '/log/p': [301, '/log/'], '/log/p/': [301, '/log/'],
      '/en/log': [302, '/log/'], '/en/log/': [302, '/log/'],
      '/ko': [302, '/'], '/ko/': [302, '/'],
      '/ko/works': [302, '/works/'], '/ko/works/': [302, '/works/'],
      // The addresses of the site before 2026, as its files and as its own host spelled them
      '/links.html': [301, '/about/'], '/links': [301, '/about/'],
    };
    const [post] = await posts(request);
    expected[post.slice(0, -1)] = [308, post];
    for (const [path, [status, to]] of Object.entries(expected)) {
      const res = await request.get(path, { maxRedirects: 0 });
      expect([res.status(), res.headers().location], path).toEqual([status, to]);
    }
    expect((await request.get('/log/p/no-such-post', { maxRedirects: 0 })).status()).toBe(404);
  });

  // Pages routes by method: each of these paths needs its Function's onRequestHead, or the asset store
  // answers (404 where no file exists, the static file's ETag where a Function adds posts to it)
  test('HEAD answers like GET wherever a Function answers', async ({ request }) => {
    const [post] = await posts(request);
    const newest = routes.filter((p) => /^\/log\/\d/.test(p)).sort().at(-1);
    const expected = {
      [post]: 200, [post.slice(0, -1)]: 308, '/log/p/no-such-post/': 404, '/sitemap-posts.xml': 200,
      '/rss.xml': 200, '/updates.json': 200, '/': 200, '/en/': 200, '/log/': 200, [newest]: 200,
    };
    // What the server adds per answer, and how the body is framed, says nothing about the page
    const framing = new Set(['date', 'content-length', 'transfer-encoding', 'connection', 'keep-alive']);
    const named = (res) => Object.entries(res.headers()).filter(([name]) => !framing.has(name)).sort();
    for (const [path, status] of Object.entries(expected)) {
      const get = await request.get(path, { maxRedirects: 0 });
      const head = await request.head(path, { maxRedirects: 0 });
      expect([get.status(), head.status()], path).toEqual([status, status]);
      expect(named(head), path).toEqual(named(get));
      expect((await head.body()).length, path).toBe(0);
      // With posts merged in, the answer is not the static file and carries no validator of it
      expect(head.headers().etag, path).toBeUndefined();
    }
  });

  // The server of test:pages has no bucket, so 503 is the answer of upload.js itself: the request passed the
  // gate and found a handler for its method. With a picture: tests/unit/api-auth.test.mjs
  test('under /api/, HEAD is public for an uploaded picture only', async ({ request }) => {
    const picture = '/api/upload?key=blog%2F1-0123abcd-1600x900.webp';
    const get = await request.get(picture);
    const head = await request.head(picture);
    expect(get.status()).not.toBe(401);
    expect(head.status(), 'HEAD on a picture answers like GET (functions/api/_middleware.js, upload.js)').toBe(get.status());
    expect(head.headers()['content-type']).toBe(get.headers()['content-type']);
    if (get.status() !== 200) for (const res of [get, head]) expect(res.headers()['x-robots-tag']).toBe('noindex');
    for (const path of ['/api/posts', '/api/posts?status=draft', '/api/auth/login', '/api/auth/verify', '/api/upload/']) {
      expect((await request.head(path)).status(), `HEAD ${path}`).toBe(401);
    }
    expect((await request.get('/api/posts')).headers()['x-robots-tag']).toBe('noindex');
  });

  // Pages answers a miss with the nearest 404.html up the tree; /log/p/ is answered by the post Function
  test('a missing URL under /en/ gets the English 404 page, any other the Japanese one', async ({ request }) => {
    const expected = {
      '/no-such-page/': 'ja', '/no-such-page': 'ja', '/works/no-such-work/': 'ja', '/log/no-such-entry/': 'ja', '/log/p/no-such-post/': 'ja',
      '/ko/no-such-page/': 'ja', '/ko/works/no-such-work/': 'ja', '/EN/no-such-page/': 'ja', '/english/': 'ja',
      '/en/no-such-page/': 'en', '/en/no-such-page': 'en', '/en/works/no-such-work/': 'en', '/en/log/no-such-entry/': 'en', '/en/a/b/c.html': 'en',
    };
    const framing = new Set(['date', 'content-length', 'transfer-encoding', 'connection', 'keep-alive']);
    const named = (res) => Object.entries(res.headers()).filter(([name]) => !framing.has(name)).sort();
    for (const [path, lang] of Object.entries(expected)) {
      const get = await request.get(path, { maxRedirects: 0 });
      const html = await get.text();
      expect([get.status(), html.match(/<html lang="([^"]+)"/)?.[1]], `${path}: dist/en/404.html answers under /en/, dist/404.html elsewhere`).toEqual([404, lang]);
      expect(html, path).toContain(lang === 'en' ? "isn't printed yet.</span></h1>" : 'まだ積まれていない。</span></h1>');
      expect(html, path).toContain('<meta name="robots" content="noindex">');
      expect(html, path).not.toMatch(/rel="canonical"|property="og:url"|hreflang="x-default"/);
      const head = await request.head(path, { maxRedirects: 0 });
      expect(head.status(), path).toBe(404);
      expect(named(head), path).toEqual(named(get));
      expect((await head.body()).length, path).toBe(0);
    }
  });

  // The heads are read as served, never opened in a browser: the pictures of the fixture posts are not in a
  // bucket (test:pages has none), and what a preview reads is the source anyway. tests/fixtures/posts.json
  // holds one post of each kind.
  test('a shared post: its bare title, and its own picture or the Log’s card, never a mix', async ({ request }) => {
    const headOf = async (path) => {
      const res = await request.get(path);
      const html = (await res.text()).split('</head>')[0];
      const text = (value) => value.replaceAll('&quot;', '"').replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&#39;', "'").replaceAll('&amp;', '&');
      const og = [...html.matchAll(/<meta property="(og:[^"]+)" content="([^"]*)"/g)].map((m) => [m[1], text(m[2])]);
      const data = [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)].map((m) => JSON.parse(m[1]));
      return { status: res.status(), title: text(/<title>([^<]*)</.exec(html)[1]), og: Object.fromEntries(og), card: og.filter(([name]) => name.startsWith('og:image')), posting: data.find((d) => d['@type'] === 'BlogPosting') };
    };
    const log = await headOf('/log/');
    expect(log.card.map(([name]) => name)).toEqual(['og:image', 'og:image:width', 'og:image:height', 'og:image:type', 'og:image:alt']);

    const { origin } = new URL(base);
    const seen = { own: 0, small: 0, none: 0 };
    for (const post of JSON.parse(readFileSync('tests/fixtures/posts.json', 'utf8')).filter((p) => p.status === 'published')) {
      const path = `/log/p/${post.slug}/`;
      const { status, title, og, card, posting } = await headOf(path);
      // A server of your own need not hold the fixture posts; test:pages waits until it lists them all
      test.skip(status === 404, `${path} is not in this server's database`);
      expect(title, path).toBe(`${post.title} — yunoxia`);
      expect(og['og:title'], `${path}: og:title repeats og:site_name (functions/log/p/[slug].js)`).toBe(post.title);
      expect(og['og:site_name'], path).toBe('yunoxia');

      const picture = post.featured_image && new URL(post.featured_image, origin).href;
      expect(posting.image, `${path}: the structured data names the post's own picture, whatever its size`).toBe(picture || undefined);
      const own = post.featured_image && pictureCard(post.featured_image, origin);
      seen[own ? 'own' : picture ? 'small' : 'none']++;
      expect(card, `${path}: the og:image tags describe one picture (cardTags in functions/_lib/share.js)`).toEqual(own ? Object.entries(own) : log.card);
    }
    expect(Object.values(seen).every(Boolean), `one fixture post of each kind: ${JSON.stringify(seen)}`).toBe(true);
  });

  // tests/fixtures/posts.json is what `npm run test:pages` puts into the local D1
  test('a draft is served nowhere', async ({ request }) => {
    const drafts = JSON.parse(readFileSync('tests/fixtures/posts.json', 'utf8')).filter((p) => p.status === 'draft');
    expect(drafts.length).toBeGreaterThan(0);
    const lists = {};
    for (const path of ['/sitemap-posts.xml', '/rss.xml', '/updates.json', '/log/', '/', '/en/']) lists[path] = await (await request.get(path)).text();
    for (const { slug } of drafts) {
      expect((await request.get(`/log/p/${slug}/`)).status(), slug).toBe(404);
      for (const [path, body] of Object.entries(lists)) expect(body.includes(`/log/p/${slug}/`), `${slug} in ${path}`).toBe(false);
    }
  });

  test('a post served on another host still names yunoxia.one', async ({ request }) => {
    const [path] = await posts(request);
    const html = await new Promise((resolve, reject) => {
      httpRequest(new URL(path, base), { headers: { Host: 'yunoxia-next.pages.dev' } }, (res) => {
        let body = '';
        res.setEncoding('utf8').on('data', (d) => (body += d)).on('end', () => resolve(body));
      }).on('error', reject).end();
    });
    expect(html).toContain(`<link rel="canonical" href="https://yunoxia.one${path}">`);
    expect(html).toContain(`"url":"https://yunoxia.one${path}"`);
    expect(html).not.toContain('pages.dev');
  });
});
