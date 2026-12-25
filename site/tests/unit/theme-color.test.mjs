// node --test tests/unit — the colour of the browser's bars (theme-color) is the paper of each theme.
// The two values are typed once, in the front matter of src/layouts/Base.astro; the metas carry them and
// the scripts that rewrite the metas read them from there.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const read = (path) => readFileSync(new URL(`../../src/${path}`, import.meta.url), 'utf8');
const css = read('styles/global.css');
const base = read('layouts/Base.astro');

/** --paper as the first block with exactly this selector declares it */
const paperOf = (selector) => {
  const at = css.search(new RegExp(`\\n *${selector.replace(/[[\]]/g, '\\$&')} \\{`));
  assert.notEqual(at, -1, `global.css has a "${selector}" block`);
  const block = css.slice(at, css.indexOf('}', at));
  return block.match(/--paper:\s*(#[0-9a-f]{6})\s*;/i)?.[1].toLowerCase();
};

const tokens = { light: paperOf(':root'), dark: paperOf(":root[data-theme='dark']") };

test('global.css gives each theme a paper', () => {
  assert.match(tokens.light ?? '', /^#[0-9a-f]{6}$/);
  assert.match(tokens.dark ?? '', /^#[0-9a-f]{6}$/);
  assert.notEqual(tokens.light, tokens.dark);
});

test('Base.astro holds the two papers once, in its front matter, and they are the tokens', () => {
  const frontMatter = base.split(/^---$/m)[1];
  const declared = frontMatter.match(/const paper = \{ light: '(#[0-9a-fA-F]{6})', dark: '(#[0-9a-fA-F]{6})' \};/);
  assert.ok(declared, "the front matter declares `const paper = { light: '#……', dark: '#……' };`");
  assert.deepEqual({ light: declared[1].toLowerCase(), dark: declared[2].toLowerCase() }, tokens);
  // Nowhere else in the file: not in the metas, not in the head script, not in the footer script
  for (const value of Object.values(tokens)) {
    assert.equal(base.toLowerCase().split(value).length - 1, 1, `${value} is typed once in Base.astro`);
  }
});

test('the metas carry the values, and the scripts read them from the metas', () => {
  for (const theme of ['light', 'dark']) {
    assert.match(
      base,
      new RegExp(`<meta name="theme-color" content=\\{paper\\.${theme}\\} media="\\(prefers-color-scheme: ${theme}\\)" data-paper=\\{paper\\.${theme}\\} />`),
      `the ${theme} meta takes its content and its data-paper from the front matter`,
    );
  }
  const scripts = [...base.matchAll(/<script is:inline>([\s\S]*?)<\/script>/g)].map((m) => m[1]).filter((s) => s.includes('theme-color'));
  assert.equal(scripts.length, 2, 'the head script and the footer script write theme-color');
  for (const s of scripts) {
    assert.match(s, /dataset\.paper/);
    assert.doesNotMatch(s, /#[0-9a-fA-F]{6}\b/, 'no colour is typed in a script');
  }
});
