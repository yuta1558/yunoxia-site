// Marks links to pages updated since the visitor's previous visit (data-updated="true").
// Visit times stay in this browser only. Runs with or without the bead.
// The dot alone tells a screen reader nothing, and tells nobody what it means: each marked link also gets
// the reason as hidden text, and the footer's legend (Base.astro, hidden until now) is shown.
// The note is in the page's language and says so itself (lang): a link can carry a language of its own.

const LAST = 'yx:lastVisit';
const PREV = 'yx:prevVisit';

const norm = (path: string) => (path.endsWith('/') ? path : `${path}/`);

function previousVisit(): number | null {
  try {
    let prev = sessionStorage.getItem(PREV);
    if (prev === null) {
      // First page of this session: keep the last visit as the baseline for the whole session
      prev = localStorage.getItem(LAST) ?? '';
      sessionStorage.setItem(PREV, prev);
    }
    const t = Date.parse(prev);
    return Number.isNaN(t) ? null : t;
  } catch {
    return null;
  }
}

export async function markUpdates() {
  addEventListener('pagehide', () => {
    try {
      localStorage.setItem(LAST, new Date().toISOString());
    } catch {}
  });

  const prev = previousVisit();
  if (prev === null) return;

  let updates: Record<string, string>;
  try {
    const res = await fetch('/updates.json');
    if (!res.ok) return;
    updates = await res.json();
  } catch {
    return;
  }

  const legend = document.querySelector<HTMLElement>('[data-updated-legend]');
  const note = legend?.dataset.note;
  let marked = 0;
  for (const a of document.querySelectorAll<HTMLAnchorElement>('a[href]')) {
    // Links within the page itself (skip link, contents) are not places to go and see what changed
    if (a.origin !== location.origin || norm(a.pathname) === norm(location.pathname)) continue;
    // Nor are the page's other languages (rel="alternate" on the language links, Base.astro): a newer
    // version of the page the visitor is reading is no news about another page
    if (a.relList.contains('alternate')) continue;
    const t = updates[norm(a.pathname)];
    if (!t || !(Date.parse(t) > prev)) continue;
    a.dataset.updated = 'true';
    marked += 1;
    if (note && !a.querySelector('[data-updated-note]')) {
      const text = document.createElement('span');
      text.className = 'sr-only';
      text.dataset.updatedNote = '';
      text.lang = document.documentElement.lang;
      text.textContent = ` ${note}`;
      a.append(text);
      // A link named by aria-label is read by that name alone: the note goes into the name too
      const name = a.getAttribute('aria-label');
      if (name) a.setAttribute('aria-label', `${name} ${note}`);
    }
  }
  if (marked && legend) legend.hidden = false;
}
