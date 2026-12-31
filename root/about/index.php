<?php
declare(strict_types=1);

header('Cache-Control: no-cache');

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
$explicitTitle = trim((string) ($cfg['meta']['about']['title'] ?? ''));
$pageTitle = $explicitTitle !== '' ? $explicitTitle : $title . (string) ($cfg['meta']['titleSuffix'] ?? ' — Photography');

$imageName = basename((string) ($about['image'] ?? 'portrait.jpg'));
$imageAllowed = preg_match('/^[a-z0-9._-]+\.(?:jpe?g|png|webp|avif|gif)$/i', $imageName) === 1
    && is_file(__DIR__ . '/' . $imageName);
$imageAlt = (string) ($about['imageAlt'] ?? 'Portrait');
$imageCaption = trim((string) ($about['imageCaption'] ?? ''));

// Blank lines separate paragraphs; all copy is HTML-escaped.
$body = str_replace("\r\n", "\n", trim((string) ($about['description'] ?? '')));
$paragraphs = $body !== '' ? preg_split('/\n\s*\n/', $body) ?: [] : [];
?><!doctype html>
<html lang="en">
<head>
<?php rootLayoutHead($cfg, $pageTitle, $description, '/assets/about.css?v=6'); ?>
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
        <h1 class="site-title"><?= siteEscape($title) ?></h1>
        <p class="site-tagline"></p>
      </div>
      <?= socialRender(socialConfig($cfg)) ?>
    </header>

    <main id="main">
      <div class="about-layout">
        <?php if ($imageAllowed): ?>
          <figure class="about-photo">
            <img src="<?= siteEscape(rawurlencode($imageName)) ?>" alt="<?= siteEscape($imageAlt) ?>">
            <?php if ($imageCaption !== ''): ?>
              <figcaption class="about-caption"><?= siteEscape($imageCaption) ?></figcaption>
            <?php endif; ?>
          </figure>
        <?php else: ?>
          <div class="about-photo is-empty" aria-hidden="true"></div>
        <?php endif; ?>

        <div class="about-copy">
          <?php foreach ($paragraphs as $paragraph): ?>
            <p><?= nl2br(siteEscape(trim($paragraph))) ?></p>
          <?php endforeach; ?>
        </div>
      </div>
    </main>

    <footer class="site-footer"><?= siteEscape($footer) ?></footer>
  </div>
</body>
</html>
