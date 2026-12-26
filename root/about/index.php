<?php
declare(strict_types=1);

require_once dirname(__DIR__) . '/site_config.php';
require_once dirname(__DIR__) . '/social.php';
require_once dirname(__DIR__) . '/assets/layout.php';

// Deployed: dirname(__DIR__, 2) is the parent of public_html, __DIR__ is public_html/about.
// Locally:  dirname(__DIR__, 2) is the repo root, __DIR__ is root/about.
$cfg = siteConfigLoad(dirname(__DIR__, 2), dirname(__DIR__));
$about = $cfg['about'] ?? [];

if (($about['enabled'] ?? false) !== true) {
    http_response_code(404);
    header('Content-Type: text/plain; charset=utf-8');
    echo "Not found\n";
    exit;
}

$homeText = $cfg['text']['home'] ?? [];
$homeMeta = $cfg['meta']['home'] ?? [];
$title = (string) ($about['title'] ?? 'About');
$description = (string) ($homeMeta['description'] ?? 'A minimalist photography portfolio.');
$footer = (string) ($homeText['footer'] ?? '');
$pageTitle = $title . (string) ($cfg['meta']['titleSuffix'] ?? ' — Photography');

$imageName = basename((string) ($about['image'] ?? 'portrait.jpg'));
$imageAllowed = preg_match('/^[a-z0-9._-]+\.(?:jpe?g|png|webp|avif|gif)$/i', $imageName) === 1
    && is_file(__DIR__ . '/' . $imageName);
$imageAlt = (string) ($about['imageAlt'] ?? 'Portrait');

// Blank lines separate paragraphs; all copy is HTML-escaped.
$body = str_replace("\r\n", "\n", trim((string) ($about['description'] ?? '')));
$paragraphs = $body !== '' ? preg_split('/\n\s*\n/', $body) ?: [] : [];
?><!doctype html>
<html lang="en">
<head>
<?php rootLayoutHead($cfg, $pageTitle, $description, 'assets/about.css?v=1'); ?>
</head>
<body <?php rootLayoutBodyAttrs($cfg); ?>>
<?php rootLayoutSettingsMenu(); ?>

  <div class="page">
    <header class="site-header">
      <div class="site-heading">
        <h1 class="site-title"><?= rootLayoutEscape($title) ?></h1>
        <p class="site-tagline"></p>
      </div>
      <?= socialRender(socialConfig($cfg)) ?>
    </header>

    <main id="main">
      <div class="about-layout">
        <?php if ($imageAllowed): ?>
          <div class="about-photo">
            <img src="<?= rootLayoutEscape(rawurlencode($imageName)) ?>" alt="<?= rootLayoutEscape($imageAlt) ?>">
          </div>
        <?php else: ?>
          <div class="about-photo is-empty" aria-hidden="true"></div>
        <?php endif; ?>

        <div class="about-copy">
          <?php foreach ($paragraphs as $paragraph): ?>
            <p><?= nl2br(rootLayoutEscape(trim($paragraph))) ?></p>
          <?php endforeach; ?>
          <a class="about-back" href="/">← Home</a>
        </div>
      </div>
    </main>

    <?php if ($footer !== ''): ?>
      <footer class="site-footer"><?= rootLayoutEscape($footer) ?></footer>
    <?php endif; ?>
  </div>
</body>
</html>
