<?php
declare(strict_types=1);

require_once __DIR__ . '/site_config.php';
require_once __DIR__ . '/social.php';

$cfg = siteConfigLoad(dirname(__DIR__), __DIR__);
$homeText = $cfg['text']['home'] ?? [];
$homeMeta = $cfg['meta']['home'] ?? [];
$portfolio = $cfg['portfolio'] ?? [];
$siteDefaults = $cfg['defaults'] ?? [];

$title = (string) ($homeText['heading'] ?? 'Photography Portfolio');
$tagline = (string) ($homeText['tagline'] ?? '');
$footer = (string) ($homeText['footer'] ?? '');
$description = (string) ($homeMeta['description'] ?? 'A minimalist photography portfolio.');
$pageTitle = siteConfigPageTitle($cfg, 'home');

$pagePath = trim((string) ($portfolio['path'] ?? 'portfolio'), '/');
$appBase = $pagePath !== '' ? '/' . rawurlencode($pagePath) . '/' : '/';
$defaultHref = $appBase;

/**
 * Read a drop-in page manifest from pages/*.json.
 * @return array<string,mixed>|null
 */
function rootReadManifest(string $path): ?array
{
    $raw = @file_get_contents($path);
    if ($raw === false || trim($raw) === '') {
        return null;
    }
    $decoded = json_decode($raw, true);
    return is_array($decoded) ? $decoded : null;
}

function rootEscape(mixed $value): string
{
    return htmlspecialchars((string) $value, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

function rootLabelFromName(string $name): string
{
    $label = str_replace(['-', '_'], ' ', $name);
    return ucwords(trim($label)) ?: $name;
}

function rootCardHref(array $manifest, string $defaultHref): string
{
    $href = trim((string) ($manifest['href'] ?? $defaultHref));
    if ($href === '') {
        return $defaultHref;
    }
    // Allow root-relative paths, http(s), and mailto only.
    if (preg_match('#^(?:/|https?://|mailto:)#i', $href) === 1) {
        return $href;
    }
    return $defaultHref;
}

$cards = [];
$files = glob(__DIR__ . '/pages/*.json') ?: [];
sort($files, SORT_STRING);
foreach ($files as $path) {
    $name = basename($path, '.json');
    if (preg_match('/^[a-z0-9_-]+$/i', $name) !== 1) {
        continue;
    }
    $manifest = rootReadManifest($path);
    if ($manifest === null || ($manifest['visible'] ?? true) === false) {
        continue;
    }
    $isPortfolioCard = $name === 'portfolio';
    $configTitle = $isPortfolioCard ? trim((string) ($portfolio['cardTitle'] ?? '')) : '';
    $configDescription = $isPortfolioCard ? trim((string) ($portfolio['cardDescription'] ?? '')) : '';
    $cards[] = [
        'title' => $configTitle !== '' ? $configTitle : (string) ($manifest['title'] ?? rootLabelFromName($name)),
        'href' => rootCardHref($manifest, $defaultHref),
        'description' => $configDescription !== '' ? $configDescription : (string) ($manifest['description'] ?? ''),
        'order' => isset($manifest['order']) && is_numeric($manifest['order']) ? (float) $manifest['order'] : 100.0,
    ];
}
usort($cards, static fn (array $a, array $b): int => ($a['order'] <=> $b['order']) ?: strcmp($a['title'], $b['title']));
?><!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <title><?= rootEscape($pageTitle) ?></title>
  <meta name="description" content="<?= rootEscape($description) ?>">
  <script src="/assets/prefs.js"></script>
  <link rel="stylesheet" href="<?= rootEscape($appBase) ?>assets/themes.php?v=3">
  <link rel="stylesheet" href="<?= rootEscape($appBase) ?>assets/styles.css?v=34">
  <link rel="stylesheet" href="assets/site.css?v=3">
  <script src="/assets/settings.js?v=1" defer></script>
</head>
<body data-themes-url="<?= rootEscape($appBase . 'assets/themes.php?manifest=1') ?>"
      data-default-theme="<?= rootEscape((string) ($siteDefaults['theme'] ?? 'cream')) ?>"
      data-default-density="<?= rootEscape((string) ($siteDefaults['density'] ?? 'compact')) ?>">
  <svg xmlns="http://www.w3.org/2000/svg" style="position:absolute;width:0;height:0;overflow:hidden" aria-hidden="true">
    <symbol id="icon-close" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round">
      <path d="M4 4l8 8M12 4l-8 8"/>
    </symbol>
  </svg>

  <div class="settings-menu panel" id="settings-menu">
    <button type="button" class="icon-toggle settings-toggle" id="settings-toggle" aria-expanded="false" aria-controls="settings-content" aria-label="Settings" title="Settings">
      <svg class="icon-dots" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" fill="currentColor">
        <circle cx="3" cy="8" r="1.35"/><circle cx="8" cy="8" r="1.35"/><circle cx="13" cy="8" r="1.35"/>
      </svg>
      <svg class="icon-close" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><use href="#icon-close"/></svg>
    </button>
    <div class="settings-viewport">
      <div class="settings-content" id="settings-content" aria-hidden="true" hidden>
        <div class="settings-group">
          <span class="settings-label">Theme</span>
          <div class="theme-switcher" id="theme-switcher" role="group" aria-label="Color theme"></div>
        </div>
        <div class="settings-divider"></div>
        <div class="settings-density">
          <div class="settings-group">
            <label class="settings-label" for="density-slider">Spacing</label>
            <span class="density-label" id="density-label">Compact</span>
          </div>
          <input type="range" id="density-slider" class="density-slider" min="0" max="3" step="1" value="1" list="density-detents" aria-label="Spacing">
          <datalist id="density-detents">
            <option value="0"></option><option value="1"></option>
            <option value="2"></option><option value="3"></option>
          </datalist>
        </div>
      </div>
    </div>
  </div>

  <div class="page">
    <header class="site-header">
      <div class="site-heading">
        <h1 class="site-title"><?= rootEscape($title) ?></h1>
        <?php if ($tagline !== ''): ?>
          <p class="site-tagline"><?= rootEscape($tagline) ?></p>
        <?php endif; ?>
      </div>
      <?= socialRender(socialConfig($cfg)) ?>
    </header>

    <main id="main">
      <?php if ($cards !== []): ?>
        <nav class="cards" aria-label="Sections">
          <?php foreach ($cards as $card): ?>
            <?php $external = preg_match('#^https?://#i', $card['href']) === 1; ?>
            <a class="card" href="<?= rootEscape($card['href']) ?>"<?= $external ? ' target="_blank" rel="noopener"' : '' ?>>
              <span class="card-title"><?= rootEscape($card['title']) ?></span>
              <?php if ($card['description'] !== ''): ?>
                <span class="card-description"><?= rootEscape($card['description']) ?></span>
              <?php endif; ?>
            </a>
          <?php endforeach; ?>
        </nav>
      <?php else: ?>
        <p class="empty">No pages configured yet. Drop a JSON file into <code>pages/</code> to add a link.</p>
      <?php endif; ?>
    </main>

    <?php if ($footer !== ''): ?>
      <footer class="site-footer"><?= rootEscape($footer) ?></footer>
    <?php endif; ?>
  </div>
</body>
</html>
