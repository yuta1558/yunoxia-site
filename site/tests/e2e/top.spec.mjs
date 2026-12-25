// The top page (/ and /en/): a subject on the first screen, the research proof in one band, an ending on the person.
import { test, expect } from '@playwright/test';

const TOPS = [
  { lang: 'ja', path: '/', research: '/research/', about: '/about/', official: '公式設定の' },
  { lang: 'en', path: '/en/', research: '/en/research/', about: '/en/about/', official: 'official' },
];

// Numbers written in a text: "7,000", "2.5", "84.9", "20"
const NUM = String.raw`\d+(?:[.,]\d+)*`;
const numbersIn = (text) => text.match(new RegExp(NUM, 'g')) ?? [];
// A number of the band's text together with what it counts, so the unit and the condition are compared too.
// Japanese: the kanji after the number (「7,000 件」, 「8 割超」), a chain as one piece (「34 件中 20 件」,
// 「2026 年 7 月時点」), and a name written right before it (「Prusa 34 件中 20 件」).
// English: "2.5×", "80%", "20 of 34 Prusa" (the name after the count), and a month before a year ("July 2026").
const JA_COUNT = String.raw`${NUM} ?\p{Script=Han}+`;
const RUNS = {
  ja: new RegExp(String.raw`(?:[A-Za-z]+ )?${JA_COUNT}(?: ?${JA_COUNT})*|${NUM}`, 'gu'),
  en: new RegExp(String.raw`(?:[A-Z][a-z]+ (?=\d{4}(?!\d)))?${NUM}(?:[×%]| of ${NUM}(?: [A-Z][a-z]+)?)?`, 'g'),
};
// A reading sets its unit beside the number (「84.9 → 57.7 分」, 「220 °C」), and Research writes it the same way.
// Two units are symbols on the tile and words in the Research text.
const AS_RESEARCH_WRITES = {
  ja: { '+': (n) => `${n} 件を超える`, '×': (n) => `${n} 倍` },
  en: { '+': (n) => `more than ${n}`, '×': (n) => `${n}×` },
};
const escapeRe = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// The piece stands by itself in the text: its first or last number is not part of a longer one
const holds = (text, piece) => new RegExp(`(?<![\\d.,])${escapeRe(piece)}(?!\\d|[.,]\\d)`).test(text);
// Lines each element's text takes, from its height: a block or an inline-block has one client rect however many lines it holds
const lineCounts = (locator) => locator.evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().height / parseFloat(getComputedStyle(el).lineHeight))));

for (const { lang, path, research, about, official } of TOPS) {
  test.describe(`top page ${path}`, () => {
    // Reduced motion keeps the page still (static drawing, no reveal), so positions can be measured
    test.describe('layout', () => {
      test.use({ reducedMotion: 'reduce' });

      for (const [width, height] of [[390, 844], [1280, 720]]) {
        test(`${width}x${height}: the motto, a lead that names the subject and the button are on the first screen`, async ({ page }) => {
          await page.setViewportSize({ width, height });
          await page.goto(path);
          await page.evaluate(() => document.fonts.ready);
          const lead = page.locator('.hero__lead');
          await expect(lead).toHaveCount(1);
          await expect(lead).toContainText(lang === 'ja' ? 'ゆー' : 'Yu');
          await expect(lead).toContainText('3D');
          // The lead is a paragraph of its own: the scene recolours the spans of the h1
          expect(await lead.evaluate((el) => el.tagName)).toBe('P');
          await expect(page.locator('.hero h1 .hero__lead')).toHaveCount(0);
          const box = async (sel) => page.locator(sel).first().boundingBox();
          const [h1, p, btn] = [await box('.hero h1'), await box('.hero__lead'), await box('.hero .btn')];
          expect(h1.y + h1.height).toBeLessThanOrEqual(p.y + 1);
          expect(p.y + p.height).toBeLessThanOrEqual(btn.y);
          expect(btn.y + btn.height, 'button bottom').toBeLessThanOrEqual(height);
          // Two lines at every width, whatever font is in use: the line count must not hang on a font swap (CLS)
          expect(await lead.locator('span').evaluateAll((els) => els.map((e) => getComputedStyle(e).display))).toEqual(['block', 'block']);
          expect(await lineCounts(lead.locator('span'))).toEqual([1, 1]);
          // The small labels keep clear of the button
          const sheet = await box('.hero__sheet');
          expect(sheet.y - (btn.y + btn.height)).toBeGreaterThanOrEqual(12);
        });
      }

      test('while the scene marks a step, only the lines of the motto change colour', async ({ page }) => {
        await page.goto(path);
        const colours = () =>
          page.evaluate(() => ({
            h1: [...document.querySelectorAll('.hero h1 span')].map((s) => getComputedStyle(s).color),
            lead: [...document.querySelectorAll('.hero__lead span')].map((s) => getComputedStyle(s).color),
          }));
        const still = await colours();
        // The scene sets data-phase on the hero (scene.ts); under reduced motion it never runs, so set it by hand
        await page.locator('.hero').evaluate((el) => (el.dataset.phase = '2'));
        await expect.poll(async () => (await colours()).h1[1]).toBe(still.h1[2]);
        const marked = await colours();
        expect(marked.h1[2]).toBe(still.h1[0]);
        expect(marked.lead).toEqual(still.lead);
        expect(new Set(marked.lead)).toEqual(new Set([still.h1[0]]));
      });

      test('a phone on its side shows the words beside the drawing', async ({ page }) => {
        await page.setViewportSize({ width: 667, height: 375 });
        await page.goto(path);
        const art = await page.locator('.hero__art').boundingBox();
        const h1 = await page.locator('.hero h1').boundingBox();
        const btn = await page.locator('.hero .btn').boundingBox();
        expect(art.x + art.width).toBeLessThanOrEqual(h1.x + 1);
        expect(btn.y + btn.height, 'button bottom').toBeLessThanOrEqual(375);
        expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
      });

      for (const width of [320, 360]) {
        test(`no sideways scroll at ${width}px, and no phrase of the statement runs out of the band`, async ({ page }) => {
          await page.setViewportSize({ width, height: 740 });
          await page.goto(path);
          await page.evaluate(() => document.fonts.ready);
          expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
          const out = await page.evaluate(() => {
            const band = document.querySelector('.dark').getBoundingClientRect();
            return [...document.querySelectorAll('.statement span')].filter((s) => s.getBoundingClientRect().right > band.right + 0.5).map((s) => s.textContent);
          });
          expect(out).toEqual([]);
          // A line breaks only between phrases: no phrase is broken inside, and a particle is never a phrase
          // of its own (「でも、」 stays with its noun, or it stands alone on a line of a narrow phone)
          const phrases = page.locator('.statement span:not(:has(span))');
          for (const [i, lines] of (await lineCounts(phrases)).entries()) expect(lines, await phrases.nth(i).textContent()).toBe(1);
          if (lang === 'ja') expect(await phrases.allTextContents()).toEqual(expect.arrayContaining(['同じ', 'フィラメントでも、']));
        });
      }

      test('the sheet label is a sheet number, and the dimension text of the drawing shows only where it can be read', async ({ page }) => {
        await page.setViewportSize({ width: 390, height: 844 });
        await page.goto(path);
        await expect(page.locator('.hero__sheet')).toHaveText(/^Sheet 01 \/ \d{2}$/);
        // One count for both labels (lib/sheet.mjs): the hero's number and total are the footer's
        const hero = (await page.locator('.hero__sheet').textContent()).trim().toUpperCase();
        await expect(page.locator('.foot-sheet')).toContainText(`${hero} · REV`);
        await expect(page.locator('.top-scene__fallback')).toBeVisible();
        await expect(page.locator('.top-scene__fallback text')).toBeHidden();
        // The dimension line stays (a vertical line has no width, so measure its height)
        const dim = await page.locator('.top-scene__fallback line.dim').first().evaluate((el) => ({ display: getComputedStyle(el).display, height: el.getBoundingClientRect().height }));
        expect(dim.display).not.toBe('none');
        expect(dim.height).toBeGreaterThan(50);
        await page.setViewportSize({ width: 1280, height: 800 });
        await expect(page.locator('.top-scene__fallback text')).toBeVisible();
      });

      test('the short text of every section head starts at the same x', async ({ page }) => {
        await page.setViewportSize({ width: 1280, height: 800 });
        await page.goto(path);
        // The labels are measured in the web font, not in whatever stands in before it arrives
        await page.evaluate(() => document.fonts.ready);
        const heads = await page.locator('main .section-head').evaluateAll((els) =>
          els.map((el) => {
            const btn = el.querySelector(':scope > .btn');
            return {
              left: Math.round(el.querySelector(':scope > p').getBoundingClientRect().left),
              // the action's column as laid out (the third track), and the button in it
              column: parseFloat(getComputedStyle(el).gridTemplateColumns.split(' ')[2]),
              button: btn.getBoundingClientRect().width,
              label: btn.textContent.trim(),
            };
          }),
        );
        expect(heads.length).toBe(4);
        // The cause first: a column stands at its floor (global.css) while its button is narrower than it;
        // a label as wide as its column has pushed the column out, and the text beside it with it.
        // Room means more than browsers differ by: with hinted glyphs, as CI's Chromium draws them, a label
        // of 17 letters is 2.3 px wider than with fractional widths, and the face that stands in until the
        // web font arrives is 1.3 px wider.
        for (const h of heads) expect(h.column - h.button, `「${h.label}」 leaves room in its column`).toBeGreaterThan(4);
        const lefts = heads.map((h) => h.left);
        expect(new Set(lefts).size, `left edges ${lefts.join(', ')}`).toBe(1);
      });

      for (const width of [320, 390, 1280]) {
        test(`${width}px: a number in a reading stays on one line with its unit or counter`, async ({ page }) => {
          await page.setViewportSize({ width, height: 800 });
          await page.goto(path);
          const runs = await page.locator('.specs .desc .nw').evaluateAll((els) => els.map((e) => ({ text: e.textContent, lines: e.getClientRects().length })));
          if (lang === 'ja') expect(runs.map((r) => r.text)).toEqual(expect.arrayContaining(['2026 年 7 月時点', '34 件中 20 件', '8 割超']));
          for (const r of runs) expect(r.lines, r.text).toBe(1);
        });
      }
    });

    test('one band holds the claim, its four readings and the way to Research, in that order', async ({ page }) => {
      await page.goto(path);
      await expect(page.locator('main h1')).toHaveCount(1);
      // Works, Research, Log, the person: no separate section for the numbers
      await expect(page.locator('main h2')).toHaveCount(4);
      await expect(page.locator('.specs')).toHaveCount(1);
      await expect(page.locator('.dark .specs > div')).toHaveCount(4);
      const order = await page.evaluate(() => {
        const band = document.querySelector('.dark');
        const pos = (sel) => [...band.querySelectorAll('*')].indexOf(band.querySelector(sel));
        return [pos('.statement'), pos('.xray'), pos('.specs'), pos('h2'), pos('a.btn')];
      });
      expect(order.every((n) => n >= 0)).toBe(true);
      expect([...order].sort((a, b) => a - b)).toEqual(order);
      await expect(page.locator('.dark a.btn')).toHaveAttribute('href', research);
      // The condition of the fact: what differs is the official setting
      await expect(page.locator('.statement')).toContainText(official);
      if (lang === 'ja') {
        // A seam between two phrases keeps the space between Japanese text and a number
        expect(await page.locator('.statement').evaluate((el) => el.textContent.replace(/\s+/g, ' ').trim())).toContain('最大体積流量は 2.5 倍までずれる。');
      }
    });

    test('a term of the band is known when the reader meets it', async ({ page }) => {
      await page.goto(path);
      // 「方言」 / "dialect" is the research's own word: the first time the band uses it, it says whose
      // (the readings come before the line that does, so they name the four publishers as the band already has)
      const band = await page.locator('.dark').evaluate((el) => el.textContent.replace(/\s+/g, ' '));
      const first = band.search(/方言|dialect/i);
      expect(first).toBeGreaterThan(0);
      expect(band.slice(0, first)).toMatch(/(?:スライサーの|slicer )$/);
      const nozzle = page.locator('.dark .specs .desc').nth(2);
      await expect(nozzle).toContainText(lang === 'ja' ? '系統をまたいで' : 'across sources');
      await expect(page.locator('.dark .specs .desc').first()).toContainText(lang === 'ja' ? '4 系統' : 'four sources');
    });

    test('the label of a reading is English on every page, and says so where the page is not', async ({ page }) => {
      await page.goto(path);
      const labels = await page.locator('.specs dt').evaluateAll((els) => els.map((e) => e.closest('[lang]').lang));
      expect(labels).toEqual(['en', 'en', 'en', 'en']);
    });

    test('every number in the band is on the Research page of the same language, with its unit and what it counts', async ({ page, request }) => {
      await page.goto(path);
      const squash = (text) => text.replace(/\s+/g, ' ').trim();
      const html = await (await request.get(research)).text();
      // The text of the Research page as written: a number and its unit stay together across the spans that keep them on one line
      const researchText = squash(
        await page.evaluate((source) => {
          const main = new DOMParser().parseFromString(source, 'text/html').querySelector('main');
          for (const el of main.querySelectorAll('script, style')) el.remove();
          return main.textContent;
        }, html),
      );
      // The four readings: each number with the unit set beside it (a from → to pair is two numbers with one unit)
      const readings = await page.locator('.dark .specs > div').evaluateAll((els) => els.map((el) => ({ value: el.querySelector('.num').textContent, unit: el.querySelector('.unit')?.textContent ?? '' })));
      expect(readings).toHaveLength(4);
      for (const { value, unit } of readings) {
        expect(unit, `${value} has a unit`).not.toBe('');
        const written = AS_RESEARCH_WRITES[lang][unit] ?? ((n) => `${n} ${unit}`);
        for (const n of numbersIn(value)) expect(holds(researchText, written(n)), `「${written(n)}」 (reading ${value} ${unit}) is on ${research}`).toBe(true);
      }
      // The statement and the text of each reading: every number with what it counts (RUNS, above)
      const texts = (await page.locator('.dark .statement, .dark .specs .desc').allTextContents()).map(squash);
      expect(texts).toHaveLength(5);
      const pieces = texts.flatMap((text) => text.match(RUNS[lang]) ?? []);
      // No number of the band escapes the comparison
      expect(pieces.flatMap(numbersIn)).toEqual(texts.flatMap(numbersIn));
      for (const piece of new Set(pieces)) expect(holds(researchText, piece), `「${piece}」 is on ${research}`).toBe(true);
    });

    test('the page ends on the person: a section after the Log list leads to About', async ({ page }) => {
      await page.goto(path);
      const last = page.locator('main > section').last();
      await expect(last.locator('h2')).toHaveCount(1);
      await expect(last.locator('a.btn')).toHaveAttribute('href', about);
      await expect(page.locator(`main a[href="${about}"]`)).toHaveCount(1);
      // The Log list keeps the shape the Function on / and /en/ rewrites, and is not the closing section
      await expect(last.locator('ul.logs')).toHaveCount(0);
      await expect(page.locator('main ul.logs')).toHaveCount(1);
      const rows = page.locator('main ul.logs > li > a');
      expect(await rows.count()).toBeGreaterThan(0);
      expect(await rows.count()).toBeLessThanOrEqual(3);
      await expect(rows.first().locator('time.meta')).toHaveCount(1);
      await expect(rows.first().locator('span[lang="ja"]')).toHaveCount(1);
    });

    test('three works by rule, and a description that names the subject', async ({ page }) => {
      await page.goto(path);
      const hrefs = await page.locator('main .cards > li > a').evaluateAll((els) => els.map((a) => a.getAttribute('href')));
      expect(hrefs).toHaveLength(3);
      // A work about this site comes after every other work (lib/top-works.mjs); there are three others today
      expect(hrefs.filter((h) => h.includes('yunoxia-renewal'))).toEqual([]);
      const description = await page.locator('meta[name="description"]').getAttribute('content');
      expect(description).toContain('3D');
      // The research is named as the Research page names it: filament profiles (設定), converted between slicers
      expect(description).toContain(lang === 'ja' ? 'フィラメント設定' : 'filament profiles');
      expect(description).not.toMatch(/slicer profiles/i);
      expect(await page.locator('meta[property="og:description"]').getAttribute('content')).toBe(description);
      // The motto is the title; the description does not say it again
      const title = await page.title();
      const motto = title.split('—')[1].trim();
      expect(description).not.toContain(motto);
    });

    for (const theme of ['light', 'dark']) {
      test(`the readings stack in on the band and end on their written values (${theme})`, async ({ page }) => {
        await page.addInitScript((t) => localStorage.setItem('theme', t), theme);
        await page.setViewportSize({ width: 1280, height: 700 });
        await page.goto(path);
        const items = page.locator('.dark .specs > div');
        await expect(items.first()).toHaveAttribute('data-reveal', 'pending');
        const written = await page.locator('.dark .specs .num').evaluateAll((els) => els.map((e) => e.textContent));
        await page.locator('.dark .specs').scrollIntoViewIfNeeded();
        for (const i of [0, 1, 2, 3]) await expect(items.nth(i)).toHaveAttribute('data-reveal', 'in');
        // Count-up (読む) ends on the written value; a from → to pair is never counted
        for (const [i, v] of written.entries()) await expect(page.locator('.dark .specs .num').nth(i)).toHaveText(v);
        await expect.poll(() => items.last().evaluate((el) => getComputedStyle(el).opacity)).toBe('1');
        // Drawn rule (引く) ends at full width
        await expect.poll(() => items.last().evaluate((el) => new DOMMatrix(getComputedStyle(el, '::before').transform).a)).toBe(1);
        // On the band: rule and numerals in the band's ink, label, unit and text in its muted colour
        const c = await page.evaluate(() => {
          const cs = (sel, pseudo) => getComputedStyle(document.querySelector(sel), pseudo);
          return {
            bandInk: cs('.dark').color,
            bandMuted: cs('.dark .section-head p').color,
            num: cs('.dark .specs .num').color,
            rule: cs('.dark .specs > div', '::before').backgroundColor,
            label: cs('.dark .specs dt').color,
            unit: cs('.dark .specs .unit').color,
            desc: cs('.dark .specs .desc').color,
          };
        });
        expect(c.num).toBe(c.bandInk);
        expect(c.rule).toBe(c.bandInk);
        expect([c.label, c.unit, c.desc]).toEqual([c.bandMuted, c.bandMuted, c.bandMuted]);
      });
    }

    test.describe('reduced motion', () => {
      test.use({ reducedMotion: 'reduce' });
      test('nothing waits to be revealed: the readings are in their final state at once', async ({ page }) => {
        await page.setViewportSize({ width: 1280, height: 700 });
        await page.goto(path);
        await page.waitForLoadState('load');
        expect(await page.locator('[data-reveal]').count()).toBe(0);
        const state = await page.locator('.dark .specs > div').evaluateAll((els) =>
          els.map((el) => ({ opacity: getComputedStyle(el).opacity, rule: getComputedStyle(el, '::before').transform, num: el.querySelector('.num').textContent })),
        );
        expect(state.map((s) => s.opacity)).toEqual(['1', '1', '1', '1']);
        expect(state.map((s) => s.rule)).toEqual(['none', 'none', 'none', 'none']);
        expect(state.map((s) => s.num)).toEqual(['7,000', '2.5', '220', '84.9 → 57.7']);
      });
    });
  });
}
