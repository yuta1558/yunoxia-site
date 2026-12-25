// Stand-ins for what Cloudflare Pages gives a Function, enough to run one under node --test.
import { createD1 } from './d1.mjs';

/** HTMLRewriter is a Workers global. This one changes nothing: the tests that use it look at status and headers. */
export class PassThroughRewriter {
  on() {
    return this;
  }
  transform(response) {
    return response;
  }
}

/** A database with published posts: [slug, published_at] */
export function withPosts(rows) {
  const db = createD1();
  const ins = db.raw.prepare(
    "INSERT INTO posts (id, slug, title, content, status, created_at, updated_at, published_at) VALUES (?, ?, ?, 'c', 'published', ?, ?, ?)",
  );
  for (const [slug, at] of rows) ins.run(slug, slug, `T ${slug}`, at, at, at);
  return db;
}

/**
 * The context of a request for a path with a static file behind it. `next` is the asset store as Pages
 * runs it: without an argument it gets the visitor's request, it answers 304 when that carries a
 * validator, and HEAD without a body. `asked` lists the requests it saw.
 */
export function staticContext(url, { body, type, DB, headers, method = 'GET' }) {
  const request = new Request(url, { method, headers });
  const asked = [];
  const next = async (input) => {
    const req = input === undefined ? request : new Request(input);
    asked.push(req);
    const base = { ETag: '"static"', 'X-Frame-Options': 'DENY' };
    if (req.headers.has('If-None-Match') || req.headers.has('If-Modified-Since')) {
      return new Response(null, { status: 304, headers: base });
    }
    return new Response(req.method === 'HEAD' ? null : body, {
      headers: { ...base, 'Content-Type': type, 'Content-Length': String(new TextEncoder().encode(body).length) },
    });
  };
  return { request, env: { DB }, next, asked, params: {} };
}
