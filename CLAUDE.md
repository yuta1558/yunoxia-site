# CLAUDE.md - AI Assistant Guide for yunoxia-site

## Project Overview

**yunoxia.one** is Yu's site for making and research. It lives in `site/`: an Astro 7 static site with a small blog CMS on Cloudflare Pages Functions + D1. Everything outside `site/` is repository housekeeping (this file, `README.md`, `REVIEW.md`, `.gitignore`, `.github/workflows/`).

- **Hosting**: Cloudflare Pages project `yunoxia-next` (root directory `site`, build `npm run build`, output `dist`), auto-deployed from `main`. Every PR gets a preview at `*.yunoxia-next.pages.dev`. The old project `yunoxia-site` (the pre-2026 static site at the repository root) has automatic deployments turned off and no longer serves the domain.
- **Languages**: Japanese at the root, English under `/en/` (Log is Japanese only), Korean under `/ko/` only for Works with a file in `src/content/ko/works/` (its nav links lead to the Japanese pages). `versionsOf()` in `src/i18n/ui.ts` gives every version of a page for hreflang and the footer switch.
- **Design system**: v4 (drafting paper, one pen-blue signal colour, light headlines; only the wordmark and the top h1 are heavy; states shown by rule weight, line style, fill and symbol, never by a new colour). The reference lives in a Claude Design System artifact; the code is the source of truth for values. Page types: Log article (`.article-*` in `global.css`, shared with the CMS post Function), Works page (`components/WorkPage.astro`), 404. The theme switch (AUTO / PAPER / BLUEPRINT) is in the footer; without JavaScript it is hidden.

## Directory Structure

```
site/
├── astro.config.mjs        # site URL, sitemap (lab pages excluded), i18n
├── DEPLOY.md               # Pages setup, domain, CMS (D1, secrets), HSTS
├── public/
│   ├── _headers            # caching + security headers (see Caching)
│   ├── _redirects          # old URLs (about.html etc.) → new paths; parent levels without a page (/log/p/, /en/log/, /ko/, /ko/works/)
│   ├── _routes.json        # which paths run Functions (one of them is the newest archive entry, see Rules)
│   ├── admin/              # CMS admin UI (noindex, strict CSP)
│   ├── assets/             # immutable images (ogp-v3.png …)
│   ├── favicon.svg/.ico, apple-touch-icon.png
│   └── sw.js               # kill switch for the old site's service worker
├── functions/              # Pages Functions: CMS API, /log/p/<slug>/, CMS posts into /log/, the top pages, RSS, sitemap and updates.json; log/[slug].js gives the newest archive entry its next link (the oldest CMS post); page Functions answer HEAD like GET (see Rules)
├── migrations/             # D1 schema
├── scripts/
│   ├── build-admin.mjs     # bundles src/admin/editor.ts into public/admin/editor.js (before build and dev)
│   ├── cms.mjs             # write Log posts through the CMS API (see "Writing Log posts")
│   ├── font-subsets.mjs    # writes src/styles/fonts.generated.css (runs before every build)
│   ├── forbidden.mjs       # encoded list of strings the site must never show (Privacy rule)
│   ├── lib/                # pure helpers, unit-tested: of cms.mjs (front matter, images (JPEG/PNG/WebP metadata stripping), heading check) and of test-pages.mjs (pages-fixture: the fixture posts as SQL)
│   ├── privacy-check.mjs   # finds those strings in tracked files without printing them
│   ├── profile-density.mjs # builds the Research density chart data from the analysis CSV
│   └── test-pages.mjs      # npm run test:pages: the Pages-only tests against a throwaway wrangler and local D1
├── src/
│   ├── admin/editor.ts     # CMS body editor (CodeMirror 6, Obsidian-style live preview)
│   ├── layouts/Base.astro  # head, header, footer, theme script, bead
│   ├── components/         # Home (top page, ja/en), WorkPage, WorkCards, SpecList, Phrases, Icon, Tabs, Pagination, Media, toolpath geometry
│   ├── lib/                # plain .mjs helpers, unit-tested: sheet (sections, nav and sheet numbers), states (Works state: symbol and word), top-works (the top page's three works), work-title + phrases (where a headline may break; the seams of a Work's phrases are read off its title), nowrap (number with its unit), headline, breadcrumb, jsonld, toc, pages, sections, excerpt
│   ├── pages/              # index, works, research, log, about, 404, en/*, rss, updates.json, lab/d, lab/components (v4 parts not used by any page yet)
│   ├── content/            # works (ja/en) and log Markdown
│   ├── scene/              # top-page WebGL scene (README.md has the effects ledger)
│   ├── bead/               # molten bead cursor + "updated since last visit" marks
│   ├── motion/             # reveal.ts: stack / draw / read for blocks that scroll into view (effects ledger rows)
│   ├── research/           # Research figures; FigCaption is their one caption (FIG. n, the finding, then notes)
│   ├── i18n/ui.ts          # UI strings and ja/en path mapping
│   └── styles/global.css   # v4 tokens, type, buttons, section heads, prose, article, form parts, media
└── tests/
    ├── e2e/                # Playwright against the built site: site (every page, redirect rules), then one spec per area: top, works, research, reading (prose, About, 404), log, chrome (header, footer, theme, language), fonts (preload, hidden text), admin, no-webgl
    ├── fixtures/posts.json # the CMS posts of test:pages (two published, one draft)
    └── unit/
```

## Commands

```bash
cd site
npm install
npm run dev          # local dev server
npm run build        # font subsets + astro build → dist/
npm run test:unit
npm run test:e2e     # needs a build first; set CHROMIUM_PATH to use a preinstalled Chromium
npm run test:pages   # needs a build first (and CHROMIUM_PATH, as above); the tests of what only Functions and _redirects do
```

- `E2E_PORT` moves the suite's preview server off 4399, so several checkouts (git worktrees) can run it at once.
- `npm run test:pages` runs the Pages-only tests of `log.spec.mjs` (pager chain, redirects, HEAD, no draft served, one origin): it starts `wrangler pages dev` on a free port in a throwaway folder of the system temp directory, with a local D1 made from `migrations/` and `tests/fixtures/posts.json`, and removes it all afterwards. It never reads or writes a `wrangler.toml`, `.dev.vars` or `.wrangler` in `site/`. CI runs it after the e2e suite.
- `PAGES_URL=http://localhost:8788` (a `wrangler pages dev` of your own, DEPLOY.md 4-5) runs the same tests against that server. Without it `npm run test:e2e` skips them.

## Rules

- **Privacy**: the site never shows the owner's real name, employer, employer product names or location. The e2e suite checks every page, `rss.xml` and `updates.json` against an encoded list (`scripts/forbidden.mjs`); run `node scripts/privacy-check.mjs` before committing. Never spell the strings out in code, commits or PR comments.
- **Effects**: every effect needs a row in the effects ledger (`src/scene/README.md`): what it conveys, its reduced-motion / no-WebGL fallback, and its performance budget. Reduced motion and no-WebGL keep the static drawing and never request three.js or the bead.
- **Performance**: Lighthouse (mobile) ≥ 90 on reading pages, ≥ 80 on the top page. `?fps=1` on the top page shows a frame meter for real-device checks (headless Chromium renders WebGL in software, so fps measured there is meaningless).
- **Fonts**: Zen Kaku Gothic New is served only for the characters the site uses (`scripts/font-subsets.mjs`). Weight 700 is used only by the top h1. CMS post pages (`/log/p/<slug>/`) show characters the build never sees, so they also load a non-blocking full 300/400/500 stylesheet from `/assets/fonts/zen-<hash>/`, holding only the faces the subset lacks (generated and gitignored, written by `font-subsets.mjs`; the path is in `src/styles/fonts.generated.json`; `/log/` names the path in a `<template data-cms-font>` that the post Function turns into the link). Do not import Fontsource's full weight CSS in pages: it adds ~180 KB of render-blocking CSS. Korean pages use Pretendard (devDependency `pretendard`, SIL OFL): `font-subsets.mjs` keeps the 300/400 slices holding characters of `src/content/ko`, `src/pages/ko` and any Hangul elsewhere in `src`, copies them to `/assets/fonts/pretendard-<hash>/` (gitignored) and records `koFont` in `fonts.generated.json`; Base.astro links it on `lang="ko"` pages only. Mono labels take their Japanese from Zen Kaku (`--font-mono`), except on English pages, which show no Japanese in a mono label and would otherwise download it. `Geist Fallback` (Arial or Liberation Sans) and `Geist Fallback Roboto` (Roboto, for Android, with a second scale for light text) are local faces with Geist's width and line box, no download: they keep the font swap from moving text. `--font-jp` names the Arial one only (its Latin letters end up in Zen Kaku, and the Roboto face moved more lines there); `fonts.spec.mjs` checks the faces, their numbers and the stacks.
- **Font swap**: no `font-feature-settings: 'palt'` under `src/`. The served Zen Kaku has no `palt`, `halt` or `chws`, so the setting only narrowed the system font that stands in, and lines wrapped again when the web font arrived (layout shift up to 0.28). For the same reason `body` sets `text-spacing-trim: space-all` (stand-in fonts would trim punctuation, the web font cannot), and Japanese pages preload the Latin 400 slice of Zen Kaku (`Base.astro`, the hashed file `fonts.generated.css` names; English and Korean pages do not; `fonts.spec.mjs` checks both). The admin UI loads no web font and keeps its `palt`. Visually hidden text goes through `.sr-only`, which is set in a system font: a web font would be downloaded for text nobody sees.
- **Colours**: use the v4 tokens in `global.css` (`--paper`, `--ink`, `--muted`, `--line`, `--pen`, `--panel`, `--band`…), defined for both themes. `--bg` / `--fg` / `--accent` are aliases read at runtime by the scene, the bead and the research figures; keep them. The two `theme-color` values are typed once, in the front matter of `Base.astro` (its scripts read them from the metas); `tests/unit/theme-color.test.mjs` ties them to `--paper` of both themes.
- **Typography**: headlines are light (300) and end with a full stop; break Japanese headlines only between phrases (`.phrases` spans). Bold only for the wordmark and the top h1; inline `strong` in prose is 500. The full stop rule covers section heads, prose h2s in Markdown and pages, and Work and Log h1s; for titles it is added in the h1 only (`src/lib/headline.mjs`, also used by CMS posts), so `<title>`, cards and RSS keep the bare title. Names such as "HevORT-lite" get none.
- **One h1 per page**, `lang` set, no page errors: the e2e suite checks every sitemap page.
- **Sections**: `src/lib/sheet.mjs` is the one list of top-level sections. The header, the footer nav, `aria-current` and the sheet numbers (hero label, footer row) are built from it; a new section goes there, and no total is typed anywhere.
- **Numbers**: the Research page is the authority. `top.spec.mjs` looks for every number of the band's statement and four readings on the Research page of the same language: each reading with its unit, each number in the band's text with what it counts, its chain (「34 件中 20 件」) and the publisher's name beside a count. A unit that is a symbol on the tile and a word on Research is listed in the test (`AS_RESEARCH_WRITES`).
- **Works**: the top page shows three by rule (`src/lib/top-works.mjs`: newest `updated` first, works about this site last). A title too long for a phone lists where it may break in front matter `phrases`; the parts must spell `title` in order (the seams and their spaces are read off the title) or the build fails. A part may be a list of its own, one level deep: a group (a long word). On the Work's own page the group stays whole where the title has 11em of room and breaks between its phrases where it does not (a container query in `WorkPage.astro`; from 48rem the copy column never gets narrower than the group); in a card it always flows with the other phrases, so the name breaks at the group's seam and takes no extra line (`WorkCards.astro`). The group's span carries the class `phrase-group` (`Phrases.astro`); rules select the class, never `span:has(> span)`, which a browser without `:has()` drops whole (`works.spec.mjs` checks). State names and symbols come from `src/lib/states.mjs` only (◐ WIP, ■ Done; no symbol for planned).
- **Log archive**: a new Markdown file in `src/content/log/` becomes the newest archive entry, so its path replaces the old one in `public/_routes.json` (a unit test fails until it does). Functions write absolute URLs through `functions/_lib/site.js`, never from the request's host.
- **Functions**: every page Function exports `onRequestHead = headOf(onRequestGet)` (`_lib/http.js`), so HEAD answers like GET; one that adds CMS data to a static file asks for it with `staticPage()` (`_lib/shell.js`), never `context.next()`, which would pass on the visitor's validators and answer 304 without the posts (so these paths never answer 304). Unit tests fail otherwise.
- **Redirects**: a rule in `public/_redirects` hides a page built at its path; delete the rule when the page appears (`site.spec.mjs` fails until then).
- **Links to another language**: a section or RSS label (header, footer, breadcrumb) that leads from an English or Korean page to a Japanese page shows "(ja)" and is named in words through `jaMarked()` (`src/i18n/ui.ts`); the Korean wordmark and root crumb are named in words only (`ui.ko.home`); for buttons and links in running text, the words of the link or the text beside it say it. Language links that are versions of the page carry `rel="alternate"`; the update marks pass over them.
- **Print**: the print block in `global.css` repeats the PAPER token values; change a token there too.
- **About** says how many pages are in Korean: a second file under `src/content/ko/works/` fails `reading.spec.mjs` until both About pages are edited.

## Writing Log posts

When asked to write or publish a Log post, use the CMS through `site/scripts/cms.mjs`, not a Markdown file under `src/content/log/` (those are the pre-CMS archive):

1. Write the post as Markdown with front matter (`title`, `slug`, `excerpt`, `tags`, `status`, optionally `featured_image`) in the scratchpad, not in the repository. Give an ASCII `slug`: a Japanese title alone becomes `post-<random>`.
2. Follow the Privacy rule above and the site's voice (light, short sentences; headings with `##`). `push` refuses a file containing a forbidden string before sending anything; posts written in the admin UI are not checked.
3. A post about a Work links that Work in its first paragraph (`[…](/works/<slug>/)`); when the post is published, the Work's Markdown gets a link to it (`/log/p/<slug>/`).
4. `node scripts/cms.mjs push <file>` saves a draft; add `--publish` only when the user asked to publish. Same slug = update.
5. Report the URL it prints. `list` and `get <slug>` read existing posts.

It authenticates with the `CMS_API_TOKEN` secret of the Pages project, set as a network secret of the Claude environment for `yunoxia.one` (the proxy adds the header; the script re-runs itself with `NODE_USE_ENV_PROXY=1` so Node's fetch goes through the proxy) or, failing that, as `CMS_TOKEN` (DEPLOY.md 4-6). If it answers "not authorised", say so and do not ask for the token in chat. Image upload needs the R2 binding `IMAGES`. The CLI strips JPEG, PNG and WebP metadata (EXIF, GPS, text) but cannot resize: shrink images to 2000 px on the long side first (e.g. `convert in.jpg -auto-orient -resize 2000x2000\> -strip -quality 85 out.jpg`). The admin UI shrinks and re-encodes uploads itself.

## Caching (`public/_headers`)

| Path | Cache-Control |
| --- | --- |
| everything by default (HTML, `sw.js`, favicons) | `public, max-age=0, must-revalidate` |
| `/_astro/*` (hashed build output) | `public, max-age=31536000, immutable` |
| `/assets/*` (images) | `public, max-age=31536000, immutable` |

- **Changing an image under `/assets/`: use a new filename** (e.g. `ogp-v3.png` → `ogp-v4.png`) and update the references. Overwriting in place leaves visitors on the old file for a year.
- Files at the public root (favicons, `robots.txt`) revalidate on every load and can be overwritten.
- Do not add a catch-all rewrite to `/index.html`: it turns every missing URL into a soft 404.

## Git Workflow

- Feature branches: `claude/<description>` or `codex/<description>`.
- PR-based. Cloudflare Pages posts a preview URL on each PR. CI (`.github/workflows/ci.yml`) runs the privacy check, unit tests, the build, the e2e suite and the Pages-only tests on every PR and on `main`. Claude reviews every PR on open and on each push (`.github/workflows/claude-review.yml`, rules in `REVIEW.md`); Codex also reviews when its quota allows.
- Merging to `main` deploys straight to yunoxia.one.
- Commit messages: English or Japanese, describing what changed and why.

---

**Last Updated**: 2026-12-25
**Maintained By**: yuta1558 / yunoxia.one
