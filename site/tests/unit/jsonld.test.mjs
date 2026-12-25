// node --test tests/unit — structured data never names a person and never throws on a bad date.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { blogPosting, breadcrumbList, jsonLdString, webSite } from '../../src/lib/jsonld.mjs';

const url = 'https://yunoxia.one/log/p/x/';

test('date-only front matter and CMS timestamps', () => {
  assert.equal(blogPosting({ title: 't', date: new Date('2026-10-18'), url }).datePublished, '2026-10-18');
  // 07:30 JST on the 19th: the timestamp is kept, so the day is not shifted to the UTC 18th
  assert.equal(blogPosting({ title: 't', date: '2026-10-18T22:30:00.000Z', url }).datePublished, '2026-10-18T22:30:00.000Z');
});

test('a missing or invalid date is left out', () => {
  assert.equal('datePublished' in blogPosting({ title: 't', date: null, url }), false);
  assert.equal('datePublished' in blogPosting({ title: 't', date: 'nope', url }), false);
});

test('dateModified and image are optional, and invalid ones are dropped', () => {
  const full = blogPosting({ title: 't', date: '2026-10-18T01:00:00.000Z', modified: '2026-10-19T02:00:00.000Z', image: 'https://yunoxia.one/a.jpg', url });
  assert.equal(full.dateModified, '2026-10-19T02:00:00.000Z');
  assert.equal(full.image, 'https://yunoxia.one/a.jpg');
  const bare = blogPosting({ title: 't', date: '2026-10-18', modified: 'nope', url });
  assert.equal('dateModified' in bare, false);
  assert.equal('image' in bare, false);
  assert.equal('dateModified' in blogPosting({ title: 't', date: '2026-10-18', modified: null, url }), false);
});

test('no author or person, and < cannot close the script tag', () => {
  const s = jsonLdString(blogPosting({ title: '</script><b>', date: '2026-10-18', url }));
  assert.doesNotMatch(s, /author|Person|publisher/);
  assert.doesNotMatch(s, /</);
});

test('the WebSite data offers the domain as the second site name, and names nobody', () => {
  const data = webSite({ url: new URL('https://yunoxia.one/en/'), lang: 'en', description: 'd' });
  assert.equal(data.name, 'yunoxia');
  assert.equal(data.alternateName, 'yunoxia.one', 'Google falls back to alternateName when it does not show the name');
  assert.doesNotMatch(jsonLdString(data), /author|Person|publisher/);
});

test('breadcrumbList numbers the trail, makes hrefs absolute and gives the page itself no item', () => {
  const items = [{ label: 'yunoxia', href: '/' }, { label: 'Log', href: '/log/' }, { label: '</script>' }];
  const data = breadcrumbList(items, 'https://yunoxia.one');
  assert.equal(data['@type'], 'BreadcrumbList');
  assert.deepEqual(data.itemListElement, [
    { '@type': 'ListItem', position: 1, name: 'yunoxia', item: 'https://yunoxia.one/' },
    { '@type': 'ListItem', position: 2, name: 'Log', item: 'https://yunoxia.one/log/' },
    { '@type': 'ListItem', position: 3, name: '</script>' },
  ]);
  assert.doesNotMatch(jsonLdString(data), /</);
});
