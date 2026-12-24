// Reading pages: long tokens, tables, print, forced colours, the links on About and the English line on the 404 page.
import { readdirSync } from 'node:fs';
import { expect, test } from '@playwright/test';

const TOKEN = 'printer.configfile.settings.bltouch.sensor_pin_with_a_very_long_option_name';
const POST = '/log/2026-10-18-renewal-start/';
const RGB = { paperInk: 'rgb(18, 18, 17)', paperPen: 'rgb(31, 61, 255)' };

const pageWidth = (page) => page.evaluate(() => document.documentElement.scrollWidth);

test.describe('long tokens on a phone', () => {
  const cases = [
    ['/about/', '.prose > p'],
    ['/about/', '.prose li'],
    [POST, '.article-head h1'],
    [POST, '.breadcrumb [aria-current]'],
    [POST, '.sheet-strip > :last-child'],
    [POST, '.article-pager__title'],
    ['/log/', '.logs li a span'],
    ['/log/', '.intro'],
    ['/research/', '.prose h2'],
  ];
  for (const width of [320, 390]) {
    for (const [path, selector] of cases) {
      test(`${path} ${selector} wraps at ${width}`, async ({ page }) => {
        await page.setViewportSize({ width, height: 800 });
        await page.goto(path);
        await page.locator(selector).first().evaluate((el, token) => (el.textContent = token), TOKEN);
        expect(await pageWidth(page)).toBe(width);
      });
    }
  }

  test('a contents row and a code block inside a list item do not widen the page', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    await page.goto(POST);
    await page.evaluate((token) => {
      const body = document.querySelector('.article-body');
      body.insertAdjacentHTML('afterbegin', `<ul><li><pre><code>${token}${token}</code></pre></li></ul>`);
      body.insertAdjacentHTML('beforebegin', `<aside class="toc"><nav><a href="#x"><span>01</span>${token}</a></nav></aside>`);
    }, TOKEN);
    expect(await pageWidth(page)).toBe(390);
  });

  test('cards and the top page keep their own line breaks', async ({ page }) => {
    await page.goto('/');
    expect(await page.locator('.card').first().evaluate((el) => getComputedStyle(el).overflowWrap)).toBe('normal');
  });
});

test('a wide table scrolls in its own box on a phone and keeps its words whole', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto('/about/');
  const box = await page.evaluate(() => {
    const row = (tag, cells) => `<tr>${cells.map((c) => `<${tag}>${c}</${tag}>`).join('')}</tr>`;
    document.querySelector('.prose').insertAdjacentHTML(
      'beforeend',
      `<table><thead>${row('th', ['Setting', 'Before', 'After', 'Unit', 'Nozzle', 'Result'])}</thead><tbody>${row('td', ['sensor_pin_up_mode', '0.6180', '0.2000', 'mm³/s', 'brass', 'stable'])}</tbody></table>`,
    );
    const table = document.querySelector('.prose table');
    return { client: table.clientWidth, scroll: table.scrollWidth, page: document.documentElement.scrollWidth, wrap: getComputedStyle(table.querySelector('td')).overflowWrap };
  });
  expect(box.page).toBe(320);
  expect(box.scroll).toBeGreaterThan(box.client);
  expect(box.wrap).toBe('break-word');
});

test('contents rows are at least 44px tall', async ({ page }) => {
  await page.goto(POST);
  const height = await page.evaluate(() => {
    document.querySelector('.article-body').insertAdjacentHTML('beforebegin', '<aside class="toc"><nav><a href="#x"><span>01</span>Row</a></nav></aside>');
    return document.querySelector('.toc a').getBoundingClientRect().height;
  });
  expect(height).toBeGreaterThanOrEqual(44);
});

test('list dashes are drawn but not read aloud', async ({ page }) => {
  await page.goto('/about/');
  expect(await page.locator('.prose li').first().evaluate((el) => getComputedStyle(el, '::before').content)).toBe('"—" / ""');
  expect(await page.locator('.prose ul').first().ariaSnapshot()).not.toContain('—');
});

for (const theme of ['light', 'dark']) {
  test(`print from the ${theme} theme is ink on paper, without the controls`, async ({ page }) => {
    await page.addInitScript((t) => localStorage.setItem('theme', t), theme);
    await page.goto('/works/lpd8-dmx-kit/');
    await page.emulateMedia({ media: 'print' });
    // Colours have a transition: wait for the final value
    await expect(page.locator('body')).toHaveCSS('color', RGB.paperInk);
    await expect(page.locator('.work-steps')).toHaveCSS('color', RGB.paperInk);
    await expect(page.locator('.work-steps__label').first()).toHaveCSS('color', RGB.paperPen);
    for (const hidden of ['.site-header nav', '.foot-controls']) await expect(page.locator(hidden).first()).toBeHidden();
    await expect(page.locator('.site-header .brand')).toBeVisible();

    await page.goto(POST);
    await expect(page.locator('.article-body')).toHaveCSS('color', RGB.paperInk);
    await expect(page.locator('.article-pager')).toBeHidden();
  });
}

test('forced colours keep the heavy rules', async ({ page }) => {
  await page.emulateMedia({ forcedColors: 'active', reducedMotion: 'reduce' });
  await page.goto('/works/lpd8-dmx-kit/');
  const [rule, ground] = await page
    .locator('.rule-draw')
    .first()
    .evaluate((el) => [getComputedStyle(el, '::before').backgroundColor, getComputedStyle(document.body).backgroundColor]);
  expect(rule).not.toBe(ground);
});

for (const [path, links] of [
  ['/about/', ['/works/', '/works/bltouch-troubleshooting/', '/research/', '/works/hevort-lite/', '/en/', '/ko/works/bltouch-troubleshooting/']],
  ['/en/about/', ['/en/works/', '/en/works/bltouch-troubleshooting/', '/en/research/', '/en/works/hevort-lite/', '/', '/ko/works/bltouch-troubleshooting/']],
]) {
  test(`${path} links its claims to their proof`, async ({ page, request }) => {
    await page.goto(path);
    const hrefs = await page.locator('main a[href^="/"]').evaluateAll((as) => as.map((a) => a.getAttribute('href')));
    expect(hrefs).toEqual(links);
    for (const href of hrefs) expect((await request.get(href)).status(), href).toBe(200);
  });
}

// The HevORT-lite Work says the machine was designed and built by someone else and that the owner modifies it.
// About may name it as proof of modifying only.
for (const [path, href, modifying, building] of [
  ['/about/', '/works/hevort-lite/', '改造', '自作'],
  ['/en/about/', '/en/works/hevort-lite/', 'Modifying', 'building'],
]) {
  test(`${path} names HevORT-lite behind modifying, not behind building`, async ({ page }) => {
    await page.goto(path);
    const [before, after] = (await page.locator(`main li:has(a[href="${href}"])`).innerText()).split('HevORT-lite');
    expect(before).toContain(modifying);
    expect(before).not.toContain(building);
    expect(after).toContain(building);
  });
}

// About says which pages of this site are in Korean ("only", "so far"). It speaks of the page: the Work itself says
// its Korean version (of the guide) is still being made. A second file here needs both sentences rewritten.
test('About names every page that is in Korean, and calls it a page', async ({ page }) => {
  const slugs = readdirSync('src/content/ko/works').filter((f) => f.endsWith('.md')).map((f) => f.replace(/\.md$/, ''));
  expect(slugs).toEqual(['bltouch-troubleshooting']);
  for (const [path, words] of [
    ['/about/', /韓国語のページは、いまのところ.+だけです。/],
    ['/en/about/', /One page is also in Korean so far: /],
  ]) {
    await page.goto(path);
    const sentence = page.locator('main p:has(a[hreflang="ko"])');
    await expect(sentence).toContainText(words);
    expect(await sentence.locator('a[hreflang="ko"]').evaluateAll((as) => as.map((a) => a.getAttribute('href')))).toEqual(slugs.map((slug) => `/ko/works/${slug}/`));
  }
});

// 「180 mm 角クラス」: 180 mm on a side. "180 mm square" beside the unit reads as an area.
test('the English HevORT-lite page gives the build class as a side length, on one line', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto('/en/works/hevort-lite/');
  await page.evaluate(() => document.fonts.ready);
  const description = await page.locator('meta[name="description"]').getAttribute('content');
  const spec = page.locator('.specs .desc').first();
  // The spec line holds the dimension together with no-break spaces: compare with plain ones
  for (const text of [description, (await spec.innerText()).replaceAll('\u00a0', ' ')]) {
    expect(text).toContain('180 × 180 mm class');
    expect(text).not.toContain('mm square');
  }
  // "180 × 180 mm" is one piece: no line of the phone layout ends inside it
  const lines = await spec.evaluate((el, piece) => {
    const start = el.textContent.replaceAll('\u00a0', ' ').indexOf(piece);
    const end = start + piece.length;
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const bottoms = new Set();
    let seen = '';
    while (walker.nextNode()) {
      const node = walker.currentNode;
      for (let i = 0; i < node.length; i++) {
        const at = seen.length + i;
        if (at < start || at >= end || !node.data[i].trim()) continue;
        const range = document.createRange();
        range.setStart(node, i);
        range.setEnd(node, i + 1);
        bottoms.add(Math.round(range.getBoundingClientRect().bottom));
      }
      seen += node.data;
    }
    return start < 0 ? 0 : bottoms.size;
  }, '180 × 180 mm');
  expect(lines).toBe(1);
});

test('the 404 page has a way back in English', async ({ page }) => {
  const res = await page.goto('/en/no-such-page/');
  expect(res?.status()).toBe(404);
  const line = page.locator('main p[lang="en"]');
  await expect(line).toContainText("This layer isn't printed yet.");
  await expect(line.getByRole('link', { name: 'English top page' })).toHaveAttribute('href', '/en/');
  await expect(line.getByRole('link', { name: 'see the work' })).toHaveAttribute('href', '/en/works/');
});
