<?php
declare(strict_types=1);

/**
 * Local dev router that mirrors the deployed URL layout:
 *   /                       -> root/ (landing page, assets, pages)
 *   /<portfolio.path>/...   -> portfolio/ (gallery app, api, assets, photos, cache)
 *
 * The subpath comes from site.config.php (or root/site.config.defaults.php),
 * the same value root/assets/layout.php uses for shared asset links.
 *
 * Run:
 *   php -S 127.0.0.1:8002 -t root scripts/serve.php
 * Then open http://127.0.0.1:8002/ and http://127.0.0.1:8002/portfolio/
 */
$repoRoot = dirname(__DIR__);
$rootDir = $repoRoot . '/root';
$portfolioDir = $repoRoot . '/portfolio';
require_once $rootDir . '/site_config.php';
$cfg = siteConfigLoad($repoRoot, $rootDir);
$portfolioSegment = trim((string) ($cfg['portfolio']['path'] ?? 'portfolio'), '/');
if ($portfolioSegment === '') {
    $portfolioSegment = 'portfolio';
}
$portfolioPrefix = '/' . rawurlencode($portfolioSegment);

$uriPath = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/';
$uriPath = rawurldecode($uriPath);
$isPortfolio = $uriPath === $portfolioPrefix || str_starts_with($uriPath, $portfolioPrefix . '/');
$relative = $isPortfolio ? substr($uriPath, strlen($portfolioPrefix)) : $uriPath;
$relative = ltrim($relative, '/');
if ($relative === '') {
    $relative = $isPortfolio ? 'index.html' : 'index.php';
}

$base = realpath($isPortfolio ? $portfolioDir : $rootDir);
$candidate = ($base ?: '') . '/' . $relative;
if (is_dir($candidate)) {
    $candidate = rtrim($candidate, '/') . '/index.php';
    if (!is_file($candidate)) {
        $candidate = rtrim($base ?: '', '/') . '/' . ltrim($relative, '/') . '/index.html';
    }
}
$target = realpath($candidate);

if ($base === false || $target === false || !str_starts_with($target, $base . DIRECTORY_SEPARATOR) || !is_file($target)) {
    http_response_code(404);
    header('Content-Type: text/plain; charset=utf-8');
    echo "Not found\n";
    return true;
}

$mime = [
    'css' => 'text/css; charset=utf-8',
    'js' => 'text/javascript; charset=utf-8',
    'json' => 'application/json; charset=utf-8',
    'html' => 'text/html; charset=utf-8',
    'php' => 'text/html; charset=utf-8',
    'svg' => 'image/svg+xml',
    'jpg' => 'image/jpeg',
    'jpeg' => 'image/jpeg',
    'png' => 'image/png',
    'webp' => 'image/webp',
    'avif' => 'image/avif',
    'gif' => 'image/gif',
    'ico' => 'image/x-icon',
    'txt' => 'text/plain; charset=utf-8',
];
header('X-Content-Type-Options: nosniff');
header('Content-Type: ' . ($mime[strtolower(pathinfo($target, PATHINFO_EXTENSION))] ?? 'application/octet-stream'));

if (strtolower(pathinfo($target, PATHINFO_EXTENSION)) === 'php') {
    chdir(dirname($target));
    $_SERVER['SCRIPT_FILENAME'] = $target;
    $_SERVER['SCRIPT_NAME'] = $uriPath;
    require $target;
} else {
    readfile($target);
}
return true;
