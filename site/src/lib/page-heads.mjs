// The headline (h1) and the title of each fixed page, by path. The page takes both from here, and its
// share card (src/pages/lab/cards/_cards.ts) takes the same headline: change one here and `node scripts/cards.mjs
// --check` names the card that has to be made again. Works and Log entries have theirs in front matter.
//
// head:  the phrases the h1 may break between (.phrases), each as it is printed, full stop included.
//        Print them with `.map((p) => <span>{p}</span>)`; a headline that is one phrase as it stands.
// title: the `title` of Base.astro, which adds the site's name: what a search result, a tab and a shared
//        link show without the page around them, so it says more than the section's name. At most 70
//        bytes in UTF-8 (Discord cuts there; a kanji or kana takes three). The top pages have none:
//        Base.astro gives them the site's name and motto.
// scripts/font-subsets.mjs reads this file, the only .mjs it reads, so a new character in a headline gets
// its font slice at the next build; the heavy weight is served for the Japanese motto alone, which that
// script takes from here. tests/unit/page-heads.test.mjs fails when a headline has a character the served
// fonts lack in its weight.
export const PAGE_HEADS = {
  '/': { head: ['分解して、', '理解して、', '作り替える。'] },
  '/en/': { head: ['Take it apart.', 'Understand it.', 'Remake it.'] },
  '/works/': { title: 'Works: 作ったもの、作っているもの', head: ['作ったもの。', '作っているもの。'] },
  '/en/works/': { title: 'Works: made, and in the making', head: ['Made, and in the making.'] },
  '/research/': {
    title: 'Research: フィラメントプロファイルの変換',
    head: ['スライサー方言の', 'あいだで、', 'フィラメント', 'プロファイルを', '変換する。'],
  },
  '/en/research/': {
    title: 'Research: converting filament profiles between slicer dialects',
    head: ['Converting filament profiles between slicer dialects.'],
  },
  '/log/': { title: 'Log: 制作と研究の進み具合', head: ['進み具合の', '記録。'] },
  '/about/': { title: 'About: ゆーについて', head: ['ゆー。'] },
  '/en/about/': { title: 'About Yu', head: ['Yu.'] },
};
