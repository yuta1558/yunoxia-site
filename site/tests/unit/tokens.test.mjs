// node --test tests/unit — the tokens of global.css keep their promises: every text colour is readable on every ground
// it is used on, in both themes and on the dark bands; a value typed twice is the same value; print types no colour.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const bare = (source) => source.replace(/\/\*[\s\S]*?\*\//g, '');
const css = bare(read('src/styles/global.css'));
/** Every other stylesheet of the site: the <style> blocks of its .astro files */
const parts = readdirSync(new URL('../../src/', import.meta.url), { recursive: true })
  .filter((path) => path.endsWith('.astro'))
  .map((path) => [`src/${path}`, [...read(`src/${path}`).matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((m) => bare(m[1])).join('\n')]);
const admin = bare(read('public/admin/admin.css'));

/** The bodies of every at-rule with exactly this prelude */
const bodies = (source, prelude) => {
  const found = [];
  for (let at = source.indexOf(`${prelude} {`); at !== -1; at = source.indexOf(`${prelude} {`, at + 1)) {
    const open = source.indexOf('{', at);
    let end = open + 1;
    for (let depth = 1; depth; end++) depth += source[end] === '{' ? 1 : source[end] === '}' ? -1 : 0;
    found.push(source.slice(open + 1, end - 1));
  }
  return found;
};
const rules = (source) => [...source.matchAll(/([^{};]+)\{([^{}]*)\}/g)].map((m) => ({ selectors: m[1].split(',').map((s) => s.trim()), body: m[2] }));
const declarations = (body) => [...body.matchAll(/([\w-]+)\s*:\s*([^;]+)/g)].map((m) => [m[1], m[2].trim().toLowerCase()]);
/** The custom properties a selector is given, alone or in a list, the later rule winning */
const tokensOf = (source, selector) => {
  const own = rules(source).filter((r) => r.selectors.includes(selector));
  assert.ok(own.length, `no rule for "${selector}" was found: if it was renamed, rename it in this test too`);
  return Object.fromEntries(own.flatMap((r) => declarations(r.body)).filter(([name]) => name.startsWith('--')));
};

const DARK = ":root[data-theme='dark']";
const print = bodies(css, '@media print').join('\n');
const base = bodies(css, '@media print').concat(bodies(css, '@media (forced-colors: active)')).reduce((s, body) => s.replace(body, ''), css);
const light = tokensOf(base, ':root');
const dark = { ...light, ...tokensOf(base, DARK) };
const themes = { PAPER: light, BLUEPRINT: dark };

/** [r, g, b, alpha] of #rrggbb or rgb(r g b / a) */
const parse = (value, name) => {
  const hex = /^#([0-9a-f]{6})$/.exec(value)?.[1];
  if (hex) return [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16)).concat(1);
  const rgb = /^rgb\((\d+) (\d+) (\d+)(?: \/ ([\d.]+))?\)$/.exec(value);
  assert.ok(rgb, `${name}: write the colour as #rrggbb or rgb(r g b / a), not "${value}": this test reads no other form, and bead.ts only the first`);
  return [...rgb.slice(1, 4).map(Number), Number(rgb[4] ?? 1)];
};
const over = ([r, g, b, a], ground) => [r, g, b].map((v, i) => v * a + ground[i] * (1 - a));
const lin = (v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4);
const lum = (c) => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
const contrast = (a, b) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

// Every colour and the grounds it meets, at rest or in a state. A new pair in the design is a new line here.
// "--accent-soft over --paper" is a see-through ground on a solid one.
const TEXT = [
  ['--ink', ['--paper', '--surface', '--panel', '--accent-soft over --paper']],
  ['--muted', ['--paper', '--surface', '--panel', '--accent-soft over --paper']], // the last: the core node of the conversion diagram
  ['--pen', ['--paper', '--surface', '--panel']], // --paper on --pen (a button under the pointer) is the same pair
  ['--band-ink', ['--band']],
  ['--band-muted', ['--band']],
  ['--band-pen', ['--band']],
];
// Not text: update dot, focus ring, dimension lines
const GRAPHICS = [
  ['--pen', ['--paper', '--surface', '--panel', '--accent-soft over --paper']],
  ['--band-pen', ['--band']],
];

const check = (where, t, pairs, least, file = 'src/styles/global.css') => {
  for (const [fg, grounds] of pairs) {
    for (const ground of grounds) {
      const [top, under] = ground.split(' over ');
      const bg = under ? over(parse(t[top], top), parse(t[under], under)) : parse(t[top], top);
      const ratio = contrast(parse(t[fg], fg), bg);
      assert.ok(
        ratio >= least,
        `${where}: ${fg} ${t[fg]} on ${ground} (${t[top]}) is ${ratio.toFixed(2)}:1 and needs ${least}:1. ` +
          `Move one of the two in ${file} away from the other, or, if this pair is no longer used, take it out of the list in this test.`,
      );
    }
  }
};

test('every colour has a value in both themes', () => {
  const own = tokensOf(base, DARK);
  // The band's own three are one set for both themes; an alias (var(--…)) follows its token
  const colours = Object.keys(light).filter((n) => /^(#|rgb)/.test(light[n]) && !/^--band-/.test(n));
  assert.ok(colours.length > 10, 'the colours of :root were not found in global.css: change the pattern in this test');
  for (const name of colours) assert.ok(name in own, `${name} has a value in PAPER (:root) and none in BLUEPRINT: add it to the dark block of global.css`);
  for (const name of Object.keys(own)) assert.ok(name in light, `${name} has a value in BLUEPRINT and none in PAPER: add it to :root in global.css`);
});

for (const [theme, t] of Object.entries(themes)) {
  test(`${theme}: every text colour reaches 4.5:1 on its grounds, dots and rings 3:1`, () => {
    check(theme, t, TEXT, 4.5);
    check(theme, t, GRAPHICS, 3);
  });

  test(`${theme}: a colour thinned out as rgb() is still its token`, () => {
    const grid = theme === 'PAPER' ? '--ink' : '--pen';
    for (const [name, of] of [['--accent-soft', '--pen'], ['--grid-line', grid], ['--grid-line-panel', grid], ['--ramp-0', '--pen']]) {
      const want = parse(t[of], of).slice(0, 3);
      assert.deepEqual(
        parse(t[name], name).slice(0, 3),
        want,
        `${theme}: ${name} (${t[name]}) must be ${of} (${t[of]}), only thinner: write ${want.join(' ')} into it in global.css`,
      );
    }
  });

  test(`${theme}: the admin page types the same colours, and its own red is readable`, () => {
    const own = { ...tokensOf(admin, ':root'), ...(theme === 'PAPER' ? {} : tokensOf(admin, DARK)) };
    for (const name of ['--paper', '--surface', '--ink', '--muted', '--line', '--pen']) {
      assert.equal(own[name], t[name], `${theme}: ${name} is ${own[name]} in public/admin/admin.css and ${t[name]} in global.css. Copy the value of global.css`);
    }
    check(`admin, ${theme}`, own, [['--danger', ['--paper']]], 4.5, 'public/admin/admin.css');
  });
}

test('a dark band gives its parts every colour of the dark theme', () => {
  const band = tokensOf(base, '.band-edge');
  for (const name of ['--ink', '--muted', '--pen']) {
    assert.equal(light[name.replace('--', '--band-')], dark[name], `${name.replace('--', '--band-')} and the dark ${name} are one colour: change both in global.css`);
  }
  for (const name of Object.keys(tokensOf(base, DARK)).filter((n) => n !== '--band')) {
    assert.ok(name in band, `.band-edge does not set ${name}: a part on a band in PAPER would mix both themes. Add .band-edge to the selector of the dark block in global.css`);
  }
  // An alias takes its value where it is declared, so the band declares each alias of a token it changes
  for (const [name, value] of Object.entries(light)) {
    const token = /^var\((--[\w-]+)\)$/.exec(value)?.[1];
    if (token && token in band) assert.ok(name in band, `.band-edge must set ${name}: var(${token}) again in global.css, or it keeps the page's value there`);
  }
  assert.equal(band['--paper'], 'var(--band)', 'the band is the paper of what lies on it: .band-edge sets --paper: var(--band) in global.css');
});

test('paper takes PAPER: the dark theme is not for print, and print types no colour', () => {
  for (const [file, sheet] of [['src/styles/global.css', css], ...parts]) {
    const rest = bodies(sheet, '@media not print').reduce((all, body) => all.replace(body, ''), sheet);
    const loose = rules(rest).filter((r) => r.selectors.some((s) => s.includes('data-theme=')));
    assert.ok(!loose.length, `${file}: put this inside \`@media not print\`, or a page printed from the dark theme keeps it: ${loose.map((r) => r.selectors.join(', ')).join('; ')}`);
  }
  // What a colour property may hold in print besides var(): anything else is a colour somebody typed
  const plain = /^(none|transparent|inherit|currentcolor|solid|dashed|dotted|!important|-?[\d.]+(px|em|rem|%)?)$/;
  const colours = /^(--.*|color|background(-color|-image)?|border(-(top|right|bottom|left|block|inline)(-(start|end))?)?(-color)?|outline(-color)?|fill|stroke|text-decoration(-color)?|box-shadow|caret-color)$/;
  const printed = [print, ...parts.flatMap(([, sheet]) => bodies(sheet, '@media print'))].join('\n');
  const typed = rules(printed).flatMap((r) =>
    declarations(r.body)
      .filter(([name, value]) => colours.test(name) && value.replace(/var\(--[\w-]+\)/g, '').split(/\s+/).some((word) => word && !plain.test(word)))
      .map(([name, value]) => `${r.selectors.join(', ')} { ${name}: ${value} }`),
  );
  assert.ok(!typed.length, `a print block types a colour: use a token, var(--…), which holds the PAPER value in print. ${typed.join('; ')}`);
});

test('forced colours: the tokens change on svg and never on the page', () => {
  const forced = rules([css, ...parts.map(([, sheet]) => sheet)].flatMap((sheet) => bodies(sheet, '@media (forced-colors: active)')).join('\n'));
  const set = forced.filter((r) => declarations(r.body).some(([name]) => name in light));
  assert.ok(set.length, 'no rule gives the drawings a system colour in forced colours: global.css did it on `svg`');
  for (const r of set) assert.deepEqual(r.selectors, ['svg'], `"${r.selectors.join(', ')}" sets a colour token in forced colours: set it on svg only, scene.ts and bead.ts read hex values from :root`);
});

test('reveal.ts counts and staggers by the motion tokens', () => {
  const reveal = read('src/motion/reveal.ts');
  const same = (what, pattern, token) => {
    const typed = pattern.exec(reveal)?.[1];
    assert.ok(typed, `${what} was not found in src/motion/reveal.ts: if it was renamed, change the pattern in this test`);
    assert.ok(`${typed}ms` === light[token], `${what} is ${typed} in src/motion/reveal.ts and ${token} is ${light[token]} in global.css: make them equal`);
  };
  same('COUNT_MS', /const COUNT_MS = (\d+);/, '--dur-count');
  same('the stagger in countUp(num, step * …)', /countUp\(num, step \* (\d+)\)/, '--stagger-layer');
  const [x1, y1, x2, y2] = light['--ease-machine'].match(/[\d.]+/g);
  const curves = [...reveal.matchAll(/\bbez\(([\d.]+), ([\d.]+), /g)].map((m) => `${m[1]}, ${m[2]}`);
  assert.ok(curves.length, 'no bez(…) call with numbers was found in src/motion/reveal.ts: change the pattern in this test');
  for (const c of curves) assert.ok(c === `${x1}, ${x2}` || c === `${y1}, ${y2}`, `bez(${c}, …) in src/motion/reveal.ts is not --ease-machine ${light['--ease-machine']}: use ${x1}, ${x2} for time and ${y1}, ${y2} for progress`);
  for (const [a, b] of [[x1, x2], [y1, y2]]) assert.ok(curves.includes(`${a}, ${b}`), `src/motion/reveal.ts has no bez(${a}, ${b}, …): it must follow --ease-machine ${light['--ease-machine']}`);
});
