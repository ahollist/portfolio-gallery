<?php
declare(strict_types=1);

/**
 * Loads shared site configuration: defaults merged with an optional host-local
 * site.config.php (gitignored, not deployed). Falls back to defaults if the
 * local file is absent or malformed.
 *
 * $primary and $fallback are searched in order; deployed, both resolve to the
 * web root. Locally, $primary is the repo root and $fallback is root/.
 */
function siteConfigLoad(string $primary, string $fallback = ''): array
{
    $defaults = [];
    foreach ([$primary, $fallback] as $dir) {
        if ($dir === '') continue;
        $path = rtrim($dir, '/') . '/site.config.defaults.php';
        if (is_file($path)) {
            $loaded = @(require $path);
            if (is_array($loaded)) {
                $defaults = $loaded;
                break;
            }
        }
    }

    foreach ([$primary, $fallback] as $dir) {
        if ($dir === '') continue;
        $path = rtrim($dir, '/') . '/site.config.php';
        if (is_file($path)) {
            $local = @(require $path);
            if (is_array($local)) {
                foreach ($local as $key => $value) {
                    if (array_key_exists($key, $defaults) && is_array($defaults[$key]) && is_array($value)) {
                        $defaults[$key] = array_merge($defaults[$key], $value);
                    } else {
                        $defaults[$key] = $value;
                    }
                }
            } else {
                error_log('site_config: malformed site.config.php; using defaults');
            }
            break;
        }
    }
    return $defaults;
}
