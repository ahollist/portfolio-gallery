<?php
declare(strict_types=1);

/** Shared head, body attributes, and settings menu for root-level pages. */
function rootLayoutAssets(array $cfg): string
{
    $path = trim((string) (($cfg['portfolio']['path'] ?? 'portfolio')), '/');
    return $path !== '' ? '/' . rawurlencode($path) . '/' : '/';
}

function rootLayoutEscape(mixed $value): string
{
    return htmlspecialchars((string) $value, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

function rootLayoutHead(array $cfg, string $pageTitle, string $description, string $extraCss = ''): void
{
    $appBase = rootLayoutAssets($cfg);
    ?>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <title><?= rootLayoutEscape($pageTitle) ?></title>
  <meta name="description" content="<?= rootLayoutEscape($description) ?>">
  <script src="/assets/prefs.js"></script>
  <link rel="stylesheet" href="<?= rootLayoutEscape($appBase) ?>assets/themes.php?v=3">
  <link rel="stylesheet" href="<?= rootLayoutEscape($appBase) ?>assets/styles.css?v=43">
  <link rel="stylesheet" href="/assets/site.css?v=9">
  <?php if ($extraCss !== ''): ?>
    <?php
    if (preg_match('#^(?:[a-z]+:|/)#i', $extraCss) !== 1) {
        $extraCss = '/' . $extraCss;
    }
    ?>
    <link rel="stylesheet" href="<?= rootLayoutEscape($extraCss) ?>">
  <?php endif; ?>
  <script src="/assets/settings.js?v=1" defer></script>
    <?php
}

function rootLayoutBodyAttrs(array $cfg): void
{
    $appBase = rootLayoutAssets($cfg);
    $defaults = $cfg['defaults'] ?? [];
    ?>
data-themes-url="<?= rootLayoutEscape($appBase . 'assets/themes.php?manifest=1') ?>"
      data-default-theme="<?= rootLayoutEscape((string) ($defaults['theme'] ?? 'cream')) ?>"
      data-default-density="<?= rootLayoutEscape((string) ($defaults['density'] ?? 'compact')) ?>"
    <?php
}

function rootLayoutSettingsMenu(): void
{
    ?>
  <svg xmlns="http://www.w3.org/2000/svg" style="position:absolute;width:0;height:0;overflow:hidden" aria-hidden="true">
    <symbol id="icon-close" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round">
      <path d="M4 4l8 8M12 4l-8 8"/>
    </symbol>
  </svg>

  <div class="settings-menu panel" id="settings-menu">
    <button type="button" class="icon-toggle settings-toggle" id="settings-toggle" aria-expanded="false" aria-controls="settings-content" aria-label="Settings" title="Settings">
      <svg class="icon-dots" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" fill="currentColor">
        <circle cx="3" cy="8" r="1.35"/><circle cx="8" cy="8" r="1.35"/><circle cx="13" cy="8" r="1.35"/>
      </svg>
      <svg class="icon-close" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><use href="#icon-close"/></svg>
    </button>
    <div class="settings-viewport">
      <div class="settings-content" id="settings-content" aria-hidden="true" hidden>
        <div class="settings-group">
          <span class="settings-label">Theme</span>
          <div class="theme-switcher" id="theme-switcher" role="group" aria-label="Color theme"></div>
        </div>
        <div class="settings-divider"></div>
        <div class="settings-density">
          <div class="settings-group">
            <label class="settings-label" for="density-slider">Spacing</label>
            <span class="density-label" id="density-label">Compact</span>
          </div>
          <input type="range" id="density-slider" class="density-slider" min="0" max="3" step="1" value="1" list="density-detents" aria-label="Spacing">
          <datalist id="density-detents">
            <option value="0"></option><option value="1"></option>
            <option value="2"></option><option value="3"></option>
          </datalist>
        </div>
      </div>
    </div>
  </div>
    <?php
}
