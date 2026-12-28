<?php
declare(strict_types=1);

/*
 * Host-local site configuration. Copy to site.config.php in the web root
 * (next to the deployed site.config.defaults.php), then edit. This file is
 * gitignored and excluded from deploys so your personalization is never
 * overwritten. Only override the keys you want to change.
 */
return [
    // Visible on-page text ("text boxes"), grouped by page location.
    'text' => [
        'home' => [
            'heading' => 'Your Name',          // landing page <h1>
            'tagline' => 'Selected works.',    // landing page subtitle
            'footer' => '',                    // landing page footer
        ],
        'portfolio' => [
            'heading' => 'Your Name',          // portfolio page <h1>
            'homeLabel' => '← Home',           // portfolio back-link label
        ],
    ],
    // Browser title & site description metadata (distinct from visible text).
    'meta' => [
        'home' => [
            // 'title' => 'Your Name — Photography', // optional; defaults to heading + titleSuffix
            'description' => 'Photography by Your Name.',
        ],
        'portfolio' => [
            // 'title' => 'Your Photographs — Photography', // optional; defaults to heading + titleSuffix
            'description' => 'A selection of photographs by Your Name.',
        ],
        'titleSuffix' => ' — Photography',
        // 'homeHref' => '/',
    ],
    // Header social links, bottom-right of the header, in config order.
    // 'mode' => 'icon' | 'text' | 'both'
    'social' => [
        'mode' => 'icon',
        'links' => [
            // 'github' => 'https://github.com/yourname',
            // 'instagram' => ['url' => 'https://instagram.com/yourname', 'label' => '@yourname'],
            // 'facebook' => 'https://facebook.com/yourname',
        ],
    ],
    // Optional About page at /about/ (card hidden while 'enabled' is false).
    // Upload your picture to public_html/about/portrait.jpg (or set 'image').
    'about' => [
        'enabled' => false,
        'title' => 'About',
        'cardDescription' => 'A little about me and this collection.',
        'order' => 20,
        'description' => "Write about yourself here.\n\nBlank lines start a new paragraph.",
        'image' => 'portrait.jpg',
        'imageAlt' => 'Portrait',
        // 'imageCaption' => 'Portrait in morning light',
    ],
    // Optional blog at /blog/ (card hidden while 'enabled' is false).
    'blog' => [
        'enabled' => false,
        'title' => 'Blog',
        'cardDescription' => 'Notes, stories, and field reports.',
        'order' => 30,
    ],
    // Optional apps at /apps/ (card hidden while 'enabled' is false).
    // Drop a folder into public_html/apps/<slug>/ (or a git submodule) with an
    // index.html and optional app.json: {title, description, entry, order, width, height}.
    'apps' => [
        'enabled' => false,
        'title' => 'Apps',
        'cardDescription' => 'Small games and utilities.',
        'order' => 40,
    ],
    // 'portfolio' => [
    //     'path' => 'portfolio',
    //     'cardTitle' => 'Portfolio',
    //     'cardDescription' => 'Browse the photo gallery, tags, and EXIF details.',
    // ],
    // 'defaults' => ['theme' => 'cream', 'density' => 'compact', 'tagsVisible' => true],
    // 'options' => ['gpsEnabled' => false, 'linkOriginals' => false, 'lightboxOriginals' => true],
];
