<?php
declare(strict_types=1);

/*
 * Shared site defaults (pure data; safe if fetched directly over HTTP).
 *
 * Personalize a deployed host by uploading site.config.php (copied from
 * site.config.example.php) beside this file on the host. That file is
 * gitignored, denied by .htaccess, and excluded from deploys so it survives
 * code updates. One file configures both the root landing page and dev/.
 */
return [
    // Visible on-page copy ("text boxes").
    'text' => [
        'title' => 'Photography Portfolio',
        'tagline' => 'A quiet collection of photographs.',
        'footer' => '',
        'homeLabel' => '← Home',
    ],
    // Browser title and site description metadata (not visible on the page).
    'meta' => [
        'description' => 'A minimalist photography portfolio.',
        'titleSuffix' => ' — Photography',
        // Portfolio header link back to the landing page; '' hides the link.
        'homeHref' => '/',
    ],
    'portfolio' => [
        // Web-root-relative path; 'portfolio' => example.com/portfolio/
        'path' => 'portfolio',
        // Fallbacks when root/pages/portfolio.json omits title/description.
        'cardTitle' => 'Portfolio',
        'cardDescription' => 'Browse the photo gallery, tags, and EXIF details.',
    ],
    // Optional defaults for portfolio view preferences (visitor prefs win).
    'defaults' => [
        'theme' => 'cream',
        'density' => 'compact',
        'tagsVisible' => true,
    ],
    // Portfolio runtime options (see dev/config.php).
    'options' => [
        'gpsEnabled' => false,
        'linkOriginals' => false,
        'lightboxOriginals' => true,
    ],
];
