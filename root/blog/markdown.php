<?php
declare(strict_types=1);

/** Minimal core-PHP frontmatter + Markdown subset for drop-in blog posts. */
function blogParseFrontmatter(string $raw): array
{
    $raw = str_replace("\r\n", "\n", $raw);
    $meta = [];
    $body = $raw;
    if (str_starts_with($raw, "---\n")) {
        $end = strpos($raw, "\n---", 4);
        if ($end !== false) {
            $header = substr($raw, 4, $end - 4);
            $body = ltrim(substr($raw, $end + 4), "\n");
            foreach (explode("\n", $header) as $line) {
                if (preg_match('/^([a-z][a-z0-9_]*):\s*(.*)$/', trim($line), $m) === 1) {
                    $meta[$m[1]] = trim($m[2]);
                }
            }
        }
    }
    return [$meta, $body];
}

function blogSafeUrl(string $url, string $baseHref): ?string
{
    $url = trim($url);
    if ($url === '') {
        return null;
    }
    if (preg_match('#^(?:https?://|mailto:|/)#i', $url) === 1) {
        return $url;
    }
    // Relative media lives alongside the post file.
    if (preg_match('/^[a-z0-9._\/-]+$/i', $url) === 1 && !str_contains($url, '..')) {
        return rtrim($baseHref, '/') . '/' . rawurlencode($url);
    }
    return null;
}

function blogInline(string $text, string $baseHref): string
{
    $text = siteEscape($text);
    // Images with optional caption: ![Caption](photo.jpg)
    $text = preg_replace_callback('/!\[([^\]]*)\]\(([^)\s]+)\)/', static function (array $m) use ($baseHref): string {
        $src = blogSafeUrl($m[2], $baseHref);
        if ($src === null) {
            return '';
        }
        $caption = trim($m[1]);
        $out = '<figure class="blog-figure"><img src="' . siteEscape($src) . '" alt="' . siteEscape($caption) . '" loading="lazy">';
        if ($caption !== '') {
            $out .= '<figcaption class="blog-caption">' . siteEscape($caption) . '</figcaption>';
        }
        return $out . '</figure>';
    }, $text) ?? $text;

    // Links: [label](url)
    $text = preg_replace_callback('/\[([^\]]+)\]\(([^)\s]+)\)/', static function (array $m) use ($baseHref): string {
        $href = blogSafeUrl($m[2], $baseHref);
        if ($href === null) {
            return siteEscape($m[1]);
        }
        $external = preg_match('#^https?://#i', $href) === 1
            ? ' target="_blank" rel="noopener"' : '';
        return '<a href="' . siteEscape($href) . '"' . $external . '>' . $m[1] . '</a>';
    }, $text) ?? $text;

    $text = preg_replace('/\*\*(.+?)\*\*/', '<strong>$1</strong>', $text) ?? $text;
    $text = preg_replace('/\*(.+?)\*/', '<em>$1</em>', $text) ?? $text;
    return $text;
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
            $html .= blogInline($trimmed, $baseHref) . "\n";
            continue;
        }
        $paragraph[] = $trimmed;
    }
    $flushParagraph();
    $flushList();
    return $html;
}
