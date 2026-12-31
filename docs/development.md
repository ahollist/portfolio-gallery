# Local development & tests

```bash
mkdir -p portfolio/photos portfolio/cache
cp test_photos/*.jpg portfolio/photos/
php -S 127.0.0.1:8002 -t root scripts/serve.php
# http://127.0.0.1:8002/ and http://127.0.0.1:8002/portfolio/
```

`scripts/serve.php` mirrors the deployed layout (`/` → `root/`, `/<portfolio.path>/...` → `portfolio/`) using `portfolio.path` from local `site.config.php`.

```bash
php scripts/doctor.php        # PHP version, extensions, limits
php scripts/smoke_test.php    # 133 PHP checks (gallery + landing/about/blog/apps)
node scripts/site_test.js     # 274 JS checks (frontend, Baby Names, responsive, consistency)
```

`node scripts/site_test.js` accepts an optional path to a live `gallery.php` JSON manifest instead of `scripts/fixtures/gallery.json`. All suites + lint run in GitHub Actions (`.github/workflows/test.yml`) and gate manual deploys.

## Troubleshooting

- **New photo missing:** check the extension allowlist in `portfolio/config.php`, confirm it isn't a symlink or hidden file, and check `error_log` for `gallery.php: skipping ...`.
- **Stale gallery:** check `cache/` writability, then try `/portfolio/api/gallery.php?refresh=1`; check PHP `error_log` for skipped images or rescan failures.
- **EXIF quirks:** PHP exposes EXIF 2.32 `OffsetTimeOriginal` and `LensModel` as `UndefinedTag:0x9011` / `0xA434`; the backend reads both named and raw forms.
