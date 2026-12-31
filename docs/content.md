# Content drop-ins

## Photos

Upload JPEG/PNG/WebP/AVIF/GIF to `public_html/portfolio/photos/` (subfolders allowed), then reload `/portfolio/`. EXIF/IPTC is read locally; WebP derivatives are cached in `cache/thumbs/` with EXIF stripped. `?refresh=1` forces a rescan (coalesced and throttled to one per 60s; normal auto-indexing is unaffected). Editing `site.config.php` also invalidates the cache.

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

`hideAuto` suppresses auto tags; `exclude: true` skips a file entirely.

## About

Enable `about` in `site.config.php`, write `description`, and upload `public_html/about/portrait.jpg` (or set `about.image`). No deploy needed for the image.

## Blog

Upload a single `.md` file into `public_html/blog/posts/` (excluded from deploys) alongside any images:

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

## Apps

Enable `apps` in `site.config.php`. Upload a folder with `index.html` to `public_html/apps/<slug>/` (host-only, no deploy), or ship one as a submodule:

```bash
git submodule add <repo-url> root/apps/<slug>
```

Optional `app.json`:

```json
{
  "title": "Snake", "description": "A tiny canvas game.",
  "entry": "index.html", "order": 10, "width": 560, "height": 640
}
```

`/apps/?app=<slug>` launches it inside the page frame. Add `<script src="/assets/prefs.js"></script><script src="/assets/app-theme.js"></script>` and use `--bg`, `--surface`, `--ink`, `--muted`, `--hairline`, `--active`, `--density` to follow the site theme live. Bundled examples in `root/apps/agent/`: `snake`, `life`, `baby-names` (SSA-ranked name comparisons with power rankings, stats, pool editing, and share codes). Apps are trusted code — only install sources you trust.

## Privacy note

`public_html/portfolio/photos/` is inside the web root and original `src` paths appear in the public JSON, so originals are URL-accessible regardless of UI flags. `gpsEnabled`, `linkOriginals`, and the right-click/drag deterrent are UI-level, not access control. Strip GPS before upload (`exiftool -gps:all=`) or set `options.lightboxOriginals: false` to serve EXIF-stripped derivatives only.
