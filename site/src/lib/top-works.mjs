// Which works the top page shows: a rule, not a pinned list, so a new work appears there by itself.
// Newest first by `updated`; works about this site itself come after every other work, because the
// top page is where a visitor first meets the things made, not the site that holds them.
// Works with the same date keep a fixed order (by id), so a tie never decides differently between builds.

/** Ids of works whose subject is this site. */
export const ABOUT_THIS_SITE = ['yunoxia-renewal'];

export function topWorks(works, count = 3) {
  const aboutSite = (w) => Number(ABOUT_THIS_SITE.includes(w.id));
  return [...works]
    .sort((a, b) => aboutSite(a) - aboutSite(b) || +b.data.updated - +a.data.updated || a.id.localeCompare(b.id))
    .slice(0, count);
}
