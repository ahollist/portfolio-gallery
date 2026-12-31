# Photography Portfolio

A minimalist, dependency-free photography portfolio and landing site for **PHP-capable web hosting** (cPanel/LiteSpeed such as Namecheap Stellar Plus, other Apache or Nginx+PHP-FPM hosts, or a VPS). It is **not for static-only hosts** (GitHub Pages, S3-only, etc.) because PHP indexes `photos/` on demand and discovers drop-in themes/pages at runtime.

The web root serves a landing page (`root/`) with a card linking to the portfolio (`portfolio/` → `example.com/portfolio/`). Photos uploaded to `public_html/portfolio/photos/` are auto-indexed on the next page load — no cron, build step, database, or GitHub push for content. GitHub hosts code only and deploys via FTPS.

## How it works

- `root/index.php` renders the landing page from shared site config and drop-in `root/pages/*.json` card manifests, using the same drop-in themes and top-right settings menu (Theme + Spacing) as the portfolio.
- `portfolio/api/gallery.php` fingerprints the `photos/` tree (paths, mtimes, sizes, `tags.json` content hash, classifier version, and shared config), serves a cached JSON manifest when unchanged, and otherwise rescans under `flock()`. Public `?refresh=1` is coalesced under the lock and throttled to one forced rescan per 60 seconds (normal auto-indexing on file/config changes is unaffected).
- EXIF/IPTC metadata is read with PHP core extensions; Tier 1 auto tags are computed locally by `portfolio/api/classify.php` (no cloud vision API).
- WebP thumbnails (480px) and display copies (1600px) are generated incrementally in `cache/thumbs/` with EXIF stripped. Corrupt or stale-spec derivatives are regenerated automatically under stable URLs. Originals are never modified.
- The front end (`portfolio/index.html`, `portfolio/assets/`) and shared settings (`root/assets/`) are vanilla HTML/CSS/JS; `portfolio/assets/themes.php` auto-discovers theme files in `portfolio/assets/themes/`, and `portfolio/assets/site-text.php` injects the portfolio's personalized title/text synchronously before first paint.

## Local development

Requires PHP 8.4 with `exif`, `gd` (WebP), and `imagick`. The backend smoke suite also requires ExifTool (`brew install exiftool` on macOS).

```bash
php scripts/doctor.php                 # check PHP version, extensions, limits
php scripts/smoke_test.php             # 57 backend checks (ExifTool required; isolated temp fixtures)
php scripts/root_smoke_test.php        # 76 landing/about/blog/apps checks (isolated temp web root)
node scripts/frontend_test.js                               # 96 frontend checks
node scripts/baby_names_test.js                               # 47 baby-names app checks
node scripts/responsive_test.js                              # 63 responsive/theming checks
node scripts/consistency_test.js                             # 68 consistency/duplication checks

mkdir -p portfolio/photos portfolio/cache
cp test_photos/*.jpg portfolio/photos/       # gitignored copies; never commit photos
php -S 127.0.0.1:8002 -t root scripts/serve.php
# root landing:  http://127.0.0.1:8002/
# portfolio app: http://127.0.0.1:8002/portfolio/
```

`scripts/serve.php` is a tiny local router that mirrors the deployed URL layout (`/` → `root/`, `/<portfolio.path>/...` → `portfolio/`), deriving the subpath from `site.config.php` — the same value `root/assets/layout.php` uses for shared assets. So links, subpath-anchored JS, and local `site.config.php` personalization behave exactly as on the host.

**Repository layout** mirrors the deployed web root: `root/` syncs to `./` (landing, about, shared assets/config), `portfolio/` syncs to `./<PORTFOLIO_PATH>/` (gallery app). The subpath has one source per environment: `portfolio.path` in `site.config.php` locally/on the host, and the `PORTFOLIO_PATH` repository variable in GitHub Actions (defaults to `portfolio`). If you change the subpath, set both to the same value.

`scripts/frontend_test.js` uses the committed synthetic manifest `scripts/fixtures/gallery.json` by default (no photos required), or accepts an optional path to a live `gallery.php` JSON manifest. All of these checks (plus PHP/JS lint and ExifTool-assisted backend checks) run in GitHub Actions via `.github/workflows/test.yml`.

## One-time host setup (Namecheap example)

1. **cPanel → Select PHP Version:** choose **PHP 8.4** and enable `exif`, `gd`, and `imagick`.
2. **File Manager:** confirm `www/` is a symlink to `public_html/`. Create `public_html/portfolio/photos/` and `public_html/portfolio/cache/`; ensure `cache/` is writable by PHP (typically 755/775).
3. **FTP account:** create a dedicated FTP account scoped to `public_html/` (not the main cPanel account). The deploy workflow syncs `root/` to `./` and `portfolio/` to `./portfolio/` relative to that root.
4. **Optional parity check:** copy `scripts/doctor.php` temporarily to your account home directory (outside `public_html/`), run `php doctor.php` in cPanel Terminal, then delete the copy. Never leave diagnostics in the docroot.
5. **GitHub secrets** in the `env` environment (Settings → Environments → `env` → Environment secrets): `FTP_SERVER` (FTP hostname, e.g. `ftp.example.com`), `FTP_USERNAME` (**full** cPanel FTP username including `@example.com`, as shown in cPanel), and `FTP_PASSWORD`. The workflow declares `environment: env` so it can read these. Optional: set repository variable `PORTFOLIO_PATH` if your portfolio subpath differs from `portfolio` (and match `portfolio.path` in `site.config.php`). Other PHP hosts can use the same FTPS workflow or swap in SFTP/rsync/host Git deploy.

### Deploying (manual only)

Pushing to `main` **never deploys** — the workflow runs only via **Actions → Deploy to web host (manual) → Run workflow**, with **Dry run** checked by default. It first calls `.github/workflows/test.yml` and will not deploy unless the full test suite passes; that same **Tests** workflow also runs automatically on pushes and pull requests.

1. Run with **Dry run** checked. Confirm zero changes under `portfolio/photos/`, `portfolio/cache/`, or host-local files (`site.config.php`, `cgi-bin/`).
2. When satisfied, run again with **Dry run** unchecked to sync code. For an extra approval gate, enable **Required reviewers** on the `env` GitHub Environment.

Two separate FTP sync state files are kept (`.ftp-deploy-sync-state-root.json` at the web root, and `.ftp-deploy-sync-state.json` in `portfolio/`). `.htaccess` blocks direct access to local config and state files on Apache/LiteSpeed; Nginx hosts should add equivalent `deny` rules. Core behavior does not depend on `.htaccess`.

## Daily workflow

Upload JPEG/PNG/WebP/AVIF/GIF files to `www/portfolio/photos/` (or subfolders) via cPanel File Manager or FTP, then reload `example.com/portfolio/`. Edits, renames, and deletions are reflected on the next load. Append `?refresh=1` to `/portfolio/api/gallery.php` to force a full rescan.

### Tagging

Curated tags are merged from three sources into `tags` (authoritative); `autoTags` stay separate. The front end displays one deduplicated tag row combining both, controlled by the **Tags** visibility toggle in the top-right settings menu:

1. **Folder names** — `photos/landscapes/alpine-dawn.jpg` → `landscapes`.
2. **IPTC Keywords / Caption** (from Lightroom, Capture One, `exiftool`, etc.) via APP13. XMP-only keywords and Windows `XPKeywords` are out of scope.
3. **`photos/tags.json`** — keyed by path relative to `photos/` (filename-only also works for root-level files):

```json
{
  "defaults": { "hideAuto": ["horizontal"] },
  "landscapes/alpine-dawn.jpg": {
    "tags": ["favorites", "prints"],
    "caption": "Alpine dawn",
    "hideAuto": ["warm"],
    "exclude": false
  },
  "drafts/scratch.jpg": { "exclude": true }
}
```

`hideAuto` suppresses specific auto tags (globally via `defaults` or per photo); `exclude: true` skips a file entirely. A malformed `tags.json` falls back to empty overrides rather than breaking the gallery.

### View preferences

Theme (cream, dark, slate blue, charcoal, moss, plum plus any dropped-in theme), Spacing detent (Tight / Compact / Balanced / Spacious), Tags visibility, active tag filter, and sort order persist in `localStorage` under `portfolio-*` keys. Hiding the tag row keeps the active filter applied and remembers it for when Tags is shown again. The landing page and portfolio share `root/assets/prefs.js` (pre-paint theme/density/tags) and `root/assets/settings.js` (settings glide, theme swatches from `themes.php?manifest=1`, spacing detents), so Theme and Spacing carry across both pages.

### Themes (drop-in files)

Each theme is a standalone file in `portfolio/assets/themes/` defining its palette variables under an `html[data-theme="your-name"] { ... }` block (`--bg`, `--surface`, `--ink`, `--muted`, `--hairline`, `--active`, `--lb-backdrop`, `--lb-backdrop-overlay`, `--lb-backdrop-solid`, `--lb-panel`, `--dark-ink`, `--dark-muted`, `--dark-line`) plus a `.swatch-your-name { --swatch-preview: #...; }` rule. Optionally start the file with `/* Theme: Your Label */` for the swatch tooltip/aria label (otherwise the filename is converted to a label). Use `html[data-theme=...]` rather than `[data-theme=...]` so the selector outranks the `:root` defaults in `cream.css` regardless of load order. `portfolio/assets/themes.php` imports `cream.css` first (the `:root` base), then every other allowlisted `*.css` file, and `?manifest=1` returns JSON of discovered `{name, label, preview}` entries used by the settings menu to render swatches dynamically. Adding a theme requires **only** dropping in one CSS file — no HTML, JS, or registry edits, and the settings menu wraps/scrolls for many themes. `styles.css` contains structural tokens only, with no hardcoded palette or preview colors.

The registry takes no user input, allowlists filenames to `[a-z0-9_-]+\.css`, serves `text/css` (or `application/json`) with `nosniff` and `no-cache`, and only parses preview/label values.

## Personalization & configuration

The repository contains no personal data. To personalize a host, copy `site.config.example.php` from the repo to `site.config.php` in the host's web root (next to the deployed `site.config.defaults.php`), edit it, and leave it there. It is **gitignored, denied by `.htaccess`, and excluded from deploys**, so code updates never overwrite it. One file configures both the landing page and portfolio:

```php
<?php
return [
    // Visible on-page copy ("text boxes"), grouped by page: home (/) and portfolio (/portfolio/)
    'text' => [
        'home' => [
            'heading' => 'Your Name',
            'tagline' => 'Selected works.',
            'footer' => '',
        ],
        'portfolio' => [
            'heading' => 'Your Photographs',
            'homeLabel' => '← Home', // portfolio header back-link label
        ],
    ],
    // Browser title & site description metadata, separate from visible text
    'meta' => [
        'home' => [
            // 'title' => 'Your Name — Photography', // optional; defaults to text.home.heading + titleSuffix
            'description' => 'Photography by Your Name.',
        ],
        'portfolio' => [
            // 'title' => 'Your Photographs — Photography', // optional; defaults to text.portfolio.heading + titleSuffix
            'description' => 'A selection of photographs by Your Name.',
        ],
        'titleSuffix' => ' — Photography',
        'homeHref' => '/', // portfolio back link target; '' hides the link
    ],
    'social' => [
        'mode' => 'both', // 'icon', 'text', or 'both'
        'links' => [
            'github' => 'https://github.com/yourname',
            'instagram' => ['url' => 'https://instagram.com/yourname', 'label' => '@yourname'],
            // 'facebook' => 'https://facebook.com/yourname',
        ],
    ],
    'about' => [
        'enabled' => true,
        'title' => 'About',
        'cardDescription' => 'A little about me and this collection.',
        'order' => 20,
        'description' => "A paragraph about you.\n\nBlank lines start a new paragraph.",
        'image' => 'portrait.jpg', // file inside public_html/about/
        'imageAlt' => 'Portrait',
        'imageCaption' => '', // optional caption under the picture
    ],
    'blog' => [
        'enabled' => true,
        'title' => 'Blog',
        'cardDescription' => 'Notes, stories, and field reports.',
        'order' => 30,
    ],
    'apps' => [
        'enabled' => true,
        'title' => 'Apps',
        'cardDescription' => 'Small games and utilities.',
        'order' => 40,
    ],
    'portfolio' => ['path' => 'portfolio', 'cardTitle' => 'Portfolio', 'cardDescription' => '...'],
    'defaults' => ['theme' => 'cream', 'density' => 'compact', 'tagsVisible' => true],
    'options' => ['gpsEnabled' => false, 'linkOriginals' => false, 'lightboxOriginals' => true],
];
```

- `text.home.*` / `text.portfolio.*` — distinct visible copy per page: `heading` (each page's `<h1>`), plus `tagline`/`footer` (home) and `homeLabel` (portfolio back-link text).
- `meta.home.*` / `meta.portfolio.*` — distinct browser `<title>` (optional `title`, else `heading` + `titleSuffix`) and `<meta name="description">` per page; `meta.titleSuffix` and `meta.homeHref` are shared.
- `social.mode` / `social.links` — header social links anchored bottom-right on both pages, rendered in config order. `mode` is `'icon'` (theme-consistent SVG icons), `'text'` (labels), or `'both'`. Each key is a platform name (e.g. `github`, `instagram`, `facebook`, `x`, `linkedin`, `youtube`, `bluesky`, `flickr`, `pinterest`, `mastodon`, `email`, or any custom key with a generic icon); the value is a URL string (`https://` or `mailto:`) or `['url' => ..., 'label' => ...]` for a custom display name. Icons use `currentColor` so they follow the active theme, and no icon SVG markup is emitted when `links` is empty.
- `blog.*` — optional blog at `example.com/blog/` and its landing card; hidden (404) while `enabled` is `false`. Posts are single Markdown files dropped directly into `public_html/blog/posts/` (excluded from deploys), no build step.
- `apps.*` — optional apps page at `example.com/apps/` and its landing card; hidden (404) while `enabled` is `false`. Apps are drop-in folders or git submodules under `public_html/apps/` (see [Apps](#apps-drop-in-games--utilities)).
- `about.*` — optional About page at `example.com/about/` and its landing card. Card and page are hidden (404) while `enabled` is `false`; `title`, `cardDescription`, `order`, `description` (blank lines separate paragraphs, HTML-escaped), `imageAlt`, and optional `imageCaption` are all config-driven. Upload a picture directly to `public_html/about/portrait.jpg` (or set `image` to another filename) — no deploy needed for the picture, and deploy excludes `about/*.{jpg,jpeg,png,webp,avif,gif}` so your upload is never overwritten. Large pictures are capped to `min(100%, 20rem * density)` wide and `min(55vh, 26rem * density)` tall so they fit their column without upscaling; until a picture is uploaded, a subtle placeholder reserves the space.
- `portfolio.*` — web-root-relative path (`path`, also the default link for cards without `href`) and authoritative `cardTitle`/`cardDescription` for the portfolio card on the landing page (they take priority over `root/pages/portfolio.json`; that manifest only sets `order`, `href`, and `visible`).
- `defaults.*` — starting theme, density detent, and Tags visibility for new visitors (visitor `localStorage` preferences win).
- `options.*` — portfolio privacy/fidelity flags (see below).

Earlier `'site' => [...]` and shared `'text'`/`'meta'` configs are still accepted and normalized into the per-page keys automatically. The portfolio page's title/heading are injected synchronously by `portfolio/assets/site-text.php` so there is no flash of generic text before the gallery API responds.

Low-level portfolio settings live in `portfolio/config.php`:
- `thumb` / `display` — derivative dimensions and WebP quality.
- `classify` — Tier 1 heuristic thresholds; changing them invalidates the cache automatically.

### Landing page & drop-in pages

`root/index.php` is the landing page at `example.com/`. It reads `root/pages/*.json` (allowlisted filenames, sorted by `order` then `title`) and renders one card per valid, visible manifest:

```json
{
  "title": "Field Notes",
  "description": "Short essays and photostreams.",
  "href": "/notes/",
  "order": 20
}
```

Omit `href` to use `/<portfolio.path>/`; set `"visible": false` to hide a card. The portfolio card's title/description come from `portfolio.cardTitle` / `portfolio.cardDescription` in `site.config.php` (so `root/pages/portfolio.json` only needs `order`, plus optional `href`/`visible`). To add a page, drop a folder or file in the web root (e.g. `public_html/notes/index.html`) and add a JSON manifest to `root/pages/` (deployed by GitHub, or added directly on the host). Invalid JSON is skipped safely; values are HTML-escaped.

### About page

Enable the `about` section in `site.config.php`, write your `description`, and upload `public_html/about/portrait.jpg` (or set `about.image` to another filename). The landing page shows an **About** card and `/about/` renders the description beside the picture in columns aligned to the page/header-separator width (below `760px`, the text stacks above the picture); large pictures are capped to fit their column without upscaling. All pages follow the same template: header separator → page-specific content → footer separator (`--gap-section`). Everything uses the same themes, fonts, colors, fixed top-left Home link, settings menu, and header social links. When `enabled` is `false`, no card is shown and `/about/` returns 404.

### Blog (drop-in Markdown posts)

Enable the `blog` section in `site.config.php`, then upload a single `.md` file into `public_html/blog/posts/` (no deploy or build step; `blog/posts/**` is excluded from deploys). Example `first-light.md`:

```markdown
---
title: First Light
date: 2026-12-27
summary: A short walk before sunrise.
---

A paragraph with **bold**, *italic*, and [a link](/portfolio/).

![Morning branches](branch.jpg)

## Notes

- Cold air
- Soft shadows
```

- `/blog/` lists posts newest-first (by `date`, falling back to file mtime); `/blog/?post=first-light` renders the post.
- Supported Markdown: `##`/`###` headings, paragraphs, bullet lists, `**bold**`, `*italic*`, `[links](url)`, and `![caption](image.jpg)` images with captions.
- Upload images alongside the `.md` file in `public_html/blog/posts/` (e.g. `branch.jpg`); images are capped to fit the content column without frames or upscaling, captions use the shared eyebrow typography, and all HTML is escaped with URL allowlisting (`https?://`, `mailto:`, `/`, or safe relative paths).
- The page follows the same template as the other pages: header separator → post/content → footer separator, with the shared themes, settings menu, social links, and fixed top-left Home link.

### Apps (drop-in games & utilities)

Enable the `apps` section in `site.config.php`. `/apps/` lists apps; `/apps/?app=<slug>` launches one inside the page in a sandboxed iframe (so the app's own CSS/JS stays isolated while the page keeps the shared header/footer and bounds).

**Drop in a host-only app (no deploy/build):** upload a folder to `public_html/apps/<slug>/` containing an `index.html`. It appears on the next page load. Because deploys use `dangerous-clean-slate: false`, host-only folders are not overwritten or deleted.

**Ship an app as a git submodule (deployed):**
```bash
git submodule add <repo-url> root/apps/<slug>
git commit -am "Add app submodule"
```
The deploy workflow checks out submodules recursively, so tracked/submodule apps are published with the site.

**Optional `app.json` manifest** (inside the app folder):
```json
{
  "title": "Snake",
  "description": "A tiny canvas snake game.",
  "entry": "index.html",
  "order": 10,
  "width": 520,
  "height": 560
}
```
- Discovery: any `apps/<slug>/` (or one grouped level like `apps/agent/<slug>/`) with an `index.html` or `app.json` is listed. Slugs/entry paths are validated (no `..`, no absolute URLs/schemes, realpath must stay inside the app dir); invalid entries are skipped and missing/unsafe selections return 404.
- Apps run client-side (vanilla JS/Canvas/DOM) with no build step or dependencies. The iframe sandbox allows scripts/forms/pointer-lock/downloads/same-origin/popups so typical small games and utilities work. Treat apps as trusted code: `allow-same-origin` is required for same-origin themes/storage, so only install apps from sources you trust.
- **Site themes (opt-in):** include `<script src="/assets/app-theme.js"></script>` in your app and style with the shared tokens (`--bg`, `--surface`, `--ink`, `--muted`, `--hairline`, `--active`, `--density`). The helper loads the site's theme CSS, reads `portfolio-theme`/`portfolio-density`, and applies live updates when the visitor changes Theme or Spacing on the parent page (via `postMessage`, `storage`, and `?theme=&density=&themes=` URL params). The parent page passes the theme/density into the iframe and fullscreen link; apps that don't include the helper keep their own styling.
- Example agent-made apps live in `root/apps/agent/` (`snake`, `life`, `baby-names`) to keep clearly agent-developed apps organized; all use the shared site theme; Snake has themed start/pause/game-over screens and a detented speed slider (Slow–Fast, persisted locally). **Baby Names** scores SSA top-1,000 names per year across a selected range (1880–2025) from `aruljohn/popular-baby-names` and takes the top X **combined** (25 / 50 / 100 / 200, default 50 — not top X per year). It runs head-to-head Elo comparisons (starting with higher-ranked names and mixing in lower ranks as you go, with matchups following current Elo ranks), persists the session across refreshes, includes a last-name preview, an × to exclude names, a setup confirmation page and analytics Pool tab for reviewing/editing the active pool (delete, add by SSA year range or typed names), an in-session Add names dialog, skip matchup, and offers power rankings, stats (with excluded-name restore), and shareable comparison codes.

### Privacy note

`public_html/portfolio/photos/` lives inside the web root and original `src` paths appear in the public JSON, so originals are URL-accessible regardless of UI flags — `gpsEnabled`, `linkOriginals`, and the context-menu/drag deterrent are UI-level, not access control. Strip GPS before upload (`exiftool -gps:all=`) if you need strict GPS privacy, or set `lightboxOriginals: false` under `options` in `site.config.php` to serve only EXIF-stripped derivatives.

## Troubleshooting

- **New photo missing:** check the extension allowlist in `config.php`, confirm it is not a symlink or hidden file, and check `error_log` for `gallery.php: skipping ...` (corrupt images are skipped).
- **Stale gallery:** check `cache/` writability, then try `/portfolio/api/gallery.php?refresh=1`. Editing `site.config.php` also invalidates the gallery cache via its content hash.
- **PHP errors:** `error_log()` records skipped images, malformed `tags.json`, and rescan failures; the API returns `{"error": "..."}` with HTTP 500 on hard failures.
- **EXIF quirks:** PHP exposes EXIF 2.32 `OffsetTimeOriginal` and `LensModel` as `UndefinedTag:0x9011` / `0xA434`; the backend reads both named and raw forms.
