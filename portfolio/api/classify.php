<?php
declare(strict_types=1);

/**
 * Tier 1 local auto-classification: pure EXIF + Imagick heuristics.
 * No network calls, no side effects on the supplied Imagick image.
 *
 * @param array<string,mixed> $exif         Raw exif_read_data() output (flat).
 * @param Imagick|null        $image        Oriented image, or null for EXIF-only fallback.
 * @param string              $relPath      Path relative to photos/ (reserved for future rules).
 * @param array<string,mixed> $cfg          Full config array.
 * @param array{width:int,height:int}|null $orientedDims Overrides image dimensions.
 * @return list<string>
 */
function galleryClassifyPhoto(
    array $exif,
    ?Imagick $image,
    string $relPath,
    array $cfg,
    ?array $orientedDims = null
): array {
    $t = $cfg['classify'];
    $tags = [];

    $exifDate = galleryExifString($exif['DateTimeOriginal'] ?? $exif['DateTimeDigitized'] ?? null);
    $localHour = galleryExifLocalHour($exifDate);

    $focal = galleryExifFloat(galleryFirstSet($exif, ['FocalLengthIn35mmFilm', 'FocalLength']));
    $aperture = galleryExifFloat(galleryFirstSet($exif, ['FNumber']));
    if ($aperture === null && isset($exif['COMPUTED']['ApertureFNumber'])) {
        $aperture = galleryExifFloat(ltrim((string) $exif['COMPUTED']['ApertureFNumber'], 'fF/'));
    }
    $shutterSec = galleryExifShutterSeconds($exif['ExposureTime'] ?? null);
    $iso = galleryExifInt($exif['ISOSpeedRatings'] ?? $exif['PhotographicSensitivity'] ?? null);

    // Focal length + aperture.
    if ($focal !== null) {
        if ($focal <= $t['wideMaxMm']) {
            $tags[] = 'wide';
        }
        if ($focal >= $t['telephotoMinMm']) {
            $tags[] = 'telephoto';
        }
        if (
            $focal >= $t['portraitMinMm'] && $focal <= $t['portraitMaxMm']
            && $aperture !== null && $aperture <= $t['portraitMaxAperture']
        ) {
            $tags[] = 'portrait';
        }
        if (
            $focal <= $t['landscapeMaxMm']
            && $aperture !== null && $aperture >= $t['landscapeMinAperture']
        ) {
            $tags[] = 'landscape';
        }
    }

    // Exposure.
    if (
        ($iso !== null && $iso >= $t['lowLightMinIso'])
        || ($shutterSec !== null && $shutterSec >= $t['lowLightMinShutterSec'])
    ) {
        $tags[] = 'low-light';
    }
    $isNightByClock = $localHour !== null
        && ($localHour >= $t['nightStartHour'] || $localHour < $t['nightEndHour']);
    if (($iso !== null && $iso >= $t['nightMinIso']) || $isNightByClock) {
        $tags[] = 'night';
    }
    if ($shutterSec !== null && $shutterSec >= $t['longExposureMinSec']) {
        $tags[] = 'long-exposure';
    }
    if ($shutterSec !== null && $shutterSec > 0 && $shutterSec <= $t['actionMaxShutterSec']) {
        $tags[] = 'action';
    }

    // Capture time (EXIF local clock).
    if ($localHour !== null) {
        if (galleryHourInRanges($localHour, $t['goldenHourRanges'])) {
            $tags[] = 'golden-hour';
        }
        if (galleryHourInRanges($localHour, $t['blueHourRanges'])) {
            $tags[] = 'blue-hour';
        }
        if ($localHour >= $t['morningRange'][0] && $localHour < $t['morningRange'][1]) {
            $tags[] = 'morning';
        }
    }

    // Aspect ratio (after EXIF orientation).
    $width = $orientedDims['width'] ?? ($image instanceof Imagick ? $image->getImageWidth() : null);
    $height = $orientedDims['height'] ?? ($image instanceof Imagick ? $image->getImageHeight() : null);
    if ($width !== null && $height !== null && $width > 0 && $height > 0) {
        $ratio = max($width, $height) / min($width, $height);
        if ($ratio >= $t['panoramaMinRatio']) {
            $tags[] = 'panorama';
        } elseif ($height > $width) {
            $tags[] = 'vertical';
        } elseif ($width > $height) {
            $tags[] = 'horizontal';
        }
    }

    // Flash / light source.
    $flash = galleryExifInt($exif['Flash'] ?? null);
    $flashFired = $flash !== null && ($flash & 1) === 1;
    if ($flashFired) {
        $tags[] = 'flash';
    }
    $lightSource = galleryExifInt($exif['LightSource'] ?? null);
    if ($flashFired || ($lightSource !== null && in_array($lightSource, $t['indoorLightSources'], true))) {
        $tags[] = 'indoor';
    } elseif ($lightSource !== null && in_array($lightSource, $t['outdoorLightSources'], true)) {
        $tags[] = 'outdoor';
    }

    // Pixel statistics on a downscaled clone (never the full-size original).
    if ($image instanceof Imagick) {
        foreach (galleryImageStatTags($image, $t) as $statTag) {
            $tags[] = $statTag;
        }
    }

    $tags = array_values(array_unique($tags));
    sort($tags, SORT_STRING);
    return $tags;
}

/** @return list<string> */
function galleryImageStatTags(Imagick $image, array $t): array
{
    $tags = [];
    $max = (int) ($t['statSampleMax'] ?? 96);

    try {
        $sample = clone $image;
        $sample->thumbnailImage($max, $max, true);
        if ($sample->getImageColorspace() !== Imagick::COLORSPACE_SRGB) {
            $sample->transformImageColorspace(Imagick::COLORSPACE_SRGB);
        }
        $quantum = $sample->getQuantumRange()['quantumRangeLong'] ?? 65535;
        if ($quantum <= 0) {
            $quantum = 65535;
        }

        // sRGB channel means: zero-based keys 0,1,2 = R,G,B.
        $rgb = $sample->getImageChannelStatistics();
        $red = ($rgb[0]['mean'] ?? 0) / $quantum;
        $blue = ($rgb[2]['mean'] ?? 0) / $quantum;
        $diff = $red - $blue;
        if ($diff > $t['warmMinRedMinusBlue']) {
            $tags[] = 'warm';
        } elseif ($diff < $t['coolMaxRedMinusBlue']) {
            $tags[] = 'cool';
        }

        // HSL channel means: zero-based keys 0 = hue, 1 = saturation, 2 = lightness.
        $hsl = clone $sample;
        $hsl->transformImageColorspace(Imagick::COLORSPACE_HSL);
        $stats = $hsl->getImageChannelStatistics();
        $saturation = ($stats[1]['mean'] ?? 0) / $quantum;
        $lightness = ($stats[2]['mean'] ?? 0) / $quantum;
        if ($saturation < $t['monochromeMaxSaturation']) {
            $tags[] = 'monochrome';
        }
        if ($lightness > $t['highKeyMinLightness']) {
            $tags[] = 'high-key';
        } elseif ($lightness < $t['lowKeyMaxLightness']) {
            $tags[] = 'low-key';
        }

        $sample->clear();
        $hsl->clear();
    } catch (Throwable $e) {
        error_log('classify.php: image statistics failed: ' . $e->getMessage());
    }

    return $tags;
}

/** @param array<string,mixed> $exif @return mixed */
function galleryFirstSet(array $exif, array $keys): mixed
{
    foreach ($keys as $key) {
        if (isset($exif[$key]) && $exif[$key] !== '') {
            return $exif[$key];
        }
    }
    return null;
}

function galleryExifString(mixed $value): ?string
{
    if ($value === null || is_array($value)) {
        return null;
    }
    $s = rtrim((string) $value, "\0 \t\r\n");
    return $s === '' ? null : $s;
}

function galleryExifFloat(mixed $value): ?float
{
    if ($value === null || is_array($value)) {
        return null;
    }
    $s = trim((string) $value);
    if ($s === '') {
        return null;
    }
    if (str_contains($s, '/')) {
        [$num, $den] = array_pad(explode('/', $s, 2), 2, '1');
        $den = (float) $den;
        return $den != 0.0 ? (float) $num / $den : null;
    }
    return is_numeric($s) ? (float) $s : null;
}

function galleryExifInt(mixed $value): ?int
{
    if (is_array($value)) {
        $value = reset($value);
    }
    if ($value === null || $value === false || $value === '') {
        return null;
    }
    return is_numeric((string) $value) ? (int) $value : null;
}

function galleryExifShutterSeconds(mixed $value): ?float
{
    if ($value === null || is_array($value)) {
        return null;
    }
    $s = trim((string) $value);
    if ($s === '') {
        return null;
    }
    if (str_contains($s, '/')) {
        [$num, $den] = array_pad(explode('/', $s, 2), 2, '1');
        $den = (float) $den;
        return ($den != 0.0 && (float) $num > 0) ? (float) $num / $den : null;
    }
    return is_numeric($s) && (float) $s > 0 ? (float) $s : null;
}

/** Extract local hour (0..24) from EXIF 'YYYY:MM:DD HH:MM:SS'. */
function galleryExifLocalHour(?string $exifDate): ?float
{
    if ($exifDate === null || !preg_match('/^\d{4}:\d{2}:\d{2} (\d{2}):(\d{2}):(\d{2})/', $exifDate, $m)) {
        return null;
    }
    return (int) $m[1] + ((int) $m[2] + (int) $m[3] / 60) / 60;
}

/** @param list<array{0:float,1:float}> $ranges */
function galleryHourInRanges(float $hour, array $ranges): bool
{
    foreach ($ranges as [$start, $end]) {
        if ($hour >= $start && $hour < $end) {
            return true;
        }
    }
    return false;
}
