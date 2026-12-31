# Personal PHP Site

A dependency-free landing page, photo gallery, About page, blog, and launchable apps for PHP 8.4 hosting. Upload content to the host and it appears on the next page load; no build step, database, or third-party libraries. GitHub hosts code only and deploys manually via FTPS.

## Quick start (local)

Requires PHP 8.4 (`exif`, `gd`, `imagick`), ExifTool for backend tests, and Node 22.

```bash
mkdir -p portfolio/photos portfolio/cache
cp test_photos/*.jpg portfolio/photos/
php -S 127.0.0.1:8002 -t root scripts/serve.php
# http://127.0.0.1:8002/  (landing, /portfolio/, /about/, /blog/, /apps/)
```

```bash
php scripts/doctor.php        # PHP/extensions/limits check
php scripts/smoke_test.php    # 134 PHP checks
node scripts/site_test.js     # 274 JS checks (frontend, apps, responsive, consistency)
```

## Docs

- [Host setup & manual deploy](docs/setup.md)
- [Configuration (`site.config.php`)](docs/configuration.md)
- [Content drop-ins (photos, About, blog, apps, privacy)](docs/content.md)
- [Local development & tests](docs/development.md)

`root/` deploys to `./`; `portfolio/` deploys to `./<PORTFOLIO_PATH>/` (default `portfolio`).
