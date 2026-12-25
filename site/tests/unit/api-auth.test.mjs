// node --test tests/unit — the /api auth gate: admin JWT or the CLI's API token, what is public, what is noindex.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { onRequest } from '../../functions/api/_middleware.js';
import { signJWT } from '../../functions/_lib/jwt.js';
import { seedSql } from '../../scripts/lib/pages-fixture.mjs';
import { createD1 } from './helpers/d1.mjs';

const TOKEN = 'cli-token-0123456789abcdef0123456789abcdef';
const run = async (auth, env = {}) => {
  const headers = auth ? { Authorization: auth } : {};
  const context = {
    request: new Request('https://yunoxia.one/api/posts?status=all', { headers }),
    env: { DB: {}, JWT_SECRET: 'jwt-secret-0123456789abcdef0123456789', ...env },
    data: {},
    next: async () => new Response('ok'),
  };
  const res = await onRequest(context);
  return { status: res.status, user: context.data.user };
};

test('no token is refused', async () => {
  assert.equal((await run('')).status, 401);
});

test('the API token passes when CMS_API_TOKEN is set', async () => {
  const r = await run(`Bearer ${TOKEN}`, { CMS_API_TOKEN: TOKEN });
  assert.equal(r.status, 200);
  assert.equal(r.user.sub, 'api');
});

test('a wrong API token is refused', async () => {
  assert.equal((await run(`Bearer ${TOKEN.slice(0, -1)}x`, { CMS_API_TOKEN: TOKEN })).status, 401);
});

test('a short CMS_API_TOKEN is ignored, so it cannot be guessed', async () => {
  assert.equal((await run('Bearer short', { CMS_API_TOKEN: 'short' })).status, 401);
});

test('without CMS_API_TOKEN, any token goes through the JWT check', async () => {
  assert.equal((await run(`Bearer ${TOKEN}`)).status, 401);
  assert.equal((await run('Bearer undefined')).status, 401);
});

test('the admin JWT still passes', async () => {
  const jwt = await signJWT({ sub: 'admin', exp: Math.floor(Date.now() / 1000) + 60 }, 'jwt-secret-0123456789abcdef0123456789');
  assert.equal((await run(`Bearer ${jwt}`, { CMS_API_TOKEN: TOKEN })).status, 200);
});

// The gate and the handlers behind it, routed as Pages does it: by path, then by method. A method a file
// does not export goes on to the asset store, which has no file under /api/ and answers 404.
const PICTURE = 'blog/1-0123abcd-1600x900.webp';
const SECRET = 'jwt-secret-0123456789abcdef0123456789';
const FILES = { '/api/upload': 'upload.js', '/api/posts': 'posts.js', '/api/preview': 'preview.js', '/api/auth/login': 'auth/login.js', '/api/auth/verify': 'auth/verify.js' };
const db = createD1();
db.raw.exec(seedSql([{ slug: 'open', title: 't', content: 'c', status: 'published', published_at: '2026-01-01T00:00:00Z' }, { slug: 'hidden', title: 't', content: 'c', status: 'draft' }]));

async function ask(method, path, { auth = '', IMAGES = true } = {}) {
  const request = new Request(`https://yunoxia.one${path}`, { method, headers: auth ? { Authorization: auth } : {} });
  const { pathname } = new URL(request.url);
  const bucket = { get: async (key) => (key === PICTURE ? { body: 'picture', httpMetadata: { contentType: 'image/webp' }, httpEtag: '"e"' } : null) };
  const context = { request, env: { DB: db, JWT_SECRET: SECRET, CMS_API_TOKEN: TOKEN, ...(IMAGES && { IMAGES: bucket }) }, data: {}, params: {}, waitUntil: () => {} };
  context.next = async () => {
    const mod = FILES[pathname] && (await import(new URL(`../../functions/api/${FILES[pathname]}`, import.meta.url)));
    const handler = mod?.[`onRequest${method[0]}${method.slice(1).toLowerCase()}`];
    return handler ? handler({ ...context, next: async () => new Response('no file', { status: 404 }) }) : new Response(method === 'HEAD' ? null : 'no file', { status: 404 });
  };
  return onRequest(context);
}
const upload = `/api/upload?key=${encodeURIComponent(PICTURE)}`;
const missing = '/api/upload?key=blog%2F9-0123abcd-1600x900.webp';

test('an uploaded picture may be indexed, and HEAD on it is public and answers like GET', async () => {
  const get = await ask('GET', upload);
  assert.deepEqual([get.status, get.headers.get('Content-Type'), await get.text()], [200, 'image/webp', 'picture']);
  assert.equal(get.headers.get('X-Robots-Tag'), null, 'the picture of a post is its og:image: search engines ask for an address that may be indexed');
  const head = await ask('HEAD', upload);
  assert.deepEqual([head.status, await head.text()], [200, '']);
  assert.deepEqual([...head.headers], [...get.headers]);
});

test('errors of /api/upload stay noindex', async () => {
  for (const method of ['GET', 'HEAD']) {
    for (const [path, IMAGES, status] of [[missing, true, 404], ['/api/upload', true, 404], ['/api/upload?key=../x', true, 404], [upload, false, 503]]) {
      const res = await ask(method, path, { IMAGES });
      assert.deepEqual([res.status, res.headers.get('X-Robots-Tag')], [status, 'noindex'], `${method} ${path}`);
    }
  }
});

test('nothing else became public: method and path without a token', async () => {
  const refused = [
    ['HEAD', '/api/posts'], ['HEAD', '/api/posts?status=draft'], ['HEAD', '/api/posts?status=all'], ['HEAD', '/api/posts?slug=open'], ['HEAD', '/api/auth/login'],
    ['HEAD', '/api/auth/verify'], ['HEAD', '/api/preview'], ['HEAD', '/api/upload/'], ['HEAD', '/api/upload/x'], ['HEAD', '/api/none'],
    ['GET', '/api/posts?status=draft'], ['GET', '/api/posts?status=all'], ['GET', '/api/auth/login'], ['GET', '/api/auth/verify'], ['GET', '/api/preview'],
    ['GET', '/api/upload/'], ['GET', '/api/none'],
    ['POST', '/api/upload'], ['POST', upload], ['PUT', upload], ['DELETE', upload], ['PATCH', upload], ['OPTIONS', upload],
    ['POST', '/api/posts'], ['PUT', '/api/posts'], ['DELETE', '/api/posts?id=x'], ['POST', '/api/preview'], ['PUT', '/api/auth/login'],
  ];
  for (const [method, path] of refused) {
    for (const auth of ['', 'Bearer wrong', 'Basic x']) assert.equal((await ask(method, path, { auth })).status, 401, `${method} ${path} with "${auth}"`);
  }
  const open = await ask('GET', '/api/posts');
  assert.equal(open.status, 200);
  assert.deepEqual((await open.json()).posts.map((p) => p.slug), ['open']);
});

test('what is no picture stays noindex, with a token too', async () => {
  const auth = `Bearer ${TOKEN}`;
  for (const [method, path, status] of [
    ['GET', '/api/posts', 200], ['GET', '/api/posts?slug=none', 404], ['GET', '/api/posts?status=all', 200], ['GET', '/api/auth/verify', 200], ['GET', '/api/none', 404],
    ['HEAD', '/api/posts', 404], ['HEAD', '/api/auth/verify', 404], ['POST', '/api/upload', 400], ['PUT', upload, 404], ['DELETE', '/api/posts', 400],
  ]) {
    const res = await ask(method, path, { auth });
    assert.deepEqual([res.status, res.headers.get('X-Robots-Tag')], [status, 'noindex'], `${method} ${path}`);
  }
});

test('an upload answers with JSON, which stays noindex', async () => {
  const form = new FormData();
  form.append('file', new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0])], 'a.jpg', { type: 'image/jpeg' }));
  const { onRequestPost } = await import('../../functions/api/upload.js');
  const request = new Request('https://yunoxia.one/api/upload', { method: 'POST', body: form, headers: { Authorization: `Bearer ${TOKEN}` } });
  const env = { DB: db, CMS_API_TOKEN: TOKEN, IMAGES: { put: async () => {} } };
  const res = await onRequest({ request, env, data: {}, next: () => onRequestPost({ request, env }) });
  assert.deepEqual([res.status, res.headers.get('X-Robots-Tag')], [201, 'noindex']);
});
