// Colours as a page ends up with them: on a dark band, in states, on paper and in forced colours.
// The token values themselves are checked without a browser in tests/unit/tokens.test.mjs.
import { test, expect } from '@playwright/test';

const parse = (colour) => {
  const [r, g, b, a = 1] = colour.match(/[\d.]+/g).map(Number);
  return [r, g, b, a];
};
/** A see-through colour as it lands on a solid one */
const over = ([r, g, b, a], ground) => [r, g, b].map((v, i) => v * a + ground[i] * (1 - a));
const channel = (v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4);
const luminance = (c) => 0.2126 * channel(c[0]) + 0.7152 * channel(c[1]) + 0.0722 * channel(c[2]);
/** WCAG contrast of two computed colours (`rgb(…)` or `rgba(…)`), the second one solid */
const contrast = (front, ground) => {
  const under = parse(ground);
  const [hi, lo] = [luminance(over(parse(front), under)), luminance(under)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

const useTheme = async (page, theme) => {
  await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'light' });
  await page.addInitScript((t) => localStorage.setItem('theme', t), theme);
};

test.describe('a dark band hands its colours down', () => {
  for (const theme of ['light', 'dark']) {
    test(`the update dot in the steps of a Work (${theme})`, async ({ page }) => {
      await useTheme(page, theme);
      await page.addInitScript(() => localStorage.setItem('yx:lastVisit', '2000-01-01T00:00:00.000Z'));
      await page.goto('/works/yunoxia-renewal/');
      const marked = page.locator('.work-steps a[data-updated="true"]').first();
      await expect(marked).toBeVisible({ timeout: 10_000 });
      const dot = await marked.evaluate((a) => getComputedStyle(a, '::after').backgroundColor);
      const band = await page.locator('.work-steps').evaluate((el) => getComputedStyle(el).backgroundColor);
      expect(contrast(dot, band), `the dot ${dot} on the band ${band}: .band-edge must set --accent (global.css)`).toBeGreaterThanOrEqual(3);
    });

    test(`selected text, and parts nobody has put on a band yet (${theme})`, async ({ page }) => {
      await useTheme(page, theme);
      for (const [path, selector] of [['/', '.dark'], ['/works/yunoxia-renewal/', '.work-steps']]) {
        await page.goto(path);
        const seen = await page.locator(selector).evaluate((band) => {
          const box = band.appendChild(document.createElement('div'));
          box.innerHTML =
            '<div class="prose"><p>x <code>code</code> <a href="#x">link</a></p></div><p class="eyebrow">label</p>' +
            '<div class="field"><input value="field"></div><span class="tag">tag</span><button class="btn btn--line">button</button><button class="btn btn--dark">button</button>';
          const cs = (el, pseudo) => getComputedStyle(el, pseudo);
          const ground = (el) => {
            for (let e = el; e; e = e.parentElement) if (!/^rgba\(.*, 0\)$/.test(cs(e).backgroundColor)) return cs(e).backgroundColor;
            return null;
          };
          const out = {
            band: cs(band).backgroundColor,
            text: cs(band).color,
            selection: cs(band.querySelector('p, h2'), '::selection').backgroundColor,
            parts: [...box.querySelectorAll('code, a, .eyebrow, input, .tag, .btn')].map((el) => [el.className || el.localName, cs(el).color, ground(el)]),
          };
          box.remove();
          return out;
        });
        for (const [name, colour, ground] of seen.parts) {
          expect(contrast(colour, ground), `${path}: ${name}, ${colour} on ${ground}, put on the band: .band-edge must take every colour of the dark block in global.css`).toBeGreaterThanOrEqual(4.5);
        }
        const [r, g, b, a] = parse(seen.selection);
        const marked = `rgb(${over([r, g, b, a], parse(seen.band)).map(Math.round).join(', ')})`;
        expect(contrast(marked, seen.band), `${path}: the ground of selected text can be told from the band`).toBeGreaterThanOrEqual(1.2);
        expect(contrast(seen.text, marked), `${path}: selected text can be read`).toBeGreaterThanOrEqual(4.5);
      }
    });
  }
});

test.describe('print', () => {
  // Paper is PAPER whatever the theme on screen, and nothing but the theme's own rules could make it differ
  test('a page looks the same on paper from both themes', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'light' });
    for (const path of ['/', '/works/lpd8-dmx-kit/', '/research/']) {
      await page.goto(path);
      await page.addStyleTag({ content: '*, *::before, *::after { transition: none !important }' });
      const looks = [];
      for (const theme of ['light', 'dark']) {
        await page.emulateMedia({ media: 'screen' });
        await page.evaluate((t) => (document.documentElement.dataset.theme = t), theme);
        await page.emulateMedia({ media: 'print' });
        looks.push(
          await page.evaluate(() => {
            const read = ['color', 'backgroundColor', 'borderTopWidth', 'borderTopColor', 'borderBottomWidth', 'borderBottomColor', 'outlineColor', 'fill', 'stroke', 'colorScheme'];
            return [document.documentElement, ...document.querySelectorAll('body, body *')].map((el) => {
              const s = getComputedStyle(el);
              return `${el.localName}.${el.getAttribute('class') ?? ''} ${read.map((name) => `${name}: ${s[name]}`).join('; ')}`;
            });
          }),
        );
      }
      const differs = looks[0].flatMap((look, i) => (look === looks[1][i] ? [] : [`from PAPER ${look}\nfrom BLUEPRINT ${looks[1][i]}`]));
      expect(differs.slice(0, 3), `${path}: a rule for the dark theme reaches paper. Put it inside \`@media not print\` in global.css`).toEqual([]);
    }
  });

  test('the hero prints its drawing while the scene is running, without the canvas, the caption and the bead', async ({ page }) => {
    await page.goto('/');
    // The first pointer move starts the scene; the bead follows it
    await page.mouse.move(300, 300);
    await page.mouse.move(430, 390);
    await expect(page.locator('[data-top-scene]')).toHaveClass(/is-live/, { timeout: 30_000 });
    const drawing = page.locator('.top-scene__fallback');
    await expect(drawing).toHaveCSS('opacity', '0');
    await expect(page.locator('.yx-bead')).toBeAttached({ timeout: 15_000 });
    await page.emulateMedia({ media: 'print' });
    await expect(drawing).toHaveCSS('opacity', '1');
    for (const live of ['.top-scene__canvas', '.top-scene__step', '.yx-bead']) await expect(page.locator(live)).toBeHidden();
    // Back on screen the scene goes on where it was
    await page.emulateMedia({ media: 'screen' });
    await expect(drawing).toHaveCSS('opacity', '0');
    await expect(page.locator('.top-scene__canvas')).toBeVisible();
  });
});

test.describe('buttons', () => {
  for (const theme of ['light', 'dark']) {
    test(`a <button> brings no face of the browser, and a disabled one says so and stays still (${theme})`, async ({ page }) => {
      await useTheme(page, theme);
      await page.goto('/lab/components/');
      const look = (el) => {
        const s = getComputedStyle(el);
        return { ground: s.backgroundColor, edge: s.borderTopStyle, edgeColour: s.borderTopColor, text: s.color };
      };
      // A change under the pointer arrives through a transition: read at once, the look is still the one at rest
      const settled = (el) => Promise.all(el.getAnimations().map((animation) => animation.finished));
      const line = page.locator('button.btn--line:enabled').first();
      expect((await line.evaluate(look)).ground, '.btn sets `background: none` in global.css').toBe('rgba(0, 0, 0, 0)');

      const muted = await page.locator('.intro').evaluate((el) => getComputedStyle(el).color);
      const off = page.locator('button.btn:disabled');
      await expect(off).toHaveCount(2);
      for (const button of await off.all()) {
        const rest = await button.evaluate(look);
        expect(rest, 'the :disabled rule comes after the hover rules of .btn in global.css').toEqual({ ground: 'rgba(0, 0, 0, 0)', edge: 'dashed', edgeColour: muted, text: muted });
        await button.hover({ force: true });
        expect(await button.evaluate((el) => el.matches(':hover'))).toBe(true);
        await button.evaluate(settled);
        expect(await button.evaluate(look), 'nothing changes under the pointer').toEqual(rest);
      }
      // An enabled one does change, so the comparison above can see a change
      const rest = await line.evaluate(look);
      await line.hover();
      await line.evaluate(settled);
      expect(await line.evaluate(look)).not.toEqual(rest);
    });
  }
});

test.describe('forced colours', () => {
  // The system's palette follows the light or dark system; the stored theme is a second, separate choice
  for (const system of ['light', 'dark']) {
    for (const theme of ['light', 'dark']) {
      test(`every drawing is drawn in the system's colours (${system} system, ${theme} theme stored)`, async ({ page }) => {
        await page.addInitScript((t) => localStorage.setItem('theme', t), theme);
        await page.emulateMedia({ forcedColors: 'active', colorScheme: system, reducedMotion: 'reduce' });
        for (const [path, drawing] of [['/', '.top-scene__fallback'], ['/', '.xray'], ['/works/yunoxia-renewal/', '.art'], ['/research/', '.density svg'], ['/research/', '.bars svg'], ['/research/', '.arrow'], ['/404.html', '.missing svg']]) {
          if (new URL(page.url(), 'http://x').pathname !== path) await page.goto(path);
          const { canvas, paints } = await page.evaluate((selector) => {
            const ground = getComputedStyle(document.body).backgroundColor;
            const found = [];
            for (const el of document.querySelectorAll(`${selector} :is(path, line, rect, circle, ellipse, polyline, polygon, text)`)) {
              const s = getComputedStyle(el);
              if (s.display === 'none') continue;
              const paint = el.localName === 'text' || s.stroke === 'none' ? s.fill : s.stroke;
              found.push(`${el.localName} ${paint}`);
            }
            return { canvas: ground, paints: [...new Set(found)] };
          }, drawing);
          expect(paints.length, `${path}: ${drawing} was not found; if it was renamed, rename it here`).toBeGreaterThan(0);
          for (const paint of paints) {
            const [shape, ...colour] = paint.split(' ');
            expect(contrast(colour.join(' '), canvas), `${path}: ${drawing}, ${paint} on ${canvas}. Draw it with a token that the svg rule of global.css sets in forced colours`).toBeGreaterThanOrEqual(shape === 'text' ? 4.5 : 3);
          }
        }
      });
    }
  }

  test('a checked choice, the selected tab and the current page keep their mark', async ({ page }) => {
    await page.emulateMedia({ forcedColors: 'active', colorScheme: 'dark', reducedMotion: 'reduce' });
    await page.goto('/lab/components/');
    await expect(page.locator('.tabs [role="tablist"]')).toBeVisible();
    const c = await page.evaluate(() => {
      const cs = (selector, pseudo) => getComputedStyle(document.querySelector(selector), pseudo);
      return {
        canvas: getComputedStyle(document.body).backgroundColor,
        dot: cs('.choice input[type="radio"]:checked', '::after').backgroundColor,
        tick: cs('.choice input[type="checkbox"]:checked', '::after').borderBottomColor,
        selected: cs('.tabs [aria-selected="true"]').borderBottomColor,
        others: [...document.querySelectorAll('.tabs [role="tab"]:not([aria-selected="true"])')].map((el) => getComputedStyle(el).borderBottomColor),
        page: cs('.pagination [aria-current]').backgroundColor,
        number: cs('.pagination [aria-current]').color,
      };
    });
    const hint = 'see the forced colours block of global.css';
    expect(contrast(c.dot, c.canvas), `the dot of the checked radio: ${hint}`).toBeGreaterThanOrEqual(3);
    expect(contrast(c.tick, c.canvas), `the tick of the checked box: ${hint}`).toBeGreaterThanOrEqual(3);
    expect(contrast(c.selected, c.canvas), `the line under the selected tab: ${hint}`).toBeGreaterThanOrEqual(3);
    expect(c.others.length).toBeGreaterThan(0);
    for (const line of c.others) expect(line, `no line under the other tabs: ${hint}`).toBe(c.canvas);
    expect(contrast(c.page, c.canvas), `the fill of the current page: ${hint}`).toBeGreaterThanOrEqual(3);
    expect(contrast(c.number, c.page), `the number on that fill: ${hint}`).toBeGreaterThanOrEqual(4.5);
  });
});
