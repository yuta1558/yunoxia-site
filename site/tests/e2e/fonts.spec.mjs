// What the browser fetches and keeps still while the web fonts arrive (src/styles/global.css, layouts/Base.astro).
import { test, expect } from '@playwright/test';

test('system fonts that stand in for the Japanese face are not set narrower than it', async ({ page }) => {
  await page.goto('/about/');
  const body = await page.evaluate(() => {
    const s = getComputedStyle(document.body);
    return { features: s.fontFeatureSettings, trim: s.textSpacingTrim };
  });
  expect(body).toEqual({ features: 'normal', trim: 'space-all' });
});
