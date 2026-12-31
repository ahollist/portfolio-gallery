# Personal PHP Site

A dependency-free landing page, photo gallery, About page, blog, and launchable apps for PHP 8.4 hosting. No build step, database, or third-party libraries: upload content to the host and it appears on the next page load. GitHub hosts code only; deploys are manual FTPS.

## Local setup

Requires PHP 8.4 (`exif`, `gd`, `imagick`) and Node 22 for tests. Backend tests also need ExifTool (`brew install exiftool`).

```bash
mkdir -p portfolio/photos portfolio/cache
cp test_photos/*.jpg portfolio/photos/
php -S 127.0.0.1:8002 -t root scripts/serve.php
```

Open `http://127.0.0.1:8002/` (landing), `/portfolio/`, `/about/`, `/blog/`, `/apps/`.

```bash
php scripts/doctor.php
php scripts/smoke_test.php             # 133 PHP checks (gallery + landing/about/blog/apps)
node scripts/site_test.js              # 274 JS checks (frontend, apps, responsive, consistency)
```

`root/` deploys to `./`; `portfolio/` deploys to `./<PORTFOLIO_PATH>/` (default `portfolio`). `scripts/serve.php` mirrors that layout locally using `portfolio.path` from your local config.

## Host setup (one time)

1. Enable **PHP 8.4** + `exif`, `gd`, `imagick` in cPanel. Create `public_html/portfolio/photos/` and `public_html/portfolio/cache/` (writable, 755/775).
2. Create a dedicated FTP account scoped to `public_html/`.
3. In GitHub: **Settings → Environments → `env` → Environment secrets**, add `FTP_SERVER`, `FTP_USERNAME` (full username incl. `@example.com`), `FTP_PASSWORD`. Optional repo variable `PORTFOLIO_PATH` (must match `portfolio.path` below; single segment).

Deploy: **Actions → Deploy to web host (manual) → Run workflow**. Dry run is the default; tests gate the deploy. Host uploads and `site.config.php` are never overwritten.

## Personalize

Copy `site.config.example.php` to `site.config.php` in the web root (gitignored, denied by `.htaccess`, excluded from deploys):

```php
<?php
return [
    'text' => [
        'home' => ['heading' => 'Your Name', 'tagline' => 'Selected works.', 'footer' => ''],
        'portfolio' => ['heading' => 'Your Photographs', 'homeLabel' => '← Home'],
    ],
    'meta' => [
        'home' => ['description' => 'Photography by Your Name.'],
        'portfolio' => ['description' => 'A selection of photographs.'],
        'titleSuffix' => ' — Photography',
        'homeHref' => '/',
    ],
    'social' => ['mode' => 'both', 'links' => [
        'github' => 'https://github.com/yourname',
        'instagram' => ['url' => 'https://instagram.com/yourname', 'label' => '@yourname'],
    ]],
    'about' => [
        'enabled' => true, 'title' => 'About', 'order' => 20,
        'cardDescription' => 'A little about me.',
        'description' => "A paragraph.\n\nBlank lines start a new paragraph.",
        'image' => 'portrait.jpg', 'imageAlt' => 'Portrait', 'imageCaption' => '',
    ],
    'blog' => ['enabled' => true, 'title' => 'Blog', 'order' => 30, 'cardDescription' => 'Notes.'],
    'apps' => ['enabled' => true, 'title' => 'Apps', 'order' => 40, 'cardDescription' => 'Games & tools.'],
    'portfolio' => ['path' => 'portfolio', 'cardTitle' => 'Portfolio', 'cardDescription' => 'Browse my photos.'],
    'defaults' => ['theme' => 'cream', 'density' => 'compact', 'tagsVisible' => true],
    'options' => ['gpsEnabled' => false, 'linkOriginals' => false, 'lightboxOriginals' => true],
];
```

Disabled sections omit their landing card and return 404. Themes (`cream`, `dark`, `blue`, `charcoal`, `moss`, `plum`), Spacing, Tags, and Sort persist in `localStorage` and carry across pages. Drop a new CSS file in `portfolio/assets/themes/` to add a theme (see existing files for the variable contract).

## Content drop-ins

### Photos

Upload JPEG/PNG/WebP/AVIF/GIF to `public_html/portfolio/photos/` (subfolders allowed), then reload `/portfolio/`. EXIF/IPTC is read locally; WebP derivatives are cached in `cache/thumbs/` with EXIF stripped. `?refresh=1` forces a rescan (throttled to once per 60s).

Curated tags come from folder names, IPTC keywords, and `photos/tags.json`:

```json
{
  "defaults": { "hideAuto": ["horizontal"] },
  "landscapes/alpine-dawn.jpg": {
    "tags": ["favorites"], "caption": "Alpine dawn", "hideAuto": ["warm"]
  },
  "drafts/scratch.jpg": { "exclude": true }
}
```

### Landing cards

Drop `root/pages/<name>.json` (deployed) or create a folder directly in `public_html/`:

```json
{ "title": "Field Notes", "description": "Short essays.", "href": "/notes/", "order": 20 }
```

### About

Enable `about` above, then upload `public_html/about/portrait.jpg` (or set `about.image`). No deploy needed for the image.

### Blog

Upload a single `.md` file to `public_html/blog/posts/` (excluded from deploys) alongside any images:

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
```

`/blog/` lists posts newest-first; `/blog/?post=first-light` renders one. Supports `##`/`###`, paragraphs, bullet lists, emphasis, links, and `![caption](image.jpg)`.

### Apps

Enable `apps` above. Upload a folder with `index.html` to `public_html/apps/<slug>/` (host-only, no deploy), or ship one as a submodule:

```bash
git submodule add <repo-url> root/apps/<slug>
```

Optional `app.json` inside the app folder:

```json
{
  "title": "Snake", "description": "A tiny canvas game.",
  "entry": "index.html", "order": 10, "width": 560, "height": 640
}
```

`/apps/?app=<slug>` launches it in the page frame. Add `<script src="/assets/app-theme.js"></script>` and use `--bg`, `--surface`, `--ink`, `--muted`, `--hairline`, `--active`, `--density` to follow the site theme live. Bundled examples: `snake`, `life`, `baby-names` (SSA-ranked name comparisons with power rankings, stats, pool editing, and share codes). Apps are trusted code: only install sources you trust.

## Notes

- **Originals are public:** `public_html/portfolio/photos/` is inside the web root, so GPS/privacy flags are UI-level only. Strip GPS before upload (`exiftool -gps:all=`) or set `lightboxOriginals: false` to serve derivatives only.
- **Stale gallery:** check `cache/` writability, then try `/portfolio/api/gallery.php?refresh=1`; check PHP `error_log` for skipped images.
