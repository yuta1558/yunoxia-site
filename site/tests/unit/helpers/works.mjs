// The Works content files as unit tests need them: language, the front matter lines they check, body.
// A reader for exactly these files (one `key: value` per line, flow lists in quotes), not a YAML parser.
// YAML has more ways to write a list than this reads; where it cannot read one it says so, instead of
// handing a test a shorter list.
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const DIRS = { ja: 'works', en: 'en/works', ko: 'ko/works' };
const unquote = (s) => s.replace(/^(['"])(.*)\1$/, '$2');

/**
 * `phrases` as written on one line: quoted strings, and lists of quoted strings one level deep
 * (a group), between square brackets: ['A', ['B', 'C'], "D"]. Anything else throws.
 */
export function readPhrases(value, file = 'front matter') {
  const refuse = () => {
    throw new Error(
      `${file}: this reader takes \`phrases\` only as one line of quoted strings, phrases: ['A', ['B', 'C']] (got: ${value || 'nothing on the line'}). ` +
        'The site reads other YAML forms too: write the list this way, or teach tests/unit/helpers/works.mjs the form.',
    );
  };
  const STRING = /\s*(?:'((?:[^']|'')*)'|"((?:[^"\\]|\\.)*)")\s*/y;
  let at = 0;
  const skip = () => {
    while (/\s/.test(value[at] ?? '')) at++;
  };
  const list = (depth) => {
    const items = [];
    if (value[at++] !== '[') refuse();
    for (;;) {
      skip();
      if (value[at] === '[' && depth === 0) items.push(list(1));
      else {
        STRING.lastIndex = at;
        const m = STRING.exec(value);
        if (!m) refuse();
        items.push(m[1] !== undefined ? m[1].replaceAll("''", "'") : JSON.parse(`"${m[2]}"`));
        at = STRING.lastIndex;
      }
      skip();
      if (value[at] === ',') at++;
      else if (value[at++] === ']') return items;
      else refuse();
    }
  };
  value = String(value ?? '').trim();
  const items = list(0);
  if (at !== value.length) refuse();
  return items;
}

export function worksFiles() {
  const files = [];
  for (const [lang, dir] of Object.entries(DIRS)) {
    const base = new URL(`../../../src/content/${dir}/`, import.meta.url);
    for (const name of readdirSync(fileURLToPath(base)).filter((n) => n.endsWith('.md')).sort()) {
      const text = readFileSync(new URL(name, base), 'utf8');
      const m = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/.exec(text);
      if (!m) throw new Error(`${dir}/${name}: no front matter`);
      // The value on the key's own line ('' when the line ends after the colon)
      const line = (key) => new RegExp(`^${key}:[ \\t]*(.*)$`, 'm').exec(m[1])?.[1].trim();
      const list = line('phrases');
      files.push({
        file: `${dir}/${name}`,
        lang,
        title: unquote(line('title') ?? ''),
        status: unquote(line('status') ?? ''),
        phrases: list === undefined ? undefined : readPhrases(list, `${dir}/${name}`),
        body: m[2],
      });
    }
  }
  return files;
}
