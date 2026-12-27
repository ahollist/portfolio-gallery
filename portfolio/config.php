<?php
declare(strict_types=1);

/*
 * Portfolio configuration. Pure data: safe if requested directly over HTTP.
 * All filesystem paths resolve relative to __DIR__ so the same file works in
 * portfolio/ (local php -S) and public_html/portfolio/ (deployed web root subpath).
 *
 * Shared host personalization comes from ../site.config.php (gitignored),
 * layered over the deployed ../site.config.defaults.php (root/site.config.defaults.php
 * in this repo). See site.config.example.php.
 */
$webRoot = dirname(__DIR__);
require_once is_file($webRoot . '/site_config.php')
    ? $webRoot . '/site_config.php'
    : $webRoot . '/root/site_config.php';
require_once is_file($webRoot . '/social.php')
    ? $webRoot . '/social.php'
    : $webRoot . '/root/social.php';
$siteConfig = siteConfigLoad($webRoot, $webRoot . '/root');
$portfolioText = $siteConfig['text']['portfolio'] ?? [];
$portfolioMeta = $siteConfig['meta']['portfolio'] ?? [];
$siteMeta = $siteConfig['meta'] ?? [];
$siteOptions = $siteConfig['options'] ?? [];
$siteDefaults = $siteConfig['defaults'] ?? [];

return [
    'site' => [
        'title' => (string) ($portfolioText['heading'] ?? 'Photography Portfolio'),
        'pageTitle' => siteConfigPageTitle($siteConfig, 'portfolio'),
        'homeLabel' => (string) ($portfolioText['homeLabel'] ?? '← Home'),
        'description' => (string) ($portfolioMeta['description'] ?? 'A minimalist photography portfolio.'),
        'titleSuffix' => (string) ($siteMeta['titleSuffix'] ?? ' — Photography'),
        'homeHref' => (string) ($siteMeta['homeHref'] ?? '/'),
        'social' => socialConfig($siteConfig),
        'gpsEnabled' => (bool) ($siteOptions['gpsEnabled'] ?? false),
        'linkOriginals' => (bool) ($siteOptions['linkOriginals'] ?? false),
        // Load the untouched original in the lightbox for true full-resolution
        // quality. Set to false to serve the EXIF-stripped display derivative
        // instead (smaller/faster, but downscaled and re-encoded).
        'lightboxOriginals' => (bool) ($siteOptions['lightboxOriginals'] ?? true),
        'defaultTheme' => (string) ($siteDefaults['theme'] ?? 'cream'),
        'defaultDensity' => (string) ($siteDefaults['density'] ?? 'compact'),
        'tagsVisible' => (bool) ($siteDefaults['tagsVisible'] ?? true),
    ],

    'photosDir' => __DIR__ . '/photos',
    'cacheDir' => __DIR__ . '/cache',

    'allowedExtensions' => ['jpg', 'jpeg', 'png', 'webp', 'avif', 'gif'],

    'thumb' => [
        'maxWidth' => 480,
        'maxHeight' => 480,
        'quality' => 80,
    ],
    'display' => [
        'maxWidth' => 1600,
        'maxHeight' => 1600,
        'quality' => 86,
    ],

    // Keep Imagick's footprint well below local 128M and Namecheap's 1024M.
    'imagick' => [
        'memoryBytes' => 64 * 1024 * 1024,
        'mapBytes' => 160 * 1024 * 1024,
        'diskBytes' => 1024 * 1024 * 1024,
    ],

    'classify' => [
        'wideMaxMm' => 24,
        'telephotoMinMm' => 100,
        'portraitMinMm' => 70,
        'portraitMaxMm' => 135,
        'portraitMaxAperture' => 2.8,
        'landscapeMaxMm' => 35,
        'landscapeMinAperture' => 8.0,

        'lowLightMinIso' => 1600,
        'lowLightMinShutterSec' => 1 / 15,
        'nightMinIso' => 3200,
        'longExposureMinSec' => 1.0,
        'actionMaxShutterSec' => 1 / 1000,

        'goldenHourRanges' => [[6.0, 8.5], [17.0, 19.5]],
        'blueHourRanges' => [[5.0, 6.0], [19.5, 21.0]],
        'morningRange' => [5.0, 12.0],
        'nightStartHour' => 21.0,
        'nightEndHour' => 5.0,

        'monochromeMaxSaturation' => 0.08,
        'highKeyMinLightness' => 0.75,
        'lowKeyMaxLightness' => 0.25,
        'warmMinRedMinusBlue' => 0.05,
        'coolMaxRedMinusBlue' => -0.05,
        'statSampleMax' => 96,

        'panoramaMinRatio' => 2.4,

        'indoorLightSources' => [2, 3, 4, 12, 13, 17, 18],
        'outdoorLightSources' => [1, 9, 10, 11, 14, 15],
    ],
];
