import assert from 'node:assert/strict';
import { test } from 'node:test';
import { breadcrumbMarkup } from '../../src/lib/breadcrumb.mjs';

test('ancestors are links, the last item is the current page, separators are hidden', () => {
  const out = breadcrumbMarkup([
    { label: 'yunoxia', href: '/' },
    { label: 'Log', href: '/log/' },
    { label: '<題>' },
  ]);
  assert.equal(
    out,
    '<nav class="breadcrumb" aria-label="パンくず"><a href="/">yunoxia</a><span aria-hidden="true">/</span><a href="/log/">Log</a><span aria-hidden="true">/</span><span aria-current="page">&lt;題&gt;</span></nav>',
  );
});

test('hreflang and the nav label are passed through', () => {
  const out = breadcrumbMarkup([{ label: 'Log', href: '/log/', hreflang: 'ja' }, { label: 'x' }], 'Breadcrumb');
  assert.match(out, /aria-label="Breadcrumb"/);
  assert.match(out, /<a href="\/log\/" hreflang="ja">Log<\/a>/);
});

test('a name is what a screen reader reads; the label stays the text', () => {
  const out = breadcrumbMarkup(
    [{ label: 'yunoxia', href: '/', hreflang: 'ja' }, { label: 'Works (ja)', name: 'Works (일본어) "x"', href: '/works/', hreflang: 'ja' }, { label: '제목' }],
    '이동 경로',
  );
  assert.equal(
    out,
    '<nav class="breadcrumb" aria-label="이동 경로"><a href="/" hreflang="ja">yunoxia</a><span aria-hidden="true">/</span><a href="/works/" hreflang="ja" aria-label="Works (일본어) &quot;x&quot;">Works (ja)</a><span aria-hidden="true">/</span><span aria-current="page">제목</span></nav>',
  );
});

test('the trail of a CMS post (functions/log/p/[slug].js passes label and href only) is the markup it always was', () => {
  const out = breadcrumbMarkup([{ label: 'yunoxia', href: '/' }, { label: 'Log', href: '/log/' }, { label: 'A & B' }]);
  assert.equal(
    out,
    '<nav class="breadcrumb" aria-label="パンくず"><a href="/">yunoxia</a><span aria-hidden="true">/</span><a href="/log/">Log</a><span aria-hidden="true">/</span><span aria-current="page">A &amp; B</span></nav>',
  );
  // An item without a name gets no attribute at all, not an empty one
  assert.equal(out.match(/aria-label/g).length, 1);
});
