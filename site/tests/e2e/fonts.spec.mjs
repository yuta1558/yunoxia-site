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

// The faces that hold Geist's place (global.css, top): Arial where there is one, Roboto on an Android phone
// What a stand-in face covers, as the browser writes it back: Basic Latin, Latin-1, the dashes, quotes and the ellipsis
const LATIN_RANGE = 'U+20-7E, U+A0-FF, U+2010-2026';

test("the faces that stand in for Geist are local, in the stacks, and have Geist's line box and width", async ({ page }) => {
  // The English pages' own text, by the weight it is set in (light headlines, regular text)
  const text = { 300: '', 400: '' };
  for (const path of ['/en/', '/en/works/', '/en/research/', '/en/about/']) {
    await page.goto(path);
    const found = await page.evaluate(() => {
      const out = { 300: '', 400: '' };
      const nodes = document.createTreeWalker(document.querySelector('main'), NodeFilter.SHOW_TEXT);
      for (let n = nodes.nextNode(); n; n = nodes.nextNode()) {
        const style = getComputedStyle(n.parentElement);
        if (style.fontWeight in out && /^.?Geist Variable/.test(style.fontFamily)) out[style.fontWeight] += n.data.replace(/[^\x20-\x7e]+/g, ' ') + ' ';
      }
      return out;
    });
    for (const weight in text) text[weight] += found[weight].replace(/\s+/g, ' ');
  }
  await page.evaluate(() => Promise.all([300, 400].map((weight) => document.fonts.load(`${weight} 1000px 'Geist Variable'`))));
  const { faces, stacks, geist } = await page.evaluate((text) => {
    const value = (rule, name) => rule.style.getPropertyValue(name);
    const span = document.createElement('span');
    span.style.cssText = 'position:absolute;white-space:nowrap;font-size:100px;letter-spacing:0;text-rendering:geometricPrecision';
    document.body.append(span);
    const width = (family, weight) => ((span.style.fontFamily = family), (span.style.fontWeight = weight), span.getBoundingClientRect().width);
    const faces = [...document.styleSheets]
      .flatMap((s) => [...s.cssRules])
      .filter((r) => r instanceof CSSFontFaceRule && /Geist Fallback/.test(value(r, 'font-family')))
      .map((r) => {
        const family = value(r, 'font-family').replace(/["']/g, '');
        const weight = value(r, 'font-weight') || '400';
        // Set in the stand-in and in Geist; null where this machine has none of the stand-in's fonts
        span.textContent = text[weight];
        const own = width(`'${family}', monospace`, weight);
        return {
          family,
          weight,
          src: value(r, 'src').replace(/["']/g, ''),
          range: value(r, 'unicode-range'),
          size: parseFloat(value(r, 'size-adjust')) / 100,
          ascent: parseFloat(value(r, 'ascent-override')) / 100,
          descent: parseFloat(value(r, 'descent-override')) / 100,
          gap: value(r, 'line-gap-override'),
          width: own === width('monospace', weight) ? null : own / width("'Geist Variable', monospace", weight),
        };
      });
    span.remove();
    const root = getComputedStyle(document.documentElement);
    const stack = (name) => root.getPropertyValue(name).replace(/["']/g, '').split(',').map((s) => s.trim());
    // Geist's own line box, read from the font the page has loaded
    const ink = document.createElement('canvas').getContext('2d');
    ink.font = "400 1000px 'Geist Variable'";
    const box = ink.measureText('Hx');
    return {
      faces,
      stacks: { sans: stack('--font-sans'), jp: stack('--font-jp') },
      geist: { ascent: box.fontBoundingBoxAscent / 1000, descent: box.fontBoundingBoxDescent / 1000 },
    };
  }, text);
  // No download; regular Roboto for the light face too (a phone need not have a light one by that name)
  expect(faces.map((f) => [f.family, f.weight, f.src])).toEqual([
    ['Geist Fallback', '400', 'local(Arial), local(Liberation Sans)'],
    ['Geist Fallback Roboto', '400', 'local(Roboto), local(Roboto-Regular)'],
    ['Geist Fallback Roboto', '300', 'local(Roboto), local(Roboto-Regular)'],
  ]);
  // Latin only: with another range a face stands in for nothing, and the width below would read as "no such font"
  for (const face of faces) expect(face.range, `${face.family} ${face.weight}: unicode-range`).toBe(LATIN_RANGE);
  // After the web fonts, before the system's own; the Japanese stack takes the Arial face only (see global.css)
  expect(stacks.sans.slice(-4)).toEqual(['Geist Fallback', 'Geist Fallback Roboto', 'system-ui', 'sans-serif']);
  expect(stacks.jp.slice(-3)).toEqual(['Geist Fallback', 'system-ui', 'sans-serif']);
  expect(text[300].length).toBeGreaterThan(300);
  expect(text[400].length).toBeGreaterThan(3000);
  for (const face of faces) {
    const name = `${face.family} ${face.weight}`;
    // The overrides are a share of the scaled size: scaled back they are Geist's ascent and descent, to the 0.1 % they are typed in
    expect(Math.abs(face.size * face.ascent - geist.ascent), `${name}: ascent`).toBeLessThan(0.0015);
    expect(Math.abs(face.size * face.descent - geist.descent), `${name}: descent`).toBeLessThan(0.0015);
    expect(face.gap, name).toBe('0%');
    // Arial and Roboto are within a few per cent of Geist: a scale outside that is a typing slip
    expect(face.size, `${name}: size-adjust`).toBeGreaterThan(0.99);
    expect(face.size, `${name}: size-adjust`).toBeLessThan(1.04);
    // Where the machine has the font (CI has Liberation Sans, a phone has Roboto), the text is as wide as in Geist, to 1 %
    if (face.width !== null) expect(Math.abs(face.width - 1), `${name}: width against Geist ${face.width}`).toBeLessThan(0.01);
  }
});

// On a Japanese page --font-sans has Zen Kaku second, and its Latin file is preloaded: it lands before Geist. A line
// of English then wraps in the stand-in, in Zen Kaku and in Geist, and what follows it moves twice (layout shift
// up to 0.11 at 768px on the 404 page). Its stack is the page's without Zen Kaku.
test('the English line of the Japanese 404 page never passes through Zen Kaku', async ({ page }) => {
  await page.goto('/no-such-page/');
  const { line, sans } = await page.evaluate(() => {
    const list = (value) => value.replace(/["']/g, '').split(',').map((s) => s.trim());
    return {
      line: list(getComputedStyle(document.querySelector('.missing__en')).fontFamily),
      sans: list(getComputedStyle(document.documentElement).getPropertyValue('--font-sans')),
    };
  });
  expect(sans).toContain('Zen Kaku Gothic New');
  expect(line).toEqual(sans.filter((family) => family !== 'Zen Kaku Gothic New'));
});

test('system fonts that stand in for the Japanese face are not set narrower than it', async ({ page }) => {
  await page.goto('/about/');
  const body = await page.evaluate(() => {
    const s = getComputedStyle(document.body);
    return { features: s.fontFeatureSettings, trim: s.textSpacingTrim };
  });
  expect(body).toEqual({ features: 'normal', trim: 'space-all' });
});
