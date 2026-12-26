<?php
declare(strict_types=1);

/*
 * Host-local site configuration. Copy to site.config.php in the web root
 * (next to the deployed site.config.defaults.php), then edit. This file is
 * gitignored and excluded from deploys so your personalization is never
 * overwritten. Only override the keys you want to change.
 */
return [
    // Visible on-page text ("text boxes"): headings, subtitle, footer, back link.
    'text' => [
        'title' => 'Your Name',
        'tagline' => 'Selected works.',
        'footer' => '',
        // 'homeLabel' => '← Home',
    ],
    // Site description and browser-title metadata (separate from visible text).
    'meta' => [
        'description' => 'Photography by Your Name.',
        'titleSuffix' => ' — Photography',
        // 'homeHref' => '/',
    ],
    // 'portfolio' => [
    //     'path' => 'portfolio',
    //     'cardTitle' => 'Portfolio',
    //     'cardDescription' => 'Browse the photo gallery, tags, and EXIF details.',
    // ],
    // 'defaults' => ['theme' => 'cream', 'density' => 'compact', 'tagsVisible' => true],
    // 'options' => ['gpsEnabled' => false, 'linkOriginals' => false, 'lightboxOriginals' => true],
];
