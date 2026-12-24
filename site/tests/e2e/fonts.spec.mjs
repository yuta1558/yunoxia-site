// What the browser fetches and keeps still while the web fonts arrive (src/styles/global.css, layouts/Base.astro).
import { test, expect } from '@playwright/test';

const JA = ['/', '/works/', '/works/bltouch-troubleshooting/', '/research/', '/log/', '/log/2026-10-18-renewal-start/', '/about/', '/no-such-page/'];
const OTHER = ['/en/', '/en/works/', '/en/research/', '/en/about/', '/ko/works/bltouch-troubleshooting/'];
const isFont = (url) => /\.woff2?(\?|$)/.test(url);

// Every font file the page asks for, once it has settled
async function fontsOf(page, path) {
  const urls = [];
  page.on('request', (r) => isFont(r.url()) && urls.push(new URL(r.url()).pathname));
  await page.goto(path, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  return urls;
}

for (const path of JA) {
  test(`${path}: the Latin letters of the Japanese face are preloaded, and fetched once`, async ({ page }) => {
    const urls = await fontsOf(page, path);
    const preload = page.locator('link[rel="preload"][as="font"]');
    await expect(preload).toHaveCount(1);
    await expect(preload).toHaveAttribute('crossorigin', /^(anonymous)?$/);
    const href = await preload.getAttribute('href');
    expect(urls.filter((u) => u === href)).toHaveLength(1);
    // The file is the one the stylesheet names, and the page draws with it: no second copy, no unused preload
    const face = await page.evaluate((file) => {
      const rules = [...document.styleSheets].flatMap((s) => [...s.cssRules]).filter((r) => r instanceof CSSFontFaceRule);
      const rule = rules.find((r) => r.style.getPropertyValue('src').includes(file));
      return rule && { family: rule.style.getPropertyValue('font-family').replace(/["']/g, ''), weight: rule.style.getPropertyValue('font-weight') };
    }, href.split('/').pop());
    expect(face).toEqual({ family: 'Zen Kaku Gothic New', weight: '400' });
    const drawn = await page.evaluate(() => [...document.fonts].some((f) => f.status === 'loaded' && f.weight === '400' && /Zen Kaku/.test(f.family) && /U\+0{0,4}-0*FF\b/i.test(f.unicodeRange)));
    expect(drawn).toBe(true);
  });
}

for (const path of OTHER) {
  test(`${path}: no font is preloaded outside the Japanese pages`, async ({ page }) => {
    await page.goto(path);
    await expect(page.locator('link[rel="preload"][as="font"]')).toHaveCount(0);
  });
}

for (const path of [...JA, ...OTHER]) {
  test(`${path}: visually hidden text asks for no web font`, async ({ page }) => {
    await page.goto(path);
    const asking = await page.locator('.sr-only').evaluateAll((els) =>
      els
        .flatMap((e) => [e, ...e.querySelectorAll('*')])
        .filter((e) => /Zen Kaku|Geist|Pretendard/.test(getComputedStyle(e).fontFamily))
        .map((e) => `${e.localName}: ${e.textContent.trim()}`),
    );
    expect(asking).toEqual([]);
  });
}

test('/research/: weight 700 is for the top h1 only, so Research downloads none', async ({ page }) => {
  expect((await fontsOf(page, '/research/')).filter((u) => /-700-/.test(u))).toEqual([]);
});

test('system fonts that stand in for the Japanese face are not set narrower than it', async ({ page }) => {
  await page.goto('/about/');
  const body = await page.evaluate(() => {
    const s = getComputedStyle(document.body);
    return { features: s.fontFeatureSettings, trim: s.textSpacingTrim };
  });
  expect(body).toEqual({ features: 'normal', trim: 'space-all' });
});
