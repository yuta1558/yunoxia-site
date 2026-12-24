// The Works content files as unit tests need them: language, the front matter lines they check, body.
// A reader for exactly these files (one `key: value` per line, flow lists in quotes), not a YAML parser.
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const DIRS = { ja: 'works', en: 'en/works', ko: 'ko/works' };
const unquote = (s) => s.replace(/^(['"])(.*)\1$/, '$2');

export function worksFiles() {
  const files = [];
  for (const [lang, dir] of Object.entries(DIRS)) {
    const base = new URL(`../../../src/content/${dir}/`, import.meta.url);
    for (const name of readdirSync(fileURLToPath(base)).filter((n) => n.endsWith('.md')).sort()) {
      const text = readFileSync(new URL(name, base), 'utf8');
      const m = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/.exec(text);
      if (!m) throw new Error(`${dir}/${name}: no front matter`);
      const line = (key) => new RegExp(`^${key}:\\s*(.+)$`, 'm').exec(m[1])?.[1].trim();
      const list = line('phrases');
      files.push({
        file: `${dir}/${name}`,
        lang,
        title: unquote(line('title') ?? ''),
        status: unquote(line('status') ?? ''),
        phrases: list ? [...list.matchAll(/'([^']*)'|"([^"]*)"/g)].map((q) => q[1] ?? q[2]) : undefined,
        body: m[2],
      });
    }
  }
  return files;
}
