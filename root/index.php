<?php
declare(strict_types=1);

header('Cache-Control: no-cache');

require_once __DIR__ . '/site_config.php';
require_once __DIR__ . '/social.php';
require_once __DIR__ . '/assets/layout.php';

$cfg = siteConfigLoad(dirname(__DIR__), __DIR__);
$homeText = $cfg['text']['home'] ?? [];
$homeMeta = $cfg['meta']['home'] ?? [];
$portfolio = $cfg['portfolio'] ?? [];
$about = $cfg['about'] ?? [];
$blog = $cfg['blog'] ?? [];
$apps = $cfg['apps'] ?? [];

$title = (string) ($homeText['heading'] ?? 'Photography Portfolio');
$tagline = (string) ($homeText['tagline'] ?? '');
$footer = (string) ($homeText['footer'] ?? '');
$description = (string) ($homeMeta['description'] ?? 'A minimalist photography portfolio.');
$pageTitle = siteConfigPageTitle($cfg, 'home');
$appBase = rootLayoutAssets($cfg);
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
    if (preg_match('#^(?:/|https?://|mailto:)#i', $href) === 1
        && !str_starts_with($href, '//') && !str_starts_with($href, '/\\')) {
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

// About card is config-driven: only shown when the about section is enabled.
if (($about['enabled'] ?? false) === true) {
    $cards[] = [
        'title' => (string) ($about['title'] ?? 'About'),
        'href' => '/about/',
        'description' => (string) ($about['cardDescription'] ?? ''),
        'order' => isset($about['order']) && is_numeric($about['order']) ? (float) $about['order'] : 20.0,
    ];
}
if (($blog['enabled'] ?? false) === true) {
    $cards[] = [
        'title' => (string) ($blog['title'] ?? 'Blog'),
        'href' => '/blog/',
        'description' => (string) ($blog['cardDescription'] ?? ''),
        'order' => isset($blog['order']) && is_numeric($blog['order']) ? (float) $blog['order'] : 30.0,
    ];
}
if (($apps['enabled'] ?? false) === true) {
    $cards[] = [
        'title' => (string) ($apps['title'] ?? 'Apps'),
        'href' => '/apps/',
        'description' => (string) ($apps['cardDescription'] ?? ''),
        'order' => isset($apps['order']) && is_numeric($apps['order']) ? (float) $apps['order'] : 40.0,
    ];
}
usort($cards, static fn (array $a, array $b): int => ($a['order'] <=> $b['order']) ?: strcmp($a['title'], $b['title']));
?><!doctype html>
<html lang="en">
<head>
<?php rootLayoutHead($cfg, $pageTitle, $description); ?>
</head>
<body <?php rootLayoutBodyAttrs($cfg); ?>>
<?php rootLayoutSettingsMenu(); ?>

  <div class="page">
    <header class="site-header">
      <div class="site-heading">
        <h1 class="site-title"><?= siteEscape($title) ?></h1>
        <p class="site-tagline"><?= siteEscape($tagline) ?></p>
      </div>
      <?= socialRender(socialConfig($cfg)) ?>
    </header>

    <main id="main">
      <?php if ($cards !== []): ?>
        <nav class="cards" aria-label="Sections">
          <?php foreach ($cards as $card): ?>
            <?php $external = preg_match('#^https?://#i', $card['href']) === 1; ?>
            <a class="card" href="<?= siteEscape($card['href']) ?>"<?= $external ? ' target="_blank" rel="noopener"' : '' ?>>
              <span class="card-title"><?= siteEscape($card['title']) ?></span>
              <?php if ($card['description'] !== ''): ?>
                <span class="card-description"><?= siteEscape($card['description']) ?></span>
              <?php endif; ?>
            </a>
          <?php endforeach; ?>
        </nav>
      <?php else: ?>
        <p class="empty">No pages configured yet. Drop a JSON file into <code>pages/</code> to add a link.</p>
      <?php endif; ?>
    </main>

    <footer class="site-footer"><?= siteEscape($footer) ?></footer>
  </div>
</body>
</html>
