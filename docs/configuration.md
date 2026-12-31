# Configuration

Copy `site.config.example.php` to `site.config.php` in the web root (gitignored, denied by `.htaccess`, excluded from deploys). The repo contains no personal data.

```php
<?php
return [
    'text' => [
        'home' => ['heading' => 'Your Name', 'tagline' => 'Selected works.', 'footer' => ''],
        'portfolio' => ['heading' => 'Your Photographs', 'homeLabel' => '← Home'],
    ],
    'meta' => [
        'home' => ['description' => 'Photography by Your Name.'],
        'portfolio' => ['description' => 'A selection of photographs.'],
        'titleSuffix' => ' — Photography',
        'homeHref' => '/', // set '' to hide the Home link
    ],
    'social' => ['mode' => 'both', 'links' => [
        'github' => 'https://github.com/yourname',
        'instagram' => ['url' => 'https://instagram.com/yourname', 'label' => '@yourname'],
    ]],
    'about' => [
        'enabled' => true, 'title' => 'About', 'order' => 20,
        'cardDescription' => 'A little about me.',
        'description' => "A paragraph.\n\nBlank lines start a new paragraph.",
        'image' => 'portrait.jpg', 'imageAlt' => 'Portrait', 'imageCaption' => '',
    ],
    'blog' => ['enabled' => true, 'title' => 'Blog', 'order' => 30, 'cardDescription' => 'Notes.'],
    'apps' => ['enabled' => true, 'title' => 'Apps', 'order' => 40, 'cardDescription' => 'Games & tools.'],
    'portfolio' => ['path' => 'portfolio', 'cardTitle' => 'Portfolio', 'cardDescription' => 'Browse my photos.'],
    'defaults' => ['theme' => 'cream', 'density' => 'compact', 'tagsVisible' => true],
    'options' => ['gpsEnabled' => false, 'linkOriginals' => false, 'lightboxOriginals' => true],
];
```

Sections with `enabled => false` omit their landing card and return 404. `meta.titleSuffix` and `meta.homeHref` apply across pages; per-page `meta.<page>.title` overrides the default browser title. `defaults.*` sets first-visit theme, spacing, and Tags visibility (visitor `localStorage` wins). `options.*` controls GPS display, the Original link, and whether the lightbox loads untouched originals.

## Landing cards & themes

Drop `root/pages/<name>.json` (deployed) or create a folder directly in `public_html/`:

```json
{ "title": "Field Notes", "description": "Short essays.", "href": "/notes/", "order": 20 }
```

Omit `href` to use `/<portfolio.path>/`; set `"visible": false` to hide a card. The portfolio card's title/description come from `portfolio.cardTitle` / `portfolio.cardDescription`.

Themes (`cream`, `dark`, `blue`, `charcoal`, `moss`, `plum`) are single CSS files in `portfolio/assets/themes/` — drop in another `html[data-theme="your-name"] { ... }` file defining the variable contract (see `cream.css`) to add one. Theme, Spacing (Tight/Compact/Balanced/Spacious), Tags, and Sort persist in `localStorage` and carry across pages.
