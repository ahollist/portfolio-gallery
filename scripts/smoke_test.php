<?php
declare(strict_types=1);

/**
 * B4 local verification: isolated end-to-end smoke tests for api/gallery.php.
 * Uses a temporary copy of portfolio/api + portfolio/config.php with its own photos/cache
 * directories, so portfolio/photos and test_photos are never modified.
 *
 * Run: php scripts/smoke_test.php
 */
$repoRoot = dirname(__DIR__);
$portfolioRoot = $repoRoot . '/portfolio';
$exiftoolCandidates = ['/opt/local/bin/exiftool', '/usr/bin/exiftool', trim((string) shell_exec('command -v exiftool 2>/dev/null'))];
$exiftool = '';
foreach ($exiftoolCandidates as $candidate) {
    if ($candidate !== '' && is_executable($candidate)) {
        $exiftool = $candidate;
        break;
    }
}
$hasExiftool = $exiftool !== '';
if (!$hasExiftool) {
    fwrite(STDERR, "ExifTool is required for the backend smoke suite. Install it (e.g. brew install exiftool) and retry.\n");
    exit(1);
}

$pass = 0;
$fail = 0;

function check(bool $condition, string $label): void
{
    global $pass, $fail;
    if ($condition) {
        $pass++;
        echo "  ok   $label\n";
    } else {
        $fail++;
        echo "  FAIL $label\n";
    }
}

function runGallery(string $tmp, bool $refresh = false): array
{
    $cmd = 'php ' . escapeshellarg($tmp . '/api/gallery.php');
    if ($refresh) {
        $cmd = 'php -r ' . escapeshellarg('$_GET["refresh"]="1"; require ' . var_export($tmp . '/api/gallery.php', true) . ';');
    }
    $out = shell_exec($cmd);
    $decoded = json_decode((string) $out, true);
    if (!is_array($decoded) || isset($decoded['error'])) {
        throw new RuntimeException('gallery.php failed: ' . (string) $out);
    }
    return $decoded;
}

function allowRefresh(string $tmp): void
{
    file_put_contents($tmp . '/cache/refresh.json', json_encode(['at' => time() - 120]));
}

function makeJpeg(string $path, array $rgb, int $w = 120, int $h = 80): void
{
    $dir = dirname($path);
    if (!is_dir($dir)) {
        mkdir($dir, 0775, true);
    }
    $gd = imagecreatetruecolor($w, $h);
    imagefilledrectangle($gd, 0, 0, $w, $h, imagecolorallocate($gd, $rgb[0], $rgb[1], $rgb[2]));
    imagejpeg($gd, $path, 90);
    imagedestroy($gd);
}

function tagExif(string $path, array $pairs): void
{
    global $exiftool;
    $cmd = $exiftool . ' -overwrite_original -n';
    foreach ($pairs as $key => $value) {
        $cmd .= ' ' . escapeshellarg('-' . $key . '=' . $value);
    }
    $cmd .= ' ' . escapeshellarg($path);
    exec($cmd, $out, $rc);
    if ($rc !== 0) {
        throw new RuntimeException('exiftool failed on ' . $path . ': ' . implode("\n", $out));
    }
}

function findPhoto(array $gallery, string $suffix): ?array
{
    foreach ($gallery['photos'] as $photo) {
        if (str_ends_with($photo['src'], $suffix)) {
            return $photo;
        }
    }
    return null;
}

$tmp = sys_get_temp_dir() . '/portfolio-smoke-' . getmypid();
mkdir($tmp . '/api', 0775, true);
mkdir($tmp . '/photos', 0775, true);
copy($portfolioRoot . '/api/classify.php', $tmp . '/api/classify.php');
copy($portfolioRoot . '/api/gallery.php', $tmp . '/api/gallery.php');
copy($repoRoot . '/root/site_config.php', $tmp . '/site_config.php');
copy($repoRoot . '/root/site.config.defaults.php', $tmp . '/site.config.defaults.php');
$configSource = var_export($portfolioRoot . '/config.php', true);
file_put_contents($tmp . '/config.php', "<?php\n\$cfg = require {$configSource};\n\$cfg['photosDir'] = __DIR__ . '/photos';\n\$cfg['cacheDir'] = __DIR__ . '/cache';\n\$cfg['site']['title'] = 'Photography Portfolio';\n\$cfg['site']['homeLabel'] = '← Home';\n\$cfg['site']['description'] = 'A minimalist photography portfolio.';\n\$cfg['site']['homeHref'] = '/';\nreturn \$cfg;\n");

try {
    echo "Fixtures & EXIF/IPTC\n";
    $alpine = $tmp . '/photos/landscapes/alpine dawn.jpg';
    makeJpeg($alpine, [220, 180, 100]);
    if ($hasExiftool) {
        tagExif($alpine, [
            'Make' => 'Canon',
            'Model' => 'EOS R5',
            'LensModel' => 'RF 24-70mm F2.8 L IS USM',
            'FocalLength' => '24',
            'FNumber' => '8',
            'ExposureTime' => '1/250',
            'ISO' => '100',
            'DateTimeOriginal' => '2025:09:14 06:22:11',
            'OffsetTimeOriginal' => '-04:00',
            'ExifIFD:Flash' => '16',
            'ExifIFD:LightSource' => '1',
            'IPTC:Keywords' => 'landscapes, favorites',
            'IPTC:Caption-Abstract' => 'Alpine dawn',
        ]);
    }

    $street = $tmp . '/photos/portrait/street #1.jpg';
    makeJpeg($street, [90, 90, 95]);
    if ($hasExiftool) {
        tagExif($street, [
            'Make' => 'Sony',
            'Model' => 'ILCE-7M4',
            'LensModel' => 'FE 85mm F1.4 GM',
            'FocalLength' => '85',
            'FNumber' => '2.0',
            'ExposureTime' => '1/1000',
            'ISO' => '1600',
            'DateTimeOriginal' => '2025:11:02 22:10:00',
            'OffsetTimeOriginal' => '-05:00',
            'ExifIFD:Flash' => '1',
            'ExifIFD:LightSource' => '2',
            'IFD0:Orientation' => '6',
        ]);
    }

    makeJpeg($tmp . '/photos/mono.jpg', [128, 128, 128]);
    makeJpeg($tmp . '/photos/highkey.jpg', [250, 250, 250]);
    makeJpeg($tmp . '/photos/cool.jpg', [100, 150, 220]);
    makeJpeg($tmp . '/photos/skip.jpg', [10, 10, 10]);
    file_put_contents($tmp . '/photos/corrupt.jpg', 'not an image at all');

    file_put_contents($tmp . '/photos/tags.json', json_encode([
        'defaults' => ['hideAuto' => ['horizontal']],
        'landscapes/alpine dawn.jpg' => [
            'tags' => ['favorites'],
            'caption' => 'Custom caption',
            'hideAuto' => ['warm'],
        ],
        'skip.jpg' => ['exclude' => true],
    ], JSON_PRETTY_PRINT));

    $gallery = runGallery($tmp);
    echo "Contract & metadata\n";
    check(isset($gallery['generatedAt'], $gallery['site'], $gallery['tags'], $gallery['autoTags'], $gallery['photos']), 'top-level contract keys');
    check($gallery['site']['gpsEnabled'] === false && $gallery['site']['linkOriginals'] === false, 'privacy defaults');
    check($gallery['site']['lightboxOriginals'] === true, 'lightboxOriginals enabled by default');
    check($gallery['site']['title'] === 'Photography Portfolio' && $gallery['site']['homeLabel'] === '← Home', 'shared text config exposed');
    check($gallery['site']['description'] === 'A minimalist photography portfolio.' && $gallery['site']['homeHref'] === '/', 'shared meta config exposed');
    check($gallery['site']['defaultTheme'] === 'cream' && $gallery['site']['defaultDensity'] === 'compact', 'site view defaults exposed');
    check(count($gallery['photos']) === 5, '5 valid photos indexed (corrupt.jpg skipped, skip.jpg excluded)');

    $alpinePhoto = findPhoto($gallery, 'alpine%20dawn.jpg');
    check($alpinePhoto !== null, 'space in filename URL-encoded');
    $streetPhoto = findPhoto($gallery, 'street%20%231.jpg');
    check($streetPhoto !== null, 'hash and space in filename URL-encoded');
    check(findPhoto($gallery, 'corrupt.jpg') === null, 'corrupt image skipped');
    check(findPhoto($gallery, 'skip.jpg') === null, 'tags.json exclude honored');
    $skipStat = stat($tmp . '/photos/skip.jpg');
    $skipId = substr(hash('sha256', 'skip.jpg:' . $skipStat['mtime'] . ':' . $skipStat['size']), 0, 12);
    check(!is_file($tmp . '/cache/thumbs/' . $skipId . '_thumb.webp')
      && !is_file($tmp . '/cache/thumbs/' . $skipId . '_display.webp'), 'excluded photos do not generate derivatives');

    if ($hasExiftool && $alpinePhoto !== null) {
        check($alpinePhoto['metadata']['camera'] === 'Canon EOS R5', 'camera Make + Model');
        check($alpinePhoto['metadata']['lens'] === 'RF 24-70mm F2.8 L IS USM', 'lens from EXIF');
        check($alpinePhoto['metadata']['focalLength'] === '24mm', 'focalLength');
        check($alpinePhoto['metadata']['aperture'] === 'f/8', 'aperture');
        check($alpinePhoto['metadata']['shutter'] === '1/250s', 'shutter');
        check($alpinePhoto['metadata']['iso'] === 100, 'iso');
        check($alpinePhoto['metadata']['flash'] === false, 'flash did not fire');
        check($alpinePhoto['metadata']['gps'] === null, 'GPS hidden by default');
        check($alpinePhoto['dateTaken'] === '2025-09-14T10:22:11Z', 'OffsetTimeOriginal normalized to UTC');
        check(in_array('landscapes', $alpinePhoto['tags'], true) && in_array('favorites', $alpinePhoto['tags'], true), 'folder + IPTC + tags.json curated tags deduplicated');
        check($alpinePhoto['caption'] === 'Custom caption', 'tags.json caption overrides IPTC');
        check(in_array('wide', $alpinePhoto['autoTags'], true) && in_array('landscape', $alpinePhoto['autoTags'], true) && in_array('golden-hour', $alpinePhoto['autoTags'], true), 'focal + aperture + golden-hour autoTags');
        check(in_array('outdoor', $alpinePhoto['autoTags'], true), 'outdoor LightSource tag');
        check(!in_array('warm', $alpinePhoto['autoTags'], true), 'per-photo hideAuto');
        check(!in_array('horizontal', $alpinePhoto['autoTags'], true), 'global hideAuto');
    }

    if ($hasExiftool && $streetPhoto !== null) {
        check($streetPhoto['width'] === 80 && $streetPhoto['height'] === 120 && $streetPhoto['orientation'] === 'vertical', 'EXIF Orientation 6 applied to dimensions');
        check(in_array('portrait', $streetPhoto['autoTags'], true) && in_array('flash', $streetPhoto['autoTags'], true) && in_array('indoor', $streetPhoto['autoTags'], true), 'portrait/flash/indoor autoTags');
        check(in_array('low-light', $streetPhoto['autoTags'], true) && in_array('night', $streetPhoto['autoTags'], true) && in_array('action', $streetPhoto['autoTags'], true), 'exposure/time autoTags');
    }

    echo "Pixel statistics\n";
    $mono = findPhoto($gallery, 'mono.jpg');
    $high = findPhoto($gallery, 'highkey.jpg');
    $cool = findPhoto($gallery, 'cool.jpg');
    check($mono !== null && in_array('monochrome', $mono['autoTags'], true), 'monochrome detection');
    check($high !== null && in_array('high-key', $high['autoTags'], true), 'high-key detection');
    check($cool !== null && in_array('cool', $cool['autoTags'], true), 'cool detection');

    echo "Derivatives\n";
    foreach ($gallery['photos'] as $photo) {
        $thumb = $tmp . '/' . $photo['thumb'];
        $display = $tmp . '/' . $photo['display'];
        check(is_file($thumb) && is_file($display), 'derivatives exist for ' . $photo['id']);
        if ($hasExiftool && is_file($display)) {
            $meta = shell_exec($exiftool . ' -s -EXIF:all -IPTC:all -XMP:all ' . escapeshellarg($display));
            check(trim((string) $meta) === '', 'EXIF/IPTC/XMP stripped from ' . $photo['id']);
        }
    }

    $orientProbe = <<<'PHP'
ob_start(); require $argv[1]; ob_end_clean();
$sentinel = function () {
    $im = imagecreatetruecolor(3, 2);
    for ($y = 0; $y < 2; $y++) for ($x = 0; $x < 3; $x++) imagesetpixel($im, $x, $y, $y * 3 + $x + 1);
    return $im;
};
$dump = function ($gd) {
    $out = [];
    for ($y = 0; $y < imagesy($gd); $y++) for ($x = 0; $x < imagesx($gd); $x++) $out[] = imagecolorat($gd, $x, $y);
    return implode(',', $out);
};
echo $dump(galleryOrientGd($sentinel(), 2)) === '3,2,1,6,5,4'
    && $dump(galleryOrientGd($sentinel(), 4)) === '4,5,6,1,2,3'
    && $dump(galleryOrientGd($sentinel(), 5)) === '1,4,2,5,3,6'
    && $dump(galleryOrientGd($sentinel(), 7)) === '6,3,5,2,4,1' ? 'ok' : 'bad';
PHP;
    $orientResult = trim((string) shell_exec('php -r ' . escapeshellarg($orientProbe) . ' ' . escapeshellarg($tmp . '/api/gallery.php')));
    check($orientResult === 'ok', 'GD EXIF orientations 2, 4, 5 and 7 match Imagick autoOrient');

    echo "Caching, invalidation & failure isolation\n";
    $galleryJson = $tmp . '/cache/gallery.json';
    $firstMtime = filemtime($galleryJson);
    $again = runGallery($tmp);
    check($again === $gallery && filemtime($galleryJson) === $firstMtime, 'unchanged tree returns cached manifest');

    makeJpeg($tmp . '/photos/new.jpg', [40, 80, 40]);
    $afterAdd = runGallery($tmp);
    check(count($afterAdd['photos']) === 6 && findPhoto($afterAdd, 'new.jpg') !== null, 'new file auto-indexed on next request');

    // Explicit distinct mtimes avoid same-second filemtime() collisions.
    $tagMtime = time() + 10;
    $newTags = json_decode((string) file_get_contents($tmp . '/photos/tags.json'), true);
    $newTags['defaults']['hideAuto'] = [];
    file_put_contents($tmp . '/photos/tags.json', json_encode($newTags, JSON_PRETTY_PRINT));
    touch($tmp . '/photos/tags.json', ++$tagMtime);
    $afterTags = runGallery($tmp);
    $alpineAfterTags = findPhoto($afterTags, 'alpine%20dawn.jpg');
    check($alpineAfterTags !== null && in_array('horizontal', $alpineAfterTags['autoTags'], true), 'tags.json change invalidates cache');

    // Malformed tags.json must not return HTTP 500.
    file_put_contents($tmp . '/photos/tags.json', '{ broken json');
    touch($tmp . '/photos/tags.json', ++$tagMtime);
    $afterBadTags = runGallery($tmp);
    check(count($afterBadTags['photos']) === 7 && findPhoto($afterBadTags, 'skip.jpg') !== null, 'malformed tags.json falls back to empty overrides');

    // Changing a classification threshold invalidates autoTags without ?refresh=1.
    $cfgRaw = (string) file_get_contents($tmp . '/config.php');
    $patched = str_replace('return $cfg;', "\$cfg['classify']['wideMaxMm'] = 10;\nreturn \$cfg;", $cfgRaw);
    file_put_contents($tmp . '/config.php', $patched);
    $afterThreshold = runGallery($tmp);
    $alpineAfterThreshold = findPhoto($afterThreshold, 'alpine%20dawn.jpg');
    check($alpineAfterThreshold !== null && !in_array('wide', $alpineAfterThreshold['autoTags'], true), 'classifier threshold change invalidates cache');

    // Force rescan, then verify public refresh throttling.
    allowRefresh($tmp);
    $forced = runGallery($tmp, true);
    check(count($forced['photos']) === 7, '?refresh=1 returns valid manifest');
    $refreshMtime = filemtime($tmp . '/cache/gallery.json');
    $throttled = runGallery($tmp, true);
    check($throttled === $forced && filemtime($tmp . '/cache/gallery.json') === $refreshMtime,
        'repeated ?refresh=1 inside cooldown serves cached manifest without rescan');
    makeJpeg($tmp . '/photos/cooldown.jpg', [90, 60, 40]);
    $duringCooldown = runGallery($tmp);
    check(count($duringCooldown['photos']) === 8 && findPhoto($duringCooldown, 'cooldown.jpg') !== null,
        'normal signature changes still auto-index during refresh cooldown');
    @unlink($tmp . '/photos/cooldown.jpg');
    runGallery($tmp);

    // Corrupt derivatives are detected and regenerated without changing URLs.
    $forcedPhoto = findPhoto($forced, 'alpine%20dawn.jpg');
    $thumbAbs = $tmp . '/' . $forcedPhoto['thumb'];
    $origSpec = (string) @file_get_contents($thumbAbs . '.spec');
    file_put_contents($thumbAbs, 'corrupt derivative bytes');
    allowRefresh($tmp);
    runGallery($tmp, true);
    $repaired = @getimagesize($thumbAbs);
    check($repaired !== false && ($repaired['mime'] ?? '') === 'image/webp', 'corrupt WebP derivative is regenerated');
    check((string) @file_get_contents($thumbAbs . '.spec') === $origSpec, 'spec sidecar preserved on corruption repair');

    // Changing derivative specs regenerates files under stable URLs.
    $cfgNow = (string) file_get_contents($tmp . '/config.php');
    file_put_contents($tmp . '/config.php', str_replace('return $cfg;', "\$cfg['thumb']['maxWidth'] = 120;\nreturn \$cfg;", $cfgNow));
    $afterSpec = runGallery($tmp);
    $specPhoto = findPhoto($afterSpec, 'alpine%20dawn.jpg');
    $resized = @getimagesize($thumbAbs);
    check($specPhoto !== null && $specPhoto['thumb'] === $forcedPhoto['thumb']
      && $resized !== false && $resized[0] <= 120
      && (string) @file_get_contents($thumbAbs . '.spec') !== $origSpec,
      'derivative spec change regenerates under the same URL');

    // Deletion prunes stale derivatives.
    @unlink($tmp . '/photos/new.jpg');
    $afterDelete = runGallery($tmp);
    check(count($afterDelete['photos']) === 6 && findPhoto($afterDelete, 'new.jpg') === null, 'deleted photo removed');
    $leftover = glob($tmp . '/cache/thumbs/*_thumb.webp') ?: [];
    $leftoverSpec = glob($tmp . '/cache/thumbs/*_thumb.webp.spec') ?: [];
    check(count($leftover) === 6 && count($leftoverSpec) === 6, 'stale thumbnails and spec sidecars pruned');

    echo "\nResults: {$pass} passed, {$fail} failed\n";
} finally {
    exec('rm -rf ' . escapeshellarg($tmp));
}

exit($fail === 0 ? 0 : 1);
