<?php
declare(strict_types=1);

/**
 * Local verification for the root landing page (isolated temp web root,
 * mirroring the deployed layout where root/ is synced to the web root).
 * Run: php scripts/root_smoke_test.php
 */
$repoRoot = dirname(__DIR__);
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

function runRoot(string $dir): string
{
    return (string) shell_exec('php ' . escapeshellarg($dir . '/index.php'));
}

$tmp = sys_get_temp_dir() . '/portfolio-root-smoke-' . getmypid();
mkdir($tmp . '/pages', 0775, true);
mkdir($tmp . '/assets', 0775, true);
copy($repoRoot . '/root/site.config.defaults.php', $tmp . '/site.config.defaults.php');
copy($repoRoot . '/root/site_config.php', $tmp . '/site_config.php');
copy($repoRoot . '/root/index.php', $tmp . '/index.php');
copy($repoRoot . '/root/assets/site.css', $tmp . '/assets/site.css');
copy($repoRoot . '/root/pages/portfolio.json', $tmp . '/pages/portfolio.json');
copy($repoRoot . '/root/pages/example.json', $tmp . '/pages/example.json');

try {
    echo "Defaults, drop-in pages & shared settings\n";
    $html = runRoot($tmp);
    check(str_contains($html, '<h1 class="site-title">Photography Portfolio</h1>'), 'generic default title rendered');
    check(str_contains($html, '<title>Photography Portfolio — Photography</title>'), 'page title uses suffix');
    check(str_contains($html, 'href="/portfolio/"'), 'default portfolio card links to /portfolio/');
    check(!str_contains($html, 'Example Page'), 'invisible example manifest is hidden');
    $siteCss = (string) file_get_contents($repoRoot . '/root/assets/site.css');
    check(str_contains($siteCss, 'var(--density)') && !preg_match('/margin-top:\s*[0-9.]+rem/', $siteCss)
      && !preg_match('/#[0-9a-fA-F]{3,6}|rgba?\(/', $siteCss)
      && str_contains($html, 'assets/site.css?v=3'), 'landing CSS uses themed colors, scales spacing with density, and is versioned');
    check(str_contains($html, 'id="settings-menu"') && str_contains($html, 'id="theme-switcher"')
      && str_contains($html, 'id="density-slider"'), 'shared settings menu markup present on landing page');
    check(str_contains($html, '/assets/prefs.js') && str_contains($html, '/assets/settings.js?v=1'), 'shared prefs and settings scripts loaded');
    check(str_contains($html, 'href="/portfolio/assets/themes.php?v=3"')
      && str_contains($html, 'href="/portfolio/assets/styles.css?v=34"'), 'landing page loads portfolio theme and structural CSS');
    check(str_contains($html, 'data-themes-url="/portfolio/assets/themes.php?manifest=1"'), 'settings menu points to portfolio theme manifest');

    $html = runRoot($tmp);
    check(str_contains($html, '>Portfolio<') && str_contains($html, 'Browse the photo gallery, tags, and EXIF details.'), 'portfolio card title/description come from config defaults');
    file_put_contents($tmp . '/pages/portfolio.json', json_encode([
        'title' => 'Manifest Title', 'description' => 'Manifest description', 'order' => 10,
    ]));
    $html = runRoot($tmp);
    check(str_contains($html, '>Portfolio<') && !str_contains($html, 'Manifest description'), 'portfolio card config takes priority over manifest');

    file_put_contents($tmp . '/pages/notes.json', json_encode([
        'title' => 'Field Notes',
        'description' => 'Short essays & <script>alert(1)</script>',
        'href' => '/notes/',
        'order' => 5,
    ]));
    $html = runRoot($tmp);
    check(str_contains($html, 'Field Notes') && str_contains($html, 'href="/notes/"'), 'new drop-in JSON adds a card without code edits');
    check(str_contains($html, '&lt;script&gt;alert(1)&lt;/script&gt;') && !str_contains($html, '<script>alert(1)</script>'), 'manifest content is HTML-escaped');
    $notesPos = strpos($html, 'Field Notes');
    $portfolioPos = strpos($html, '>Portfolio<');
    check($notesPos !== false && $portfolioPos !== false && $notesPos < $portfolioPos, 'cards sorted by order');

    file_put_contents($tmp . '/pages/broken.json', '{invalid json');
    $html = runRoot($tmp);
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
    $html = runRoot($tmp);
    check(str_contains($html, '<h1 class="site-title">Jane Doe &amp; Co.</h1>'), 'host text.home.heading overrides landing heading and escapes HTML');
    check(str_contains($html, '<title>Jane Doe | Home</title>'), 'host meta.home.title overrides landing browser title');
    check(str_contains($html, 'Selected works') && str_contains($html, 'All rights reserved'), 'host home tagline and footer rendered');
    check(str_contains($html, 'content="Home description"'), 'host meta.home.description is distinct from visible text');
    check(str_contains($html, 'href="/photos/"'), 'host portfolio.path changes default card link');
    check(str_contains($html, '>My Photos<') && str_contains($html, 'Custom portfolio card copy'), 'host portfolio.cardTitle/cardDescription drive the portfolio card');

    file_put_contents($tmp . '/site.config.php', "<?php\nreturn ['site' => ['title' => 'Legacy Name', 'description' => 'Legacy description']];\n");
    $html = runRoot($tmp);
    check(str_contains($html, '<h1 class="site-title">Legacy Name</h1>')
      && str_contains($html, 'content="Legacy description"'), 'legacy flat site config still maps to per-page text/meta');
} finally {
    exec('rm -rf ' . escapeshellarg($tmp));
}

echo "\nResults: $pass passed, $fail failed\n";
exit($fail === 0 ? 0 : 1);
