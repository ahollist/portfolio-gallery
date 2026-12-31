# Host setup & deploy

## One-time host setup

1. **cPanel → Select PHP Version:** PHP 8.4 with `exif`, `gd`, `imagick`.
2. **File Manager:** create `public_html/portfolio/photos/` and `public_html/portfolio/cache/` (cache writable, 755/775).
3. Create a dedicated FTP account scoped to `public_html/` (not the main cPanel account).
4. **GitHub → Settings → Environments → `env` → Environment secrets:** `FTP_SERVER`, `FTP_USERNAME` (full username incl. `@example.com`), `FTP_PASSWORD`. Optional repo variable `PORTFOLIO_PATH` (single segment, must match `portfolio.path` in `site.config.php`; cannot collide with a `root/` directory).
5. **Optional parity check:** copy `scripts/doctor.php` temporarily to your account home directory (outside `public_html/`), run `php doctor.php` in cPanel Terminal, then delete it. Never leave diagnostics in the docroot.

## Manual deploy

Pushing to `main` never deploys. Go to **Actions → Deploy to web host (manual) → Run workflow**:

1. Run with **Dry run** checked (default). Confirm zero changes under `portfolio/photos/`, `portfolio/cache/`, or host-local files (`site.config.php`, `cgi-bin/`).
2. Run again with **Dry run** unchecked to sync code. Enable **Required reviewers** on the `env` environment for an extra approval gate.

The deploy is gated on the full test suite. Two FTP sync state files are kept (`.ftp-deploy-sync-state-root.json` at the web root and `.ftp-deploy-sync-state.json` in `<PORTFOLIO_PATH>/`). Apache/LiteSpeed `.htaccess` denies direct access to local config and state files; on Nginx add equivalent `deny` rules for `site.config.php`, `.ftp-deploy-sync-state*.json`, `gallery.json`, `signature.json`, `refresh.json`, and `index.lock`.
