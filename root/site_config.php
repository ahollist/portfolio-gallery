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
    // Backwards compatibility: earlier flat 'site' section.
    if (isset($config['site']) && is_array($config['site'])) {
        $map = [
            'title' => ['text', 'title'],
            'tagline' => ['text', 'tagline'],
            'footer' => ['text', 'footer'],
            'homeLabel' => ['text', 'homeLabel'],
            'description' => ['meta', 'description'],
            'titleSuffix' => ['meta', 'titleSuffix'],
            'homeHref' => ['meta', 'homeHref'],
        ];
        foreach ($map as $old => [$section, $new]) {
            if (array_key_exists($old, $config['site']) && !isset($config[$section][$new])) {
                $config[$section][$new] = $config['site'][$old];
            }
        }
        unset($config['site']);
    }

    // Backwards compatibility: earlier shared 'text'/'meta' keys.
    $text = is_array($config['text'] ?? null) ? $config['text'] : [];
    $legacyText = [
        'title' => [['text', 'home', 'heading'], ['text', 'portfolio', 'heading']],
        'tagline' => [['text', 'home', 'tagline']],
        'footer' => [['text', 'home', 'footer']],
        'homeLabel' => [['text', 'portfolio', 'homeLabel']],
    ];
    foreach ($legacyText as $old => $targets) {
        if (array_key_exists($old, $text)) {
            foreach ($targets as [$section, $page, $key]) {
                if (!isset($config[$section][$page][$key])) {
                    $config[$section][$page][$key] = $text[$old];
                }
            }
            unset($config['text'][$old]);
        }
    }

    $meta = is_array($config['meta'] ?? null) ? $config['meta'] : [];
    if (array_key_exists('description', $meta)) {
        foreach (['home', 'portfolio'] as $page) {
            if (!isset($config['meta'][$page]['description'])) {
                $config['meta'][$page]['description'] = $meta['description'];
            }
        }
        unset($config['meta']['description']);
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

function siteEscape(mixed $value): string
{
    return htmlspecialchars((string) $value, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

/** Resolve a page's browser <title>: explicit title, else heading + suffix. */
function siteConfigPageTitle(array $config, string $page): string
{
    $suffix = (string) ($config['meta']['titleSuffix'] ?? ' — Photography');
    $explicit = trim((string) ($config['meta'][$page]['title'] ?? ''));
    if ($explicit !== '') {
        return $explicit;
    }
    return (string) ($config['text'][$page]['heading'] ?? 'Photography Portfolio') . $suffix;
}
