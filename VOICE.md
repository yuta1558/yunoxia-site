# VOICE.md: how yunoxia.one writes

Read this before you write or edit anything a visitor reads: a Log post, a Work, page copy, a meta
description, an alt text, a share text. It was read off the site as it stood in December 2026; the counts
are over every Japanese sentence of the site at that time. When the site and this file disagree, one of
them is wrong: fix it in the same pull request.

Quotations: a text in 「」, or an English one of three words or more in "", is the site's own, word for word
(… marks a cut). Two kinds are not: ~~「struck out」~~ shows what not to write, and a line that starts with "Made up:"
shows a form the site has no text for yet. `site/tests/unit/voice-quotes.test.mjs` looks for the rest under `site/src`.

Not repeated here, and binding: the rules Privacy, Typography, Numbers, Works and Links to another language of
CLAUDE.md; the sections 書き方, 和欧混植と組版の規則 and 空とエラー of the design system.

## Who speaks

ゆー, one person who made the thing, reports on it to a reader who makes things too: what was done, what
came out, what is not known yet. Nothing is being sold.

- Japanese has no 私 / 僕 / 筆者 / 私たち. 「自分」 only where the sentence needs the person:
  「設計と製作は知り合いによるもので、自分は譲り受けた機体に手を入れている立場です。」 「自分の用途に合わせて」
- The reader is not addressed: no あなた, no 皆さん, no question, no request. English may use a general "you".
- A term the piece goes on to use is said plainly first, with its name in brackets, once:
  「それぞれ独自の書き方（方言）でフィラメントの設定（プロファイル）を公開しています。」
  The reader makes things too: a name that only passes by (DMX, PJAX, CoreXY, パララックス) stands bare.

## Three registers. Never mix them inside one block

| Where | Form | From the site |
| --- | --- | --- |
| Running prose: Log body, Work body, paragraphs of Research and About, the intro of a list page | です・ます (70 of 71 sentences) | 「時間差の 8 割超は、冷却の閾値の違いから来ていました。」 |
| Display: headline, lead, card summary, tile note, figure caption, any list (also inside a Log post), an error page | plain form, most often ending on a noun; never です・ます (0 of 50) | 「差の 8 割超は冷却の閾値から。」「ページが移動したか、URL が違う。」 |
| Meta description, Log `excerpt` | one sentence ending on a noun that says what the page is, then one or two in です・ます; a Work's `description` may be です・ます throughout | 「制作と研究の進み具合の記録。作っているものの途中経過と、そのとき考えたことを日付の新しい順に残しています。」 |

The same fact changes form with its place: 「ぎんなん学会 2026 で口頭発表しました。」 in the Research text,
「ぎんなん学会 2026 で口頭発表。」 in the band of the top page.

## Sentences and paragraphs

- One fact to a sentence. Half of all prose sentences have 21 to 40 characters (median 30). That is where
  they fall, not a limit: do not cut a situation from its condition to get there.
- Long, then short. The sentence that sets the scene or carries a list (in brackets or in 「」) may run to
  60 or 70 characters; the next one is short. Three of the same length in a row read as a machine.
  「…を書いた台帳を作りました。三つのどれかが埋まらない演出は作りません。」
- Open with the fact, what was done or decided: 「素の JavaScript と CSS だけで構成する形を固めました。」
  「サイトを作り直します。」 Never with what the text is going to say.
- Open on the particular case, whose and when: 「友人の DJ イベントで照明を担当したとき、…」. Not on a general
  truth about the subject (~~「〜ことがあります」「〜は重要です」~~). No case: the state of things today,
  「…症状の情報は、フォーラムに断片的に散らばっています。」
- Tense carries meaning. Done: 〜ました. Decided, a rule, a state: 〜ます / 〜です / 〜ません. Going on: 〜ています.
- A paragraph is two or three sentences. Cause and order go in sentences; a list is for parallel items.
- Few connectives: まず, 最初に, そこで, 〜ので. Not また, さらに, つまり, なお.
- One plain image from the work itself, at most once in a piece: 「曲の展開は待ってくれないので、手が追いつかない場面が出ます。」
  No metaphor about the site or its purpose.
- A link wraps the words its target backs up: 「[演出は増えていた](/log/2025-11-17-ux-ui/)一方で、…」. Never ~~「こちら」~~.
- End on the last fact or the next step: 「まずは読むためのページから作ります。3D はその後です。」 No summary, no invitation.

## A result and its limit

The number, its condition, then what it does not cover or what went worse, then the cause.

> 品質はほぼ同等で、オーバーハングだけは既存プロファイルが上回りました。原因は、補助ファンがある前提の値をそのまま写していたことです。

- Words that say how far a claim reaches are welcome: 調べた範囲では, おおむね, ほぼ, いまのところ, 目安, 〜を超える, 最大, 〜時点.
- Words that only soften are not used: と思います, かもしれません, でしょう, と言えます.
- A mistake of your own is a fact like any other: 「このとき足した演出の多くは「何を伝えるか」を説明できないものでした。」
- Say who made what: 「設定一式は Claude Code と一緒に作りました。」
- Facts only. A number, a result or a date that is not in the repository or given by the owner is not written.

## Never

- ！, ？, …, emoji. A question, also one that answers itself.
- Praise or intensity for the site's own work: 非常に, とても, かなり, ぜひ, 簡単に, こだわり, 最適な, 画期的.
- 〜することができます, 〜していきたいと思います, いかがでしたか, 今回は〜を紹介します.
- ~~「A ではなく B」~~, unless the reader would really assume A. The site has one:
  「困っていたのは操作の数ではなく、「場面ごとに決まった組み合わせ」を毎回手で再現していることでした。」
- A dash inside a sentence, bold or italics in prose (code goes in backticks), three adjectives in a row.
- 私たち / "we". Anything the Privacy rule forbids.

## Headlines

- Short, plain, with a full stop: 「方法。」「分かったこと。」「進め方。」 Median 5 characters; a phrase has at most
  12. A heading names its part; it does not carry the conclusion.
- A Log title says what was done, plain past, without the stop (the page adds it): 「サイトの構成を決めた」
  「演出を 17 個足した」. A name takes no stop: 「LPD8 DMX Kit」.
- A condition that belongs to the heading goes in brackets before the stop: 「実機での検証（2026 年 9 月、PLA）。」

## Numbers

- Value, unit, then condition and source: 「7,000 件を超えるプロファイル（4 系統、2026 年 7 月時点）」,
  「220 °C：Prusa 34 件中 20 件、Bambu 21 件中 20 件」.
- Round only to the safe side and say so: 「7,000 件を超える」「8 割超」「最大 2.5 倍」「目安」. A measured value stays exact: 84.9 分.
- A research number is written as the Research page writes it (CLAUDE.md "Numbers").
- A count that is the information is in digits (「17 の演出」「4 系統」). One to three inside an everyday
  phrase is in kanji (「三つに分かれます」「三つのどれか」「一押し」).
- A half-width space between Japanese and a Latin word or a digit, and between a number and its unit:
  「180 mm 角」「220 °C」. None next to a bracket or 「」. Full-width （）、。 in Japanese. A date is `2026.10.18`
  in a label and 「2026 年 7 月」 in a sentence.

## Fixed words

| Write | For | Not |
| --- | --- | --- |
| Works, Research, Log, About | the sections, in every language | 作品, 研究ページ, ブログ |
| ゆー / Yu / 유 | the owner; nothing else, ever | any other name or description of the person |
| yunoxia | the site, lower case | Yunoxia |
| 分解して、理解して、作り替える。 | the motto, with its stop, also in a sentence: 「軸は「分解して、理解して、作り替える。」です。」 "Take it apart. Understand it. Remake it." 「분해하고, 이해하고, 다시 만든다.」 | a variation in 「」 or as a headline |
| 作り替える | what is done to a product or a system | 作り変える, リメイク |
| 作り直す | only the rebuild of this site | for another Work |
| プロファイル / 方言 / 系統 | a slicer's filament settings / a publisher's way of writing them / the four publishers as sources (「4 系統」) | プリセット / フォーマット / 4 社 |
| 最大体積流量, 造形時間, ノズル温度 | the readings | 最大流量, 印刷時間 |
| 演出 | an effect of the site. Its three questions: 「何を伝えるか」「動きを減らす設定の人には何を出すか」「性能のどこまでを使ってよいか」 | エフェクト, 性能の予算 |
| 途中経過, 進み具合 | how far something has got: the work in the Log, also the scroll | 進捗, 近況 |
| 3D プリンター, 3D プリンティング | with the space and the long vowel, as コントローラー; an electronic part keeps its trade name, フィルタコンデンサ | 3Dプリンタ |
| 手を入れる, 素のまま, 切り分け | to modify, unmodified, narrowing down a fault | カスタマイズ, デフォルト |

One thing, one word. Before you name something, look how the site names it (the page you are extending,
then `grep -r` in `site/src/content` and `site/src/pages`): a BLTouch pin 「展開しない」, it does not ~~「出ない」~~.
A product is written as its maker writes it (BLTouch, Klipper, OrcaSlicer, QLC+, three.js). Tile and
spec labels, `FIG. 1`, `SHEET` and the state tag of a Work's page are English in every language; the
state on a card (「進行中」) and the labels inside a figure (「入力」) follow the page.

## English and Korean

- English is written, not translated. It says "I", with contractions ("I'm", "won't"), where Japanese
  has no subject; never "we". British spelling: centred, analysed, colour. Sentence case; headings end
  with a full stop.
- Median 14 words a sentence. A colon or a semicolon may join what Japanese says in two sentences.
- A link that leaves English says so: "the Log (in Japanese)".
- Korean: 합니다체 in prose, a summary that ends on a noun (「…일본어로 옮긴 해설.」), half-width brackets and stops.
- A translated page holds the same facts as the Japanese one, in its own word order. It adds nothing.

## Patterns

### Log post (through `site/scripts/cms.mjs`)

1. `title`: what was done, plain past, no stop, 6 to 16 characters. `slug`: lower-case ASCII words, no date (only the archive has one).
2. First paragraph: what was done or decided, in です・ます. A post about a Work links it here:
   `[…](/works/<slug>/)`. Without an `excerpt`, the start of this paragraph (to the last sentence end
   within 120 characters) is the description in search results and in the feed: it must stand alone.
3. `excerpt`: none for a post of up to three paragraphs. For a longer one, two sentences in the
   meta form. It is printed under the title, so it must not say what the first sentence says.
4. Then, as far as there is something to say: what came out (number, unit, condition), what did not work
   or is not known, what comes next.
5. `##` headings only when the post has more than one part. Each ends with 「。」.
6. `tags`: one to three. A Japanese noun (設計, 演出, 構成) or a product name as its maker writes it.
7. A picture gets an alt text (below). A photo that shows a person, a place or a name does not go in.
8. Before `push`: read it against "Never"; check each number against its source; look at the spaces
   around Latin words and digits.

### Work body

Three parts under 「## 分解。」「## 理解。」「## 作り替え。」 ("Take it apart." "Understand it." "Remake it."; 「분해.」
「이해.」「다시 만들기.」), one or two paragraphs each.

- 分解: the situation before, in things one can see. What was opened up, or what was in the way.
- 理解: what the trouble really was, or what was found. 「原因はおおむね三つに分かれます。」
- 作り替え: what was made, with the names of its parts; then one sentence on where it stands or where news
  of it will appear. 「v1.0 として現場で使える状態になり、改善を続けています。」

### Work summary (`summary`, the card)

One sentence of 40 to 55 characters that ends on the noun saying what the thing is. A second, short one
only for a state the reader needs. English: a noun phrase with its article.

- 「知り合いが作った CoreXY の 3D プリンターを譲り受け、手を入れている機体。」
- "A CoreXY 3D printer built by someone I know, which I took over and am modifying."
- 「Klipper 環境で BLTouch が展開しない原因を整理し、日本語に訳した解説。韓国語版を作成中。」
- A Work that is an activity ends on a plain verb: 「…条件を先に書き出して作り直している。」

### Meta description (`description`)

What the page is, ending on a noun; then what it holds or what came out, in です・ます, with the number if
there is one. The site's range today: Japanese 50 to 100 characters, English 70 to 160.

- 「スライサー方言のあいだでフィラメントプロファイルを変換する研究。7,000 件を超える公開プロファイルを分析し、物理量を中間表現にした 2 段変換を実機で検証しました。」
- "Converting filament profiles between slicer dialects, through an intermediate representation made of physical quantities."
- A Work needs `description` only when its summary says too little for a search result.

### Alt text

What is in the picture, one sentence in the display form. For a figure, add the one reading a sighted
reader takes from it, with its unit. Not the caption again. No ~~「〜の画像」~~.

- 「OrcaSlicer リポジトリのプロファイルの分布。最も多いのは 220〜225 °C、12〜14 mm³/s の 328 件。」
- "Distribution of OrcaSlicer repository profiles. Most common: 220 to 225 °C at 12 to 14 mm³/s, 328 profiles."

### Share text (a post elsewhere that links to a page)

Display form, one or two sentences, for someone who has never seen the site: the thing, then the result.
A number keeps its condition. The link last, on a line of its own. Nothing from "Never".

- Made up: 「7,000 件を超える公開プロファイルを読んだ。同じフィラメントでも、公式設定の最大体積流量は 2.5 倍までずれる。」
- Made up: "I read more than 7,000 public profiles. For the same filament, the official max volumetric flow differs by up to 2.5×."

## For the skills

- `copywriting`: this file is the product context, and the site is its situation B (a real voice exists):
  restore, do not replace. There is no offer, no social proof and no benefit to put before a feature;
  the fact with its number is the copy.
- `natural-japanese`: this file is the style profile; genre `tech`. Three of its rules give way to the
  design system: headings stay short labels (its rule 2), no bold (rule 6), no closing "so what" (rule 12).
  Run its `lint.py` on a post. On the site's own prose it reports `low_burstiness` (even sentence
  lengths): answer with the long-then-short pair, not with padding. Its `--reading-load` pointers
  `buried_list` (four or five names in one sentence) and `double_negative` (「…埋まらない演出は作りません」)
  are the site's habits: leave them.
