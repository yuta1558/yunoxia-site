// node --test tests/unit — one state map for Works cards and Works pages.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { STATUSES, workState } from '../../src/lib/states.mjs';
import { worksFiles } from './helpers/works.mjs';

test('a status means the same state in every language', () => {
  for (const [kind, statuses] of Object.entries({
    done: ['完了', 'Done', '완료'],
    wip: ['進行中', 'In progress', '진행 중'],
    plan: ['構想', 'Planned', '계획'],
  })) {
    for (const status of statuses) assert.equal(workState(status).kind, kind, status);
  }
});

test('symbols are the design system\'s: ◐ WIP, ■ DONE, none for planned', () => {
  assert.deepEqual(workState('完了', 'ja'), { kind: 'done', symbol: '■', tag: 'Done', word: '完了' });
  assert.deepEqual(workState('進行中', 'ja'), { kind: 'wip', symbol: '◐', tag: 'WIP', word: '進行中' });
  assert.deepEqual(workState('構想', 'ja'), { kind: 'plan', symbol: '', tag: 'Planned', word: '構想' });
  // ○ is "archived" in the design system and is not reused
  for (const status of STATUSES) assert.notEqual(workState(status).symbol, '○');
});

test('English cards print the tag word, Japanese and Korean cards their own word', () => {
  assert.equal(workState('In progress', 'en').word, 'WIP');
  assert.equal(workState('Done', 'en').word, 'Done');
  assert.equal(workState('Planned', 'en').word, 'Planned');
  assert.equal(workState('진행 중', 'ko').word, '진행 중');
  assert.equal(workState('완료', 'ko').word, '완료');
  assert.equal(workState('계획', 'ko').word, '계획');
  // The tag word of the Works page is the same in every language
  assert.equal(workState('進行中', 'ja').tag, workState('진행 중', 'ko').tag);
});

test('the map covers every status the content schemas allow, and nothing else', () => {
  const config = readFileSync(new URL('../../src/content.config.ts', import.meta.url), 'utf8');
  const allowed = [...config.matchAll(/status: z\.enum\(\[([^\]]+)\]\)/g)].flatMap((m) => [...m[1].matchAll(/'([^']+)'/g)].map((q) => q[1]));
  assert.equal(allowed.length, 9);
  assert.deepEqual([...STATUSES].sort(), [...allowed].sort());
  assert.throws(() => workState('Archived'), /Unknown work status/);
});

test('every Works file has a status the map knows', () => {
  for (const { file, status, lang } of worksFiles()) assert.ok(workState(status, lang).word, file);
});
