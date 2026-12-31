<?php
declare(strict_types=1);

require_once __DIR__ . '/classify.php';

// Public ?refresh=1 is coalesced and throttled so repeated requests cannot
// force repeated full rescans of photos/.
const GALLERY_REFRESH_COOLDOWN = 60;

/**
 * GET /api/gallery.php — auto-indexes photos/ on demand and emits the shared
 * JSON contract. No cron, no build step, no database.
 */
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-cache');
header('X-Content-Type-Options: nosniff');

try {
    $root = dirname(__DIR__);
    $cfg = require $root . '/config.php';
    $photosDir = (string) $cfg['photosDir'];
    $cacheDir = (string) $cfg['cacheDir'];
    $thumbsDir = $cacheDir . '/thumbs';
    $galleryPath = $cacheDir . '/gallery.json';
    $signaturePath = $cacheDir . '/signature.json';
    $lockPath = $cacheDir . '/index.lock';
    $refreshPath = $cacheDir . '/refresh.json';
    $tagsPath = $photosDir . '/tags.json';
    $refreshRequested = isset($_GET['refresh']) && $_GET['refresh'] === '1';
    $refresh = $refreshRequested && (max(0, time() - galleryLastRefresh($refreshPath)) >= GALLERY_REFRESH_COOLDOWN);

    if (!is_dir($thumbsDir) && !@mkdir($thumbsDir, 0775, true) && !is_dir($thumbsDir)) {
        throw new RuntimeException('Cannot create cache directory');
    }
    if (!is_writable($cacheDir) || !is_writable($thumbsDir)) {
        throw new RuntimeException('Cache directory is not writable');
    }

    galleryConfigureImagick($cfg['imagick'] ?? []);
    clearstatcache(true);

    $files = is_dir($photosDir)
        ? galleryCollectFiles($photosDir, $cfg['allowedExtensions'])
        : [];
    $tagsMtime = is_file($tagsPath) ? (int) filemtime($tagsPath) : 0;
    $signature = galleryComputeSignature($files, $tagsMtime, $tagsPath, $root, $cfg);

    // Fast path: unchanged directory + unchanged config/classifier.
    if (!$refresh && is_file($signaturePath) && is_file($galleryPath)) {
        $cachedSig = @file_get_contents($signaturePath);
        if ($cachedSig === $signature) {
            $cachedJson = @file_get_contents($galleryPath);
            if ($cachedJson !== false && $cachedJson !== '') {
                echo $cachedJson;
                return;
            }
        }
    }

    // Serialize rescans without making concurrent visitors wait on a slow rebuild.
    $lock = @fopen($lockPath, 'c');
    if ($lock === false) {
        throw new RuntimeException('Cannot open index lock');
    }
    $locked = false;
    for ($attempt = 0; $attempt < 4; $attempt++) {
        if (flock($lock, LOCK_EX | LOCK_NB)) {
            $locked = true;
            break;
        }
        // Another request is rebuilding: serve the current manifest if it is valid.
        if (!$refresh && is_file($signaturePath) && is_file($galleryPath)) {
            if (@file_get_contents($signaturePath) === $signature) {
                $cachedJson = @file_get_contents($galleryPath);
                if ($cachedJson !== false && $cachedJson !== '') {
                    fclose($lock);
                    echo $cachedJson;
                    return;
                }
            }
        }
        usleep(100000);
    }
    if (!$locked) {
        fclose($lock);
        http_response_code(503);
        echo json_encode(['error' => 'Indexing in progress; try again shortly.'], JSON_THROW_ON_ERROR);
        return;
    }

    try {
        clearstatcache(true);
        $files = is_dir($photosDir)
            ? galleryCollectFiles($photosDir, $cfg['allowedExtensions'])
            : [];
        $tagsMtime = is_file($tagsPath) ? (int) filemtime($tagsPath) : 0;
        $signature = galleryComputeSignature($files, $tagsMtime, $tagsPath, $root, $cfg);

        // Another refresh may have completed while waiting on the lock.
        if ($refresh && max(0, time() - galleryLastRefresh($refreshPath)) < GALLERY_REFRESH_COOLDOWN) {
            $refresh = false;
        }

        if (!$refresh && is_file($signaturePath) && is_file($galleryPath)) {
            $cachedSig = @file_get_contents($signaturePath);
            if ($cachedSig === $signature) {
                $cachedJson = @file_get_contents($galleryPath);
                if ($cachedJson !== false && $cachedJson !== '') {
                    echo $cachedJson;
                    return;
                }
            }
        }

        $overrides = galleryReadTagsConfig($tagsPath);
        $defaults = is_array($overrides['defaults'] ?? null) ? $overrides['defaults'] : [];
        $defaultHideAuto = galleryNormalizeTagList($defaults['hideAuto'] ?? []);

        $photos = [];
        $liveIds = [];

        foreach ($files as $rel => $file) {
            try {
                $photo = galleryIndexPhoto($rel, $file, $photosDir, $thumbsDir, $cfg, $overrides, $defaultHideAuto);
                if ($photo !== null) {
                    $photos[] = $photo;
                    $liveIds[$photo['id']] = true;
                }
            } catch (Throwable $e) {
                error_log('gallery.php: skipping ' . $rel . ': ' . $e->getMessage());
                continue;
            }
        }

        galleryPruneThumbs($thumbsDir, $liveIds);

        usort($photos, static function (array $a, array $b): int {
            $ta = $a['dateTaken'] !== null ? (strtotime($a['dateTaken']) ?: $a['addedAt']) : $a['addedAt'];
            $tb = $b['dateTaken'] !== null ? (strtotime($b['dateTaken']) ?: $b['addedAt']) : $b['addedAt'];
            return ($tb <=> $ta) ?: strcmp($a['src'], $b['src']);
        });

        $gallery = [
            'generatedAt' => gmdate('Y-m-d\TH:i:s\Z'),
            'site' => [
                'title' => (string) ($cfg['site']['title'] ?? 'Gallery'),
                'pageTitle' => (string) ($cfg['site']['pageTitle'] ?? 'Gallery — Photography'),
                'homeLabel' => (string) ($cfg['site']['homeLabel'] ?? '← Home'),
                'description' => (string) ($cfg['site']['description'] ?? 'A minimalist photography portfolio.'),
                'titleSuffix' => (string) ($cfg['site']['titleSuffix'] ?? ' — Photography'),
                'homeHref' => (string) ($cfg['site']['homeHref'] ?? '/'),
                'social' => $cfg['site']['social'] ?? ['mode' => 'icon', 'links' => []],
                'defaultTheme' => (string) ($cfg['site']['defaultTheme'] ?? 'cream'),
                'defaultDensity' => (string) ($cfg['site']['defaultDensity'] ?? 'compact'),
                'tagsVisible' => (bool) ($cfg['site']['tagsVisible'] ?? true),
                'gpsEnabled' => (bool) ($cfg['site']['gpsEnabled'] ?? false),
                'linkOriginals' => (bool) ($cfg['site']['linkOriginals'] ?? false),
                'lightboxOriginals' => (bool) ($cfg['site']['lightboxOriginals'] ?? true),
            ],
            'tags' => galleryTagCounts($photos, 'tags'),
            'autoTags' => galleryTagCounts($photos, 'autoTags'),
            'photos' => $photos,
        ];

        $json = json_encode($gallery, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE | JSON_THROW_ON_ERROR);
        galleryAtomicWrite($galleryPath, $json);
        galleryAtomicWrite($signaturePath, $signature);
        if ($refresh) {
            galleryRecordRefresh($refreshPath);
        }
        echo $json;
    } finally {
        flock($lock, LOCK_UN);
        fclose($lock);
    }
} catch (Throwable $e) {
    error_log('gallery.php: indexing failed: ' . $e->getMessage());
    http_response_code(500);
    echo json_encode(['error' => 'Indexing failed; see server error log.'], JSON_THROW_ON_ERROR);
}

/** @param array<string,mixed> $cfg */
function galleryConfigureImagick(array $cfg): void
{
    if (!class_exists(Imagick::class)) {
        return;
    }
    foreach ([
        'memoryBytes' => Imagick::RESOURCETYPE_MEMORY,
        'mapBytes' => Imagick::RESOURCETYPE_MAP,
        'diskBytes' => Imagick::RESOURCETYPE_DISK,
    ] as $key => $resource) {
        if (isset($cfg[$key])) {
            try {
                Imagick::setResourceLimit($resource, (int) $cfg[$key]);
            } catch (Throwable $e) {
                error_log('gallery.php: Imagick resource limit warning: ' . $e->getMessage());
            }
        }
    }
}

/**
 * @param list<string> $allowed
 * @return array<string,array{abs:string,mtime:int,size:int}>
 */
function galleryCollectFiles(string $dir, array $allowed): array
{
    $result = [];
    $stack = [$dir];
    $allowed = array_map('strtolower', $allowed);

    while ($stack !== []) {
        $current = array_pop($stack);
        $handle = @opendir($current);
        if ($handle === false) {
            continue;
        }
        while (($entry = readdir($handle)) !== false) {
            if ($entry === '.' || $entry === '..' || str_starts_with($entry, '.')) {
                continue;
            }
            $abs = $current . '/' . $entry;
            if (is_link($abs)) {
                continue;
            }
            if (is_dir($abs)) {
                $stack[] = $abs;
                continue;
            }
            if (!is_file($abs)) {
                continue;
            }
            $ext = strtolower(pathinfo($entry, PATHINFO_EXTENSION));
            if (!in_array($ext, $allowed, true)) {
                continue;
            }
            $rel = ltrim(substr($abs, strlen($dir)), '/');
            $stat = @stat($abs);
            if ($stat === false) {
                continue;
            }
            $result[$rel] = [
                'abs' => $abs,
                'mtime' => (int) $stat['mtime'],
                'size' => (int) $stat['size'],
            ];
        }
        closedir($handle);
    }

    ksort($result, SORT_STRING);
    return $result;
}

/** @param array<string,array{abs:string,mtime:int,size:int}> $files @param array<string,mixed> $cfg */
function galleryComputeSignature(array $files, int $tagsMtime, string $tagsPath, string $root, array $cfg): string
{
    $parts = [];
    foreach ($files as $rel => $f) {
        $parts[] = $rel . ':' . $f['mtime'] . ':' . $f['size'];
    }
    $parts[] = 'tags:' . $tagsMtime . ':' . (is_file($tagsPath) ? (string) hash_file('sha256', $tagsPath) : 'none');
    $parts[] = 'classify:' . (is_file($root . '/api/classify.php') ? (string) hash_file('sha256', $root . '/api/classify.php') : 'missing');
    $parts[] = 'config:' . (is_file($root . '/config.php') ? (string) hash_file('sha256', $root . '/config.php') : 'missing');
    $parts[] = 'gallery:' . (is_file(__FILE__) ? (string) hash_file('sha256', __FILE__) : 'missing');
    $webRoot = dirname($root);
    $sharedPaths = [
        'site_config' => is_file($webRoot . '/site_config.php') ? $webRoot . '/site_config.php' : $webRoot . '/root/site_config.php',
        'social' => is_file($webRoot . '/social.php') ? $webRoot . '/social.php' : $webRoot . '/root/social.php',
    ];
    foreach (['site.config.php', 'site.config.defaults.php'] as $shared) {
        $sharedPaths[$shared] = is_file($webRoot . '/' . $shared) ? $webRoot . '/' . $shared : $webRoot . '/root/' . $shared;
    }
    foreach ($sharedPaths as $name => $path) {
        $parts[] = $name . ':' . (is_file($path) ? (string) hash_file('sha256', $path) : 'none');
    }
    $parts[] = 'thresholds:' . hash('sha256', (string) json_encode($cfg['classify']));
    return hash('sha256', implode("\n", $parts));
}

/** @return array<string,mixed> */
function galleryReadTagsConfig(string $path): array
{
    if (!is_file($path)) {
        return [];
    }
    $raw = @file_get_contents($path);
    if ($raw === false || trim($raw) === '') {
        return [];
    }
    $decoded = json_decode($raw, true);
    if (!is_array($decoded)) {
        error_log('gallery.php: malformed tags.json, treating as empty overrides');
        return [];
    }
    return $decoded;
}

/** @return list<string> */
function galleryNormalizeTagList(mixed $values): array
{
    if (is_string($values)) {
        $values = preg_split('/[;,]/', $values) ?: [];
    }
    if (!is_array($values)) {
        return [];
    }
    $out = [];
    foreach ($values as $value) {
        if (!is_scalar($value)) {
            continue;
        }
        $tag = strtolower(trim((string) $value));
        $tag = preg_replace('/\s+/', ' ', $tag) ?? '';
        if ($tag !== '') {
            $out[] = $tag;
        }
    }
    return array_values(array_unique($out));
}

/** @param array<string,mixed> $cfg @param array<string,mixed> $overrides @param list<string> $defaultHideAuto @return array<string,mixed>|null */
function galleryIndexPhoto(
    string $rel,
    array $file,
    string $photosDir,
    string $thumbsDir,
    array $cfg,
    array $overrides,
    array $defaultHideAuto
): ?array {
    // Resolve overrides before any image I/O so excluded photos are cheap to skip.
    $entry = $overrides[$rel] ?? $overrides[basename($rel)] ?? [];
    $entry = is_array($entry) ? $entry : [];
    if (!empty($entry['exclude'])) {
        return null;
    }

    $abs = $file['abs'];
    $info = [];
    $sizeInfo = @getimagesize($abs, $info);
    if ($sizeInfo === false) {
        throw new RuntimeException('unreadable image');
    }

    $id = substr(hash('sha256', $rel . ':' . $file['mtime'] . ':' . $file['size']), 0, 12);
    $ext = strtolower(pathinfo($rel, PATHINFO_EXTENSION));
    $isJpeg = in_array($ext, ['jpg', 'jpeg'], true);
    $cacheDir = dirname($thumbsDir);
    $cacheRel = trim(substr($cacheDir, strlen(dirname($photosDir))), '/') ?: 'cache';
    $thumbRel = $cacheRel . '/thumbs/' . $id . '_thumb.webp';
    $displayRel = $cacheRel . '/thumbs/' . $id . '_display.webp';
    $thumbAbs = $thumbsDir . '/' . $id . '_thumb.webp';
    $displayAbs = $thumbsDir . '/' . $id . '_display.webp';

    $imagick = null;
    if (class_exists(Imagick::class)) {
        try {
            $imagick = new Imagick();
            $imagick->readImage($abs);
            $imagick->setIteratorIndex(0); // Static first frame for animated GIFs.
        } catch (Throwable $e) {
            $imagick->clear();
            $imagick = null;
        }
    }

    // exif_read_data() handles JPEG/TIFF directly; other formats need a profile pull.
    $exif = [];
    if ($isJpeg) {
        $exif = @exif_read_data($abs, null, false, true) ?: [];
    } elseif ($imagick instanceof Imagick) {
        $profile = $imagick->getImageProfile('exif');
        if (is_string($profile) && $profile !== '') {
            $tmp = tempnam(sys_get_temp_dir(), 'gallery-exif-');
            if ($tmp !== false) {
                try {
                    file_put_contents($tmp, $profile);
                    $exif = @exif_read_data($tmp, null, false, true) ?: [];
                } finally {
                    @unlink($tmp);
                }
            }
        }
    }

    $orientation = galleryExifInt($exif['Orientation'] ?? null) ?? 1;
    if ($orientation < 1 || $orientation > 8) {
        $orientation = 1;
    }

    // Generate only missing, corrupt, or stale-spec derivatives.
    $thumbSpec = hash('sha256', (string) json_encode($cfg['thumb']));
    $displaySpec = hash('sha256', (string) json_encode($cfg['display']));
    $dims = null;
    $needThumb = !galleryDerivativeUsable($thumbAbs, $thumbSpec);
    $needDisplay = !galleryDerivativeUsable($displayAbs, $displaySpec);
    if ($needThumb || $needDisplay) {
        $dims = galleryWriteDerivatives($abs, $imagick, $orientation, $cfg, $thumbAbs, $displayAbs, $needThumb, $needDisplay);
    } else {
        // Determine post-orientation dimensions without re-decoding the original.
        $w = (int) $sizeInfo[0];
        $h = (int) $sizeInfo[1];
        $dims = in_array($orientation, [5, 6, 7, 8], true) ? ['width' => $h, 'height' => $w] : ['width' => $w, 'height' => $h];
    }

    $caption = null;
    $iptc = galleryExtractIptc($info);
    $curated = [];

    // Folder names (relative to photos/).
    $dirParts = explode('/', dirname($rel));
    foreach ($dirParts as $part) {
        if ($part !== '' && $part !== '.' && !str_starts_with($part, '.')) {
            $curated[] = $part;
        }
    }
    foreach ($iptc['tags'] as $tag) {
        $curated[] = $tag;
    }

    // tags.json overrides: relative-path key first, then filename fallback.
    if (isset($entry['tags'])) {
        foreach (galleryNormalizeTagList($entry['tags']) as $tag) {
            $curated[] = $tag;
        }
    }
    $hideAuto = array_merge($defaultHideAuto, galleryNormalizeTagList($entry['hideAuto'] ?? []));

    $caption = galleryExifString($entry['caption'] ?? null)
        ?? $iptc['caption']
        ?? $iptc['headline'];

    $curatedTags = galleryNormalizeTagList($curated);
    $autoTags = galleryClassifyPhoto($exif, $imagick, $rel, $cfg, $dims);
    if ($hideAuto !== []) {
        $hidden = array_flip($hideAuto);
        $autoTags = array_values(array_filter($autoTags, static fn (string $tag): bool => !isset($hidden[$tag])));
    }

    $src = 'photos/' . implode('/', array_map('rawurlencode', explode('/', $rel)));
    $orientationLabel = $dims['width'] > $dims['height']
        ? 'horizontal'
        : ($dims['height'] > $dims['width'] ? 'vertical' : 'square');

    if ($imagick instanceof Imagick) {
        $imagick->clear();
    }

    return [
        'id' => $id,
        'src' => $src,
        'thumb' => $thumbRel,
        'display' => $displayRel,
        'width' => $dims['width'],
        'height' => $dims['height'],
        'orientation' => $orientationLabel,
        'sizeBytes' => $file['size'],
        'caption' => $caption,
        'tags' => $curatedTags,
        'autoTags' => $autoTags,
        'dateTaken' => galleryParseDateTaken($exif),
        'addedAt' => $file['mtime'],
        'metadata' => galleryFormatMetadata($exif, (bool) ($cfg['site']['gpsEnabled'] ?? false)),
    ];
}

/** @return array<string,list<string>|string|null> */
function galleryExtractIptc(array $info): array
{
    $result = ['tags' => [], 'caption' => null, 'headline' => null];
    if (!isset($info['APP13'])) {
        return $result;
    }
    $iptc = @iptcparse($info['APP13']);
    if (!is_array($iptc)) {
        return $result;
    }
    $result['tags'] = galleryNormalizeTagList($iptc['2#025'] ?? []);
    foreach (['2#120' => 'caption', '2#005' => 'headline'] as $key => $field) {
        if (isset($iptc[$key][0])) {
            $text = galleryUtf8(trim((string) $iptc[$key][0]));
            if ($text !== '') {
                $result[$field] = $text;
            }
        }
    }
    return $result;
}

function galleryUtf8(string $text): string
{
    if ($text === '' || preg_match('//u', $text) === 1) {
        return $text;
    }
    if (function_exists('iconv')) {
        $converted = @iconv('ISO-8859-1', 'UTF-8', $text);
        if ($converted !== false) {
            return $converted;
        }
    }
    return $text;
}

/** @param array<string,mixed> $exif @return array<string,mixed> */
function galleryFormatMetadata(array $exif, bool $gpsEnabled): array
{
    $make = galleryExifString($exif['Make'] ?? null);
    $model = galleryExifString($exif['Model'] ?? null);
    $camera = null;
    if ($make !== null && $model !== null) {
        $camera = stripos($model, $make) === 0 ? $model : $make . ' ' . $model;
    } else {
        $camera = $model ?? $make;
    }

    // PHP's exif_read_data() leaves EXIF 2.32 tags as UndefinedTag:0xXXXX.
    $lens = galleryExifString(galleryFirstSet($exif, [
        'LensModel',
        'UndefinedTag:0xA434',
        'LensID',
    ]));

    $focal = galleryExifFloat(galleryFirstSet($exif, ['FocalLength', 'FocalLengthIn35mmFilm']));
    $fNumber = galleryExifFloat($exif['FNumber'] ?? null);
    $aperture = $fNumber !== null
        ? 'f/' . galleryFormatNumber($fNumber)
        : galleryExifString($exif['COMPUTED']['ApertureFNumber'] ?? null);
    $shutterRaw = galleryExifString($exif['ExposureTime'] ?? null);
    $shutterSec = galleryExifShutterSeconds($shutterRaw);
    $shutter = $shutterRaw;
    if ($shutter === null && $shutterSec !== null) {
        $shutter = $shutterSec < 1
            ? '1/' . (string) (int) round(1 / $shutterSec) . 's'
            : galleryFormatNumber($shutterSec) . 's';
    } elseif ($shutter !== null && !str_ends_with($shutter, 's')) {
        $shutter .= 's';
    }
    $iso = galleryExifInt($exif['ISOSpeedRatings'] ?? $exif['PhotographicSensitivity'] ?? null);
    $flash = galleryExifInt($exif['Flash'] ?? null);

    return [
        'camera' => $camera,
        'lens' => $lens,
        'focalLength' => $focal !== null ? galleryFormatNumber($focal) . 'mm' : null,
        'aperture' => $aperture,
        'shutter' => $shutter,
        'iso' => $iso,
        'flash' => $flash !== null ? (($flash & 1) === 1) : null,
        'gps' => $gpsEnabled ? galleryParseGps($exif) : null,
    ];
}

function galleryFormatNumber(float $value): string
{
    return rtrim(rtrim(number_format($value, 2, '.', ''), '0'), '.');
}

/** Normalize EXIF DateTimeOriginal to UTC ISO-8601 using OffsetTimeOriginal when present. */
function galleryParseDateTaken(array $exif): ?string
{
    $dateStr = galleryExifString(galleryFirstSet($exif, ['DateTimeOriginal', 'DateTimeDigitized']));
    if ($dateStr === null || !preg_match('/^(\d{4}):(\d{2}):(\d{2}) (\d{2}):(\d{2}):(\d{2})/', $dateStr, $m)) {
        return null;
    }
    $iso = $m[1] . '-' . $m[2] . '-' . $m[3] . 'T' . $m[4] . ':' . $m[5] . ':' . $m[6];
    $offset = galleryExifString(galleryFirstSet($exif, [
        'OffsetTimeOriginal',
        'UndefinedTag:0x9011',
        'OffsetTimeDigitized',
        'UndefinedTag:0x9012',
    ])) ?? '+00:00';
    if (!preg_match('/^[+-]\d{2}:\d{2}$/', $offset)) {
        $offset = '+00:00';
    }
    try {
        $dt = new DateTimeImmutable($iso, new DateTimeZone($offset));
        return $dt->setTimezone(new DateTimeZone('UTC'))->format('Y-m-d\TH:i:s\Z');
    } catch (Throwable $e) {
        return null;
    }
}

/** @return array{lat:float,lon:float,alt:float|null}|null */
function galleryParseGps(array $exif): ?array
{
    $lat = galleryGpsCoordinate($exif['GPSLatitude'] ?? null, $exif['GPSLatitudeRef'] ?? null);
    $lon = galleryGpsCoordinate($exif['GPSLongitude'] ?? null, $exif['GPSLongitudeRef'] ?? null);
    if ($lat === null || $lon === null) {
        return null;
    }
    $alt = null;
    if (isset($exif['GPSAltitude'])) {
        $rawAlt = galleryExifFloat(is_array($exif['GPSAltitude']) ? reset($exif['GPSAltitude']) : $exif['GPSAltitude']);
        if ($rawAlt !== null) {
            $refValue = is_array($exif['GPSAltitudeRef']) ? reset($exif['GPSAltitudeRef']) : ($exif['GPSAltitudeRef'] ?? null);
            $below = $refValue !== false && (int) $refValue === 1;
            $alt = $below ? -$rawAlt : $rawAlt;
        }
    }
    return ['lat' => round($lat, 6), 'lon' => round($lon, 6), 'alt' => $alt];
}

function galleryGpsCoordinate(mixed $dms, mixed $ref): ?float
{
    if (!is_array($dms) || count($dms) < 3) {
        return null;
    }
    $parts = array_map('galleryExifFloat', array_values($dms));
    if (in_array(null, $parts, true)) {
        return null;
    }
    $decimal = $parts[0] + $parts[1] / 60 + $parts[2] / 3600;
    $hemi = is_string($ref) ? strtoupper($ref) : '';
    if (in_array($hemi, ['S', 'W'], true)) {
        $decimal = -$decimal;
    }
    return $decimal;
}

/** @param array<string,mixed> $cfg @return array{width:int,height:int} */
function galleryWriteDerivatives(
    string $abs,
    ?Imagick $imagick,
    int $orientation,
    array $cfg,
    string $thumbAbs,
    string $displayAbs,
    bool $needThumb,
    bool $needDisplay
): array {
    if ($imagick instanceof Imagick) {
        if ($orientation !== 1) {
            $imagick->autoOrient();
        }
        $dims = ['width' => $imagick->getImageWidth(), 'height' => $imagick->getImageHeight()];
        if ($needThumb) {
            gallerySaveImagickVariant($imagick, $cfg['thumb'], $thumbAbs);
        }
        if ($needDisplay) {
            gallerySaveImagickVariant($imagick, $cfg['display'], $displayAbs);
        }
        return $dims;
    }

    $gd = galleryLoadGd($abs);
    if ($gd === null) {
        throw new RuntimeException('no image backend available');
    }
    $gd = galleryOrientGd($gd, $orientation);
    $dims = ['width' => imagesx($gd), 'height' => imagesy($gd)];
    if ($needThumb) {
        gallerySaveGdVariant($gd, $cfg['thumb'], $thumbAbs);
    }
    if ($needDisplay) {
        gallerySaveGdVariant($gd, $cfg['display'], $displayAbs);
    }
    imagedestroy($gd);
    return $dims;
}

/** Validate an existing WebP derivative and its generation-spec sidecar. */
function galleryDerivativeUsable(string $outAbs, string $specHash): bool
{
    if (!is_file($outAbs) || !is_file($outAbs . '.spec')) {
        return false;
    }
    if (@file_get_contents($outAbs . '.spec') !== $specHash) {
        return false;
    }
    $info = @getimagesize($outAbs);
    return $info !== false && ($info['mime'] ?? '') === 'image/webp';
}

/** @param array{maxWidth:int,maxHeight:int,quality:int} $spec */
function gallerySaveImagickVariant(Imagick $source, array $spec, string $outAbs): void
{
    $specHash = hash('sha256', (string) json_encode($spec));
    $clone = clone $source;
    try {
        if ($clone->getImageColorspace() === Imagick::COLORSPACE_CMYK) {
            $clone->transformImageColorspace(Imagick::COLORSPACE_SRGB);
        }
        $clone->stripImage();
        if ($clone->getImageWidth() > $spec['maxWidth'] || $clone->getImageHeight() > $spec['maxHeight']) {
            $clone->thumbnailImage($spec['maxWidth'], $spec['maxHeight'], true);
        }
        $clone->setImageFormat('webp');
        $clone->setImageCompressionQuality($spec['quality']);
        $tmp = $outAbs . '.tmp';
        if (!$clone->writeImage($tmp)) {
            throw new RuntimeException('failed to write WebP derivative');
        }
        if (!@rename($tmp, $outAbs)) {
            @unlink($tmp);
            throw new RuntimeException('failed to finalize WebP derivative');
        }
        galleryAtomicWrite($outAbs . '.spec', $specHash);
    } finally {
        $clone->clear();
    }
}

/** @return GdImage|null */
function galleryLoadGd(string $abs): ?GdImage
{
    $ext = strtolower(pathinfo($abs, PATHINFO_EXTENSION));
    $fn = match ($ext) {
        'jpg', 'jpeg' => 'imagecreatefromjpeg',
        'png' => 'imagecreatefrompng',
        'webp' => 'imagecreatefromwebp',
        'gif' => 'imagecreatefromgif',
        'avif' => 'imagecreatefromavif',
        default => null,
    };
    if ($fn === null || !function_exists($fn)) {
        return null;
    }
    $img = @$fn($abs);
    return $img instanceof GdImage ? $img : null;
}

function galleryGdBackground(GdImage $gd): int
{
    $transparent = imagecolorallocatealpha($gd, 0, 0, 0, 127);
    return $transparent === false ? 0 : $transparent;
}

function galleryGdFlip(GdImage $gd, int $flip): GdImage
{
    imageflip($gd, $flip);
    return $gd;
}

function galleryOrientGd(GdImage $gd, int $orientation): GdImage
{
    if ($orientation === 1) {
        return $gd;
    }
    $bg = galleryGdBackground($gd);
    $rotated = match ($orientation) {
        2 => galleryGdFlip($gd, IMG_FLIP_HORIZONTAL),
        3 => imagerotate($gd, 180, $bg),
        4 => galleryGdFlip($gd, IMG_FLIP_VERTICAL),
        5 => galleryGdRotateFlip($gd, 90, IMG_FLIP_VERTICAL),   // transpose
        6 => imagerotate($gd, -90, $bg),
        7 => galleryGdRotateFlip($gd, 90, IMG_FLIP_HORIZONTAL), // transverse
        8 => imagerotate($gd, 90, $bg),
        default => $gd,
    };
    imagedestroy($gd);
    return $rotated;
}

function galleryGdRotateFlip(GdImage $gd, int $degrees, int $flip): GdImage
{
    $out = imagerotate($gd, $degrees, galleryGdBackground($gd));
    imagealphablending($out, false);
    imagesavealpha($out, true);
    imageflip($out, $flip);
    return $out;
}

/** @param array{maxWidth:int,maxHeight:int,quality:int} $spec */
function gallerySaveGdVariant(GdImage $source, array $spec, string $outAbs): void
{
    $specHash = hash('sha256', (string) json_encode($spec));
    $w = imagesx($source);
    $h = imagesy($source);
    $scale = min($spec['maxWidth'] / $w, $spec['maxHeight'] / $h, 1.0);
    $nw = max(1, (int) round($w * $scale));
    $nh = max(1, (int) round($h * $scale));
    $out = imagecreatetruecolor($nw, $nh);
    imagealphablending($out, false);
    imagesavealpha($out, true);
    imagecopyresampled($out, $source, 0, 0, 0, 0, $nw, $nh, $w, $h);
    $tmp = $outAbs . '.tmp';
    $ok = imagewebp($out, $tmp, $spec['quality']);
    imagedestroy($out);
    if (!$ok || !@rename($tmp, $outAbs)) {
        @unlink($tmp);
        throw new RuntimeException('failed to write GD WebP derivative');
    }
    galleryAtomicWrite($outAbs . '.spec', $specHash);
}

function galleryLastRefresh(string $path): int
{
    $raw = @file_get_contents($path);
    if ($raw === false) {
        return 0;
    }
    $data = json_decode($raw, true);
    $at = (int) ($data['at'] ?? 0);
    return $at > 0 ? $at : 0;
}

function galleryRecordRefresh(string $path): void
{
    try {
        galleryAtomicWrite($path, json_encode(['at' => time()], JSON_THROW_ON_ERROR));
    } catch (Throwable $e) {
        error_log('gallery.php: refresh state warning: ' . $e->getMessage());
    }
}

function galleryAtomicWrite(string $path, string $content): void
{
    $tmp = $path . '.tmp';
    $written = file_put_contents($tmp, $content, LOCK_EX);
    if ($written === false || $written !== strlen($content) || !@rename($tmp, $path)) {
        @unlink($tmp);
        throw new RuntimeException('failed to write ' . basename($path));
    }
}

/** @param array<string,true> $liveIds */
function galleryPruneThumbs(string $thumbsDir, array $liveIds): void
{
    $handle = @opendir($thumbsDir);
    if ($handle === false) {
        return;
    }
    while (($entry = readdir($handle)) !== false) {
        $isTmp = str_ends_with($entry, '.tmp');
        $isSpec = str_ends_with($entry, '.webp.spec');
        if (!str_ends_with($entry, '.webp') && !$isSpec && !$isTmp) {
            continue;
        }
        $id = preg_replace('/_(thumb|display)\.webp(?:\.spec\.tmp|\.spec|\.tmp)?$/', '', $entry);
        if ($id !== null && $id !== $entry && !isset($liveIds[$id])) {
            @unlink($thumbsDir . '/' . $entry);
        }
    }
    closedir($handle);
}

/** @param list<array<string,mixed>> $photos @return list<array{name:string,count:int}> */
function galleryTagCounts(array $photos, string $field): array
{
    $counts = [];
    foreach ($photos as $photo) {
        foreach ($photo[$field] as $tag) {
            $counts[$tag] = ($counts[$tag] ?? 0) + 1;
        }
    }
    $out = [];
    foreach ($counts as $name => $count) {
        $out[] = ['name' => (string) $name, 'count' => $count];
    }
    usort($out, static fn (array $a, array $b): int => ($b['count'] <=> $a['count']) ?: strcmp($a['name'], $b['name']));
    return $out;
}
