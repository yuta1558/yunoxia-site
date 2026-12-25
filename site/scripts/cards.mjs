// Share cards (og:image). After `npm run build`:
//   npm run cards                    makes every card that is missing or stale: a screenshot of its page in
//                                    dist/lab/cards/, written to public/assets/cards/<id>.png, and its line in
//                                    src/data/cards.json (src/lib/cards.mjs says what stands there). Then
//                                    build again: the pages read that file.
//   npm run cards -- --all           makes all of them, e.g. after an upgrade of Chromium
//   node scripts/cards.mjs --check   makes nothing and needs no browser: names the missing and stale cards and
//                                    exits 1 if there are any (CI, after the build)
// No PNG is ever deleted: a share made earlier may still ask for it.
// Needs Chromium: CHROMIUM_PATH, or the one Playwright installed.
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CARD_HEIGHT, CARD_WIDTH, cardInput, sha } from '../src/lib/cards.mjs';

const site = fileURLToPath(new URL('..', import.meta.url));
const dist = join(site, 'dist');
const pages = join(dist, 'lab/cards');
const manifestFile = join(site, 'src/data/cards.json');
const args = process.argv.slice(2);
const stop = (message) => {
  console.error(message);
  process.exit(1);
};

const unknown = args.filter((a) => a !== '--all' && a !== '--check');
if (unknown.length) stop(`Unknown option ${unknown.join(' ')}: there are --all and --check.`);
if (!existsSync(pages)) stop('No dist/lab/cards/: run npm run build first.');

const unescape = (s) => s.replace(/&(amp|lt|gt|quot|#39|#34);/g, (_, e) => ({ amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", '#34': '"' })[e]);
// Every card page of the built site: the page it is the card of, the headline, and what it is made from
const cards = readdirSync(pages, { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map(({ name: id }) => {
    const html = readFileSync(join(pages, id, 'index.html'), 'utf8');
    const data = (name) => unescape(new RegExp(`data-card-${name}="([^"]*)"`).exec(html)[1]);
    const read = (path) => {
      const file = join(dist, decodeURI(path));
      if (!existsSync(file)) stop(`The card page of ${data('page')} asks for ${path}, which is not in the built site.`);
      return readFileSync(file);
    };
    return { id, page: data('page'), alt: data('alt'), file: `/assets/cards/${id}.png`, input: cardInput(html, read) };
  })
  .sort((a, b) => (a.page < b.page ? -1 : 1));

const manifest = JSON.parse(readFileSync(manifestFile, 'utf8'));
/** What is wrong with the card we have, or undefined */
const problem = ({ page, file, input }) => {
  const have = manifest[page];
  const png = join(site, 'public', file);
  if (!have || !existsSync(png)) return 'has no card';
  if (have.input !== input) return 'its card shows something that has changed since';
  if (have.file !== file || have.v !== sha(readFileSync(png))) return `public${file} is not the picture npm run cards made`;
};
const stale = cards.map((c) => ({ ...c, why: problem(c) })).filter((c) => c.why);
const gone = Object.keys(manifest).filter((page) => !cards.some((c) => c.page === page));

if (args.includes('--check')) {
  for (const { page, why } of stale) console.error(`${page}: ${why}`);
  for (const page of gone) console.error(`${page}: has a card in src/data/cards.json and is not a page any more`);
  if (stale.length || gone.length) {
    stop('Run npm run build, npm run cards, npm run build, look at the cards on /lab/cards/, then commit public/assets/cards/ and src/data/cards.json.');
  }
  console.log(`${cards.length} share cards, all current.`);
  process.exit(0);
}

const todo = args.includes('--all') ? cards : stale;
if (todo.length) {
  const { chromium } = await import('@playwright/test');
  const executablePath = process.env.CHROMIUM_PATH || undefined;
  const browser = await chromium.launch({ executablePath }).catch((error) =>
    stop(`No Chromium started, and no card was written. Set CHROMIUM_PATH to an installed one, or run npx playwright install chromium.\n\n${error.message}`),
  );
  // Written when all of them are right: a refusal leaves every file as it was
  const made = await takeAll(browser).catch(async (error) => error).finally(() => browser.close());
  if (made instanceof Error) stop(`${made.message}\nNo card was written.`);
  mkdirSync(join(site, 'public/assets/cards'), { recursive: true });
  for (const { page, alt, file, input, png } of made) {
    const v = sha(png);
    const same = manifest[page]?.v === v;
    writeFileSync(join(site, 'public', file), png);
    manifest[page] = { file, v, alt, input };
    console.log(`${page}: public${file}${same ? ', the same picture as before' : ''}`);
  }
}
for (const page of gone) delete manifest[page];
// One order, so that the file changes only where a card did
const sorted = Object.fromEntries(Object.entries(manifest).sort(([a], [b]) => (a < b ? -1 : 1)));
writeFileSync(manifestFile, `${JSON.stringify(sorted, null, 2)}\n`);
console.log(`${cards.length} share cards, ${todo.length} made.${todo.length || gone.length ? ' Now npm run build again: the pages read src/data/cards.json.' : ''}`);

/** The screenshots, or an error that says which card is wrong and why: no hash shows a card in a stand-in font or with a cut headline */
async function takeAll(browser) {
  const origin = 'http://localhost';
  const context = await browser.newContext({ viewport: { width: CARD_WIDTH, height: CARD_HEIGHT }, deviceScaleFactor: 1, colorScheme: 'light', reducedMotion: 'reduce' });
  let failed = [];
  await context.route('**', async (route) => {
    const { origin: from, pathname } = new URL(route.request().url());
    const file = join(dist, decodeURI(pathname), pathname.endsWith('/') ? 'index.html' : '');
    if (from === origin && existsSync(file)) return route.fulfill({ path: file });
    failed.push(route.request().url());
    return route.abort();
  });
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  await cdp.send('DOM.enable');
  await cdp.send('CSS.enable');

  const made = [];
  for (const card of todo) {
    failed = [];
    const refuse = (why) => new Error(`${card.page}: ${why}`);
    await page.goto(`${origin}/lab/cards/${card.id}/`);
    await page.waitForSelector('body[data-ready]');
    // Two frames later the headline must still fit, at the size that was chosen
    const state = await page.evaluate(async () => {
      await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)));
      return {
        fits: window.cardFits(),
        pictures: [...document.images].filter((img) => !img.complete || !img.naturalWidth).map((img) => img.getAttribute('src')),
      };
    });
    if (failed.length) throw refuse(`could not load ${failed.join(', ')}`);
    if (state.pictures.length) throw refuse(`the picture ${state.pictures.join(', ')} is not complete`);
    const system = await systemFonts(cdp);
    if (system.length) throw refuse(`${system.join('; ')}: only the site's web fonts belong on a card (is the character in the subset scripts/font-subsets.mjs writes?)`);
    if (!state.fits) {
      throw refuse('the headline does not fit at the size it was given. Either it is too long for the smallest size (shorten it, or give the Work phrases), ' +
        'or something on the card page moves it after it was measured (a transition?)');
    }
    made.push({ ...card, png: await page.screenshot({ type: 'png' }) });
  }
  return made;
}

/** The texts of the page drawn with a font that is not one of the site's, each with that font's name */
async function systemFonts(cdp) {
  const { root } = await cdp.send('DOM.getDocument', { depth: -1 });
  const found = [];
  const visit = async (node) => {
    if (node.nodeType === 3 && node.nodeValue.trim()) {
      const { fonts } = await cdp.send('CSS.getPlatformFontsForNode', { nodeId: node.nodeId });
      for (const f of fonts) if (!f.isCustomFont || !/^(Geist|Zen Kaku Gothic New|Pretendard)/.test(f.familyName)) found.push(`"${node.nodeValue.trim()}" is set in ${f.familyName}`);
    }
    for (const child of node.children ?? []) if (!['HEAD', 'SCRIPT', 'STYLE'].includes(child.nodeName)) await visit(child);
  };
  await visit(root);
  return found;
}
