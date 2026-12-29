<?php
declare(strict_types=1);

/** Minimal core-PHP frontmatter + Markdown subset for drop-in blog posts. */
function blogParseFrontmatter(string $raw): array
{
    $raw = str_replace("\r\n", "\n", $raw);
    $meta = [];
    $body = $raw;
    if (preg_match('/^---\n(.*?)\n---(?:\n|$)|^---\n---(?:\n|$)/s', $raw, $m) === 1) {
        $header = trim($m[1] ?? '');
        $body = ltrim(substr($raw, strlen($m[0])), "\n");
        foreach (explode("\n", $header) as $line) {
            if (preg_match('/^([a-z][a-z0-9_]*):\s*(.*)$/', trim($line), $kv) === 1) {
                $meta[$kv[1]] = trim($kv[2]);
            }
        }
    }
    return [$meta, $body];
}

function blogSafeUrl(string $url, string $baseHref): ?string
{
    $url = trim($url);
    if ($url === '' || str_starts_with($url, '//') || str_contains($url, '\\') || preg_match('/[\x00-\x20]/', $url) === 1) {
        return null;
    }
    if (preg_match('#^(?:https?://|mailto:|/)#i', $url) === 1) {
        return $url;
    }
    // Relative media lives alongside the post file.
    if (preg_match('/^[a-z0-9._\/-]+$/i', $url) !== 1) {
        return null;
    }
    $segments = explode('/', $url);
    foreach ($segments as $segment) {
        if ($segment === '' || $segment === '.' || $segment === '..') {
            return null;
        }
    }
    return rtrim($baseHref, '/') . '/' . implode('/', array_map('rawurlencode', $segments));
}

/** UTF-8-safe truncation without requiring mbstring. */
function blogTruncate(string $text, int $length): string
{
    if (function_exists('mb_substr')) {
        return mb_substr($text, 0, $length, 'UTF-8');
    }
    if (preg_match('/^.{0,' . $length . '}/us', $text, $m) === 1) {
        return $m[0];
    }
    return substr($text, 0, $length);
}

function blogInlineEmphasis(string $text): string
{
    $text = siteEscape($text);
    $text = preg_replace('/\*\*(.+?)\*\*/', '<strong>$1</strong>', $text) ?? $text;
    return preg_replace('/\*(.+?)\*/', '<em>$1</em>', $text) ?? $text;
}

function blogInline(string $text, string $baseHref, bool $block = false): string
{
    // Tokenize before escaping so URLs/captions are escaped exactly once and
    // emphasis markers inside destinations can never become markup.
    $pattern = '/(?<image>!\[(?<caption>[^\]]*)\]\((?<src>[^)\s]+)\))'
        . '|(?<link>\[(?<label>[^\]]+)\]\((?<href>[^)\s]+)\))'
        . '|(?<strong>\*\*(?<strongText>.+?)\*\*)'
        . '|(?<em>\*(?<emText>.+?)\*)/s';
    preg_match_all($pattern, $text, $matches, PREG_SET_ORDER | PREG_OFFSET_CAPTURE);
    if ($matches === []) {
        return siteEscape($text);
    }

    $html = '';
    $offset = 0;
    foreach ($matches as $m) {
        $token = $m[0][0];
        $start = $m[0][1];
        $html .= siteEscape(substr($text, $offset, $start - $offset));

        if (str_starts_with($token, '!')) {
            $src = blogSafeUrl($m['src'][0], $baseHref);
            if ($src !== null) {
                $caption = trim($m['caption'][0]);
                $tag = $block ? 'figure' : 'span';
                $capTag = $block ? 'figcaption' : 'span';
                $html .= '<' . $tag . ' class="blog-figure' . ($block ? '' : ' blog-inline-figure') . '"><img src="' . siteEscape($src) . '" alt="' . siteEscape($caption) . '" loading="lazy">';
                if ($caption !== '') {
                    $html .= '<' . $capTag . ' class="blog-caption">' . siteEscape($caption) . '</' . $capTag . '>';
                }
                $html .= '</' . $tag . '>';
            }
        } elseif (str_starts_with($token, '[')) {
            $href = blogSafeUrl($m['href'][0], $baseHref);
            $label = blogInlineEmphasis($m['label'][0]);
            if ($href === null) {
                $html .= $label;
            } else {
                $external = preg_match('#^https?://#i', $href) === 1
                    ? ' target="_blank" rel="noopener"' : '';
                $html .= '<a href="' . siteEscape($href) . '"' . $external . '>' . $label . '</a>';
            }
        } elseif (str_starts_with($token, '**')) {
            $html .= '<strong>' . blogInlineEmphasis($m['strongText'][0]) . '</strong>';
        } else {
            $html .= '<em>' . siteEscape($m['emText'][0]) . '</em>';
        }
        $offset = $start + strlen($token);
    }
    return $html . siteEscape(substr($text, $offset));
}

function blogParseMarkdown(string $markdown, string $baseHref): string
{
    $lines = explode("\n", str_replace("\r\n", "\n", trim($markdown)));
    $html = '';
    $paragraph = [];
    $list = [];

    $flushParagraph = static function () use (&$paragraph, &$html, $baseHref): void {
        if ($paragraph !== []) {
            $html .= '<p>' . blogInline(implode(' ', $paragraph), $baseHref) . "</p>\n";
            $paragraph = [];
        }
    };
    $flushList = static function () use (&$list, &$html, $baseHref): void {
        if ($list !== []) {
            $html .= "<ul>\n";
            foreach ($list as $item) {
                $html .= '<li>' . blogInline($item, $baseHref) . "</li>\n";
            }
            $html .= "</ul>\n";
            $list = [];
        }
    };

    foreach ($lines as $line) {
        $trimmed = trim($line);
        if ($trimmed === '') {
            $flushParagraph();
            $flushList();
            continue;
        }
        if (preg_match('/^(#{2,3})\s+(.+)$/', $trimmed, $m) === 1) {
            $flushParagraph();
            $flushList();
            $tag = $m[1] === '##' ? 'h2' : 'h3';
            $html .= '<' . $tag . '>' . blogInline($m[2], $baseHref) . '</' . $tag . ">\n";
            continue;
        }
        if (preg_match('/^[-*]\s+(.+)$/', $trimmed, $m) === 1) {
            $flushParagraph();
            $list[] = $m[1];
            continue;
        }
        $flushList();
        // Standalone image line becomes its own figure block.
        if (preg_match('/^!\[([^\]]*)\]\(([^)\s]+)\)$/', $trimmed) === 1) {
            $flushParagraph();
            $html .= blogInline($trimmed, $baseHref, true) . "\n";
            continue;
        }
        $paragraph[] = $trimmed;
    }
    $flushParagraph();
    $flushList();
    return $html;
}
