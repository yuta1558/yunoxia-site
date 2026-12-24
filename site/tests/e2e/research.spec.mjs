// The Research page: figures that can be read, headline breaks, and a way on at the end.
import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';

const density = JSON.parse(readFileSync('src/research/data/profile-density.json', 'utf8'));
const counts = Object.values(density.sources).flatMap((s) => s.cells.map((c) => c[2]));
const max = Math.max(...counts);

const PAGES = [
  { path: '/research/', links: ['/works/', '/about/'], nav: '次に読む', finding: '同じ温度帯でも流量の設定は大きく散らばり', method: '継承を解決して' },
  { path: '/en/research/', links: ['/en/works/', '/en/about/'], nav: 'Read next', finding: 'Flow settings spread widely', method: 'with inheritance resolved' },
];

for (const { path, links, nav, finding, method } of PAGES) {
  test(`${path}: ends with two links, and both open`, async ({ page, request }) => {
    await page.goto(path);
    const cards = page.getByRole('navigation', { name: nav }).getByRole('link');
    await expect(cards).toHaveCount(2);
    const hrefs = await cards.evaluateAll((els) => els.map((a) => a.getAttribute('href')));
    expect(hrefs).toEqual(links);
    for (const href of hrefs) expect((await request.get(href)).status(), href).toBe(200);
  });

  test(`${path}: every section can be linked to`, async ({ page }) => {
    await page.goto(path);
    const ids = await page.locator('main h2').evaluateAll((els) => els.map((e) => e.id));
    expect(ids).toEqual(['method', 'findings', 'verification', 'next']);
  });

  test(`${path}: figures are numbered in order, with the caption below`, async ({ page }) => {
    await page.goto(path);
    const figures = page.locator('main figure');
    const n = await figures.count();
    expect(n).toBeGreaterThanOrEqual(3);
    for (let i = 0; i < n; i++) {
      const caption = figures.nth(i).locator('> figcaption:last-child');
      await expect(caption).toHaveCount(1);
      await expect(caption.locator('.meta').first()).toHaveText(`FIG. ${i + 1}`);
    }
  });

  test(`${path}: the density caption gives the finding before the method`, async ({ page }) => {
    await page.goto(path);
    const text = await page.locator('.density figcaption').innerText();
    expect(text).toContain(finding);
    expect(text).toContain(method);
    expect(text.indexOf(finding)).toBeLessThan(text.indexOf(method));
  });

  for (const theme of ['light', 'dark']) {
    test(`${path}: the density key uses the colours of the cells (${theme})`, async ({ page }) => {
      await page.addInitScript((t) => localStorage.setItem('theme', t), theme);
      await page.goto(path);
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
      const key = await page.locator('.density .key .step').evaluateAll((els) =>
        els.map((e) => {
          const cs = getComputedStyle(e.querySelector('rect'));
          return { n: Number(e.textContent.replace(/\D/g, '')), fill: cs.fill, opacity: Number(cs.fillOpacity) };
        }),
      );
      expect(key.map((k) => k.n)).toEqual([1, 10, 100, max]);
      const cells = await page.locator('.density .panel rect').evaluateAll((els) =>
        els.map((e) => ({ fill: getComputedStyle(e).fill, opacity: Number(getComputedStyle(e).fillOpacity) })),
      );
      expect(cells).toHaveLength(counts.length);
      const fills = new Set([...cells, ...key].map((c) => c.fill));
      expect(fills.size).toBe(1);
      // Drawn in the order of the data: the cells holding 1, 10, 100 or the maximum match the key
      for (const { n, opacity } of key) {
        const i = counts.indexOf(n);
        if (i >= 0) expect(cells[i].opacity, `cell of ${n}`).toBeCloseTo(opacity, 3);
      }
      expect(key.at(-1).opacity).toBe(1);
    });
  }

  test(`${path}: a screen reader hears the fullest cell of each panel`, async ({ page }) => {
    await page.goto(path);
    const labels = await page.locator('.density .panel svg').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')));
    const sources = Object.values(density.sources);
    expect(labels).toHaveLength(sources.length);
    sources.forEach((s, k) => {
      const [i, j, n] = s.cells.reduce((a, c) => (c[2] > a[2] ? c : a));
      const temp = density.x.min + (i * (density.x.max - density.x.min)) / density.x.bins;
      const flow = (j * density.y.max) / density.y.bins;
      for (const v of [temp, flow, n]) expect(labels[k]).toMatch(new RegExp(`(^|\\D)${v}(\\D|$)`));
    });
  });

  for (const width of [320, 390, 768, 1280]) {
    test(`${path}: axis text is readable and inside the figure at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(path);
      await page.evaluate(() => document.fonts.ready);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      const panels = await page.locator('.density .panel svg').evaluateAll((els) =>
        els.map((svg) => {
          const box = svg.getBoundingClientRect();
          const texts = [...svg.querySelectorAll('text')].map((t) => [t.textContent, t.getBoundingClientRect()]);
          return {
            px: (parseFloat(getComputedStyle(svg.querySelector('text')).fontSize) * box.width) / svg.viewBox.baseVal.width,
            outside: texts
              .filter(([, r]) => r.left < box.left - 1 || r.right > box.right + 1 || r.top < box.top - 1 || r.bottom > box.bottom + 1)
              .map(([t]) => t),
            overlapping: texts.flatMap(([a, p], i) =>
              texts
                .slice(i + 1)
                // 1px of slack, as above: line boxes touch before the figures in them do
                .filter(([, q]) => p.left < q.right - 1 && q.left < p.right - 1 && p.top < q.bottom - 1 && q.top < p.bottom - 1)
                .map(([b]) => `${a} | ${b}`),
            ),
          };
        }),
      );
      for (const p of panels) {
        // From the declared size and the figure's width, not from glyphs. At 320px it holds in a browser whose
        // scrollbar takes no room (phones, headless Chromium); a classic 15px one leaves 10.9
        expect(p.px).toBeGreaterThanOrEqual(11.5);
        expect(p.outside).toEqual([]);
        expect(p.overlapping).toEqual([]);
      }
    });
  }
}

test('/research/: the h1 never breaks inside a phrase on a phone', async ({ page }) => {
  for (const width of [320, 360, 375, 390, 414, 430]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/research/');
    await page.evaluate(() => document.fonts.ready);
    const phrases = await page.locator('h1.phrases > span').evaluateAll((els) =>
      els.map((e) => ({ text: e.textContent, lines: Math.round(e.getBoundingClientRect().height / parseFloat(getComputedStyle(e).lineHeight)) })),
    );
    expect(phrases).toHaveLength(5);
    for (const p of phrases) expect(p.lines, `${p.text} at ${width}px`).toBe(1);
  }
});

test('/research/: no gap between Japanese sentences, and numbers keep their unit', async ({ page }) => {
  await page.goto('/research/');
  for (const text of await page.locator('main .prose p, main figcaption p').allTextContents()) {
    expect(text.trim()).not.toMatch(/。\s+\S/);
  }
  for (const width of [320, 360, 375, 390, 768, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    const split = await page.locator('main .nw').evaluateAll((els) => els.filter((e) => e.getClientRects().length > 1).map((e) => e.textContent));
    expect(split, `at ${width}px`).toEqual([]);
  }
  await expect(page.locator('main .nw', { hasText: '220 °C' })).toHaveCount(1);
});

test('the Research page loads no three.js and no figure script', async ({ page }) => {
  const scripts = [];
  page.on('request', (r) => r.resourceType() === 'script' && scripts.push(r.url()));
  await page.goto('/research/', { waitUntil: 'networkidle' });
  expect(scripts.filter((u) => /three|profile-space/i.test(u))).toEqual([]);
});
