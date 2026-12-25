// CMS admin UI: one <main> per view and the keyboard-operable write/preview tabs.
// The API is stubbed with page.route, so no login and no network beyond localhost.
import { test, expect } from '@playwright/test';

const json = (route, body, status = 200) =>
  route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });

async function stubApi(page, { signedIn }) {
  await page.route('**/api/auth/verify', (route) => json(route, { ok: true }));
  await page.route('**/api/posts**', (route) =>
    json(route, { posts: [], pagination: { page: 1, hasNext: false } }),
  );
  await page.route('**/api/preview', (route) => json(route, { html: '<p>stub</p>' }));
  if (signedIn) {
    await page.addInitScript(() => sessionStorage.setItem('yunoxia_admin_token', 'stub'));
  }
}

function watchErrors(page) {
  const problems = [];
  page.on('pageerror', (e) => problems.push(`pageerror: ${e}`));
  page.on('console', (m) => {
    if (m.type() === 'error') problems.push(`console: ${m.text()}`);
  });
  return problems;
}

const visibleMains = (page) => page.locator('main:not([hidden])').filter({ visible: true });

test('admin: one main per view, and the tabs follow the keyboard pattern', async ({ page }) => {
  const problems = watchErrors(page);

  // Login view (no token)
  await stubApi(page, { signedIn: false });
  await page.goto('/admin/');
  await expect(page.locator('#login')).toBeVisible();
  await expect(visibleMains(page)).toHaveCount(1);
  await expect(page.locator('h1:visible')).toHaveCount(1);

  // Editor view (token present, stubbed API)
  await page.unrouteAll();
  await stubApi(page, { signedIn: true });
  await page.goto('/admin/');
  await page.locator('#new-post').click();
  await expect(page.locator('#view-editor')).toBeVisible();
  await expect(visibleMains(page)).toHaveCount(1);

  const write = page.locator('#tab-write');
  const preview = page.locator('#tab-preview');
  await expect(write).toHaveAttribute('aria-selected', 'true');
  await expect(write).toHaveAttribute('tabindex', '0');
  await expect(preview).toHaveAttribute('aria-selected', 'false');
  await expect(preview).toHaveAttribute('tabindex', '-1');

  const expectActive = async (active, other, pane) => {
    await expect(active).toHaveAttribute('aria-selected', 'true');
    await expect(active).toHaveAttribute('tabindex', '0');
    await expect(active).toBeFocused();
    await expect(other).toHaveAttribute('aria-selected', 'false');
    await expect(other).toHaveAttribute('tabindex', '-1');
    await expect(page.locator(pane)).toBeVisible();
  };

  await write.focus();
  await page.keyboard.press('ArrowRight');
  await expectActive(preview, write, '#pane-preview');
  await page.keyboard.press('ArrowRight'); // wraps
  await expectActive(write, preview, '#pane-write');
  await page.keyboard.press('End');
  await expectActive(preview, write, '#pane-preview');
  await page.keyboard.press('Home');
  await expectActive(write, preview, '#pane-write');
  await page.keyboard.press('ArrowLeft'); // wraps backwards
  await expectActive(preview, write, '#pane-preview');

  expect(problems).toEqual([]);
});

test('admin: the format buttons are off in the preview and come back with the editor', async ({ page }) => {
  await stubApi(page, { signedIn: true });
  await page.goto('/admin/');
  await page.locator('#new-post').click();
  const buttons = page.locator('.format button');
  const count = await buttons.count();
  expect(count).toBeGreaterThan(5);
  const off = page.locator('.format button:disabled');
  await expect(off).toHaveCount(0);

  await page.locator('#tab-preview').click();
  await expect(off, 'dimmed buttons must not work: showTab() in admin.js disables them').toHaveCount(count);
  // A press changes nothing: the preview stays, and no file dialog opens
  let asked = false;
  page.on('filechooser', () => (asked = true));
  await page.locator('.format [data-cmd="h2"]').click({ force: true });
  await page.locator('#insert-image').click({ force: true });
  await expect(page.locator('#pane-preview')).toBeVisible();
  expect(asked).toBe(false);

  await page.locator('#tab-write').click();
  await expect(off).toHaveCount(0);
  await page.locator('.format [data-cmd="h2"]').click();
  await expect(page.locator('#editor-host .cm-content')).toContainText('##');
});

test('admin: the pressed filter can be told from the others in forced colours', async ({ page }) => {
  await stubApi(page, { signedIn: true });
  await page.emulateMedia({ forcedColors: 'active', colorScheme: 'dark' });
  await page.goto('/admin/');
  await page.locator('[data-filter="draft"]').click();
  await page.mouse.move(2, 2);
  await expect(page.locator('[data-filter="draft"]')).toHaveAttribute('aria-pressed', 'true');
  // A ground that is see-through or the page's own is no mark. The fill has a transition: wait until it has arrived
  const filled = () => page.locator('[data-filter]').evaluateAll((els) => {
    const page = getComputedStyle(document.body).backgroundColor;
    return els.filter((el) => !['rgba(0, 0, 0, 0)', page].includes(getComputedStyle(el).backgroundColor)).map((el) => el.dataset.filter);
  });
  await expect.poll(filled, { message: 'the pressed filter alone is filled: see the forced colours block of admin.css' }).toEqual(['draft']);
  const pair = await page.locator('[data-filter="draft"]').evaluate((el) => [getComputedStyle(el).color, getComputedStyle(el).backgroundColor]);
  expect(pair[0]).not.toBe(pair[1]);
});
