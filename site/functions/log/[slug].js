// GET /log/<newest archive entry>/ — the static page with the oldest CMS post as its next link.
// public/_routes.json sends exactly one path here: the newest Markdown entry in src/content/log
// (tests/unit/neighbours.test.mjs compares the two). Any problem serves the static page unchanged.

import { headOf } from '../_lib/http.js';
import { postEntry, withNextEntry } from '../_lib/pager.js';
import { getOldestPublished } from '../_lib/posts.js';
import { staticPage, withHtmlHeaders } from '../_lib/shell.js';

export async function onRequestGet(context) {
  const page = await staticPage(context);
  if (!context.env.DB || !page.ok || !(page.headers.get('Content-Type') || '').includes('text/html')) return page;

  try {
    const post = await getOldestPublished(context.env.DB);
    const html = post && withNextEntry(await page.clone().text(), postEntry(post));
    return html ? new Response(html, { status: 200, headers: withHtmlHeaders(page) }) : page;
  } catch {
    return page;
  }
}

export const onRequestHead = headOf(onRequestGet);
