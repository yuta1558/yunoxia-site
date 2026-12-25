// The chrome every page shares (src/layouts/Base.astro): wordmark, nav, language links, theme, footer rows.
import { test, expect, chromium } from '@playwright/test';
import { SECTIONS, SHEET_TOTAL } from '../../src/lib/sheet.mjs';

const KO_WORK = '/ko/works/bltouch-troubleshooting/';
const PAPER = { light: '#efece5', dark: '#0d1430' };

const seedLastVisit = (page) =>
  page.addInitScript(() => {
    if (!sessionStorage.getItem('yx-test-seeded')) {
      localStorage.setItem('yx:lastVisit', '2000-01-01T00:00:00.000Z');
      sessionStorage.setItem('yx-test-seeded', '1');
    }
  });

test.describe('wordmark', () => {
  for (const theme of ['light', 'dark']) {
    test(`shows its focus ring (${theme})`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.addInitScript((t) => localStorage.setItem('theme', t), theme);
      await page.goto('/');
      // The two crops below must differ by the ring alone, not by a font that arrives between them
      await page.evaluate(() => document.fonts.ready);
      for (const where of ['.site-header', '.site-footer']) {
        const brand = page.locator(`${where} .brand`);
        await brand.scrollIntoViewIfNeeded();
        const box = await brand.boundingBox();
        const clip = { x: box.x - 6, y: Math.max(0, box.y - 6), width: box.width + 12, height: box.height + 12 };
        await page.evaluate(() => document.activeElement?.blur());
        const plain = await page.screenshot({ clip });
        // A key press first, so the focus counts as keyboard focus
        await page.keyboard.press('Shift');
        await brand.focus();
        expect(await brand.evaluate((el) => el.matches(':focus-visible'))).toBe(true);
        const focused = await page.screenshot({ clip });
        // The layer-line mask used to cut the outline off: the two crops were identical
        expect(plain.equals(focused), `${where}: the focused wordmark must look different`).toBe(false);
      }
    });
  }

  // Where the bar folds (phones, and the longer Korean bar up to 40rem) the link is as tall as the bar's
  // first row and starts at the top edge of the screen: a ring drawn outside it was cut off at the top.
  for (const [path, width] of [['/', 320], ['/', 390], [KO_WORK, 390], [KO_WORK, 600], ['/', 1280]]) {
    test(`its focus ring is whole on the screen: ${path} at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await page.goto(path);
      await page.evaluate(() => document.fonts.ready);
      const brand = page.locator('.site-header .brand');
      await page.keyboard.press('Shift');
      await brand.focus();
      expect(await brand.evaluate((el) => el.matches(':focus-visible'))).toBe(true);
      const ring = await brand.evaluate((el) => {
        const s = getComputedStyle(el);
        const out = parseFloat(s.outlineOffset) + parseFloat(s.outlineWidth);
        const r = el.getBoundingClientRect();
        const word = el.querySelector('.brand__word').getBoundingClientRect();
        const folded = document.querySelector('.site-header nav').getBoundingClientRect().top >= r.bottom;
        return { width: parseFloat(s.outlineWidth), top: r.top - out, left: r.left - out, right: r.right + out, inside: r.left <= word.left && r.right >= word.right, height: r.height, folded };
      });
      expect(ring.folded).toBe(width < 544 || (path === KO_WORK && width < 640));
      expect(ring.width).toBeGreaterThan(0);
      expect(ring.top).toBeGreaterThanOrEqual(0);
      expect(ring.left).toBeGreaterThanOrEqual(0);
      expect(ring.right).toBeLessThanOrEqual(width);
      // The ring goes round the word, not through it
      expect(ring.inside).toBe(true);
      // Folded, the link is still a touch target (44px; half a pixel for the rounding of the line box)
      if (ring.folded) expect(ring.height).toBeGreaterThan(43.5);
    });
  }

  test('keeps its name, and its shape on Korean pages', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('link', { name: 'yunoxia ホーム' })).toHaveCount(2);
    const width = async () => (await page.locator('.site-header .brand').boundingBox()).width;
    await page.evaluate(() => document.fonts.ready);
    const ja = await width();
    await page.goto(KO_WORK);
    await page.evaluate(() => document.fonts.ready);
    // The Korean font swap must not redraw the mark
    expect(Math.abs((await width()) - ja)).toBeLessThan(0.5);
    // Korean has no top page: both wordmark links lead to the Japanese one and say so
    const marks = page.locator('a.brand');
    await expect(marks).toHaveCount(2);
    for (const mark of await marks.all()) {
      await expect(mark).toHaveAttribute('href', '/');
      await expect(mark).toHaveAttribute('hreflang', 'ja');
      await expect(mark).toHaveAttribute('aria-label', 'yunoxia 홈 (일본어)');
    }
  });
});

test.describe('language links', () => {
  test('a page with a translation links to it', async ({ page }) => {
    await page.goto('/research/');
    const link = page.locator('.site-header .lang');
    await expect(link).toHaveCount(1);
    await expect(link).toHaveAttribute('href', '/en/research/');
    await expect(link).toHaveText('EN — English version of this page');
  });

  for (const path of ['/log/', '/no-such-page/']) {
    test(`${path}: no translation, so the link leads to the English top page and says so`, async ({ page }) => {
      await page.goto(path);
      const link = page.locator('.site-header .lang');
      await expect(link).toHaveCount(1);
      await expect(link).toHaveAttribute('href', '/en/');
      await expect(link).toHaveAttribute('hreflang', 'en');
      await expect(link).toHaveText('EN — English top page');
      // The footer switch shows the same, with the page's own language named as current
      const seg = page.locator('.foot-controls .seg').first();
      await expect(seg.locator('[aria-current]')).toHaveText('JA — 日本語（現在のページ）');
      await expect(seg.locator('a')).toHaveCount(1);
      await expect(seg.locator('a')).toHaveAttribute('href', '/en/');
      await expect(seg.locator('a')).toHaveText('EN — English top page');
      // The English top page is not a translation of this page
      await expect(page.locator('link[rel="alternate"][hreflang]')).toHaveCount(0);
      await expect(page.locator('meta[property="og:locale:alternate"]')).toHaveCount(0);
    });
  }

  test('a page in three languages lists the other two in the header', async ({ page }) => {
    const codes = () => page.locator('.site-header .lang').evaluateAll((els) => els.map((a) => `${a.firstChild.textContent.trim()} ${a.getAttribute('href')}`));
    await page.goto('/works/bltouch-troubleshooting/');
    expect(await codes()).toEqual(['EN /en/works/bltouch-troubleshooting/', `KO ${KO_WORK}`]);
    await page.goto('/en/works/bltouch-troubleshooting/');
    expect(await codes()).toEqual(['JA /works/bltouch-troubleshooting/', `KO ${KO_WORK}`]);
    await page.goto(KO_WORK);
    expect(await codes()).toEqual(['JA /works/bltouch-troubleshooting/', 'EN /en/works/bltouch-troubleshooting/']);
  });

  test('English pages: the feed is marked as Japanese, og:locale is British', async ({ page }) => {
    await page.goto('/en/');
    const rss = page.locator('.foot-links a[href="/rss.xml"]');
    await expect(rss).toHaveText('RSS (ja)');
    await expect(rss).toHaveAttribute('hreflang', 'ja');
    await expect(page.locator('meta[property="og:locale"]')).toHaveAttribute('content', 'en_GB');
    await page.goto('/');
    await expect(page.locator('.foot-links a[href="/rss.xml"]')).toHaveText('RSS');
  });
});

test.describe('the Korean page', () => {
  test('underlines Works and marks every nav link that leads to Japanese', async ({ page }) => {
    await page.goto(KO_WORK);
    for (const nav of ['.site-header nav', '.foot-nav']) {
      const links = page.locator(`${nav} a`);
      await expect(links).toHaveText(['Works (ja)', 'Research (ja)', 'Log (ja)', 'About (ja)']);
      for (const a of await links.all()) await expect(a).toHaveAttribute('hreflang', 'ja');
    }
    const current = page.locator('.site-header nav a[aria-current="page"]');
    await expect(current).toHaveCount(1);
    await expect(current).toHaveText('Works (ja)');
  });

  // "(ja)" is a mark for the eye, like the codes of the language switch. Read aloud it is two letters or
  // a syllable: the link's name says it in words, in the language of the page.
  test('a "(ja)" mark is words for a screen reader', async ({ page }) => {
    const names = (within) => page.locator(`${within} a`).evaluateAll((els) => els.map((a) => a.getAttribute('aria-label')));
    const link = (name) => page.getByRole('link', { name, exact: true });
    const bare = page.getByRole('link', { name: /\(ja\)/ });

    await page.goto(KO_WORK);
    const ko = ['Works (일본어)', 'Research (일본어)', 'Log (일본어)', 'About (일본어)'];
    expect(await names('.site-header nav')).toEqual(ko);
    expect(await names('.foot-nav')).toEqual(ko);
    // Header, breadcrumb, footer
    await expect(link('Works (일본어)')).toHaveCount(3);
    await expect(page.locator('.breadcrumb').getByRole('link', { name: 'Works (일본어)', exact: true })).toHaveText('Works (ja)');
    // Both crumbs lead to Japanese pages. The root one shows no mark, like the wordmark, and takes the wordmark's name
    expect(await names('.breadcrumb')).toEqual(['yunoxia 홈 (일본어)', 'Works (일본어)']);
    const root = page.locator('.breadcrumb').getByRole('link', { name: 'yunoxia 홈 (일본어)', exact: true });
    await expect(root).toHaveText('yunoxia');
    await expect(root).toHaveAttribute('hreflang', 'ja');
    // Header wordmark, breadcrumb, footer wordmark
    await expect(link('yunoxia 홈 (일본어)')).toHaveCount(3);
    await expect(link('RSS (일본어)')).toHaveText('RSS (ja)');
    await expect(bare).toHaveCount(0);
    // Seen, the marks are as they were
    await expect(page.locator('a').filter({ hasText: '(ja)' })).toHaveCount(10);

    for (const path of ['/en/', '/en/works/hevort-lite/']) {
      await page.goto(path);
      await expect(link('Log (in Japanese)'), path).toHaveCount(2);
      await expect(link('RSS (in Japanese)'), path).toHaveText('RSS (ja)');
      await expect(bare, path).toHaveCount(0);
      await expect(page.locator('a').filter({ hasText: '(ja)' }), path).toHaveCount(3);
      // A link that stays in English is named by its text alone
      expect((await names('.site-header nav')).filter(Boolean), path).toEqual(['Log (in Japanese)']);
    }

    // Japanese pages mark nothing and name nothing
    await page.goto('/works/hevort-lite/');
    expect((await names(':is(.site-header nav, .foot-nav, .foot-links, .breadcrumb)')).filter(Boolean)).toEqual([]);
    await expect(page.locator('a').filter({ hasText: '(ja)' })).toHaveCount(0);
  });

  test('a marked link with a name of its own carries the update note in that name', async ({ page }) => {
    // No such link is in updates.json today (it lists Works and Log entries): give the Works list a date
    await page.route('**/updates.json', (route) => route.fulfill({ json: { '/works/': '2026-01-01T00:00:00.000Z' } }));
    await seedLastVisit(page);
    await page.goto(KO_WORK);
    const marked = page.locator('.site-header nav a[data-updated="true"]');
    await expect(marked).toHaveCount(1, { timeout: 10_000 });
    await expect(marked).toHaveAttribute('aria-label', 'Works (일본어) (지난 방문 이후 업데이트됨)');
    await expect(page.getByRole('link', { name: 'Works (일본어) (지난 방문 이후 업데이트됨)', exact: true })).toHaveCount(3);
  });

  for (const width of [320, 360, 390, 560, 768, 1280]) {
    test(`its longer bar fits at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await page.goto(KO_WORK);
      await page.evaluate(() => document.fonts.ready);
      const m = await page.evaluate(() => ({
        overflow: document.documentElement.scrollWidth - innerWidth,
        rows: new Set([...document.querySelectorAll('.site-header nav a')].map((a) => Math.round(a.getBoundingClientRect().top))).size,
        heights: [...document.querySelectorAll('.site-header nav a')].map((a) => Math.round(a.getBoundingClientRect().height)),
        // How many lines each label is set in
        lines: [...document.querySelectorAll('.site-header nav a')].map((a) => {
          const range = document.createRange();
          range.selectNodeContents(a);
          return new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size;
        }),
        brand: document.querySelector('.site-header .brand').getBoundingClientRect().width,
        right: Math.max(...[...document.querySelectorAll('.site-header a')].map((a) => a.getBoundingClientRect().right)),
      }));
      expect(m.overflow).toBe(0);
      // No label is broken inside ("Works (ja)" stays one piece), the wordmark is not squeezed
      expect(m.lines).toEqual([1, 1, 1, 1]);
      // One row of items. At 320px that holds with a few pixels to spare with this machine's fonts, and
      // the bar is built to fold into a second row where a font runs wider: asserted from 360px up.
      if (width >= 360) expect(m.rows).toBe(1);
      expect(new Set(m.heights).size).toBe(1);
      expect(m.heights[0]).toBeLessThanOrEqual(52);
      expect(m.brand).toBeGreaterThan(80);
      expect(m.right).toBeLessThanOrEqual(width);
    });
  }
});

test.describe('sheet numbers', () => {
  const row = (page) => page.locator('.foot-sheet');
  const sheet = (n) => `SHEET ${String(n).padStart(2, '0')} / ${String(SHEET_TOTAL).padStart(2, '0')}`;

  test('the footer numbers the page by its section', async ({ page }) => {
    const cases = { '/': 'top', '/en/': 'top', '/works/hevort-lite/': 'works', [KO_WORK]: 'works', '/research/': 'research', '/log/': 'log', '/en/about/': 'about' };
    for (const [path, id] of Object.entries(cases)) {
      await page.goto(path);
      await expect(row(page), path).toContainText(`${sheet(SECTIONS.findIndex((s) => s.id === id) + 1)} · REV 20`);
    }
    await page.goto('/research/');
    await expect(row(page)).toContainText('SHEET 03 / 05');
  });

  test('pages outside the set carry none', async ({ page }) => {
    for (const path of ['/no-such-page/', '/lab/components/']) {
      await page.goto(path);
      await expect(row(page)).toContainText('REV 20');
      await expect(row(page)).not.toContainText('SHEET');
    }
  });

  test('the header lists the sections in sheet order and marks the current one', async ({ page }) => {
    await page.goto('/works/hevort-lite/');
    await expect(page.locator('.site-header nav a')).toHaveText(SECTIONS.slice(1).map((s) => s.label));
    await expect(page.locator('.site-header nav a[aria-current="page"]')).toHaveText('Works');
    await page.goto('/no-such-page/');
    await expect(page.locator('.site-header nav a[aria-current]')).toHaveCount(0);
  });
});

test.describe('theme', () => {
  const state = (page) =>
    page.evaluate(() => ({
      theme: document.documentElement.dataset.theme,
      pressed: document.querySelector('[data-theme-switch] [aria-pressed="true"]')?.dataset.choice,
      bars: [...document.querySelectorAll('meta[name="theme-color"]')].map((m) => m.content),
    }));
  const choose = (page, choice) => page.locator(`[data-theme-switch] [data-choice="${choice}"]`).click();

  test('the browser bars are the colour of the page, in both themes', async ({ page }) => {
    const rgb = (hex) => `rgb(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(', ')})`;
    await page.goto('/about/');
    for (const theme of ['light', 'dark']) {
      await page.evaluate((t) => localStorage.setItem('theme', t), theme);
      await page.reload();
      const { bars } = await state(page);
      expect(bars).toEqual([PAPER[theme], PAPER[theme]]);
      // The page's ground is --paper of the theme (global.css): the bar continues it
      await expect.poll(() => page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe(rgb(bars[0]));
      // Each meta keeps the paper of its own theme for the scripts, whatever its content is now
      expect(await page.locator('meta[name="theme-color"]').evaluateAll((ms) => ms.map((m) => m.dataset.paper))).toEqual([PAPER.light, PAPER.dark]);
    }
  });

  test('with scripts running the switch is offered', async ({ page }) => {
    await page.goto('/about/');
    await expect(page.locator('[data-theme-switch]')).toBeVisible();
    await expect(page.locator('[data-theme-switch] button')).toHaveText(['AUTO', 'PAPER', 'BLUEPRINT']);
  });

  test('a choice reaches a page restored by Back', async ({ baseURL }) => {
    // Playwright switches the back/forward cache off; this test needs it. Where the browser still has
    // none, Back reloads the page and the head script applies the choice: the assertions hold either way.
    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, ignoreDefaultArgs: ['--disable-back-forward-cache'] });
    try {
      const page = await (await browser.newContext({ baseURL, colorScheme: 'light', reducedMotion: 'reduce' })).newPage();
      await page.goto('/about/');
      await page.evaluate(() => addEventListener('pageshow', (e) => (window.__persisted = e.persisted)));
      await page.goto('/research/');
      await choose(page, 'dark');
      await page.goBack({ waitUntil: 'commit' });
      await expect.poll(() => new URL(page.url()).pathname).toBe('/about/');
      await expect.poll(async () => (await state(page)).theme).toBe('dark');
      expect(await state(page)).toEqual({ theme: 'dark', pressed: 'dark', bars: [PAPER.dark, PAPER.dark] });
      test.info().annotations.push({ type: 'restored from the back/forward cache', description: String(await page.evaluate(() => window.__persisted === true)) });
    } finally {
      await browser.close();
    }
  });

  test('a restored page re-reads the stored choice', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'light' });
    await page.goto('/about/');
    expect(await state(page)).toEqual({ theme: 'light', pressed: 'auto', bars: [PAPER.light, PAPER.dark] });
    // What a restore from the back/forward cache looks like to the page: storage changed, no script ran again
    await page.evaluate(() => {
      localStorage.setItem('theme', 'dark');
      dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
    });
    expect(await state(page)).toEqual({ theme: 'dark', pressed: 'dark', bars: [PAPER.dark, PAPER.dark] });
  });

  test('a choice reaches a second tab at once, and AUTO gives the browser bars back to the system', async ({ context }) => {
    const a = await context.newPage();
    const b = await context.newPage();
    for (const p of [a, b]) await p.emulateMedia({ colorScheme: 'light' });
    await a.goto('/works/');
    await b.goto('/log/');
    await choose(a, 'dark');
    await expect.poll(() => state(b)).toEqual({ theme: 'dark', pressed: 'dark', bars: [PAPER.dark, PAPER.dark] });
    await choose(a, 'light');
    await expect.poll(() => state(b)).toEqual({ theme: 'light', pressed: 'light', bars: [PAPER.light, PAPER.light] });
    await choose(a, 'auto');
    await expect.poll(() => state(b)).toEqual({ theme: 'light', pressed: 'auto', bars: [PAPER.light, PAPER.dark] });
    // A stored choice colours the bars before first paint on the next page too
    await choose(a, 'dark');
    await a.goto('/about/');
    expect(await state(a)).toEqual({ theme: 'dark', pressed: 'dark', bars: [PAPER.dark, PAPER.dark] });
  });
});

test.describe('update marks', () => {
  test('first visit: no mark, no legend', async ({ page }) => {
    await page.goto('/works/');
    // The marks are set from an idle callback. The script first notes this session's baseline (empty on
    // a first visit) and, finding none, stops there, before it reads updates.json.
    await page.waitForFunction(() => sessionStorage.getItem('yx:prevVisit') !== null);
    expect(await page.evaluate(() => sessionStorage.getItem('yx:prevVisit'))).toBe('');
    // Marks come only after an answer for updates.json, so the note alone does not show that none will
    // come. The page asks for the file, if it does, in the step that writes the note: read it here once
    // more, and by the time this reading is done an earlier one of the page has been handled.
    await page.evaluate(() => fetch('/updates.json').then((r) => r.json()));
    await expect(page.locator('a[data-updated="true"]')).toHaveCount(0);
    await expect(page.locator('[data-updated-legend]')).toBeHidden();
  });

  for (const [path, lang, note, legend] of [
    ['/works/', 'ja', '（前回の訪問のあとに更新）', '前回の訪問のあとに更新'],
    ['/en/works/', 'en', '(updated since your last visit)', 'Updated since your last visit'],
  ]) {
    test(`${path}: a marked link says why, and the footer explains the dot`, async ({ page }) => {
      await seedLastVisit(page);
      await page.goto(path);
      const marked = page.locator('main a[data-updated="true"]');
      await expect(marked.first()).toBeVisible({ timeout: 10_000 });
      for (const a of await marked.all()) {
        await expect(a.locator('[data-updated-note]')).toHaveText(note);
        // The note is in the page's language whatever the link's own: it says so itself
        await expect(a.locator('[data-updated-note]')).toHaveAttribute('lang', lang);
      }
      // Hidden from sight, present for a screen reader
      expect(await marked.first().locator('[data-updated-note]').evaluate((el) => el.getBoundingClientRect().width)).toBeLessThanOrEqual(1);
      const key = page.locator('[data-updated-legend]');
      await expect(key).toBeVisible();
      await expect(key).toHaveText(legend);
      // The legend's dot is the mark's dot
      const dot = await key.locator('.updated-dot').evaluate((el) => [getComputedStyle(el).backgroundColor, el.getBoundingClientRect().width]);
      const mark = await marked.first().evaluate((a) => {
        const s = getComputedStyle(a.querySelector('[data-badge]') ?? a, '::after');
        return [s.backgroundColor, parseFloat(s.width)];
      });
      expect(dot[0]).toBe(mark[0]);
      expect(dot[1]).toBeGreaterThan(3);
      expect(mark[1]).toBeGreaterThan(3);
    });
  }

  test('links within the page itself are not marked', async ({ page }) => {
    await seedLastVisit(page);
    await page.goto('/works/hevort-lite/');
    await expect(page.locator('a[data-updated="true"]').first()).toBeVisible({ timeout: 10_000 });
    // The page is in updates.json, and its skip link points at the page itself
    await expect(page.locator('a.skip')).not.toHaveAttribute('data-updated', 'true');
  });

  // The language links of a page with other versions lead to the page itself in another language. That
  // version being newer than the last visit is no news about the page the visitor is reading.
  const versionLinks = '.site-header a.lang, .foot-controls .seg a';

  for (const path of ['/works/bltouch-troubleshooting/', '/en/works/bltouch-troubleshooting/']) {
    test(`${path}: the other versions of the page are not marked`, async ({ page }) => {
      await seedLastVisit(page);
      await page.goto(path);
      // Every mark is set in one pass: once a card in main has its mark, the pass is over
      await expect(page.locator('main a[data-updated="true"]').first()).toBeVisible({ timeout: 10_000 });
      const links = page.locator(versionLinks);
      await expect(links).toHaveCount(4);
      for (const a of await links.all()) {
        await expect(a).toHaveAttribute('rel', 'alternate');
        await expect(a).not.toHaveAttribute('data-updated', 'true');
        await expect(a.locator('[data-updated-note]')).toHaveCount(0);
      }
      // No note anywhere sits in a language other than its own
      const strays = await page.locator('[data-updated-note]').evaluateAll((els) => els.filter((el) => el.lang !== document.documentElement.lang).length);
      expect(strays).toBe(0);
    });
  }

  test('the Korean page: nothing but its other versions is newer, so no mark and no legend', async ({ page }) => {
    await seedLastVisit(page);
    // The marks are set once the page has read updates.json. Wait for that answer, then let the page
    // read the file once more: by the time the second reading is done, the first has been handled.
    const answered = page.waitForResponse((r) => new URL(r.url()).pathname === '/updates.json');
    await page.goto(KO_WORK);
    await (await answered).finished();
    const updates = await page.evaluate(() => fetch('/updates.json').then((r) => r.json()));
    // The case this test is about: both other versions are in the file
    expect(Object.keys(updates)).toEqual(expect.arrayContaining(['/works/bltouch-troubleshooting/', '/en/works/bltouch-troubleshooting/']));
    await expect(page.locator(versionLinks)).toHaveCount(4);
    await expect(page.locator('a[data-updated="true"]')).toHaveCount(0);
    await expect(page.locator('[data-updated-note]')).toHaveCount(0);
    await expect(page.locator('[data-updated-legend]')).toBeHidden();
  });

  test('a language link that is not a version of the page is a place to go, and carries no rel', async ({ page }) => {
    await page.goto('/log/');
    for (const a of await page.locator(versionLinks).all()) await expect(a).not.toHaveAttribute('rel', /alternate/);
  });
});

test.describe('focus ring of a switch', () => {
  // The labels of a switch touch, and the chosen one is filled with ink, too close in tone to the ring for
  // the ring to be seen on it. So the ring lies inside its own label: a strip of that label changes with the
  // focus, and the strip next to it, in the chosen neighbour, does not.
  for (const [name, path, focused, chosen] of [
    ['theme: AUTO beside the chosen PAPER', '/about/', '[data-theme-switch] [data-choice="auto"]', '[data-theme-switch] [data-choice="light"]'],
    ['language: JA beside the current EN', '/en/about/', '.foot-controls .seg a[hreflang="ja"]', '.foot-controls .seg .seg__on'],
  ]) {
    test(name, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'light' });
      await page.addInitScript(() => localStorage.setItem('theme', 'light'));
      await page.goto(path);
      await page.evaluate(() => document.fonts.ready);
      const el = page.locator(focused);
      await el.scrollIntoViewIfNeeded();
      // The chosen label follows the focused one in the row and is filled
      expect(await el.evaluate((a, sel) => a.nextElementSibling === document.querySelector(sel), chosen)).toBe(true);
      await expect.poll(() => page.locator(chosen).evaluate((c) => getComputedStyle(c).backgroundColor)).not.toBe('rgba(0, 0, 0, 0)');
      const box = await el.boundingBox();
      // The ring's right side is 2px wide, 2px inside the label's edge; the neighbour's strip is clear of its text
      const strip = (x) => page.screenshot({ clip: { x, y: box.y + 8, width: 4, height: box.height - 16 } });
      const own = box.x + box.width - 5;
      const next = box.x + box.width + 1;
      await page.evaluate(() => document.activeElement?.blur());
      const plain = [await strip(own), await strip(next)];
      // A key press first, so the focus counts as keyboard focus
      await page.keyboard.press('Shift');
      await el.focus();
      expect(await el.evaluate((a) => a.matches(':focus-visible'))).toBe(true);
      expect(plain[0].equals(await strip(own)), 'the ring must show inside the focused label (.seg in Base.astro: outline-offset)').toBe(false);
      expect(plain[1].equals(await strip(next)), 'the ring must stay off the chosen neighbour, where it is under 3:1').toBe(true);
    });
  }

  test('on the chosen label the ring takes the colour of its text, also in forced colours', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('theme', 'light'));
    await page.goto('/about/');
    for (const forcedColors of ['none', 'active']) {
      await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'light', forcedColors });
      await page.keyboard.press('Shift');
      const chosen = page.locator('[data-theme-switch] [aria-pressed="true"]');
      await chosen.focus();
      const c = await chosen.evaluate((el) => {
        const s = getComputedStyle(el);
        return { visible: el.matches(':focus-visible'), ring: s.outlineColor, width: s.outlineWidth, text: s.color, fill: s.backgroundColor };
      });
      expect(c.visible).toBe(true);
      expect(c.width).toBe('2px');
      expect(c.ring, `forced colours: ${forcedColors}`).toBe(c.text);
      expect(c.ring).not.toBe(c.fill);
    }
  });
});

test.describe('forced colours', () => {
  test.use({ colorScheme: 'light' });

  test('only the current nav item is underlined, and the chosen segments stand out', async ({ page }) => {
    await page.emulateMedia({ forcedColors: 'active' });
    await page.goto('/works/');
    const ground = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    const borders = await page.locator('.site-header nav a').evaluateAll((els) => els.map((a) => [a.getAttribute('aria-current'), getComputedStyle(a).borderBottomColor]));
    expect(borders).toHaveLength(4);
    for (const [current, colour] of borders) {
      if (current) expect(colour).not.toBe(ground);
      else expect(colour).toBe(ground);
    }
    for (const seg of await page.locator('.foot-controls .seg').all()) {
      const fills = await seg.locator('> *').evaluateAll((els) => els.map((el) => [el.matches('.seg__on, [aria-pressed="true"]'), getComputedStyle(el).backgroundColor]));
      const on = fills.filter(([chosen]) => chosen).map(([, fill]) => fill);
      const off = fills.filter(([chosen]) => !chosen).map(([, fill]) => fill);
      expect(on).toHaveLength(1);
      expect(off.length).toBeGreaterThan(0);
      for (const fill of off) expect(fill).not.toBe(on[0]);
    }
  });

  // A painted background is dropped in forced colours: the dot would be the page colour on the page, and
  // the footer legend would explain a mark nobody can see. (Playwright switches the media query only and
  // does not repaint, so this reads the colour the rule asks for; the repaint was checked by hand with
  // Chromium's --force-high-contrast.)
  for (const [path, kind] of [
    ['/works/', 'a card, where the dot follows the title'],
    ['/log/', 'a plain link'],
  ]) {
    test(`the update dot takes the text colour: ${kind}`, async ({ page }) => {
      await seedLastVisit(page);
      await page.emulateMedia({ forcedColors: 'active' });
      await page.goto(path);
      await expect(page.locator('main a[data-updated="true"]').first()).toBeVisible({ timeout: 10_000 });
      const c = await page.evaluate(() => {
        const probe = document.body.appendChild(document.createElement('span'));
        probe.style.cssText = 'color: CanvasText; background-color: Canvas';
        const { color: text, backgroundColor: ground } = getComputedStyle(probe);
        probe.remove();
        const a = document.querySelector('main a[data-updated="true"]');
        return {
          text,
          ground,
          badge: !!a.querySelector('[data-badge]'),
          link: getComputedStyle(a.querySelector('[data-badge]') ?? a, '::after').backgroundColor,
          legend: getComputedStyle(document.querySelector('[data-updated-legend] .updated-dot')).backgroundColor,
        };
      });
      expect(c.badge).toBe(path === '/works/');
      expect(c.text).not.toBe(c.ground);
      expect(c.link).toBe(c.text);
      expect(c.legend).toBe(c.text);
    });
  }
});

test('a button is set in the typeface of its page', async ({ page }) => {
  for (const path of ['/', '/en/', '/en/works/hevort-lite/', KO_WORK, '/lab/components/']) {
    await page.goto(path);
    const [text, ...buttons] = await page.evaluate(() => [document.body, ...document.querySelectorAll('main .btn')].map((el) => getComputedStyle(el).fontFamily));
    expect(buttons.length, path).toBeGreaterThan(0);
    for (const family of buttons) expect(family, `${path}: .btn inherits its font-family (global.css)`).toBe(text);
  }
});

test.describe('small screens', () => {
  test('footer links are 44px rows at 390px, and the footer still fits', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    for (const path of ['/', '/en/', KO_WORK]) {
      await page.goto(path);
      const boxes = await page.locator('.foot-nav a, .foot-links a').evaluateAll((els) => els.map((a) => a.getBoundingClientRect()).map((r) => [r.width, r.height]));
      expect(boxes.length).toBe(6);
      for (const [w, h] of boxes) {
        expect(h).toBeGreaterThanOrEqual(44);
        expect(w).toBeGreaterThanOrEqual(44);
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
    }
  });

  test('the phone nav is one 44px row, and wraps instead of leaving the screen at 200% text', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/log/');
    const nav = () =>
      page.evaluate(() => {
        const links = [...document.querySelectorAll('.site-header nav a')].map((a) => a.getBoundingClientRect());
        const header = document.querySelector('.site-header');
        return {
          height: document.querySelector('.site-header nav').getBoundingClientRect().height,
          rows: new Set(links.map((r) => Math.round(r.top))).size,
          right: Math.max(...links.map((r) => r.right)),
          // Where the bar's content ends: its right edge less its padding
          edge: header.getBoundingClientRect().right - parseFloat(getComputedStyle(header).paddingRight),
        };
      });
    await page.evaluate(() => document.fonts.ready);
    const atDefault = await nav();
    expect(atDefault.rows).toBe(1);
    expect(atDefault.height).toBeGreaterThanOrEqual(44);
    // The last item ends at the content edge (half a pixel for the rounding of the spread)
    expect(atDefault.right).toBeLessThanOrEqual(atDefault.edge + 0.5);
    // The browser's text size at 200%: the root font size doubles
    await page.evaluate(() => (document.documentElement.style.fontSize = '200%'));
    await expect.poll(async () => (await nav()).rows).toBeGreaterThan(1);
    expect((await nav()).right).toBeLessThanOrEqual(390);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  });

  test('the language and theme switches wrap inside their frame when the text is enlarged', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/log/');
    // How far the widest switch reaches past the footer's column, and how many rows its labels take
    const switches = () =>
      page.evaluate(() => {
        const column = Math.min(document.querySelector('.site-footer').getBoundingClientRect().right, document.querySelector('.foot-controls').getBoundingClientRect().right);
        const segs = [...document.querySelectorAll('.foot-controls .seg')];
        const rows = (seg) => new Set([...seg.children].map((el) => Math.round(el.getBoundingClientRect().top))).size;
        return { past: Math.max(...segs.map((seg) => seg.getBoundingClientRect().right)) - column, rows: segs.map(rows) };
      });
    const rootSize = () => page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize));
    await page.evaluate(() => document.fonts.ready);
    const atDefault = await switches();
    expect(atDefault.rows).toEqual([1, 1]);
    expect(atDefault.past).toBeLessThanOrEqual(0);
    // 200% is what WCAG 1.4.4 asks for; 250% stands in for a machine whose fonts run wider than this one's.
    // Whether the labels still fit one row there depends on the fonts: what must hold is that no switch
    // reaches past the footer's column.
    const base = await rootSize();
    for (const size of [200, 250]) {
      await page.evaluate((s) => (document.documentElement.style.fontSize = `${s}%`), size);
      await expect.poll(rootSize).toBe((base * size) / 100);
      expect((await switches()).past, `switches at ${size}%`).toBeLessThanOrEqual(0);
    }
    // The wrap itself, whatever the fonts: back at the default size, the row is made narrower than the
    // theme switch is wide. Its labels must take a second row inside the frame.
    await page.evaluate(() => (document.documentElement.style.fontSize = ''));
    await expect.poll(rootSize).toBe(base);
    await page.evaluate(() => {
      const row = document.querySelector('.foot-controls');
      row.style.width = `${row.querySelector('[data-theme-switch]').getBoundingClientRect().width - 8}px`;
    });
    await expect.poll(async () => (await switches()).rows[1]).toBeGreaterThan(1);
    expect((await switches()).past).toBeLessThanOrEqual(0);
  });
});

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  // The theme switch works by script alone: without one it was three buttons that did nothing, with AUTO
  // shown as pressed whatever the system said. The language switch is links and stays.
  for (const [path, width] of [['/about/', 1280], ['/about/', 390], ['/en/', 320], [KO_WORK, 390], ['/no-such-page/', 390]]) {
    test(`the theme switch is not offered: ${path} at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await page.goto(path);
      await expect(page.locator('[data-theme-switch]')).toHaveCount(1);
      await expect(page.locator('[data-theme-switch]')).toBeHidden();
      for (const b of await page.locator('[data-theme-switch] button').all()) await expect(b).toBeHidden();
      const langs = page.locator('.foot-controls .seg').first();
      await expect(langs).toBeVisible();
      await expect(langs.locator('a').first()).toBeVisible();
      // What is left of the row still sits inside the footer
      const [seg, foot] = [await langs.boundingBox(), await page.locator('.site-footer').boundingBox()];
      expect(seg.x).toBeGreaterThanOrEqual(foot.x);
      expect(seg.x + seg.width).toBeLessThanOrEqual(foot.x + foot.width);
    });
  }
});

test.describe('page switch', () => {
  test('the header is held in place only while the page is at the top', async ({ page }) => {
    await page.goto('/research/');
    const name = () => page.locator('.site-header').evaluate((el) => getComputedStyle(el).viewTransitionName);
    expect(await name()).toBe('site-header');
    // Leaving from mid-scroll: the header is off screen and must fade with its page
    await page.evaluate(() => {
      scrollTo(0, 600);
      dispatchEvent(new Event('pageswap'));
    });
    expect(await name()).toBe('none');
    // Arriving (or coming back) at the top: held again
    await page.evaluate(() => {
      scrollTo(0, 0);
      dispatchEvent(new Event('pagereveal'));
    });
    expect(await name()).toBe('site-header');
  });
});
