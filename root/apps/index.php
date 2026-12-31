<?php
declare(strict_types=1);

header('Cache-Control: no-cache');

require_once dirname(__DIR__) . '/site_config.php';
require_once dirname(__DIR__) . '/social.php';
require_once dirname(__DIR__) . '/assets/layout.php';

// Deployed: dirname(__DIR__, 2) is parent of public_html, __DIR__ is public_html/apps.
// Locally:  dirname(__DIR__, 2) is repo root, __DIR__ is root/apps.
$cfg = siteConfigLoad(dirname(__DIR__, 2), dirname(__DIR__));
$appsCfg = $cfg['apps'] ?? [];

if (($appsCfg['enabled'] ?? false) !== true) {
    http_response_code(404);
    header('Content-Type: text/plain; charset=utf-8');
    echo "Not found\n";
    exit;
}

$homeText = $cfg['text']['home'] ?? [];
$homeMeta = $cfg['meta']['home'] ?? [];
$appsTitle = (string) ($appsCfg['title'] ?? 'Apps');
$description = (string) ($homeMeta['description'] ?? 'A minimalist photography portfolio.');
$footer = (string) ($homeText['footer'] ?? '');
$titleSuffix = (string) ($cfg['meta']['titleSuffix'] ?? ' — Photography');
$appsDir = __DIR__;
$appsBaseHref = '/apps/';

function appsLabelFromSlug(string $slug): string
{
    $base = basename(str_replace('\\', '/', $slug));
    $label = ucwords(str_replace(['-', '_'], ' ', $base));
    return trim($label) !== '' ? $label : $slug;
}

function appsIsSafeSegment(string $segment): bool
{
    return $segment !== '' && preg_match('/^[a-z0-9_-]+$/i', $segment) === 1;
}

function appsSafeSlug(string $slug): ?string
{
    $slug = str_replace('\\', '/', trim($slug));
    $slug = trim($slug, '/');
    if ($slug === '' || str_contains($slug, "\0")) {
        return null;
    }
    $parts = explode('/', $slug);
    if (count($parts) > 2) {
        return null;
    }
    foreach ($parts as $part) {
        if (!appsIsSafeSegment($part)) {
            return null;
        }
    }
    return implode('/', $parts);
}

function appsSafeEntry(string $appsDir, string $slug, string $entry): ?string
{
    $slug = appsSafeSlug($slug);
    if ($slug === null) {
        return null;
    }
    $entry = str_replace('\\', '/', trim($entry));
    if ($entry === '' || str_contains($entry, "\0") || str_starts_with($entry, '/')) {
        return null;
    }
    foreach (explode('/', $entry) as $part) {
        if ($part === '' || $part === '.' || $part === '..') {
            return null;
        }
    }
    $appsRoot = realpath($appsDir);
    $appRoot = realpath($appsDir . '/' . $slug);
    $target = realpath($appsDir . '/' . $slug . '/' . $entry);
    if ($appsRoot === false || $appRoot === false || $target === false) {
        return null;
    }
    if (!str_starts_with($appRoot, $appsRoot . DIRECTORY_SEPARATOR) || !str_starts_with($target, $appRoot . DIRECTORY_SEPARATOR)) {
        return null;
    }
    if (!is_file($target)) {
        return null;
    }
    return $entry;
}

/** @return array<string,mixed>|null */
function appsReadManifest(string $dir): ?array
{
    $manifestPath = $dir . '/app.json';
    if (!is_file($manifestPath)) {
        return null;
    }
    $raw = @file_get_contents($manifestPath);
    $decoded = $raw !== false ? json_decode($raw, true) : null;
    return is_array($decoded) ? $decoded : null;
}

/**
 * @return array{slug:string,title:string,description:string,entry:string,order:float,width:int,height:int}|null
 */
function appsLoadApp(string $appsDir, string $slug): ?array
{
    $slug = appsSafeSlug($slug);
    if ($slug === null) {
        return null;
    }
    $dir = $appsDir . '/' . $slug;
    if (!is_dir($dir)) {
        return null;
    }
    $manifest = appsReadManifest($dir) ?? [];
    $entry = appsSafeEntry($appsDir, $slug, (string) ($manifest['entry'] ?? 'index.html'));
    if ($entry === null) {
        return null;
    }
    return [
        'slug' => $slug,
        'title' => trim((string) ($manifest['title'] ?? appsLabelFromSlug($slug))) ?: appsLabelFromSlug($slug),
        'description' => trim((string) ($manifest['description'] ?? '')),
        'entry' => $entry,
        'order' => isset($manifest['order']) && is_numeric($manifest['order']) ? (float) $manifest['order'] : 100.0,
        'width' => isset($manifest['width']) && is_numeric($manifest['width']) ? max(240, (int) $manifest['width']) : 0,
        'height' => isset($manifest['height']) && is_numeric($manifest['height']) ? max(240, (int) $manifest['height']) : 560,
    ];
}

/** @return list<array{slug:string,title:string,description:string,entry:string,order:float,width:int,height:int}> */
function appsDiscover(string $appsDir): array
{
    $apps = [];
    $seen = [];
    $dirs = glob($appsDir . '/*', GLOB_ONLYDIR) ?: [];
    sort($dirs, SORT_STRING);
    foreach ($dirs as $dir) {
        $name = basename($dir);
        if (!appsIsSafeSegment($name)) {
            continue;
        }
        $candidates = [$name];
        // Support one grouping level (e.g. apps/agent/snake/) for organized drops/submodules.
        $children = glob($dir . '/*', GLOB_ONLYDIR) ?: [];
        sort($children, SORT_STRING);
        foreach ($children as $child) {
            $childName = basename($child);
            if (appsIsSafeSegment($childName)) {
                $candidates[] = $name . '/' . $childName;
            }
        }
        foreach ($candidates as $slug) {
            if (isset($seen[$slug])) {
                continue;
            }
            $app = appsLoadApp($appsDir, $slug);
            if ($app !== null) {
                $apps[] = $app;
                $seen[$slug] = true;
            }
        }
    }
    usort($apps, static fn (array $a, array $b): int => ($a['order'] <=> $b['order']) ?: strcmp($a['title'], $b['title']));
    return $apps;
}

$apps = appsDiscover($appsDir);
$selectedSlug = '';
if (isset($_GET['app'])) {
    if (!is_string($_GET['app'])) {
        http_response_code(404);
        header('Content-Type: text/plain; charset=utf-8');
        echo "Not found\n";
        exit;
    }
    $selectedSlug = trim($_GET['app']);
}
$selected = null;
if ($selectedSlug !== '') {
    foreach ($apps as $app) {
        if ($app['slug'] === $selectedSlug) {
            $selected = $app;
            break;
        }
    }
    if ($selected === null) {
        http_response_code(404);
        header('Content-Type: text/plain; charset=utf-8');
        echo "Not found\n";
        exit;
    }
    $explicit = trim((string) ($cfg['meta']['apps']['title'] ?? ''));
    $pageTitle = $explicit !== '' ? $explicit : $selected['title'] . $titleSuffix;
} else {
    $explicit = trim((string) ($cfg['meta']['apps']['title'] ?? ''));
    $pageTitle = $explicit !== '' ? $explicit : $appsTitle . $titleSuffix;
}

$appBase = rootLayoutAssets($cfg);
$themesUrl = $appBase . 'assets/themes.php';
$frameSrc = $selected !== null
    ? $appsBaseHref . implode('/', array_map('rawurlencode', explode('/', $selected['slug']))) . '/' . implode('/', array_map('rawurlencode', explode('/', $selected['entry'])))
    : '';
?>
<!doctype html>
<html lang="en">
<head>
<?php rootLayoutHead($cfg, $pageTitle, $description, '/assets/apps.css?v=2'); ?>
</head>
<body <?php rootLayoutBodyAttrs($cfg); ?>>
<?php $homeHref = (string) ($cfg['meta']['homeHref'] ?? '/'); ?>
<?php if ($homeHref !== ''): ?>
  <a class="home-link" href="<?= siteEscape($homeHref) ?>"><?= siteEscape((string) ($cfg['text']['portfolio']['homeLabel'] ?? '← Home')) ?></a>
<?php endif; ?>
<?php rootLayoutSettingsMenu(); ?>

  <div class="page">
    <header class="site-header">
      <div class="site-heading">
        <h1 class="site-title"><?= siteEscape($selected ? $selected['title'] : $appsTitle) ?></h1>
        <p class="site-tagline"></p>
      </div>
      <?= socialRender(socialConfig($cfg)) ?>
    </header>

    <main id="main">
      <div class="apps-layout">
        <?php if ($selected !== null): ?>
          <div class="app-stage"<?= $selected['width'] > 0 ? ' style="max-width:' . (int) $selected['width'] . 'px"' : '' ?>>
            <?php if ($selected['description'] !== ''): ?>
              <p class="app-description"><?= siteEscape($selected['description']) ?></p>
            <?php endif; ?>
            <div class="app-frame-wrap">
              <iframe
                class="app-frame"
                id="app-frame"
                data-frame-base="<?= siteEscape($frameSrc) ?>"
                data-themes-url="<?= siteEscape($themesUrl) ?>"
                src="<?= siteEscape($frameSrc) ?>"
                title="<?= siteEscape($selected['title']) ?>"
                loading="lazy"
                sandbox="allow-scripts allow-forms allow-pointer-lock allow-downloads allow-same-origin allow-popups"
                style="height:min(82vh, <?= (int) $selected['height'] ?>px)"
              ></iframe>
            </div>
            <div class="app-actions">
              <a class="app-back" href="/apps/">← All apps</a>
              <a class="app-open" href="<?= siteEscape($frameSrc) ?>" target="_blank" rel="noopener">Open fullscreen</a>
            </div>
          </div>
        <?php elseif ($apps !== []): ?>
          <nav class="cards" aria-label="Apps">
            <?php foreach ($apps as $app): ?>
              <a class="card" href="/apps/?app=<?= rawurlencode($app['slug']) ?>">
                <span class="card-title"><?= siteEscape($app['title']) ?></span>
                <?php if ($app['description'] !== ''): ?>
                  <span class="card-description"><?= siteEscape($app['description']) ?></span>
                <?php endif; ?>
              </a>
            <?php endforeach; ?>
          </nav>
        <?php else: ?>
          <p class="empty">No apps yet. Drop an app folder into <code>apps/</code> with an <code>index.html</code>.</p>
        <?php endif; ?>
      </div>
    </main>

    <footer class="site-footer"><?= siteEscape($footer) ?></footer>
  </div>
  <script>
    (() => {
      const frame = document.getElementById('app-frame');
      if (!frame) return;
      const openLink = document.querySelector('.app-open');
      const base = frame.dataset.frameBase || frame.getAttribute('src') || '';
      const themes = frame.dataset.themesUrl || '';
      const shared = window.PortfolioPrefs;
      const KEYS = shared ? shared.KEYS : { THEME: 'portfolio-theme', DENSITY: 'portfolio-density' };
      const read = (key) => shared ? shared.getPref(key) : (() => { try { return localStorage.getItem(key); } catch (_) { return null; } })();
      const prefs = () => ({
        theme: document.documentElement.getAttribute('data-theme') || read(KEYS.THEME) || 'cream',
        density: document.documentElement.getAttribute('data-density') || (shared ? shared.normalizeDensity(read(KEYS.DENSITY)) : 'compact'),
      });
      const withPrefs = (src) => {
        try {
          const url = new URL(src, window.location.origin);
          const p = prefs();
          if (p.theme) url.searchParams.set('theme', p.theme);
          if (p.density) url.searchParams.set('density', p.density);
          if (themes) url.searchParams.set('themes', new URL(themes, window.location.origin).pathname);
          return url.pathname + url.search + url.hash;
        } catch (_) { return src; }
      };
      const post = () => {
        if (openLink) openLink.setAttribute('href', withPrefs(base));
        try {
          if (frame.contentWindow) frame.contentWindow.postMessage({ type: shared ? shared.MESSAGE_TYPE : 'portfolio:prefs', ...prefs(), themesHref: themes }, window.location.origin);
        } catch (_) {}
      };
      const sync = () => {
        const next = withPrefs(base);
        if (frame.getAttribute('src') !== next) frame.setAttribute('src', next);
        if (openLink) openLink.setAttribute('href', next);
      };
      frame.addEventListener('load', post);
      sync();
      post();
      // Live theme/density changes are posted to the app so it can repaint without reloading.
      window.addEventListener('storage', (event) => {
        if (!event || (event.key !== null && event.key !== undefined && event.key !== KEYS.THEME && event.key !== KEYS.DENSITY)) return;
        post();
      });
      new MutationObserver(post).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'data-density'] });
    })();
  </script>
</body>
</html>
