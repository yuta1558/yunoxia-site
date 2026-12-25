// UI strings and URL mapping for the languages.
// Japanese lives at the root, English under /en/, Korean under /ko/ (only the pages that have a Korean
// version, listed from src/content/ko). Log is Japanese-only for now.

export type Lang = 'ja' | 'en' | 'ko';
export const LANGS: Lang[] = ['ja', 'en', 'ko'];

export const ui = {
  ja: {
    siteTagline: '分解して、理解して、作り替える。',
    defaultDescription: '分解して、理解して、作り替える。yunoxia は、ゆーの制作と研究の記録です。作ったものは Works に、研究は Research に、途中経過は Log にあります。',
    skip: '本文へ移動',
    home: 'yunoxia ホーム',
    nav: 'メイン',
    theme: 'テーマ',
    footerNav: 'フッター',
    contact: '問い合わせ',
    language: '言語',
    updated: '更新',
    updatedSince: '前回の訪問のあとに更新',
    updatedNote: '（前回の訪問のあとに更新）',
    ogLocale: 'ja_JP',
  },
  en: {
    siteTagline: 'Take it apart. Understand it. Remake it.',
    defaultDescription: "Take it apart. Understand it. Remake it. yunoxia is Yu's record of making and research.",
    skip: 'Skip to content',
    home: 'yunoxia home',
    nav: 'Main',
    theme: 'Theme',
    footerNav: 'Footer',
    contact: 'Contact',
    language: 'Language',
    updated: 'updated',
    updatedSince: 'Updated since your last visit',
    updatedNote: '(updated since your last visit)',
    ogLocale: 'en_GB',
  },
  ko: {
    siteTagline: '분해하고, 이해하고, 다시 만든다.',
    defaultDescription: '분해하고, 이해하고, 다시 만든다. yunoxia는 유(Yu)가 만들고 연구한 것을 기록하는 곳입니다.',
    skip: '본문으로 건너뛰기',
    home: 'yunoxia 홈 (일본어)',
    nav: '메인',
    theme: '테마',
    footerNav: '푸터',
    contact: '문의',
    language: '언어',
    updated: '업데이트',
    updatedSince: '지난 방문 이후 업데이트됨',
    updatedNote: '(지난 방문 이후 업데이트됨)',
    ogLocale: 'ko_KR',
  },
} as const;

/**
 * A link that leaves the page's language for a Japanese page shows "(ja)" after its label, a mark for the
 * eye like the codes of the language switch. Read aloud, "ja" is two letters or a syllable: `name` is the
 * same label with the mark in words, in the page's language, and goes into aria-label (the wordmark link
 * of the Korean pages says "(일본어)" the same way). The text of the link stays the visible label.
 */
const inJapanese = { en: 'in Japanese', ko: '일본어' } as const;
export const jaMarked = (lang: Exclude<Lang, 'ja'>, label: string) => ({ label: `${label} (ja)`, name: `${label} (${inJapanese[lang]})` });

/** Read by screen readers after a language code in a switch, in the language it leads to */
export const versionLabel: Record<Lang, string> = {
  ja: 'このページの日本語版',
  en: 'English version of this page',
  ko: '이 페이지의 한국어판',
};

/** Read after the code of the page's own language in the footer switch */
export const currentLabel: Record<Lang, string> = {
  ja: '日本語（現在のページ）',
  en: 'English (current page)',
  ko: '한국어 (현재 페이지)',
};

/** Read after a language code on a page with no version in that language: the link leads to that language's top page */
export const topLabel = {
  ja: '日本語のトップページ',
  en: 'English top page',
} as const;

export const langOf = (pathname: string): Lang =>
  pathname === '/en' || pathname.startsWith('/en/') ? 'en' : pathname === '/ko' || pathname.startsWith('/ko/') ? 'ko' : 'ja';

// Pages that exist in Japanese and English. Log and its entries are Japanese-only; the two 404 pages have no
// address, so neither is a version of the other.
const translatable = /^\/(?:(?:works(?:\/[^/]+)?|research|about)\/)?$/;

// Pages with a Korean version: one per Markdown file under src/content/ko/works
const koPaths = new Set(
  Object.keys(import.meta.glob('../content/ko/works/*.md')).map((f) => `/works/${f.split('/').pop()!.replace(/\.md$/, '')}/`),
);

/** The page's path without its language prefix, with a trailing slash */
export const basePath = (pathname: string) => {
  const path = pathname.endsWith('/') ? pathname : `${pathname}/`;
  const lang = langOf(path);
  return lang === 'ja' ? path : path.slice(3) || '/';
};

/** The same page in every language it exists in (the page itself included) */
export function versionsOf(pathname: string): Partial<Record<Lang, string>> {
  const base = basePath(pathname);
  const out: Partial<Record<Lang, string>> = {};
  if (translatable.test(base)) {
    out.ja = base;
    out.en = `/en${base}`;
  }
  if (koPaths.has(base)) {
    out.ja = base;
    out.ko = `/ko${base}`;
  }
  return out;
}

/** Prefix a root-relative path for the given language. Log stays Japanese; Korean only where a Korean page exists. */
export const localPath = (lang: Lang, path: string) => {
  if (lang === 'en') return path.startsWith('/log') ? path : `/en${path}`;
  if (lang === 'ko') return koPaths.has(path) ? `/ko${path}` : path;
  return path;
};
