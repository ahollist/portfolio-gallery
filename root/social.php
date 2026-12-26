<?php
declare(strict_types=1);

/**
 * Shared social link helpers for the landing page and portfolio header.
 * Order follows the config array. Icons use currentColor so they inherit the
 * active theme, and no icon markup is emitted when no links are configured.
 */
function socialConfig(array $cfg): array
{
    $social = is_array($cfg['social'] ?? null) ? $cfg['social'] : [];
    $mode = (string) ($social['mode'] ?? 'icon');
    if (!in_array($mode, ['icon', 'text', 'both'], true)) {
        $mode = 'icon';
    }
    $links = [];
    foreach (($social['links'] ?? []) as $platform => $value) {
        $key = strtolower(trim((string) $platform));
        if (preg_match('/^[a-z0-9_-]+$/', $key) !== 1) {
            continue;
        }
        if (is_array($value)) {
            $url = trim((string) ($value['url'] ?? ''));
            $label = trim((string) ($value['label'] ?? $key));
        } else {
            $url = trim((string) $value);
            $label = $key;
        }
        if (preg_match('#^(?:https?://|mailto:)#i', $url) !== 1) {
            continue;
        }
        if ($label === '') {
            $label = $key;
        }
        $links[] = ['platform' => $key, 'url' => $url, 'label' => $label, 'iconSvg' => socialIconSvg($key)];
    }
    return ['mode' => $mode, 'links' => $links];
}

/** @return array<string,string> Inner SVG markup per platform (24x24, currentColor). */
function socialIconPaths(): array
{
    return [
        'github' => '<path d="M12 2a10 10 0 0 0-3.16 19.49c.5.09.68-.22.68-.48v-1.7c-2.78.6-3.37-1.34-3.37-1.34-.45-1.16-1.11-1.47-1.11-1.47-.91-.62.07-.61.07-.61 1 .07 1.53 1.03 1.53 1.03.89 1.53 2.34 1.09 2.91.83.09-.65.35-1.09.63-1.34-2.22-.25-4.56-1.11-4.56-4.95 0-1.09.39-1.99 1.03-2.69-.1-.25-.45-1.27.1-2.65 0 0 .84-.27 2.75 1.02a9.56 9.56 0 0 1 5 0c1.91-1.29 2.75-1.02 2.75-1.02.55 1.38.2 2.4.1 2.65.64.7 1.03 1.6 1.03 2.69 0 3.85-2.34 4.7-4.57 4.95.36.31.68.92.68 1.85v2.74c0 .27.18.58.69.48A10 10 0 0 0 12 2Z"/>',
        'instagram' => '<rect x="3" y="3" width="18" height="18" rx="5" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="4" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="17.5" cy="6.5" r="1.2"/>',
        'facebook' => '<path d="M13.5 21v-8h2.7l.4-3h-3.1V8.1c0-.9.25-1.5 1.5-1.5h1.7V3.9a22 22 0 0 0-2.5-.1c-2.5 0-4.2 1.5-4.2 4.3V10H7.8v3h2.2v8h3.5Z"/>',
        'x' => '<path d="M18.2 2H21l-6.2 7.1L22 22h-5.7l-4.5-5.9L6.5 22H3.7l6.6-7.6L2 2h5.8l4.1 5.4L18.2 2Zm-1 18h1.5L6.9 3.6H5.3L17.2 20Z"/>',
        'twitter' => '<path d="M21 5.9c-.7.3-1.5.5-2.3.6.8-.5 1.4-1.3 1.7-2.2-.8.5-1.7.8-2.6 1a4.1 4.1 0 0 0-7 3.7A11.6 11.6 0 0 1 3.4 4.7a4.1 4.1 0 0 0 1.3 5.5c-.7 0-1.3-.2-1.9-.5v.1a4.1 4.1 0 0 0 3.3 4c-.6.2-1.2.2-1.8.1a4.1 4.1 0 0 0 3.8 2.9A8.2 8.2 0 0 1 2 18.4a11.6 11.6 0 0 0 6.3 1.8c7.5 0 11.7-6.3 11.7-11.7v-.5c.8-.6 1.5-1.3 2-2.1Z"/>',
        'linkedin' => '<path d="M5.5 8.5H2.8V21h2.7V8.5ZM4.1 3.5a1.6 1.6 0 1 0 0 3.2 1.6 1.6 0 0 0 0-3.2ZM21 14.2c0-3.6-1.9-5.3-4.5-5.3a3.9 3.9 0 0 0-3.5 1.9V8.5H10.3V21h2.7v-6.9c0-1.8.9-2.8 2.3-2.8s2.2 1 2.2 2.8V21H21v-6.8Z"/>',
        'youtube' => '<path d="M21.6 7.2a2.7 2.7 0 0 0-1.9-1.9C18.1 4.8 12 4.8 12 4.8s-6.1 0-7.7.5a2.7 2.7 0 0 0-1.9 1.9A28 28 0 0 0 2 12a28 28 0 0 0 .4 4.8 2.7 2.7 0 0 0 1.9 1.9c1.6.5 7.7.5 7.7.5s6.1 0 7.7-.5a2.7 2.7 0 0 0 1.9-1.9A28 28 0 0 0 22 12a28 28 0 0 0-.4-4.8ZM10 15.3V8.7l5.7 3.3L10 15.3Z"/>',
        'bluesky' => '<path d="M12 10.8C10.9 8.6 7.9 4.9 5.3 3.3 3 1.9 1.5 2.3 1.5 4.5c0 1.5.9 6.5 1.4 7.4 1.4 2.5 4.7 2.8 7.9 2.4-3.7.6-6.9 2.1-3.1 5.7 4.2 4 5.8-1 6.3-2.3.5 1.3 2.1 6.3 6.3 2.3 3.8-3.6.6-5.1-3.1-5.7 3.2.4 6.5.1 7.9-2.4.5-.9 1.4-5.9 1.4-7.4 0-2.2-1.5-2.6-3.8-1.2-2.6 1.6-5.6 5.3-6.7 7.5Z"/>',
        'flickr' => '<circle cx="7" cy="12" r="4"/><circle cx="17" cy="12" r="4"/>',
        'pinterest' => '<path d="M12 2a10 10 0 0 0-3.6 19.3c0-.8.2-1.9.3-2.7l1.1-4.7s-.3-.6-.3-1.5c0-1.4.8-2.4 1.8-2.4.9 0 1.3.7 1.3 1.5 0 .9-.6 2.3-.9 3.5-.2 1 .5 1.9 1.5 1.9 1.8 0 3.2-1.9 3.2-4.7 0-2.5-1.8-4.2-4.3-4.2-3 0-4.7 2.2-4.7 4.5 0 .9.3 1.9.8 2.4.1.1.1.2.1.3l-.3 1.2c-.1.2-.3.3-.5.2-1.3-.6-2.1-2.5-2.1-4 0-3.3 2.4-6.3 7-6.3 3.7 0 6.6 2.6 6.6 6.1 0 3.6-2.3 6.5-5.5 6.5-1.1 0-2.1-.6-2.5-1.2l-.7 2.6c-.2.9-.9 2-1.3 2.7A10 10 0 1 0 12 2Z"/>',
        'mastodon' => '<path d="M21 8.5c0-3.3-2.1-4.3-2.1-4.3C17.6 3.5 15 3.3 12 3.3h-.1c-3 0-5.6.2-6.8.9 0 0-2.1 1-2.1 4.3 0 3.6-.2 8.1 1.1 10.4 1.4 2.5 4.2 2.7 6.6 2.8 1.3.1 2.5.3 3.4.9 0 0 .6.4 1.3-.1.4-.3.8-.8 1.1-1.4 2.8.4 4-1.6 4.1-3.4.1-1.7.4-4.5.4-6.9ZM17.5 15h-2v-5.4c0-1.3-.5-1.9-1.5-1.9-1.2 0-1.7.8-1.7 2v3.3h-2V9.7c0-1.2-.5-1.9-1.7-1.9-1 0-1.5.6-1.5 1.9V15h-2V9.5c0-2.2 1.4-3.5 3.5-3.5 1.3 0 2.2.5 2.8 1.4.6-.9 1.5-1.4 2.8-1.4 2.1 0 3.5 1.3 3.5 3.5V15Z"/>',
        'email' => '<rect x="2.5" y="5" width="19" height="14" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="m3 6 9 7 9-7" fill="none" stroke="currentColor" stroke-width="2"/>',
    ];
}

function socialIconSvg(string $platform): string
{
    $paths = socialIconPaths();
    $inner = $paths[$platform] ?? '<circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2"/><path d="M9 12h6m-3-3v6" stroke="currentColor" stroke-width="2"/>';
    return '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false">' . $inner . '</svg>';
}

function socialEscape(mixed $value): string
{
    return htmlspecialchars((string) $value, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

/** Server-rendered social links for the landing page header. */
function socialRender(array $social): string
{
    if (($social['links'] ?? []) === []) {
        return '';
    }
    $mode = (string) ($social['mode'] ?? 'icon');
    $showIcon = $mode !== 'text';
    $showText = $mode !== 'icon';
    $out = '<div class="site-social" aria-label="Social links">';
    foreach ($social['links'] as $link) {
        $label = socialEscape($link['label']);
        $href = socialEscape($link['url']);
        $out .= '<a class="social-link" href="' . $href . '" aria-label="' . $label . '" title="' . $label . '"';
        if (preg_match('#^https?://#i', $link['url']) === 1) {
            $out .= ' target="_blank" rel="noopener"';
        }
        $out .= '>';
        if ($showIcon) {
            $out .= socialIconSvg((string) $link['platform']);
        }
        if ($showText) {
            $out .= '<span>' . $label . '</span>';
        }
        $out .= '</a>';
    }
    return $out . '</div>';
}
