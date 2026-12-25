<?php
declare(strict_types=1);

/**
 * Drop-in theme registry: emits an @import for every *.css file in themes/.
 * Add or remove a theme file in assets/themes/ and it is picked up automatically.
 */
header('Content-Type: text/css; charset=utf-8');
header('X-Content-Type-Options: nosniff');
header('Cache-Control: no-cache');

$files = glob(__DIR__ . '/themes/*.css') ?: [];
sort($files, SORT_STRING);
foreach ($files as $path) {
    $name = basename($path);
    if (preg_match('/^[a-z0-9_-]+\.css$/i', $name) === 1) {
        echo '@import url("themes/' . rawurlencode($name) . '");' . "\n";
    }
}
