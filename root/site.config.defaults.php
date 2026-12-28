<?php
declare(strict_types=1);

/*
 * Shared site defaults (pure data; safe if fetched directly over HTTP).
 *
 * Personalize a deployed host by uploading site.config.php (copied from
 * site.config.example.php) beside this file on the host. That file is
 * gitignored, denied by .htaccess, and excluded from deploys so it survives
 * code updates. One file configures both the root landing page (home) and
 * the portfolio (portfolio).
 */
return [
    // Visible on-page copy ("text boxes"), grouped by page location.
    'text' => [
        'home' => [
            'heading' => 'Photography Portfolio',
            'tagline' => 'A quiet collection of photographs.',
            'footer' => '',
        ],
        'portfolio' => [
            'heading' => 'Photography Portfolio',
            'homeLabel' => '← Home',
        ],
    ],
    // Browser title & site description metadata, grouped by page location.
    'meta' => [
        'home' => [
            // 'title' => '...', // optional; defaults to text.home.heading + titleSuffix
            'description' => 'A minimalist photography portfolio.',
        ],
        'portfolio' => [
            // 'title' => '...', // optional; defaults to text.portfolio.heading + titleSuffix
            'description' => 'A minimalist photography portfolio.',
        ],
        'titleSuffix' => ' — Photography',
        // Portfolio header link back to the landing page; '' hides the link.
        'homeHref' => '/',
    ],
    // Header social links. Order in 'links' is display order.
    // mode: 'icon' (theme-consistent icons), 'text' (labels), or 'both'.
    // Each link is a URL string, or ['url' => ..., 'label' => ...].
    // Icons/SVG are only emitted when at least one link is configured.
    'social' => [
        'mode' => 'icon',
        'links' => [],
    ],
    // Optional About page at /about/. Enable after adding your description.
    // Drop a picture at public_html/about/portrait.jpg (or set 'image').
    'about' => [
        'enabled' => false,
        'title' => 'About',
        'cardDescription' => 'A little about me and this collection.',
        'order' => 20,
        'description' => '', // blank lines separate paragraphs
        'image' => 'portrait.jpg',
        'imageAlt' => 'Portrait',
        'imageCaption' => '', // optional caption under the picture
    ],
    // Optional blog at /blog/ with single-file Markdown posts in blog/posts/.
    'blog' => [
        'enabled' => false,
        'title' => 'Blog',
        'cardDescription' => 'Notes, stories, and field reports.',
        'order' => 30,
    ],
    // Optional apps at /apps/ (drop-in folders or git submodules).
    'apps' => [
        'enabled' => false,
        'title' => 'Apps',
        'cardDescription' => 'Small games and utilities.',
        'order' => 40,
    ],
    'portfolio' => [
        // Web-root-relative path; 'portfolio' => example.com/portfolio/
        'path' => 'portfolio',
        // Authoritative card copy; takes priority over root/pages/portfolio.json.
        'cardTitle' => 'Portfolio',
        'cardDescription' => 'Browse the photo gallery, tags, and EXIF details.',
    ],
    // Optional defaults for portfolio view preferences (visitor prefs win).
    'defaults' => [
        'theme' => 'cream',
        'density' => 'compact',
        'tagsVisible' => true,
    ],
    // Portfolio runtime options (see portfolio/config.php).
    'options' => [
        'gpsEnabled' => false,
        'linkOriginals' => false,
        'lightboxOriginals' => true,
    ],
];
