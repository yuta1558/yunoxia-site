// Works: the list, the cards (also on the top page) and the Works pages in three languages.
// Run: npm run build && npm run test:e2e
import { test, expect } from '@playwright/test';

// Layout is measured at rest: with motion, blocks below the first screen wait displaced for their reveal
test.use({ reducedMotion: 'reduce' });

const BLTOUCH = ['/works/bltouch-troubleshooting/', '/en/works/bltouch-troubleshooting/', '/ko/works/bltouch-troubleshooting/'];

/** Items per row, top to bottom: "2+2", "3", "1+1+1" */
const rows = (page, selector) =>
  page.evaluate((sel) => {
    const counts = new Map();
    for (const el of document.querySelectorAll(sel)) {
      const top = Math.round(el.getBoundingClientRect().top);
      counts.set(top, (counts.get(top) ?? 0) + 1);
    }
    return [...counts.values()].join('+');
  }, selector);

const sideways = (page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

test('the long BLTouch title fits a phone: no sideways scroll in any language', async ({ page }) => {
  for (const width of [320, 360]) {
    await page.setViewportSize({ width, height: 700 });
    for (const path of BLTOUCH) {
      await page.goto(path);
      await page.evaluate(() => document.fonts.ready);
      expect(await sideways(page), `${path} at ${width}px`).toBeLessThanOrEqual(0);
      // The h1 stays inside the hero panel
      const [h1, panel] = await Promise.all([page.locator('h1').boundingBox(), page.locator('.work-hero').boundingBox()]);
      expect(h1.x + h1.width, `${path} at ${width}px: h1 inside the panel`).toBeLessThanOrEqual(panel.x + panel.width);
    }
  }
});

test('a long title wraps only between its phrases; <title> and the breadcrumb keep the plain title', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto('/works/bltouch-troubleshooting/');
  const h1 = page.locator('h1.phrases');
  // Same text as before, full stop in the last phrase
  await expect(h1).toHaveText('BLTouch トラブルシューティング（多言語）。');
  expect(await h1.locator('> span').allTextContents()).toEqual(['BLTouch トラブル', 'シューティング', '（多言語）。']);
  await expect(page).toHaveTitle(/^BLTouch トラブルシューティング（多言語）( |$)/);
  await expect(page.locator('.breadcrumb [aria-current="page"]')).toHaveText('BLTouch トラブルシューティング（多言語）');

  // Korean: the compound 문제 해결 is one phrase, so it never splits (it did at six of nine widths)
  for (const width of [320, 390, 1024, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/ko/works/bltouch-troubleshooting/');
    await page.evaluate(() => document.fonts.ready);
    const phrase = page.locator('h1.phrases > span', { hasText: '문제 해결' });
    expect(await phrase.evaluate((el) => el.getClientRects().length), `one line at ${width}px`).toBe(1);
    expect(await phrase.evaluate((el) => el.getBoundingClientRect().height / parseFloat(getComputedStyle(el).lineHeight))).toBeLessThan(1.5);
  }

  // The card name uses the same phrases, without the full stop
  await page.goto('/works/');
  const name = page.locator('a.card[href="/works/bltouch-troubleshooting/"] .title');
  await expect(name).toHaveText('BLTouch トラブルシューティング（多言語）');
  await expect(name.locator('> span')).toHaveCount(3);
});

test('a long card name wraps inside the card: the "+" keeps its place', async ({ page }) => {
  for (const width of [390, 1024, 1188, 1280, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/works/');
    await page.evaluate(() => document.fonts.ready);
    const gaps = await page.evaluate(() =>
      [...document.querySelectorAll('.card')].map((card) => {
        const pad = parseFloat(getComputedStyle(card).paddingRight);
        return Math.round(card.getBoundingClientRect().right - card.querySelector('.plus').getBoundingClientRect().right - pad);
      }),
    );
    expect(gaps, `at ${width}px`).toEqual([0, 0, 0, 0]);
  }
});

test('no card and no step is left alone on a row', async ({ page }) => {
  const at = async (path, width, selector) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(path);
    return rows(page, selector);
  };
  // The Works list (four works): four across, two and two, or one column
  expect(await page.request.get('/works/').then((r) => r.ok())).toBe(true);
  for (const path of ['/works/', '/en/works/']) {
    expect(await at(path, 390, '.cards > li'), path).toBe('1+1+1+1');
    for (const width of [600, 768, 900, 1024, 1186]) expect(await at(path, width, '.cards > li'), `${path} at ${width}px`).toBe('2+2');
    for (const width of [1200, 1280, 1920]) expect(await at(path, width, '.cards > li'), `${path} at ${width}px`).toBe('4');
  }
  // Three cards: the top page and "other works". Three across, or one column up to the 48rem breakpoint
  for (const path of ['/', '/en/', '/works/hevort-lite/', '/en/works/lpd8-dmx-kit/']) {
    for (const width of [390, 600, 768]) expect(await at(path, width, '.cards > li'), `${path} at ${width}px`).toBe('1+1+1');
    for (const width of [769, 860, 1280]) expect(await at(path, width, '.cards > li'), `${path} at ${width}px`).toBe('3');
  }
  // The three steps are a numbered sequence: one row from 769 px, one column below
  for (const path of ['/works/lpd8-dmx-kit/', '/en/works/lpd8-dmx-kit/', '/ko/works/bltouch-troubleshooting/']) {
    expect(await at(path, 769, '.work-steps__list > li'), `${path} at 769px`).toBe('3');
    expect(await at(path, 1280, '.work-steps__list > li'), `${path} at 1280px`).toBe('3');
    expect(await at(path, 768, '.work-steps__list > li'), `${path} at 768px`).toBe('1+1+1');
    expect(await sideways(page)).toBeLessThanOrEqual(0);
  }
});

test('a state has one name and a symbol, on the card and on the page', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  // Japanese cards: symbol and the Japanese word; the symbol is not read out
  await page.goto('/works/');
  const jaStates = await page.locator('.card .state').allTextContents();
  expect(jaStates.map((s) => s.trim())).toEqual(['■ 完了', '◐ 進行中', '◐ 進行中', '◐ 進行中']);
  await expect(page.locator('.card .state > [aria-hidden="true"]')).toHaveCount(4);

  // English cards print the tag word of the Works page, and the whole line fits on one row
  await page.goto('/en/works/');
  await page.evaluate(() => document.fonts.ready);
  const cards = page.locator('a.card');
  await expect(cards).toHaveCount(4);
  const seen = [];
  for (const card of await cards.all()) {
    const meta = card.locator('.meta');
    await expect(meta).toHaveText(/^(■ Done|◐ WIP) · \d{4}\.\d{2}\.\d{2} updated$/);
    expect(await meta.evaluate((el) => el.getBoundingClientRect().height / parseFloat(getComputedStyle(el).lineHeight))).toBeLessThan(1.5);
    seen.push([await card.getAttribute('href'), (await card.locator('.state').textContent()).trim()]);
  }
  expect(seen.map(([, state]) => state)).toContain('◐ WIP');
  // …and the page of each work says the same in its tag
  for (const [href, state] of seen) {
    await page.goto(href);
    await expect(page.locator('.work-hero__state .tag')).toHaveText(state);
  }
});

test('step labels and the state tag: English words marked as English where the page is not', async ({ page }) => {
  await page.goto('/works/lpd8-dmx-kit/');
  await expect(page.locator('.work-steps__label')).toHaveText(['01 · Take apart', '02 · Understand', '03 · Remake']);
  for (const label of await page.locator('.work-steps__label').all()) await expect(label).toHaveAttribute('lang', 'en');
  await expect(page.locator('.work-hero__state .tag')).toHaveAttribute('lang', 'en');
  await expect(page.locator('.work-hero__state .tag')).toHaveClass(/tag--done/);
  await expect(page.locator('.work-steps__list h2')).toHaveText(['分解。', '理解。', '作り替え。']);

  await page.goto('/ko/works/bltouch-troubleshooting/');
  await expect(page.locator('.work-steps__label')).toHaveText(['01 · Take apart', '02 · Understand', '03 · Remake']);
  await expect(page.locator('.work-steps__label').first()).toHaveAttribute('lang', 'en');
  await expect(page.locator('.work-hero__state .tag')).toHaveAttribute('lang', 'en');
  await expect(page.locator('.work-hero__state .tag')).toHaveClass(/tag--wip/);

  // An English page says the step in its heading: the label is the number alone, and nothing needs a lang
  await page.goto('/en/works/lpd8-dmx-kit/');
  await expect(page.locator('.work-steps__label')).toHaveText(['01', '02', '03']);
  await expect(page.locator('.work-steps__list h2')).toHaveText(['Take it apart.', 'Understand it.', 'Remake it.']);
  await expect(page.locator('.work-steps [lang], .work-hero__state [lang]')).toHaveCount(0);
});

test('the Korean page has a way on: two buttons to the Japanese and English lists', async ({ page }) => {
  await page.goto('/ko/works/bltouch-troubleshooting/');
  const end = page.locator('section.work-others');
  await expect(end.locator('h2')).toHaveText('그 밖에 만든 것.');
  await expect(end).toContainText('아직 한국어판이 없습니다. 일본어와 영어로 볼 수 있습니다.');
  const buttons = end.locator('a.btn');
  await expect(buttons).toHaveCount(2);
  await expect(buttons.nth(0)).toHaveText('일본어로 보기');
  await expect(buttons.nth(0)).toHaveAttribute('href', '/works/');
  await expect(buttons.nth(0)).toHaveAttribute('hreflang', 'ja');
  await expect(buttons.nth(0)).toHaveClass(/btn--dark/);
  await expect(buttons.nth(1)).toHaveText('영어로 보기');
  await expect(buttons.nth(1)).toHaveAttribute('href', '/en/works/');
  await expect(buttons.nth(1)).toHaveAttribute('hreflang', 'en');
  await expect(buttons.nth(1)).toHaveClass(/btn--line/);
  for (const href of ['/works/', '/en/works/']) expect((await page.request.get(href)).ok(), href).toBe(true);
  // The breadcrumb says where "Works" leads
  const crumb = page.locator('.breadcrumb a[href="/works/"]');
  await expect(crumb).toHaveText('Works (ja)');
  await expect(crumb).toHaveAttribute('hreflang', 'ja');
  // No cards here: a Korean page shows no Japanese cards, and Japanese and English pages keep theirs
  await expect(end.locator('.card')).toHaveCount(0);
  await page.goto('/works/bltouch-troubleshooting/');
  await expect(page.locator('section.work-others .card')).toHaveCount(3);
  await expect(page.locator('.breadcrumb a[href="/works/"]')).toHaveText('Works');
});

test('card drawings carry no small labels; the hero drawing keeps them', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/works/');
  const shown = await page.evaluate(() => [...document.querySelectorAll('.card .art text')].filter((t) => getComputedStyle(t).display !== 'none').length);
  expect(shown).toBe(0);
  await page.goto('/works/lpd8-dmx-kit/');
  const hero = page.locator('.work-hero .art text');
  await expect(hero).toHaveCount(2);
  expect(await hero.first().evaluate((t) => getComputedStyle(t).display)).not.toBe('none');
  // "DMX" starts clear of the controller's right edge (x = 200)
  expect(await page.locator('.work-hero .art text', { hasText: 'DMX' }).evaluate((t) => Number(t.getAttribute('x')))).toBeGreaterThan(200);
});

test('the Works list points on to Research and the Log', async ({ page }) => {
  await page.goto('/works/');
  await expect(page.locator('.intro a[href="/research/"]')).toHaveText('Research');
  await expect(page.locator('.intro a[href="/log/"]')).toHaveText('Log');
  await page.goto('/en/works/');
  await expect(page.locator('.intro a[href="/en/research/"]')).toHaveText('Research');
  await expect(page.locator('.intro a[href="/log/"]')).toHaveAttribute('hreflang', 'ja');
  await expect(page.locator('.intro')).toContainText('(in Japanese)');
});

test('links inside the three steps lead to pages that exist', async ({ page, request }) => {
  await page.goto('/works/yunoxia-renewal/');
  const hrefs = await page.locator('.work-steps__text a').evaluateAll((links) => links.map((a) => a.getAttribute('href')));
  expect(hrefs).toEqual(['/log/2025-11-17-ux-ui/', '/log/2026-10-18-renewal-start/', '/log/']);
  for (const href of hrefs) expect((await request.get(href)).ok(), href).toBe(true);
});

test.describe('forced colours', () => {
  test.use({ forcedColors: 'active', colorScheme: 'dark' });
  test('cards have an edge and drawings use the system text colour', async ({ page }) => {
    // The PAPER theme chosen on a dark high-contrast system: ink strokes would be dark on the dark canvas
    await page.addInitScript(() => localStorage.setItem('theme', 'light'));
    await page.goto('/works/');
    const seen = await page.evaluate(() => {
      const probe = document.createElement('span');
      probe.style.color = 'CanvasText';
      document.body.append(probe);
      const canvasText = getComputedStyle(probe).color;
      probe.remove();
      const card = getComputedStyle(document.querySelector('.card'));
      const strokes = [...document.querySelectorAll('.card .art :is(path, rect, circle, line)')].map((el) => getComputedStyle(el).stroke);
      return { canvasText, border: `${card.borderTopWidth} ${card.borderTopStyle} ${card.borderTopColor}`, strokes: [...new Set(strokes)] };
    });
    expect(seen.border).toBe(`1px solid ${seen.canvasText}`);
    expect(seen.strokes).toEqual([seen.canvasText]);
  });
});
