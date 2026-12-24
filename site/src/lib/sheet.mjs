// Sheet numbers. The site is drawn as a set of drawing sheets, and a sheet is a top-level section:
// 01 is the top page, then the header's items in header order. The header nav, the footer nav and the
// numbers ("SHEET 02 / 05" in the footer's bottom row) are built from this one list, so the total is
// counted, never typed. A page carries the number of its section in every language (a Works page is 02,
// a Log post is 04); pages outside the set (404, lab, admin) carry none.

/** @typedef {{ id: string, path: string, label: string }} Section */

/** @type {Section[]} The top page first, then the header's items in header order */
export const SECTIONS = [
  { id: 'top', path: '/', label: 'Top' },
  { id: 'works', path: '/works/', label: 'Works' },
  { id: 'research', path: '/research/', label: 'Research' },
  { id: 'log', path: '/log/', label: 'Log' },
  { id: 'about', path: '/about/', label: 'About' },
];

/** The sections the header and footer list (the wordmark leads to the top page) */
export const NAV_SECTIONS = SECTIONS.slice(1);

export const SHEET_TOTAL = SECTIONS.length;

const two = (n) => String(n).padStart(2, '0');

/**
 * The section a page belongs to, or null. Takes the path with or without its language prefix
 * (/en/…, /ko/…) and with or without a trailing slash.
 * @param {string} pathname
 * @returns {Section | null}
 */
export function sectionOf(pathname) {
  let path = String(pathname).replace(/^\/(?:en|ko)(?=\/|$)/, '') || '/';
  if (!path.endsWith('/')) path += '/';
  if (path === '/') return SECTIONS[0];
  return NAV_SECTIONS.find((s) => path.startsWith(s.path)) ?? null;
}

/**
 * "02 / 05" for a page of the set, null for any other page.
 * @param {string} pathname
 * @returns {string | null}
 */
export function sheetOf(pathname) {
  const section = sectionOf(pathname);
  return section ? `${two(SECTIONS.indexOf(section) + 1)} / ${two(SHEET_TOTAL)}` : null;
}
