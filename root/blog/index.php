<?php
declare(strict_types=1);

header('Cache-Control: no-cache');

require_once dirname(__DIR__) . '/site_config.php';
require_once dirname(__DIR__) . '/social.php';
require_once dirname(__DIR__) . '/assets/layout.php';
require_once __DIR__ . '/markdown.php';

// Deployed: dirname(__DIR__, 2) is parent of public_html, __DIR__ is public_html/blog.
// Locally:  dirname(__DIR__, 2) is repo root, __DIR__ is root/blog.
$cfg = siteConfigLoad(dirname(__DIR__, 2), dirname(__DIR__));
$blog = $cfg['blog'] ?? [];

if (($blog['enabled'] ?? false) !== true) {
    http_response_code(404);
    header('Content-Type: text/plain; charset=utf-8');
    echo "Not found\n";
    exit;
}

$homeText = $cfg['text']['home'] ?? [];
$homeMeta = $cfg['meta']['home'] ?? [];
$blogTitle = (string) ($blog['title'] ?? 'Blog');
$description = (string) ($homeMeta['description'] ?? 'A minimalist photography portfolio.');
$footer = (string) ($homeText['footer'] ?? '');
$titleSuffix = (string) ($cfg['meta']['titleSuffix'] ?? ' — Photography');
$postsDir = __DIR__ . '/posts';
$postBaseHref = '/blog/posts/';

/** @return list<array{slug:string,title:string,date:string,summary:string,mtime:int}> */
function blogListPosts(string $postsDir): array
{
    $posts = [];
    foreach (glob($postsDir . '/*.md') ?: [] as $path) {
        $slug = basename($path, '.md');
        if (preg_match('/^[a-z0-9_-]+$/i', $slug) !== 1) {
            continue;
        }
        [$meta, $body] = blogParseFrontmatter((string) @file_get_contents($path));
        $label = ucwords(str_replace(['-', '_'], ' ', $slug));
        $date = trim((string) ($meta['date'] ?? ''));
        $summary = trim((string) ($meta['summary'] ?? ''));
        if ($summary === '') {
            $first = trim(preg_replace('/^[#>*\-\s]+/m', '', $body) ?? '');
            $summary = mb_substr(preg_replace('/!?\[([^\]]*)\]\([^)]*\)/', '$1', $first) ?? '', 0, 160);
        }
        $posts[] = [
            'slug' => $slug,
            'title' => trim((string) ($meta['title'] ?? $label)),
            'date' => $date,
            'summary' => $summary,
            'mtime' => (int) (filemtime($path) ?: 0),
        ];
    }
    usort($posts, static function (array $a, array $b): int {
        $da = $a['date'] !== '' ? strtotime($a['date']) ?: $a['mtime'] : $a['mtime'];
        $db = $b['date'] !== '' ? strtotime($b['date']) ?: $b['mtime'] : $b['mtime'];
        return ($db <=> $da) ?: strcmp($a['title'], $b['title']);
    });
    return $posts;
}

$posts = blogListPosts($postsDir);
$postSlug = isset($_GET['post']) ? trim((string) $_GET['post']) : '';
$post = null;
$postHtml = '';

if ($postSlug !== '') {
    $path = $postsDir . '/' . $postSlug . '.md';
    if (preg_match('/^[a-z0-9_-]+$/i', $postSlug) !== 1 || !is_file($path)) {
        http_response_code(404);
        header('Content-Type: text/plain; charset=utf-8');
        echo "Not found\n";
        exit;
    }
    [$meta, $body] = blogParseFrontmatter((string) @file_get_contents($path));
    $post = [
        'slug' => $postSlug,
        'title' => trim((string) ($meta['title'] ?? ucwords(str_replace(['-', '_'], ' ', $postSlug)))),
        'date' => trim((string) ($meta['date'] ?? '')),
    ];
    $postHtml = blogParseMarkdown($body, $postBaseHref);
    $pageTitle = $post['title'] . $titleSuffix;
} else {
    $pageTitle = $blogTitle . $titleSuffix;
}
?>
<!doctype html>
<html lang="en">
<head>
<?php rootLayoutHead($cfg, $pageTitle, $description, '/assets/blog.css?v=1'); ?>
</head>
<body <?php rootLayoutBodyAttrs($cfg); ?>>
  <a class="home-link" href="/">← Home</a>
<?php rootLayoutSettingsMenu(); ?>

  <div class="page">
    <header class="site-header">
      <div class="site-heading">
        <h1 class="site-title"><?= siteEscape($post ? $post['title'] : $blogTitle) ?></h1>
        <p class="site-tagline"></p>
      </div>
      <?= socialRender(socialConfig($cfg)) ?>
    </header>

    <main id="main">
      <div class="blog-layout">
        <?php if ($post !== null): ?>
          <?php if ($post['date'] !== ''): ?>
            <p class="blog-date"><?= siteEscape($post['date']) ?></p>
          <?php endif; ?>
          <article class="blog-post">
            <?= $postHtml ?>
          </article>
          <a class="blog-back" href="/blog/">← All posts</a>
        <?php elseif ($posts !== []): ?>
          <ul class="blog-list">
            <?php foreach ($posts as $item): ?>
              <li class="blog-item">
                <a class="blog-item-link" href="/blog/?post=<?= rawurlencode($item['slug']) ?>">
                  <span class="blog-item-title"><?= siteEscape($item['title']) ?></span>
                  <?php if ($item['date'] !== ''): ?>
                    <span class="blog-date"><?= siteEscape($item['date']) ?></span>
                  <?php endif; ?>
                  <?php if ($item['summary'] !== ''): ?>
                    <span class="blog-item-summary"><?= siteEscape($item['summary']) ?></span>
                  <?php endif; ?>
                </a>
              </li>
            <?php endforeach; ?>
          </ul>
        <?php else: ?>
          <p class="empty">No posts yet. Drop a <code>.md</code> file into <code>blog/posts/</code>.</p>
        <?php endif; ?>
      </div>
    </main>

    <footer class="site-footer"><?= siteEscape($footer) ?></footer>
  </div>
</body>
</html>
