// Previous / next links of a Log post (.article-pager, same markup as src/pages/log/[...slug].astro).
// The Log is two chains: the Markdown archive (static, before the CMS) and the CMS posts (D1, all newer).
// These helpers join them: the oldest CMS post leads back to the newest archive entry, and that entry on to it.
// Plain strings in and out, so the tests need no HTMLRewriter.

import { escapeHtml } from './http.js';
import { formatDate } from './shell.js';

const link = ({ href, date, titleHtml }, dir) =>
  `<a${dir === 'next' ? ' class="article-pager__next"' : ''} href="${href}">` +
  `<span class="meta">${dir === 'prev' ? `← ${date}` : `${date} →`}</span>` +
  `<span class="article-pager__title">${titleHtml}</span></a>`;

/** A CMS post row ({ slug, title, published_at }) as a pager entry; null stays null */
export const postEntry = (p) =>
  p ? { href: `/log/p/${escapeHtml(p.slug)}/`, date: formatDate(p.published_at), titleHtml: escapeHtml(p.title) } : null;

/** The whole nav, or '' without neighbours */
export const pagerMarkup = (prev, next) =>
  prev || next
    ? `<nav class="wrap article-pager" aria-label="前後の記事">${prev ? link(prev, 'prev') : '<span></span>'}${next ? link(next, 'next') : ''}</nav>`
    : '';

/**
 * The newest archive entry: the first row of the static /log/ list (src/pages/log/index.astro).
 * Its text is HTML already, so it is passed on as it is. null when the list does not look as expected.
 */
export function newestArchiveEntry(logHtml) {
  const m = /<ol class="logs"[^>]*>\s*<li[^>]*>\s*<a\b[^>]*?\bhref="(\/log\/[^"/]+\/)"[^>]*>\s*<time\b[^>]*>([^<]*)<\/time>\s*<span[^>]*>([^<]*)<\/span>/.exec(logHtml);
  return m ? { href: m[1], date: m[2].trim(), titleHtml: m[3].trim() } : null;
}

/** An archive page with `next` as the last link of its pager; null when it has no pager or already a next link */
export function withNextEntry(pageHtml, next) {
  const start = pageHtml.search(/<nav\b[^>]*\barticle-pager\b/);
  const end = start < 0 ? -1 : pageHtml.indexOf('</nav>', start);
  if (end < 0 || pageHtml.slice(start, end).includes('article-pager__next')) return null;
  return pageHtml.slice(0, end) + link(next, 'next') + pageHtml.slice(end);
}
