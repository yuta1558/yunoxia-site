// GET /log/p/<slug> — a published CMS post, rendered inside the static /log/ page's shell.

import { postDescription } from '../../_lib/feed.js';
import { escapeHtml, headOf } from '../../_lib/http.js';
import { renderMarkdown } from '../../_lib/markdown.js';
import { sizeFromKey } from '../../_lib/imagesize.js';
import { newestArchiveEntry, pagerMarkup, postEntry } from '../../_lib/pager.js';
import { getNeighbours, getPublishedBySlug } from '../../_lib/posts.js';
import { fontLinks } from '../../_lib/fonts.js';
import { fetchAsset, formatDate, withHtmlHeaders } from '../../_lib/shell.js';
import { siteOrigin } from '../../_lib/site.js';
import { withFullStop } from '../../../src/lib/headline.mjs';
import { numberHeadings, tocMarkup } from '../../../src/lib/toc.mjs';
import { breadcrumbMarkup } from '../../../src/lib/breadcrumb.mjs';
import { blogPosting, breadcrumbList, jsonLdString } from '../../../src/lib/jsonld.mjs';

async function notFound(context) {
  const page = await fetchAsset(context, '/404.html');
  return new Response(page.body, { status: 404, headers: withHtmlHeaders(page) });
}

export async function onRequestGet(context) {
  const { env, params } = context;
  if (!env.DB) return notFound(context);

  let post;
  try {
    post = await getPublishedBySlug(env.DB, String(params.slug));
  } catch {
    post = null;
  }
  if (!post) return notFound(context);

  // One address per post: without the trailing slash it redirects, as every static page does
  const url = new URL(context.request.url);
  if (!url.pathname.endsWith('/')) {
    return new Response(null, {
      status: 308,
      headers: {
        Location: `/log/p/${post.slug}/${url.search}`,
        'Cache-Control': 'public, max-age=0, must-revalidate',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  }

  const shell = await fetchAsset(context, '/log/');
  if (!shell.ok) return notFound(context);

  const origin = siteOrigin(context.request.url);
  const canonical = `${origin}/log/p/${post.slug}/`;
  const title = `${post.title} — yunoxia`;
  const description = postDescription(post) || post.title;
  const tags = post.tags.length ? `<span>${post.tags.map(escapeHtml).join(' · ')}</span>` : '';
  const size = post.featured_image ? sizeFromKey(post.featured_image) : null;
  const dims = size ? ` width="${size.width}" height="${size.height}"` : '';
  const image = post.featured_image
    ? `<p><img src="${escapeHtml(post.featured_image)}" alt=""${dims} loading="lazy" decoding="async"></p>`
    : '';
  const lead = post.excerpt ? `<p class="article-lead">${escapeHtml(post.excerpt)}</p>` : '';
  const body = numberHeadings(renderMarkdown(post.content));
  // Previous / next among the CMS posts; a failed lookup only drops the links. The oldest one leads
  // back to the newest archive entry, read from the shell's own list.
  const near = await getNeighbours(env.DB, post).catch(() => null);
  const archive = near && !near.prev ? newestArchiveEntry(await shell.clone().text()) : null;
  const pager = near ? pagerMarkup(postEntry(near.prev) || archive, postEntry(near.next)) : '';
  const trail = [
    { label: 'yunoxia', href: '/' },
    { label: 'Log', href: '/log/' },
    { label: post.title },
  ];
  // The article type of the design system, as in src/pages/log/[...slug].astro (styles in global.css)
  const article = `
    <article class="article">
      <header class="article-head grid-paper">
        <div class="wrap article-head__in">
          ${breadcrumbMarkup(trail)}
          <p class="sheet-strip meta"><span><time datetime="${escapeHtml(post.published_at || '')}">${formatDate(post.published_at)}</time></span>${tags}</p>
          <h1 class="page-title">${escapeHtml(withFullStop(post.title, 'ja'))}</h1>
          ${lead}
        </div>
      </header>
      <div class="wrap article-layout">
        ${tocMarkup(body.toc)}
        <div class="prose article-body">${image}${body.html}</div>
      </div>
      ${pager}
    </article>`;

  const ogImage = post.featured_image ? new URL(post.featured_image, origin).href : undefined;
  const structured = [
    blogPosting({
      title: post.title,
      date: post.published_at,
      modified: post.updated_at,
      image: ogImage,
      url: canonical,
      description: postDescription(post),
    }),
    breadcrumbList(trail, origin),
  ]
    .map((data) => `<script type="application/ld+json">${jsonLdString(data)}</script>`)
    .join('');

  const setAttr = (attr, value) => ({ element: (el) => el.setAttribute(attr, value) });

  const rewritten = new HTMLRewriter()
    .on('title', { element: (el) => el.setInnerContent(title) })
    .on('meta[name="description"]', setAttr('content', description))
    .on('meta[property="og:title"]', setAttr('content', title))
    .on('meta[property="og:description"]', setAttr('content', description))
    .on('meta[property="og:url"]', setAttr('content', canonical))
    .on('meta[property="og:type"]', setAttr('content', 'article'))
    .on('link[rel="canonical"]', setAttr('href', canonical))
    .on('meta[property="og:image"]', ogImage ? setAttr('content', ogImage) : {})
    // The shell's width/height describe its own image: use the featured image's size, or drop them
    .on('meta[property="og:image:width"]', post.featured_image ? (size ? setAttr('content', String(size.width)) : { element: (el) => el.remove() }) : {})
    .on('meta[property="og:image:height"]', post.featured_image ? (size ? setAttr('content', String(size.height)) : { element: (el) => el.remove() }) : {})
    // The Log shell has no hreflang alternates for posts; drop any it carries
    .on('link[rel="alternate"][hreflang]', { element: (el) => el.remove() })
    .on('head', { element: (el) => el.append(structured, { html: true }) })
    // The shell's font marker becomes the full-coverage stylesheet (CMS text is not in the subset)
    .on('template[data-cms-font]', { element: (el) => el.replace(fontLinks(el.getAttribute('data-cms-font')), { html: true }) })
    .on('main', { element: (el) => el.setInnerContent(article, { html: true }) })
    .transform(shell);

  return new Response(rewritten.body, { status: 200, headers: withHtmlHeaders(shell) });
}

// HEAD: 200, the 308 or the 404 as for GET (no static file is behind this path)
export const onRequestHead = headOf(onRequestGet);
