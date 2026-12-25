# Photography Portfolio

A minimalist, dependency-free photography portfolio for Namecheap Stellar Plus (cPanel), installed at a subpath such as `example.com/portfolio/`. Photos uploaded to `public_html/portfolio/photos/` are auto-indexed on the next page load — no cron, build step, database, or GitHub push for content. GitHub hosts code only and deploys `dev/` into `public_html/portfolio/` via FTPS.

## How it works

- `dev/api/gallery.php` fingerprints the `photos/` tree (paths, mtimes, sizes, `tags.json` content hash, and classifier version), serves a cached JSON manifest when unchanged, and otherwise rescans under `flock()`.
- EXIF/IPTC metadata is read with PHP core extensions; Tier 1 auto tags are computed locally by `dev/api/classify.php` (no cloud vision API).
- WebP thumbnails (480px) and display copies (1600px) are generated incrementally in `cache/thumbs/` with EXIF stripped. Originals are never modified.
- The front end (`dev/index.html`, `dev/assets/`) is vanilla HTML/CSS/JS.

## Local development

Requires PHP 8.4 with `exif`, `gd` (WebP), and `imagick`.

```bash
php scripts/doctor.php                 # check PHP version, extensions, limits
php scripts/smoke_test.php             # 47 backend checks (isolated temp fixtures)
node scripts/frontend_test.js /tmp/oc-gallery-fixture.json   # 72 frontend checks
node scripts/responsive_test.js                              # 42 mobile/layering/density checks

mkdir -p dev/photos dev/cache
cp test_photos/*.jpg dev/photos/       # gitignored copies; never commit photos
php -S 127.0.0.1:8000 -t dev
# open http://127.0.0.1:8000

# To mirror the production subpath (serves the app at /dev/):
php -S 127.0.0.1:8001 -t .
# open http://127.0.0.1:8001/dev/
```

`scripts/frontend_test.js` takes an optional path to a `gallery.php` JSON manifest (defaults to `/tmp/oc-gallery-fixture.json`); produce one with `curl -sS http://127.0.0.1:8000/api/gallery.php > /tmp/oc-gallery-fixture.json`.

## One-time Namecheap setup

1. **cPanel → Select PHP Version:** choose **PHP 8.4** and enable `exif`, `gd`, and `imagick` (optional: `curl` for a future vision API).
2. **File Manager:** confirm `www/` is a symlink to `public_html/`. Create `public_html/portfolio/photos/` and `public_html/portfolio/cache/`; ensure `cache/` is writable by PHP (typically 755/775).
3. **FTP account:** create a dedicated FTP account scoped to `public_html/` (not the main cPanel account). The deploy workflow syncs into `./portfolio/` relative to that account root.
4. **Optional parity check:** copy `scripts/doctor.php` temporarily to your account home directory (outside `public_html/`), run `php doctor.php` in cPanel Terminal, then delete the copy. Never leave diagnostics in the docroot.
5. **GitHub secrets** in the `env` environment (Settings → Environments → `env` → Environment secrets): `FTP_SERVER` (FTP hostname, e.g. `ftp.example.com`), `FTP_USERNAME` (**full** cPanel FTP username including `@example.com`, as shown in cPanel), and `FTP_PASSWORD`. The workflow declares `environment: env` so it can read these.

### First deploy

1. In GitHub Actions, run **Deploy to Namecheap** manually with **Dry run** checked. Confirm zero changes under `photos/` and `cache/` (only code files sync).
2. Run again with **Dry run** unchecked (or push a commit to `main`). Subsequent pushes deploy automatically.

`.ftp-deploy-sync-state.json` in the deployed `portfolio/` directory tracks synced files; `dev/.htaccess` blocks direct access to it, `config.php`, and internal cache files. Core behavior does not depend on `.htaccess`.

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

Theme (cream, dark, slate blue, moss), Spacing detent (Tight / Compact / Balanced / Spacious), Tags visibility, active tag filter, and sort order persist in `localStorage` under `portfolio-*` keys. Hiding the tag row keeps the active filter applied and remembers it for when Tags is shown again.

### Themes (drop-in files)

Each theme is a standalone file in `dev/assets/themes/` defining its palette variables (`--bg`, `--surface`, `--ink`, `--muted`, `--hairline`, `--active`, `--lb-backdrop`, `--lb-panel`, `--dark-ink`, `--dark-muted`, `--dark-line`) plus its own `--swatch-preview` color. `dev/assets/themes.php` emits an `@import` for every `*.css` file in that directory, so adding a file requires no registry edit — then add a matching `<button class="swatch" data-theme="your-name">` in `dev/index.html`. Theme names are derived from the swatches, so no JS edits are needed. `styles.css` contains no palette or preview colors.

The registry takes no user input, never echoes file contents, allowlists filenames to `[a-z0-9_-]+\.css`, and serves `text/css` with `nosniff` and `no-cache`.

## Configuration (`dev/config.php`)

- `site.title` — header title.
- `site.gpsEnabled` — include GPS coordinates in the API/Info panel (default `false`).
- `site.linkOriginals` — show a direct "Original" link in the lightbox (default `false`).
- `site.lightboxOriginals` — load untouched full-resolution originals in the lightbox for maximum fidelity (default `true`). Set to `false` to serve the smaller EXIF-stripped display derivative instead.
- `thumb` / `display` — derivative dimensions and WebP quality.
- `classify` — Tier 1 heuristic thresholds; changing them invalidates the cache automatically.

### Privacy note

`public_html/portfolio/photos/` lives inside the web root and original `src` paths appear in the public JSON, so originals are URL-accessible regardless of UI flags — `gpsEnabled`, `linkOriginals`, and the context-menu/drag deterrent are UI-level, not access control. Strip GPS before upload (`exiftool -gps:all=`) if you need strict GPS privacy, or set `lightboxOriginals: false` to serve only EXIF-stripped derivatives.

## Troubleshooting

- **New photo missing:** check the extension allowlist in `config.php`, confirm it is not a symlink or hidden file, and check `error_log` for `gallery.php: skipping ...` (corrupt images are skipped).
- **Stale gallery:** check `cache/` writability, then try `/portfolio/api/gallery.php?refresh=1`.
- **PHP errors:** `error_log()` records skipped images, malformed `tags.json`, and rescan failures; the API returns `{"error": "..."}` with HTTP 500 on hard failures.
- **EXIF quirks:** PHP exposes EXIF 2.32 `OffsetTimeOriginal` and `LensModel` as `UndefinedTag:0x9011` / `0xA434`; the backend reads both named and raw forms.
