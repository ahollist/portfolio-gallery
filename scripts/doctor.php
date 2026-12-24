<?php
declare(strict_types=1);

/**
 * Environment diagnostic. Run locally (php scripts/doctor.php) and, for the
 * parity check, as a temporary copy outside public_html/ on Namecheap.
 */
$extensions = ['exif', 'gd', 'imagick', 'json', 'mbstring', 'fileinfo'];
$imagickVersion = class_exists(Imagick::class) ? (new ReflectionExtension('imagick'))->getVersion() : 'not installed';
$imageMagickVersion = class_exists(Imagick::class) ? (Imagick::getVersion()['versionString'] ?? 'unknown') : 'n/a';
$gdWebp = function_exists('imagewebp') ? 'yes' : 'no';

echo "Portfolio environment check\n";
echo "===========================\n";
echo 'PHP version:        ' . PHP_VERSION . "\n";
echo 'Server API:         ' . PHP_SAPI . "\n";
echo 'Timezone:           ' . date_default_timezone_get() . "\n";
echo 'memory_limit:       ' . ini_get('memory_limit') . "\n";
echo 'max_execution_time: ' . ini_get('max_execution_time') . "\n";
echo 'upload_max_filesize:' . ini_get('upload_max_filesize') . "\n";
echo 'Imagick extension:  ' . $imagickVersion . "\n";
echo 'ImageMagick:        ' . $imageMagickVersion . "\n";
echo 'Imagick WebP:       ' . (class_exists(Imagick::class) ? (Imagick::queryFormats('WEBP') ? 'yes' : 'no') : 'n/a') . "\n";
echo 'GD WebP:            ' . $gdWebp . "\n";
echo 'exif_read_data:     ' . (function_exists('exif_read_data') ? 'yes' : 'no') . "\n";
echo 'iptcparse:          ' . (function_exists('iptcparse') ? 'yes' : 'no') . "\n";
echo "\nExtensions:\n";
foreach ($extensions as $ext) {
    echo sprintf('  %-12s %s', $ext, extension_loaded($ext) ? 'yes' : 'no') . "\n";
}
