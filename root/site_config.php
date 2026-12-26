<?php
declare(strict_types=1);

/**
 * Loads shared site configuration: committed defaults merged with an optional
 * host-local site.config.php (gitignored, not deployed). Falls back to defaults
 * if the local file is absent or malformed.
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
                $defaults = siteConfigNormalize($loaded);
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
                $defaults = siteConfigMerge($defaults, siteConfigNormalize($local));
            } else {
                error_log('site_config: malformed site.config.php; using defaults');
            }
            break;
        }
    }
    return $defaults;
}

/** @param array<string,mixed> $config */
function siteConfigNormalize(array $config): array
{
    // Backwards compatibility with the earlier flat 'site' section.
    if (isset($config['site']) && is_array($config['site'])) {
        $legacy = [
            'title' => ['text', 'title'],
            'tagline' => ['text', 'tagline'],
            'footer' => ['text', 'footer'],
            'description' => ['meta', 'description'],
            'titleSuffix' => ['meta', 'titleSuffix'],
            'homeHref' => ['meta', 'homeHref'],
        ];
        foreach ($legacy as $old => [$section, $new]) {
            if (array_key_exists($old, $config['site']) && !isset($config[$section][$new])) {
                $config[$section][$new] = $config['site'][$old];
            }
        }
        unset($config['site']);
    }
    return $config;
}

/** @param array<string,mixed> $base @param array<string,mixed> $override */
function siteConfigMerge(array $base, array $override): array
{
    foreach ($override as $key => $value) {
        if (array_key_exists($key, $base) && is_array($base[$key]) && is_array($value)) {
            $base[$key] = siteConfigMerge($base[$key], $value);
        } else {
            $base[$key] = $value;
        }
    }
    return $base;
}
