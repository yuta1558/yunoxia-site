// The site's public origin for everything a Function writes into a page or feed as an absolute URL
// (canonical, og:url, JSON-LD, RSS, sitemap). The same as `site` in astro.config.mjs, so a post served
// on the pages.dev host or a preview does not name that host as its address.
export const SITE_ORIGIN = 'https://yunoxia.one';

const LOCAL = new Set(['localhost', '127.0.0.1', '[::1]']);

/** The fixed origin; on a local dev server the request's own, so its links stay on that server. */
export function siteOrigin(url) {
  const { hostname, origin } = new URL(url);
  return LOCAL.has(hostname) ? origin : SITE_ORIGIN;
}
