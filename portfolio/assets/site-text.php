<?php
declare(strict_types=1);

/**
 * Synchronous site text config for the portfolio page, so the personalized
 * <title> and <h1> are applied before first paint (no generic-title flash).
 */
header('Content-Type: text/javascript; charset=utf-8');
header('X-Content-Type-Options: nosniff');
header('Cache-Control: no-cache');

$site = (require dirname(__DIR__) . '/config.php')['site'];
echo 'window.PORTFOLIO_SITE = ' . json_encode([
    'title' => (string) ($site['title'] ?? 'Photography Portfolio'),
    'pageTitle' => (string) ($site['pageTitle'] ?? 'Photography Portfolio — Photography'),
    'description' => (string) ($site['description'] ?? ''),
    'homeLabel' => (string) ($site['homeLabel'] ?? '← Home'),
    'homeHref' => (string) ($site['homeHref'] ?? '/'),
    'social' => $site['social'] ?? ['mode' => 'icon', 'links' => []],
    'defaultTheme' => (string) ($site['defaultTheme'] ?? 'cream'),
    'defaultDensity' => (string) ($site['defaultDensity'] ?? 'compact'),
    'tagsVisible' => (bool) ($site['tagsVisible'] ?? true),
], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_HEX_TAG | JSON_HEX_AMP | JSON_THROW_ON_ERROR) . ";\n";
