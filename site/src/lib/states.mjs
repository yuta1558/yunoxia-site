// One state, one name: Works cards and Works pages both read the state of a work from here.
// States are told apart by symbol, line and fill, never by a new colour. The symbols are the ones the
// design system gives its state tags: ◐ WIP and ■ DONE. It has none for "planned" (○ means archived
// there), so a planned work shows the word alone, in the plain tag.
// Plain JS with no dependencies, so unit tests import it as it is.

const KINDS = {
  done: { symbol: '■', tag: 'Done', word: { ja: '完了', en: 'Done', ko: '완료' } },
  wip: { symbol: '◐', tag: 'WIP', word: { ja: '進行中', en: 'WIP', ko: '진행 중' } },
  plan: { symbol: '', tag: 'Planned', word: { ja: '構想', en: 'Planned', ko: '계획' } },
};

// Every value the three `status` enums of content.config.ts allow
const BY_STATUS = {
  完了: 'done',
  Done: 'done',
  완료: 'done',
  進行中: 'wip',
  'In progress': 'wip',
  '진행 중': 'wip',
  構想: 'plan',
  Planned: 'plan',
  계획: 'plan',
};

export const STATUSES = Object.keys(BY_STATUS);

/**
 * @param {string} status  front matter `status` of a work, in any of the three languages
 * @param {'ja' | 'en' | 'ko'} lang  language of the page that shows it
 * @returns {{ kind: 'done' | 'wip' | 'plan', symbol: string, tag: string, word: string }}
 *   `tag` is the English tag word of the Works page (upper case in CSS); `word` is what a card prints
 *   after the symbol: the word of the page's own language, and in English the tag word itself.
 */
export function workState(status, lang = 'ja') {
  const kind = BY_STATUS[status];
  if (!kind) throw new Error(`Unknown work status: ${status}`);
  const { symbol, tag, word } = KINDS[kind];
  return { kind, symbol, tag, word: word[lang] ?? word.ja };
}
