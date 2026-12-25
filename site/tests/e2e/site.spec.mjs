// Structure, privacy, fallbacks and progressive loading of the built site (dist/).
import { test, expect } from '@playwright/test';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { FORBIDDEN } from '../../scripts/forbidden.mjs';

// The two pages of a missing URL, under the addresses astro preview gives them. They are in no sitemap, so
// the checks every page gets are run on them by name.
const MISSING = [
  ['/404.html', 'ja', 'この層は、まだ積まれていない。', 'まだ積まれていない層。ページが移動したか、URL が違います。作ったものの一覧から探せます。'],
  ['/en/404.html', 'en', "This layer isn't printed yet.", "A layer that isn't printed yet. The page has moved, or the URL is wrong. Start from the list of works."],
];

const langOfPath = (path) => (path.startsWith('/en/') ? 'en' : path.startsWith('/ko/') ? 'ko' : 'ja');

// Every page listed in the built sitemap(s)
const routes = readdirSync('dist')
  .filter((f) => /^sitemap-\d+\.xml$/.test(f))
  .flatMap((f) => [...readFileSync(`dist/${f}`, 'utf8').matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]).pathname));

test('sitemap lists the expected sections', () => {
  for (const path of ['/', '/works/', '/research/', '/log/', '/about/']) expect(routes).toContain(path);
});

for (const path of routes) {
  test(`page ${path}: loads cleanly with title, one h1 and lang`, async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    const res = await page.goto(path);
    expect(res?.status()).toBe(200);
    await expect(page).toHaveTitle(/yunoxia/);
    await expect(page.locator('h1')).toHaveCount(1);
    await expect(page.locator('html')).toHaveAttribute('lang', langOfPath(path));
    await page.waitForTimeout(300);
    expect(errors).toEqual([]);
  });
}

test('no page contains the owner’s real name, employer or location', async ({ request }) => {
  for (const path of [...routes, ...MISSING.map(([path]) => path), '/rss.xml', '/updates.json']) {
    const body = await (await request.get(path)).text();
    for (const word of FORBIDDEN) expect(body.includes(word), `${path} must not contain a forbidden string`).toBe(false);
  }
});

// The rules of public/_redirects: [source, target, status]
const redirects = readFileSync('public/_redirects', 'utf8')
  .split('\n')
  .filter((l) => l.trim() && !l.startsWith('#'))
  .map((l) => l.trim().split(/\s+/));

// Local targets of public/_redirects must be served (astro preview does not apply the redirects themselves)
test('redirect targets exist', async ({ request }) => {
  const targets = redirects.map((rule) => rule[1]).filter((t) => t.startsWith('/'));
  expect(targets.length).toBeGreaterThan(0);
  for (const t of new Set(targets)) expect((await request.get(t)).status(), t).toBe(200);
});

// On Pages a rule wins over a page at the same path, and astro preview applies no rule: a page built
// later at /ko/ or /en/log/ would pass every other test here and never be served.
test('no redirect rule hides a built page', () => {
  // /index.html is the built top page under its file name: that rule sends it to its own address
  const sources = redirects.map((rule) => rule[0]).filter((s) => s !== '/index.html');
  expect(sources.length).toBeGreaterThan(0);
  for (const source of sources) {
    const bare = source.replace(/\/$/, '');
    const built = [`dist${source}`, `dist${bare}/index.html`, `dist${bare}.html`].filter(
      (file) => existsSync(file) && statSync(file).isFile(),
    );
    expect(built, `${source} is a rule in public/_redirects and a built page: delete the rule`).toEqual([]);
  }
});

test('sitemap-index.xml references the CMS posts sitemap', () => {
  expect(readFileSync('dist/sitemap-index.xml', 'utf8')).toContain('<loc>https://yunoxia.one/sitemap-posts.xml</loc>');
});

test('footer links are at least 24px tall at 390px', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  const links = page.locator('.site-footer a');
  expect(await links.count()).toBeGreaterThan(0);
  for (const box of await links.evaluateAll((els) => els.map((e) => e.getBoundingClientRect().height))) {
    expect(box).toBeGreaterThanOrEqual(24);
  }
});

test('unknown paths show the 404 page', async ({ page }) => {
  const res = await page.goto('/no-such-page/');
  expect(res?.status()).toBe(404);
  await expect(page.locator('h1')).toHaveText('この層は、まだ積まれていない。');
});

// astro preview answers every miss with dist/404.html. On Pages a miss under /en/ gets dist/en/404.html
// (log.spec.mjs, "on a Pages dev server"), so the unknown path asked for here is a Korean one.
test('/ko/ unknown paths show the Japanese 404 page', async ({ page }) => {
  const res = await page.goto('/ko/no-such-page/');
  expect(res?.status()).toBe(404);
  await expect(page.locator('html')).toHaveAttribute('lang', 'ja');
  await expect(page.locator('h1')).toHaveText('この層は、まだ積まれていない。');
});

test('the English 404 page is built where Pages looks for it', () => {
  expect(existsSync('dist/en/404.html'), 'no dist/en/404.html: misses under /en/ get the Japanese page (the hook english-404 in astro.config.mjs)').toBe(true);
  expect(existsSync('dist/en/404'), 'dist/en/404/ makes /en/404/ a page that answers 200: the hook english-404 in astro.config.mjs should have moved it').toBe(false);
});

test('no sitemap lists a 404 page', () => {
  for (const file of readdirSync('dist').filter((f) => /^sitemap.*\.xml$/.test(f))) {
    const urls = [...readFileSync(`dist/${file}`, 'utf8').matchAll(/https?:[^<"]+/g)].map((m) => m[0]);
    expect(urls.length, file).toBeGreaterThan(0);
    expect(urls.filter((u) => /\/404(\.html)?\/?$/.test(u)), `${file}: keep every locale with a 404 page in sitemap({ i18n: { locales } }) in astro.config.mjs`).toEqual([]);
  }
});

for (const [path, lang, headline, description] of MISSING) {
  test(`${path}: loads cleanly, and claims no address of its own`, async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto(path);
    await expect(page).toHaveTitle('404 — yunoxia');
    await expect(page.locator('h1')).toHaveCount(1);
    await expect(page.locator('h1')).toHaveText(headline);
    await expect(page.locator('html')).toHaveAttribute('lang', lang);
    await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', description);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex');
    const claims = 'link[rel="canonical"], meta[property="og:url"], link[rel="alternate"][hreflang], meta[property="og:locale:alternate"]';
    await expect(page.locator(claims)).toHaveCount(0);
    await page.waitForTimeout(300);
    expect(errors).toEqual([]);
  });

  test(`${path}: every link leads to a real page`, async ({ page, request }) => {
    await page.goto(path);
    const links = await page.locator('a[href^="/"]').evaluateAll((els) => [...new Set(els.map((a) => a.getAttribute('href')))]);
    // At least the header's and the footer's, both buttons and the other language's top page
    for (const href of lang === 'en' ? ['/en/', '/en/works/', '/'] : ['/', '/works/', '/en/']) expect(links).toContain(href);
    for (const href of links) {
      expect(href).not.toMatch(/\/404/);
      expect((await request.get(href)).status(), href).toBe(200);
    }
  });

  for (const width of [320, 390]) {
    test(`${path}: no horizontal overflow at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 844 });
      await page.goto(path);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    });
  }
}

// Head metadata of every sitemap page. Canonical and hreflang URLs carry the production origin, so paths are compared.
const pathOf = (href) => new URL(href).pathname;
const alternatesCache = new Map();
async function alternatesOf(request, path) {
  if (!alternatesCache.has(path)) {
    const html = await (await request.get(path)).text();
    const links = [...html.matchAll(/<link\b[^>]*>/g)].map((m) => m[0]).filter((l) => /rel="alternate"/.test(l) && /hreflang=/.test(l));
    alternatesCache.set(path, Object.fromEntries(links.map((l) => [l.match(/hreflang="([^"]+)"/)[1], pathOf(l.match(/href="([^"]+)"/)[1])])));
  }
  return alternatesCache.get(path);
}

for (const path of routes) {
  test(`head metadata: ${path}`, async ({ page, request }) => {
    await page.goto(path);
    const canon = await page.locator('link[rel="canonical"]').evaluateAll((els) => els.map((e) => e.href));
    expect(canon).toHaveLength(1);
    expect(pathOf(canon[0])).toBe(path);

    const og = await page.locator('meta[property="og:image"]').getAttribute('content');
    expect(og).toMatch(/^https?:\/\//);

    for (const json of await page.locator('script[type="application/ld+json"]').allTextContents()) {
      expect(() => JSON.parse(json)).not.toThrow();
    }

    const alts = await alternatesOf(request, path);
    if (path.startsWith('/log/')) {
      expect(alts).toEqual({});
    } else if (Object.keys(alts).length) {
      // Every page with alternates has Japanese and lists itself
      expect(alts.ja, 'ja alternate').toBeTruthy();
      expect(alts['x-default'], `${path}: x-default is the English version where there is one, else the Japanese (alternates in Base.astro)`).toBe(alts.en ?? alts.ja);
      expect(alts[langOfPath(path)]).toBe(path);
      for (const [lang, target] of Object.entries(alts)) {
        if (lang === 'x-default') continue;
        expect(langOfPath(target), `${target} is ${lang}`).toBe(lang);
        // Reciprocal: the page we point at points back with the same set
        expect(await alternatesOf(request, target), `${target} lists the same versions`).toEqual(alts);
      }
    }
  });
}

// What a shared link shows: og:title and the page's own card (scripts/cards.mjs)
test.describe('cards', () => {
  const REMAKE = 'npm run build, npm run cards, npm run build';

  /** Of a page as it is served: its title, its h1, and the og: tags in the order they stand */
  const headOf = async ({ page, request }, path) => {
    const html = await (await request.get(path)).text();
    return page.evaluate((source) => {
      const doc = new DOMParser().parseFromString(source, 'text/html');
      const tags = [...doc.querySelectorAll('meta[property^="og:"]')].map((m) => [m.getAttribute('property'), m.content]);
      return { title: doc.title, h1: doc.querySelector('h1').textContent, tags, og: Object.fromEntries(tags) };
    }, html);
  };

  test('every page of the sitemap has a card of its own', async ({ page, request }) => {
    const seen = new Set();
    for (const path of routes) {
      const { h1, tags, og } = await headOf({ page, request }, path);
      const image = new URL(og['og:image']);
      expect(image.origin, path).toBe('https://yunoxia.one');
      expect(seen.has(image.pathname), `${path} has no card of its own: a new fixed page needs an entry in src/lib/page-heads.mjs, then ${REMAKE}`).toBe(false);
      seen.add(image.pathname);
      expect(image.search, path).toMatch(/^\?v=[0-9a-f]{8}$/);

      const answer = await request.get(image.pathname + image.search);
      expect(answer.status(), image.pathname).toBe(200);
      expect(answer.headers()['content-type'], image.pathname).toBe('image/png');

      // One after another, in this order: what a reader of the tags takes as one picture
      const at = tags.findIndex(([name]) => name === 'og:image');
      expect(tags.slice(at, at + 5).map(([name]) => name), path).toEqual(['og:image', 'og:image:width', 'og:image:height', 'og:image:type', 'og:image:alt']);
      const png = await answer.body();
      expect([og['og:image:width'], og['og:image:height']], path).toEqual([String(png.readUInt32BE(16)), String(png.readUInt32BE(20))]);
      expect(og['og:image:type'], path).toBe('image/png');
      // The card shows the page's headline, so its alt text is the h1, in the page's language
      const bare = (text) => text.replace(/\s+/g, '');
      expect(bare(og['og:image:alt']), `${path}: the card shows another headline than the page. ${REMAKE}`).toBe(bare(h1));
    }
  });

  test('a page without a card shows the top page’s, in its language', async ({ page, request }) => {
    for (const [path, card] of [['/404.html', '/assets/cards/top.png'], ['/en/404.html', '/assets/cards/en.png'], ['/lab/components/', '/assets/cards/top.png']]) {
      const { og } = await headOf({ page, request }, path);
      expect(new URL(og['og:image']).pathname, path).toBe(card);
    }
  });

  test('titles: one of a kind in each language, more than a section’s name, and short enough for a link preview', async ({ page, request }) => {
    const seen = new Map();
    for (const path of routes) {
      const { title, og } = await headOf({ page, request }, path);
      const key = `${langOfPath(path)} ${title}`;
      expect(seen.get(key), `${path} has the title of another page: "${title}"`).toBeUndefined();
      seen.set(key, path);
      expect(['Works', 'Research', 'Log', 'About'], `${path}: the title is only the section's name. Say what is there (src/lib/page-heads.mjs)`).not.toContain(title.replace(/ — yunoxia$/, ''));
      const bytes = Buffer.byteLength(og['og:title']);
      expect(bytes, `${path}: og:title has ${bytes} bytes in UTF-8, and Discord cuts it at 70. Shorten the title`).toBeLessThanOrEqual(70);
    }
  });

  // A preview shows og:site_name beside the title: with the name in both, it stands there twice
  test('og:title is the page’s title without the site’s name, except on the top pages', async ({ page, request }) => {
    for (const path of [...routes, ...MISSING.map(([missing]) => missing)]) {
      const { title, og } = await headOf({ page, request }, path);
      const top = path === '/' || path === '/en/';
      if (!top) expect(title, path).toMatch(/ — yunoxia$/);
      expect(og['og:title'], `${path}: og:title repeats og:site_name (shareTitle in Base.astro)`).toBe(top ? title : title.replace(/ — yunoxia$/, ''));
      expect(og['og:site_name'], path).toBe('yunoxia');
    }
  });

  test('the card pages are no pages of the site, and leave its stylesheet whole', async ({ request }) => {
    const ids = readdirSync('dist/lab/cards', { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);
    expect(ids.length).toBe(routes.length);
    expect(routes.filter((path) => path.startsWith('/lab/'))).toEqual([]);
    for (const id of ['', ...ids.map((d) => `${d}/`)]) expect(await (await request.get(`/lab/cards/${id}`)).text(), id).toContain('<meta name="robots" content="noindex">');
    // A card page that imports global.css or the fonts itself makes Vite split the one stylesheet of every page in two
    const about = await (await request.get('/about/')).text();
    const sheets = [...about.matchAll(/<link rel="stylesheet" href="([^"]+)"/g)].map((m) => m[1]);
    expect(sheets, 'every page loads one more render-blocking stylesheet: import layouts/Base.astro in src/pages/lab/cards/, never the CSS files').toEqual([expect.stringMatching(/^\/_astro\/Base\.[^/]+\.css$/)]);
  });

  test('the contact sheet shows each card beside the title and the description its page sends', async ({ page, request }) => {
    await page.goto('/lab/cards/');
    const rows = page.locator('li[data-page]');
    await expect(rows).toHaveCount(routes.length);
    const row = page.locator('li[data-page="/research/"]');
    const { og } = await headOf({ page, request }, '/research/');
    await expect(row.locator('[data-title]')).toHaveText(og['og:title']);
    await expect(row.locator('[data-text]')).toHaveText(og['og:description']);
    await expect(row.locator('img').first()).toHaveAttribute('src', og['og:image'].replace('https://yunoxia.one', ''));
  });
});

for (const path of routes) {
  test(`no horizontal overflow at 390px: ${path}`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(path);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });
}

test.describe('reduced motion', () => {
  test.use({ reducedMotion: 'reduce' });

  test('top page keeps the static illustration and never loads the scene or the bead', async ({ page }) => {
    const chunks = [];
    page.on('request', (r) => {
      if (/\/(scene|bead)\.[^/]*\.js$/.test(r.url())) chunks.push(r.url());
    });
    await page.goto('/');
    await page.waitForTimeout(800);
    await page.mouse.wheel(0, 600);
    await page.waitForTimeout(1500);
    expect(chunks).toEqual([]);
    await expect(page.locator('.top-scene__fallback')).toBeVisible();
    await expect(page.locator('canvas.yx-bead')).toHaveCount(0);
  });
});

test('first engagement loads the scene and replaces the illustration', async ({ page }) => {
  const scene = page.waitForRequest(/\/scene\.[^/]*\.js$/);
  await page.goto('/');
  await page.waitForTimeout(800);
  // Which event (if any) counted as the first engagement: named in the message if this fails
  const engagedBy = await page.evaluate(() => window.__yxEngagedBy ?? 'none');
  await expect(page.locator('[data-top-scene]'), `engaged by ${engagedBy}`).not.toHaveClass(/is-live/);
  await page.mouse.wheel(0, 400);
  await scene;
  await expect(page.locator('[data-top-scene]')).toHaveClass(/is-live/, { timeout: 15_000 });
});

test('a real pointer move counts as engagement', async ({ page }) => {
  const scene = page.waitForRequest(/\/scene\.[^/]*\.js$/);
  await page.goto('/');
  await page.mouse.move(200, 200);
  await page.mouse.move(260, 240, { steps: 4 });
  await scene;
  expect(await page.evaluate(() => window.__yxEngagedBy)).toBe('pointermove');
});

test('items updated since the last visit are marked', async ({ page }) => {
  await page.addInitScript(() => {
    if (!sessionStorage.getItem('yx-test-seeded')) {
      localStorage.setItem('yx:lastVisit', '2000-01-01T00:00:00.000Z');
      sessionStorage.setItem('yx-test-seeded', '1');
    }
  });
  await page.goto('/works/');
  await expect(page.locator('a[data-updated="true"]').first()).toBeVisible({ timeout: 10_000 });
});

test('the bead follows the pointer, also after the page was hidden and shown again', async ({ page }) => {
  await page.goto('/about/');
  await page.waitForSelector('canvas.yx-bead', { timeout: 10_000 });
  const transform = () => page.$eval('canvas.yx-bead', (c) => c.style.transform);
  const sweep = async (x0) => {
    for (let i = 0; i < 15; i++) {
      await page.mouse.move(x0 + i * 12, 400);
      await page.waitForTimeout(16);
    }
    await page.waitForTimeout(400);
  };
  await sweep(200);
  const before = await transform();
  expect(before).toMatch(/^translate3d\(/);

  // A window switch makes Chrome report the page hidden, then visible again
  for (const hidden of [true, false]) {
    await page.evaluate((h) => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => h });
      document.dispatchEvent(new Event('visibilitychange'));
    }, hidden);
    await page.waitForTimeout(100);
  }
  await sweep(700);
  const after = await transform();
  expect(after).toMatch(/^translate3d\(/);
  expect(after).not.toContain('NaN');
  expect(after).not.toBe(before);
});

test('dark theme changes the paper and keeps body text readable', async ({ page }) => {
  const rgb = (c) => c.match(/[\d.]+/g).slice(0, 3).map(Number);
  const lum = (c) => {
    const [r, g, b] = c.map((v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  // The theme script in Base.astro reads localStorage 'theme' and sets html[data-theme]
  const read = async (theme) => {
    await page.goto('/about/');
    await page.evaluate((t) => localStorage.setItem('theme', t), theme);
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
    const cs = await page.evaluate(() => ({ bg: getComputedStyle(document.body).backgroundColor, fg: getComputedStyle(document.body).color }));
    const [bg, fg] = [rgb(cs.bg), rgb(cs.fg)];
    const [hi, lo] = [lum(bg), lum(fg)].sort((x, y) => y - x);
    return { bg, ratio: (hi + 0.05) / (lo + 0.05) };
  };
  const light = await read('light');
  const dark = await read('dark');
  expect(dark.bg).not.toEqual(light.bg);
  expect(dark.ratio).toBeGreaterThanOrEqual(4.5);
  expect(light.ratio).toBeGreaterThanOrEqual(4.5);
});

test('rss.xml is a valid feed and updates.json holds ISO dates', async ({ request }) => {
  const xml = await (await request.get('/rss.xml')).text();
  expect(xml).toContain('<channel>');
  expect(xml).toMatch(/<atom:link [^>]*rel="self"/);
  const items = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map((m) => m[1]);
  expect(items.length).toBeGreaterThan(0);
  for (const item of items) {
    expect(item).toMatch(/<link>https?:\/\/[^<]+<\/link>/);
    const pub = item.match(/<pubDate>([^<]+)<\/pubDate>/)?.[1];
    expect(Number.isNaN(Date.parse(pub))).toBe(false);
  }

  const updates = await (await request.get('/updates.json')).json();
  expect(Object.keys(updates).length).toBeGreaterThan(0);
  for (const [path, value] of Object.entries(updates)) {
    expect(path).toMatch(/^\//);
    expect(value).toMatch(/^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/);
  }
});

test('full Zen Kaku Gothic New stylesheet for CMS posts: every url() is a copied woff2', async ({ request }) => {
  // The /log/ shell names it for the post Function (functions/log/p/[slug].js)
  const shell = await (await request.get('/log/')).text();
  const href = /<template data-cms-font="([^"]+)"/.exec(shell)?.[1];
  expect(href).toMatch(/^\/assets\/fonts\/zen-[0-9a-f]{10}\/full\.css$/);
  const res = await request.get(href);
  expect(res.ok()).toBe(true);
  const css = await res.text();
  for (const w of [300, 400, 500]) expect(css).toContain(`font-weight: ${w}`);
  const urls = [...css.matchAll(/url\(\.\/(files\/[^)]+)\)/g)].map((m) => m[1]);
  expect(urls.length).toBeGreaterThan(100);
  expect(css).not.toMatch(/\.woff\)/);
  const base = href.replace(/full\.css$/, '');
  for (const u of new Set(urls)) expect((await request.head(base + u)).ok(), u).toBe(true);
});

test('footer theme switch: PAPER / BLUEPRINT are stored, AUTO clears the choice', async ({ page }) => {
  await page.goto('/about/');
  const group = page.locator('[data-theme-switch]');
  await group.getByRole('button', { name: 'BLUEPRINT' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(group.getByRole('button', { name: 'BLUEPRINT' })).toHaveAttribute('aria-pressed', 'true');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await group.getByRole('button', { name: 'PAPER' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await group.getByRole('button', { name: 'AUTO' }).click();
  expect(await page.evaluate(() => localStorage.getItem('theme'))).toBeNull();
  await expect(group.getByRole('button', { name: 'AUTO' })).toHaveAttribute('aria-pressed', 'true');
});

test('blocks below the first screen stack in once they are scrolled to', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 700 });
  await page.goto('/works/hevort-lite/');
  const cards = page.locator('.cards > li');
  await expect(cards.first()).toHaveAttribute('data-reveal', 'pending');
  await cards.first().scrollIntoViewIfNeeded();
  await expect(cards.first()).toHaveAttribute('data-reveal', 'in');
  await expect.poll(() => cards.first().evaluate((el) => getComputedStyle(el).opacity)).toBe('1');
  // The spec numeral counts up and ends on its written value
  await page.locator('.specs').scrollIntoViewIfNeeded();
  await expect(page.locator('.specs .num').first()).toHaveText('180');
});

test.describe('reduced motion', () => {
  test.use({ reducedMotion: 'reduce' });
  test('nothing is hidden for the reveal', async ({ page }) => {
    await page.goto('/works/hevort-lite/');
    await page.waitForLoadState('load');
    expect(await page.locator('[data-reveal]').count()).toBe(0);
  });
});

test('lab components: tabs follow the arrow keys, media loads only when pressed', async ({ page }) => {
  await page.goto('/lab/components/');
  const tabs = page.getByRole('tab');
  await expect(tabs).toHaveCount(3);
  await tabs.first().focus();
  await page.keyboard.press('ArrowRight');
  await expect(tabs.nth(1)).toHaveAttribute('aria-selected', 'true');
  await expect(tabs.nth(1)).toBeFocused();
  await expect(page.getByRole('tabpanel', { name: '設定値' })).toBeVisible();
  await expect(page.getByRole('tabpanel', { name: '概要' })).toBeHidden();
  await page.keyboard.press('End');
  await expect(tabs.nth(2)).toHaveAttribute('aria-selected', 'true');

  await expect(page.locator('.media iframe')).toHaveCount(0);
  await page.getByRole('button', { name: '押して読み込む' }).click();
  const frame = page.locator('.media iframe');
  await expect(frame).toHaveAttribute('title', 'デザイン案 D');
  await expect(frame).toHaveAttribute('src', '/lab/d/');
});

test('a page opened at a #fragment is left alone by the reveal', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 700 });
  await page.goto('/works/hevort-lite/#main');
  await page.waitForLoadState('load');
  expect(await page.locator('[data-reveal]').count()).toBe(0);
});

test('a reloaded page is left alone by the reveal', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 700 });
  await page.goto('/works/hevort-lite/');
  await page.reload();
  await page.waitForLoadState('load');
  expect(await page.locator('[data-reveal]').count()).toBe(0);
});

test('without JavaScript the lab tabs show every panel and no tab list', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto('/lab/components/');
  await expect(page.locator('[role="tablist"]')).toBeHidden();
  await expect(page.locator('[role="tabpanel"]')).toHaveCount(3);
  for (const panel of await page.locator('[role="tabpanel"]').all()) await expect(panel).toBeVisible();
  await context.close();
});

test('blocks still waiting to stack in are printed in their final state', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 700 });
  await page.goto('/works/hevort-lite/');
  const card = page.locator('.cards > li').first();
  await expect(card).toHaveAttribute('data-reveal', 'pending');
  await page.emulateMedia({ media: 'print' });
  await expect.poll(() => card.evaluate((el) => getComputedStyle(el).opacity)).toBe('1');
});

test('the Korean Works page: Korean type, its own font subset, and the language switch', async ({ page, request }) => {
  await page.goto('/ko/works/bltouch-troubleshooting/');
  await expect(page.locator('html')).toHaveAttribute('lang', 'ko');
  await expect(page.locator('h1')).toHaveText('BLTouch 문제 해결 (다국어).');
  // The three steps are in the band
  await expect(page.locator('.work-steps__list > li')).toHaveCount(3);
  // Pretendard: a linked stylesheet of woff2 slices that exist
  const href = await page.locator('link[rel="stylesheet"][href*="/assets/fonts/pretendard-"]').getAttribute('href');
  expect(href).toMatch(/^\/assets\/fonts\/pretendard-[0-9a-f]{10}\/ko\.css$/);
  const css = await (await request.get(href)).text();
  expect(css).toContain('SIL Open Font License');
  const files = [...css.matchAll(/url\(\.\/(files\/[^)]+\.woff2)\)/g)].map((m) => m[1]);
  expect(files.length).toBeGreaterThan(0);
  for (const f of files) expect((await request.head(href.replace(/ko\.css$/, f))).ok(), f).toBe(true);
  // Footer switch: JA / EN / KO with KO current; Japanese pages do not load Pretendard
  await expect(page.locator('.foot-controls .seg').first().locator('[aria-current]')).toHaveText('KO — 한국어 (현재 페이지)');
  await page.goto('/works/bltouch-troubleshooting/');
  await expect(page.locator('.foot-controls .seg').first()).toContainText('KO');
  await expect(page.locator('link[href*="pretendard"]')).toHaveCount(0);
});
