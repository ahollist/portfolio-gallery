<?php
declare(strict_types=1);

/**
 * Drop-in theme registry for assets/themes/*.css.
 * - default: emits an @import for every allowlisted theme file.
 * - ?manifest=1: emits JSON of discovered themes (name, label, preview) so the
 *   settings menu can build swatches dynamically without editing HTML or JS.
 * No user input is used; only filenames and parsed CSS variable values.
 */
header('X-Content-Type-Options: nosniff');
header('Cache-Control: no-cache');

$manifest = isset($_GET['manifest']) && $_GET['manifest'] === '1';
header('Content-Type: ' . ($manifest ? 'application/json; charset=utf-8' : 'text/css; charset=utf-8'));

$files = glob(__DIR__ . '/themes/*.css') ?: [];
// cream.css holds the :root defaults; import it first so theme selectors
// (which have equal specificity) are never overridden by :root source order.
$cream = __DIR__ . '/themes/cream.css';
$files = array_values(array_filter($files, static fn (string $p): bool => $p !== $cream));
sort($files, SORT_STRING);
if (is_file($cream)) {
    array_unshift($files, $cream);
}

$themes = [];
foreach ($files as $path) {
    $basename = basename($path);
    if (preg_match('/^([a-z0-9_-]+)\.css$/i', $basename, $m) !== 1) {
        continue;
    }
    $name = strtolower($m[1]);
    if ($manifest) {
        $source = @file_get_contents($path);
        $source = $source === false ? '' : $source;
        $label = $name;
        if (preg_match('/\/\*\s*Theme:\s*([^*\r\n]+)\*\//i', $source, $lm) === 1) {
            $label = trim($lm[1]);
        } else {
            $label = ucwords(str_replace(['-', '_'], ' ', $name));
        }
        $preview = '#888888';
        if (preg_match('/--swatch-preview:\s*(#[0-9a-fA-F]{3,8})\s*;/', $source, $pm) === 1) {
            $preview = $pm[1];
        }
        $themes[] = ['name' => $name, 'label' => $label, 'preview' => $preview];
    } else {
        echo '@import url("themes/' . rawurlencode($basename) . '?v=' . (string) filemtime($path) . '");' . "\n";
    }
}

if ($manifest) {
    echo json_encode(['themes' => $themes], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR) . "\n";
}
