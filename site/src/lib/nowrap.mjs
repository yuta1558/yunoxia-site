// A number stays with its unit or counter at a line end (design system: SpecList, 「数値と単位は折り返さない」).
// nowrapHtml() escapes plain text and wraps runs such as 「2026 年 7 月時点」, 「34 件中 20 件」, 「8 割超」
// or "180 mm" in <span class="nw"> (global.css). The output is HTML: render it with set:html.
// Plain JS with no dependencies, so it can be unit-tested and used from any component.

const NUM = String.raw`\d+(?:[.,]\d+)*`;

// Counters and units that follow a number in Japanese text. Longer ones come first.
const JA_UNITS = [
  '件中', '件', '系統', '種類', '割超', '割', '年', '月', '日', '時間', '分', '秒', '倍', '個', '本', '枚', '層', '回', '台', '段', '行', '列', 'ドル', '円',
];
// Units set after a space in either language
const LATIN_UNITS = ['mm', 'cm', 'µm', 'μm', '°C', 'USD', 'min', 'ms', 'kg', 'g', 'Hz', 'W', 'V', 'A', 'px'];

const JA_PAIR = String.raw`${NUM} ?(?:${JA_UNITS.join('|')})`;
// 「2026 年 7 月時点」「34 件中 20 件」: pairs that follow each other are one run; 「時点」 closes a date
const JA_RUN = String.raw`${JA_PAIR}(?: ?${JA_PAIR})*(?:時点)?`;
const LATIN_RUN = String.raw`${NUM} (?:${LATIN_UNITS.join('|')})(?![A-Za-z0-9])`;
const RUN = new RegExp(String.raw`(?<![\d.,])(?:${JA_RUN}|${LATIN_RUN})`, 'g');

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };

export function escapeHtml(text) {
  return String(text ?? '').replace(/[&<>"]/g, (c) => ESCAPES[c]);
}

export function nowrapHtml(text) {
  return escapeHtml(text).replace(RUN, (run) => `<span class="nw">${run}</span>`);
}
