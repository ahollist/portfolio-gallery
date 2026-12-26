<?php
declare(strict_types=1);

/*
 * Host-local site configuration. Copy to site.config.php in the web root
 * (next to the deployed site.config.defaults.php), then edit. This file is
 * gitignored and excluded from deploys so your personalization is never
 * overwritten. Only override the keys you want to change.
 */
return [
    'site' => [
        'title' => 'Your Name',
        'tagline' => 'A quiet collection of photographs.',
        'description' => 'Photography by Your Name.',
        'titleSuffix' => ' — Photography',
        'footer' => '',
        // 'homeHref' => '/',
    ],
    // 'portfolio' => ['path' => 'portfolio'],
    // 'defaults' => ['theme' => 'cream', 'density' => 'compact', 'tagsVisible' => true],
    // 'options' => ['gpsEnabled' => false, 'linkOriginals' => false, 'lightboxOriginals' => true],
];
