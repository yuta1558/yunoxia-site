// Every page that has a share card of its own, with what the card prints. A new Work or Log entry gets one
// by being there; a new fixed page by its entry in src/lib/page-heads.mjs.
import { getCollection } from 'astro:content';
import { langOf, type Lang } from '../../../i18n/ui';
import { cardId } from '../../../lib/cards.mjs';
import { withFullStop } from '../../../lib/headline.mjs';
import { PAGE_HEADS } from '../../../lib/page-heads.mjs';
import { setPhrases } from '../../../lib/phrases.mjs';
import { sectionOf, sheetOf } from '../../../lib/sheet.mjs';
import { headlinePhrases, joinPhrases } from '../../../lib/work-title.mjs';

export interface Card {
  /** The page it is the card of */
  page: string;
  id: string;
  lang: Lang;
  /** The page's h1 as text: og:image:alt */
  alt: string;
  /** The same in phrases, each with the white space before it */
  phrases: { before: string; text: string }[];
  /** "Sheet 02 / 05 · Works" */
  sheet: string;
  /** What stands beside the headline: the top page's toolpath or a Work's picture. Without one the headline has the whole width. */
  figure?: 'toolpath' | { work: string; cover?: string; coverAlt?: string };
  /** A Log entry's date */
  date?: string;
}

const sheet = (page: string) => {
  const section = sectionOf(page)!;
  return `Sheet ${sheetOf(page)}${section.id === 'top' ? '' : ` · ${section.label}`}`;
};

export async function cardPages(): Promise<Card[]> {
  const cards: Card[] = [];
  const add = (page: string, alt: string, parts: (string | string[])[], more: Partial<Card> = {}) => {
    const lang = langOf(page);
    cards.push({ page, id: cardId(page), lang, alt, phrases: setPhrases(parts.flat(), lang, alt), sheet: sheet(page), ...more });
  };

  for (const [page, { head }] of Object.entries(PAGE_HEADS)) {
    add(page, joinPhrases(head, langOf(page)), head, sectionOf(page)!.id === 'top' ? { figure: 'toolpath' } : {});
  }
  for (const [collection, base] of [['works', '/works/'], ['worksEn', '/en/works/'], ['worksKo', '/ko/works/']] as const) {
    const lang = langOf(base);
    for (const { id, data } of await getCollection(collection)) {
      const { title, phrases, cover, coverAlt } = data;
      const headline = withFullStop(title, lang);
      add(`${base}${id}/`, headline, phrases ? headlinePhrases(title, phrases, lang) : [headline], { figure: { work: id, cover, coverAlt } });
    }
  }
  for (const { id, data } of await getCollection('log')) {
    const headline = withFullStop(data.title, 'ja');
    add(`/log/${id}/`, headline, [headline], { date: data.date.toISOString().slice(0, 10).replaceAll('-', '.') });
  }
  return cards;
}
