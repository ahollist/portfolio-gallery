<?php
declare(strict_types=1);

require_once __DIR__ . '/site_config.php';

$cfg = siteConfigLoad(dirname(__DIR__), __DIR__);
$site = $cfg['site'] ?? [];
$portfolio = $cfg['portfolio'] ?? [];

$title = (string) ($site['title'] ?? 'Photography Portfolio');
$tagline = (string) ($site['tagline'] ?? '');
$description = (string) ($site['description'] ?? 'A minimalist photography portfolio.');
$titleSuffix = (string) ($site['titleSuffix'] ?? ' — Photography');
$footer = (string) ($site['footer'] ?? '');
$pageTitle = $title . $titleSuffix;

$pagePath = trim((string) ($portfolio['path'] ?? 'portfolio'), '/');
$defaultHref = $pagePath !== '' ? '/' . rawurlencode($pagePath) . '/' : '/';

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
    $cards[] = [
        'title' => (string) ($manifest['title'] ?? rootLabelFromName($name)),
        'href' => rootCardHref($manifest, $defaultHref),
        'description' => (string) ($manifest['description'] ?? ''),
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
  <link rel="stylesheet" href="assets/site.css?v=1">
</head>
<body>
  <div class="page">
    <header class="site-header">
      <h1 class="site-title"><?= rootEscape($title) ?></h1>
      <?php if ($tagline !== ''): ?>
        <p class="site-tagline"><?= rootEscape($tagline) ?></p>
      <?php endif; ?>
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
