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

    /** Landing/about/blog/apps smoke checks (isolated temp web root). */
function runRootPageSmoke(string $repoRoot): void
{
    global $pass, $fail;
    function rootRunRoot(string $dir): string
    {
        return (string) shell_exec('php ' . escapeshellarg($dir . '/index.php'));
    }

    function rootRunBlogPost(string $dir, string $slug): string
    {
        $cmd = '$_GET["post"]=' . var_export($slug, true) . '; require ' . var_export($dir . '/blog/index.php', true) . ';';
        return (string) shell_exec('php -r ' . escapeshellarg($cmd));
    }

    function rootRunApps(string $dir, string $slug = ''): string
    {
        $cmd = '';
        if ($slug !== '') {
            $cmd .= '$_GET["app"]=' . var_export($slug, true) . '; ';
        }
        $cmd .= 'require ' . var_export($dir . '/apps/index.php', true) . ';';
        return (string) shell_exec('php -r ' . escapeshellarg($cmd));
    }

    function rootSourceAssetVersion(string $path, string $asset): string
    {
        $source = (string) file_get_contents($path);
        return preg_match('/' . preg_quote($asset, '/') . '\?v=(\d+)/', $source, $m) === 1 ? $m[1] : '';
    }

    $versions = [
        'siteCss' => rootSourceAssetVersion($repoRoot . '/root/assets/layout.php', '/assets/site.css'),
        'settingsJs' => rootSourceAssetVersion($repoRoot . '/root/assets/layout.php', '/assets/settings.js'),
        'prefsJs' => rootSourceAssetVersion($repoRoot . '/root/assets/layout.php', '/assets/prefs.js'),
        'themesPhp' => rootSourceAssetVersion($repoRoot . '/root/assets/layout.php', 'assets/themes.php'),
        'stylesCss' => rootSourceAssetVersion($repoRoot . '/root/assets/layout.php', 'assets/styles.css'),
        'aboutCss' => rootSourceAssetVersion($repoRoot . '/root/about/index.php', '/assets/about.css'),
        'blogCss' => rootSourceAssetVersion($repoRoot . '/root/blog/index.php', '/assets/blog.css'),
        'appsCss' => rootSourceAssetVersion($repoRoot . '/root/apps/index.php', '/assets/apps.css'),
    ];

    $tmp = sys_get_temp_dir() . '/portfolio-root-smoke-' . getmypid();
    mkdir($tmp . '/pages', 0775, true);
    mkdir($tmp . '/assets', 0775, true);
    copy($repoRoot . '/root/site.config.defaults.php', $tmp . '/site.config.defaults.php');
    copy($repoRoot . '/root/site_config.php', $tmp . '/site_config.php');
    copy($repoRoot . '/root/social.php', $tmp . '/social.php');
    copy($repoRoot . '/root/index.php', $tmp . '/index.php');
    copy($repoRoot . '/root/assets/layout.php', $tmp . '/assets/layout.php');
    copy($repoRoot . '/root/assets/site.css', $tmp . '/assets/site.css');
    mkdir($tmp . '/about', 0775, true);
    copy($repoRoot . '/root/about/index.php', $tmp . '/about/index.php');
    copy($repoRoot . '/root/assets/about.css', $tmp . '/assets/about.css');
    mkdir($tmp . '/blog/posts', 0775, true);
    copy($repoRoot . '/root/blog/index.php', $tmp . '/blog/index.php');
    copy($repoRoot . '/root/blog/markdown.php', $tmp . '/blog/markdown.php');
    copy($repoRoot . '/root/assets/blog.css', $tmp . '/assets/blog.css');
    mkdir($tmp . '/apps/agent', 0775, true);
    copy($repoRoot . '/root/apps/index.php', $tmp . '/apps/index.php');
    copy($repoRoot . '/root/assets/apps.css', $tmp . '/assets/apps.css');
    copy($repoRoot . '/root/assets/app-theme.js', $tmp . '/assets/app-theme.js');
    copy($repoRoot . '/root/pages/portfolio.json', $tmp . '/pages/portfolio.json');
    copy($repoRoot . '/root/pages/example.json', $tmp . '/pages/example.json');

    try {
        echo "Defaults, drop-in pages & shared settings\n";
        $html = rootRunRoot($tmp);
        check(str_contains($html, '<h1 class="site-title">Photography Portfolio</h1>'), 'generic default title rendered');
        check(str_contains($html, '<title>Photography Portfolio — Photography</title>'), 'page title uses suffix');
        check(str_contains($html, 'href="/portfolio/"'), 'default portfolio card links to /portfolio/');
        check(!str_contains($html, 'Example Page'), 'invisible example manifest is hidden');
        $siteCss = (string) file_get_contents($repoRoot . '/root/assets/site.css');
        check(str_contains($siteCss, 'var(--density)') && !preg_match('/margin-top:\s*[0-9.]+rem/', $siteCss)
          && !preg_match('/#[0-9a-fA-F]{3,6}|rgba?\(/', $siteCss)
          && !str_contains($siteCss, '.site-tagline')
          && str_contains($html, '/assets/site.css?v=' . $versions['siteCss']), 'landing CSS uses themed colors, scales spacing with density, and is versioned');
        check(str_contains($html, '<footer class="site-footer">'), 'landing always renders the shared footer separator');
        check(str_contains($html, '<p class="site-tagline">'), 'landing always renders the shared tagline element for stable header height');
        check(str_contains($html, 'id="settings-menu"') && str_contains($html, 'id="theme-switcher"')
          && str_contains($html, 'id="density-slider"'), 'shared settings menu markup present on landing page');
        check(str_contains($html, '/assets/prefs.js?v=' . $versions['prefsJs']) && str_contains($html, '/assets/settings.js?v=' . $versions['settingsJs']), 'shared prefs and settings scripts loaded');
        check(str_contains($html, 'href="/portfolio/assets/themes.php?v=' . $versions['themesPhp'] . '"')
          && str_contains($html, 'href="/portfolio/assets/styles.css?v=' . $versions['stylesCss'] . '"'), 'landing page loads portfolio theme and structural CSS');
        check(str_contains($html, 'data-themes-url="/portfolio/assets/themes.php?manifest=1"'), 'settings menu points to portfolio theme manifest');

        $html = rootRunRoot($tmp);
        check(str_contains($html, '>Portfolio<') && str_contains($html, 'Browse the photo gallery, tags, and EXIF details.'), 'portfolio card title/description come from config defaults');
        file_put_contents($tmp . '/pages/portfolio.json', json_encode([
            'title' => 'Manifest Title', 'description' => 'Manifest description', 'order' => 10,
        ]));
        $html = rootRunRoot($tmp);
        check(str_contains($html, '>Portfolio<') && !str_contains($html, 'Manifest description'), 'portfolio card config takes priority over manifest');

        file_put_contents($tmp . '/pages/notes.json', json_encode([
            'title' => 'Field Notes',
            'description' => 'Short essays & <script>alert(1)</script>',
            'href' => '/notes/',
            'order' => 5,
        ]));
        $html = rootRunRoot($tmp);
        check(str_contains($html, 'Field Notes') && str_contains($html, 'href="/notes/"'), 'new drop-in JSON adds a card without code edits');
        check(str_contains($html, '&lt;script&gt;alert(1)&lt;/script&gt;') && !str_contains($html, '<script>alert(1)</script>'), 'manifest content is HTML-escaped');
        $notesPos = strpos($html, 'Field Notes');
        $portfolioPos = strpos($html, '>Portfolio<');
        check($notesPos !== false && $portfolioPos !== false && $notesPos < $portfolioPos, 'cards sorted by order');

        file_put_contents($tmp . '/pages/broken.json', '{invalid json');
        $html = rootRunRoot($tmp);
        check(str_contains($html, 'Field Notes') && str_contains($html, 'href="/portfolio/"'), 'malformed manifest does not break page');

        echo "Host-local personalization (per-page text, meta & legacy compat)\n";
        file_put_contents($tmp . '/site.config.php', "<?php\nreturn [
            'text' => [
                'home' => ['heading' => 'Jane Doe & Co.', 'tagline' => 'Selected works', 'footer' => 'All rights reserved'],
                'portfolio' => ['heading' => 'Jane Photography', 'homeLabel' => '← Index'],
            ],
            'meta' => [
                'home' => ['description' => 'Home description', 'title' => 'Jane Doe | Home'],
                'portfolio' => ['description' => 'Portfolio description'],
                'titleSuffix' => ' | Gallery',
                'homeHref' => '/',
            ],
            'portfolio' => ['path' => 'photos', 'cardTitle' => 'My Photos', 'cardDescription' => 'Custom portfolio card copy'],
        ];\n");
        $html = rootRunRoot($tmp);
        check(str_contains($html, '<h1 class="site-title">Jane Doe &amp; Co.</h1>'), 'host text.home.heading overrides landing heading and escapes HTML');
        check(str_contains($html, '<title>Jane Doe | Home</title>'), 'host meta.home.title overrides landing browser title');
        check(str_contains($html, 'Selected works') && str_contains($html, 'All rights reserved'), 'host home tagline and footer rendered');
        check(str_contains($html, 'content="Home description"'), 'host meta.home.description is distinct from visible text');
        check(str_contains($html, 'href="/photos/"'), 'host portfolio.path changes default card link');
        check(str_contains($html, '>My Photos<') && str_contains($html, 'Custom portfolio card copy'), 'host portfolio.cardTitle/cardDescription drive the portfolio card');

        file_put_contents($tmp . '/site.config.php', "<?php\nreturn ['site' => ['title' => 'Legacy Name', 'description' => 'Legacy description']];\n");
        $html = rootRunRoot($tmp);
        check(str_contains($html, '<h1 class="site-title">Legacy Name</h1>')
          && str_contains($html, 'content="Legacy description"'), 'legacy flat site config still maps to per-page text/meta');
        echo "Header social links (landing)\n";
        file_put_contents($tmp . '/site.config.php', "<?php\nreturn [\n    'social' => ['mode' => 'both', 'links' => [\n        'github' => 'https://github.com/example',\n        'instagram' => ['url' => 'https://instagram.com/example', 'label' => '@example & Co.'],\n        'facebook' => 'https://facebook.com/example',\n        'bad' => 'javascript:alert(1)',\n    ]],\n];\n");
        $html = rootRunRoot($tmp);
        $gh = strpos($html, 'https://github.com/example');
        $ig = strpos($html, 'https://instagram.com/example');
        $fb = strpos($html, 'https://facebook.com/example');
        check($gh !== false && $ig !== false && $fb !== false && $gh < $ig && $ig < $fb, 'social links render in config order');
        check(str_contains($html, '@example &amp; Co.') && !str_contains($html, 'javascript:alert(1)'), 'social labels escaped and unsafe URLs skipped');
        check(substr_count($html, '<svg viewBox="0 0 24 24"') === 3 && str_contains($html, 'target="_blank" rel="noopener"'), 'themed SVG icons and safe external attributes emitted');
        check(str_contains($html, 'class="site-social"') && strpos($html, 'class="site-heading"') < $gh, 'social section sits in header after heading');

        file_put_contents($tmp . '/site.config.php', "<?php\nreturn ['social' => ['mode' => 'text', 'links' => ['github' => 'https://github.com/example']]];\n");
        $html = rootRunRoot($tmp);
        check(!str_contains($html, '<svg viewBox="0 0 24 24"') && str_contains($html, '>github<'), 'text mode shows label without loading icons');

        file_put_contents($tmp . '/site.config.php', "<?php\nreturn [];\n");
        $html = rootRunRoot($tmp);
        check(!str_contains($html, 'class="site-social"') && !str_contains($html, '<svg viewBox="0 0 24 24"'), 'no social markup or icons loaded when unconfigured');

        echo "About page\n";
        check(!str_contains($html, 'href="/about/"'), 'about card hidden when section is disabled');
        check(trim((string) shell_exec('php ' . escapeshellarg($tmp . '/about/index.php'))) === 'Not found', 'about page returns 404 when disabled');

        file_put_contents($tmp . '/site.config.php', "<?php\nreturn ['about' => [
            'enabled' => true, 'title' => 'About Me', 'cardDescription' => 'My story & <b>notes</b>',
            'description' => \"First paragraph & <chars>.\n\nSecond paragraph with <script>alert(1)</script>.\",
            'image' => 'portrait.jpg', 'imageAlt' => 'My portrait', 'imageCaption' => 'Morning <light>',
        ]];\n");
        $html = rootRunRoot($tmp);
        check(str_contains($html, 'href="/about/"') && str_contains($html, '>About Me<')
          && str_contains($html, 'My story &amp; &lt;b&gt;notes&lt;/b&gt;'), 'enabled about section adds escaped card');
        $aboutHtml = (string) shell_exec('php ' . escapeshellarg($tmp . '/about/index.php'));
        check(str_contains($aboutHtml, '<h1 class="site-title">About Me</h1>'), 'about page renders configured heading');
        check(str_contains($aboutHtml, '<p>First paragraph &amp; &lt;chars&gt;.</p>')
          && str_contains($aboutHtml, '<p>Second paragraph with &lt;script&gt;alert(1)&lt;/script&gt;.</p>'), 'about description renders escaped paragraphs');
        check(str_contains($aboutHtml, 'class="about-photo is-empty"') && !str_contains($aboutHtml, '<img'), 'about photo space is a placeholder until an image is uploaded');
        check(str_contains($aboutHtml, '/assets/about.css?v=' . $versions['aboutCss']) && str_contains($aboutHtml, '/assets/site.css?v=' . $versions['siteCss'])
          && str_contains($aboutHtml, 'id="settings-menu"')
          && str_contains($aboutHtml, '<footer class="site-footer">'), 'about page loads root-absolute shared and about CSS, footer separator, and settings menu');
        check(!preg_match('/href="(?!\/|https?:)[^"]*\.css/', $aboutHtml), 'about page has no broken relative stylesheet URLs');
        check(str_contains($aboutHtml, '<a class="home-link" href="/">← Home</a>')
          && $aboutHtml !== '' && strpos($aboutHtml, 'class="home-link"') < strpos($aboutHtml, 'class="page"'), 'about page home link is fixed outside page like the portfolio');

        file_put_contents($tmp . '/about/portrait.jpg', 'fake image bytes');
        $aboutHtml = (string) shell_exec('php ' . escapeshellarg($tmp . '/about/index.php'));
        check(str_contains($aboutHtml, '<img src="portrait.jpg" alt="My portrait">'), 'uploaded about image renders from the about directory');
        check(str_contains($aboutHtml, '<figcaption class="about-caption">Morning &lt;light&gt;</figcaption>'), 'optional image caption renders escaped');
        file_put_contents($tmp . '/site.config.php', "<?php\nreturn ['about' => ['enabled' => true], 'meta' => ['homeHref' => '']];\n");
        $aboutHtml = (string) shell_exec('php ' . escapeshellarg($tmp . '/about/index.php'));
        check(!str_contains($aboutHtml, 'class="home-link"'), 'empty meta.homeHref hides the Home link on root pages');

        echo "Blog (single-file Markdown posts)\n";
        check(!str_contains($html, 'href="/blog/"'), 'blog card hidden when disabled');
        check(trim((string) shell_exec('php ' . escapeshellarg($tmp . '/blog/index.php'))) === 'Not found', 'blog returns 404 when disabled');

        file_put_contents($tmp . '/site.config.php', "<?php\nreturn ['blog' => ['enabled' => true, 'title' => 'Field Notes', 'cardDescription' => 'Stories & <b>notes</b>']];\n");
        $html = rootRunRoot($tmp);
        check(str_contains($html, 'href="/blog/"') && str_contains($html, '>Field Notes<')
          && str_contains($html, 'Stories &amp; &lt;b&gt;notes&lt;/b&gt;'), 'enabled blog adds escaped card');

        $blogIndex = (string) shell_exec('php ' . escapeshellarg($tmp . '/blog/index.php'));
        check(str_contains($blogIndex, 'No posts yet'), 'empty blog shows drop-in hint');
        check(str_contains($blogIndex, '/assets/blog.css?v=' . $versions['blogCss']) && str_contains($blogIndex, '<footer class="site-footer">')
          && str_contains($blogIndex, 'class="home-link"'), 'blog shares themed layout, footer separator, and home link');

        file_put_contents($tmp . '/blog/posts/first-light.md', "---\ntitle: First Light & Co.\ndate: 2026-12-27\nsummary: A quiet morning.\n---\n\nHello **world** & <script>alert(1)</script>.\n\n![Morning light](branch.jpg)\n\n## Notes\n\n- Cold air\n\n[Portfolio](/portfolio/)\n\n[Query](https://example.com/?a=1&b=2)\n\n![A & B](images/photo.jpg)\n\nInline ![Caption](branch.jpg) text and [Bad](//evil.example/x)\n\n![Bad](javascript:alert(1))\n");
        $blogIndex = (string) shell_exec('php ' . escapeshellarg($tmp . '/blog/index.php'));
        check(str_contains($blogIndex, 'First Light &amp; Co.') && str_contains($blogIndex, 'A quiet morning.')
          && str_contains($blogIndex, '/blog/?post=first-light'), 'blog index lists post title, summary, and link');
        $postHtml = rootRunBlogPost($tmp, 'first-light');
        check(str_contains($postHtml, '<h1 class="site-title">First Light &amp; Co.</h1>')
          && str_contains($postHtml, '2026-12-27')
          && str_contains($postHtml, 'Hello <strong>world</strong> &amp; &lt;script&gt;alert(1)&lt;/script&gt;.'),
          'blog post renders frontmatter and escaped inline Markdown');
        check(str_contains($postHtml, '<figure class="blog-figure"><img src="/blog/posts/branch.jpg" alt="Morning light" loading="lazy"><figcaption class="blog-caption">Morning light</figcaption></figure>')
          && !str_contains($postHtml, 'javascript:'), 'embedded image renders with caption and unsafe URLs are dropped');
        check(str_contains($postHtml, '<a href="https://example.com/?a=1&amp;b=2" target="_blank" rel="noopener">Query</a>')
          && str_contains($postHtml, '<figcaption class="blog-caption">A &amp; B</figcaption>')
          && str_contains($postHtml, 'src="/blog/posts/images/photo.jpg"'), 'Markdown URLs and captions are escaped once and relative paths keep segments');
        check(str_contains($postHtml, 'class="blog-figure blog-inline-figure"')
          && !str_contains($postHtml, 'href="//evil.example'), 'inline images stay valid HTML and protocol-relative URLs are rejected');
        check(str_contains($postHtml, '<h2>Notes</h2>') && str_contains($postHtml, '<li>Cold air</li>')
          && str_contains($postHtml, '<a href="/portfolio/">Portfolio</a>'), 'blog post supports headings, lists, and links');
        check(trim(rootRunBlogPost($tmp, 'missing')) === 'Not found', 'missing post returns 404');
        file_put_contents($tmp . '/secret.md', "---\ntitle: Secret\n---\nHidden outside posts\n");
        @symlink($tmp . '/secret.md', $tmp . '/blog/posts/leak.md');
        $blogIndex = (string) shell_exec('php ' . escapeshellarg($tmp . '/blog/index.php'));
        check(!str_contains($blogIndex, 'leak.md') && !str_contains($blogIndex, 'Secret'), 'blog symlink escaping posts/ is skipped');
        check(trim(rootRunBlogPost($tmp, 'leak')) === 'Not found', 'blog symlink escaping posts/ cannot be rendered');
        $arrayPost = '$_GET["post"]=["x"]; require ' . var_export($tmp . '/blog/index.php', true) . ';';
        check(trim((string) shell_exec('php -r ' . escapeshellarg($arrayPost))) === 'Not found', 'array post query returns 404 without warnings');

        echo "Apps (drop-in folders/submodules)\n";
        file_put_contents($tmp . '/site.config.php', "<?php\nreturn [];\n");
        $html = rootRunRoot($tmp);
        check(!str_contains($html, 'href="/apps/"'), 'apps card hidden when disabled');
        check(trim(rootRunApps($tmp)) === 'Not found', 'apps page returns 404 when disabled');

        file_put_contents($tmp . '/site.config.php', "<?php\nreturn ['apps' => ['enabled' => true, 'title' => 'Playground', 'cardDescription' => 'Small <b>tools</b>']];\n");
        $html = rootRunRoot($tmp);
        check(str_contains($html, 'href="/apps/"') && str_contains($html, '>Playground<')
          && str_contains($html, 'Small &lt;b&gt;tools&lt;/b&gt;'), 'enabled apps section adds escaped card');

        $appsIndex = rootRunApps($tmp);
        check(str_contains($appsIndex, 'No apps yet'), 'empty apps page shows drop-in hint');
        check(str_contains($appsIndex, '/assets/apps.css?v=' . $versions['appsCss']) && str_contains($appsIndex, '<footer class="site-footer">')
          && str_contains($appsIndex, 'class="home-link"'), 'apps page shares themed layout, footer separator, and home link');

        mkdir($tmp . '/apps/hello', 0775, true);
        file_put_contents($tmp . '/apps/hello/index.html', "<!doctype html><title>Hello</title><p>Hello app</p>\n");
        mkdir($tmp . '/apps/agent/snake', 0775, true);
        file_put_contents($tmp . '/apps/agent/snake/app.json', json_encode([
            'title' => 'Snake & Co.',
            'description' => 'Classic <canvas> snake',
            'entry' => 'index.html',
            'order' => 10,
            'width' => 520,
            'height' => 560,
        ]));
        file_put_contents($tmp . '/apps/agent/snake/index.html', "<!doctype html><title>Snake</title>\n");
        mkdir($tmp . '/apps/agent/evil', 0775, true);
        file_put_contents($tmp . '/apps/agent/evil/app.json', json_encode([
            'title' => 'Evil',
            'entry' => '../../../index.php',
        ]));
        file_put_contents($tmp . '/apps/agent/evil/index.html', "<!doctype html><title>Evil</title>\n");

        $appsIndex = rootRunApps($tmp);
        check(str_contains($appsIndex, '/apps/?app=hello') && str_contains($appsIndex, '>Hello<'), 'drop-in folder with index.html is listed');
        check(str_contains($appsIndex, '/apps/?app=agent%2Fsnake') && str_contains($appsIndex, 'Snake &amp; Co.')
          && str_contains($appsIndex, 'Classic &lt;canvas&gt; snake'), 'nested agent app is listed with escaped manifest metadata');
        check(!str_contains($appsIndex, 'agent%2Fevil') && !str_contains($appsIndex, '>Evil<'), 'app with unsafe manifest entry is not listed');

        $appHtml = rootRunApps($tmp, 'agent/snake');
        check(str_contains($appHtml, '<h1 class="site-title">Snake &amp; Co.</h1>'), 'app page renders selected app title');
        check(str_contains($appHtml, 'src="/apps/agent/snake/index.html"')
          && str_contains($appHtml, 'class="app-frame"')
          && str_contains($appHtml, 'sandbox="allow-scripts allow-forms allow-pointer-lock allow-downloads allow-same-origin allow-popups"'),
          'selected app renders sandboxed iframe within page');
        check(str_contains($appHtml, 'class="app-stage" style="max-width:520px"') && str_contains($appHtml, 'height:min(82vh, 560px)'), 'app frame uses manifest dimensions');
        check(str_contains($appHtml, 'href="/apps/agent/snake/index.html"') && str_contains($appHtml, 'Open fullscreen')
          && str_contains($appHtml, 'href="/apps/">← All apps</a>'), 'app page includes fullscreen and back links');
        check(str_contains($appHtml, '<footer class="site-footer">') && str_contains($appHtml, 'class="home-link"'), 'app launch page keeps shared footer and home link');
        check(str_contains($appHtml, 'id="app-frame"') && str_contains($appHtml, 'data-themes-url="/portfolio/assets/themes.php"')
          && str_contains($appHtml, 'portfolio:prefs') && str_contains($appHtml, 'data-density'), 'app page passes site theme/density to iframe and updates prefs live');

        $appThemeJs = (string) file_get_contents($repoRoot . '/root/assets/app-theme.js');
        check(str_contains($appThemeJs, 'portfolio-theme') && str_contains($appThemeJs, 'portfolio-density')
          && str_contains($appThemeJs, 'MESSAGE_TYPE')
          && str_contains($appThemeJs, 'PortfolioPrefs')
          && str_contains($appThemeJs, 'data-portfolio-themes') && str_contains($appThemeJs, "searchParams.delete('manifest')"), 'app-theme.js applies and syncs site theme/density for opt-in apps');

        $snake = (string) file_get_contents($repoRoot . '/root/apps/agent/snake/index.html');
        $life = (string) file_get_contents($repoRoot . '/root/apps/agent/life/index.html');
        check(str_contains($snake, '/assets/app-theme.js') && str_contains($life, '/assets/app-theme.js')
          && str_contains($snake, "v('--surface'") && str_contains($life, "v('--active'")
          && str_contains($snake, "e.data.type === 'portfolio:prefs'") && str_contains($life, "e.data.type === 'portfolio:prefs'"),
          'example apps opt into site themes for CSS and canvas');
        check(str_contains($snake, 'id="screen"') && str_contains($snake, 'id="start"')
          && str_contains($snake, "state = 'idle'") && str_contains($snake, 'function startGame()')
          && str_contains($snake, "showScreen('Snake'") && str_contains($snake, "showScreen('Paused'")
          && str_contains($snake, "finishGame('Board cleared!'") && str_contains($snake, "showScreen(title, `Score")
          && str_contains($snake, 'function storageGet(') && str_contains($snake, 'Number.isFinite(value)'),
          'snake has themed start, pause, and game-over screens');

        check(trim(rootRunApps($tmp, 'missing')) === 'Not found', 'missing app returns 404');
        check(trim(rootRunApps($tmp, '../about')) === 'Not found', 'path traversal app slug returns 404');
        $arrayApp = '$_GET["app"]=["x"]; require ' . var_export($tmp . '/apps/index.php', true) . ';';
        check(trim((string) shell_exec('php -r ' . escapeshellarg($arrayApp))) === 'Not found', 'array app query returns 404 without warnings');
    } finally {
        exec('rm -rf ' . escapeshellarg($tmp));
    }
}

runRootPageSmoke($repoRoot);

echo "\nResults: {$pass} passed, {$fail} failed\n";
} finally {
    exec('rm -rf ' . escapeshellarg($tmp));
}

exit($fail === 0 ? 0 : 1);
