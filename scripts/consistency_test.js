/**
 * Consistency & duplication checks across tracked project files.
 * Run: node scripts/consistency_test.js
 */
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const root = path.join(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');

const portfolioHtml = read('portfolio/index.html');
const rootPhp = read('root/index.php');
const layoutPhp = read('root/assets/layout.php');
const rootSmoke = read('scripts/root_smoke_test.php');
const stylesCss = read('portfolio/assets/styles.css');
const siteCss = read('root/assets/site.css');
const appJs = read('portfolio/assets/app.js');
const settingsJs = read('root/assets/settings.js');
const defaultsPhp = read('root/site.config.defaults.php');
const examplePhp = read('site.config.example.php');
const themesPhp = read('portfolio/assets/themes.php');
const deployYml = read('.github/workflows/deploy.yml');
const testYml = read('.github/workflows/test.yml');
const readme = read('README.md');
const themeFiles = fs.readdirSync(path.join(root, 'portfolio/assets/themes'))
  .filter((f) => f.endsWith('.css'))
  .sort();

let passed = 0;
let failed = 0;
function check(condition, label) {
  if (condition) {
    passed++;
    console.log(`  ok   ${label}`);
  } else {
    failed++;
    console.log(`  FAIL ${label}`);
  }
}

console.log('Asset versions & shared references');
for (const [name, pattern, portfolioFile, rootFile] of [
  ['styles.css', /assets\/styles\.css\?v=(\d+)/, portfolioHtml, rootPhp],
  ['themes.php', /assets\/themes\.php\?v=(\d+)/, portfolioHtml, rootPhp],
  ['settings.js', /\/assets\/settings\.js\?v=(\d+)/, portfolioHtml, rootPhp],
]) {
  const a = portfolioFile.match(pattern);
  const b = (rootFile === rootPhp ? layoutPhp : rootFile).match(pattern);
  check(Boolean(a && b && a[1] === b[1]), `${name} cache-busting version matches across both pages`);
}
const siteCssVersion = layoutPhp.match(/\/assets\/site\.css\?v=(\d+)/);
check(Boolean(siteCssVersion && rootSmoke.includes('sourceAssetVersion') && rootSmoke.includes("$versions['siteCss']")), 'site.css version is derived from source in landing smoke test');
check(/assets\/app\.js\?v=\d+/.test(portfolioHtml), 'app.js cache-busting version is present');
check(portfolioHtml.includes('<script src="assets/site-text.php?v=1"></script>')
  && portfolioHtml.indexOf('assets/site-text.php') < portfolioHtml.indexOf('assets/app.js'), 'synchronous site config precedes app.js');

// Apache/LiteSpeed <FilesMatch> in .htaccess matches basenames recursively.
function phpFiles(dir, prefix = '') {
  const files = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (['photos', 'cache', 'node_modules', '.git'].includes(entry.name)) continue;
      files.push(...phpFiles(path.join(dir, entry.name), prefix + entry.name + '/'));
    } else if (entry.name.endsWith('.php')) {
      files.push(prefix + entry.name);
    }
  }
  return files;
}
for (const [scope, htaccess] of [['portfolio', read('portfolio/.htaccess')], ['root', read('root/.htaccess')]]) {
  const denied = [...htaccess.matchAll(/([a-z0-9_.-]+\\\.php)/g)].map((m) => m[1].replace('\\.', '.'));
  const collisions = phpFiles(path.join(root, scope)).filter((f) => denied.includes(path.basename(f)) && f.includes('/'));
  check(collisions.length === 0, `${scope}/.htaccess does not shadow nested PHP endpoints${collisions.length ? ': ' + collisions.join(', ') : ''}`);
}

console.log('Theme contract & theming');
const requiredVars = [
  '--bg', '--surface', '--ink', '--muted', '--hairline', '--active',
  '--lb-backdrop', '--lb-backdrop-overlay', '--lb-backdrop-solid', '--lb-panel',
  '--dark-ink', '--dark-muted', '--dark-line', '--swatch-preview',
];
check(themeFiles.length >= 4 && themeFiles.includes('cream.css'), 'default cream theme plus additional themes present');
check(themeFiles.every((file) => {
  const src = read(`portfolio/assets/themes/${file}`);
  return requiredVars.every((v) => src.includes(v + ':'))
    && (file === 'cream.css' ? /:root \{/.test(src) : new RegExp(`html\\[data-theme="${path.basename(file, '.css')}"\\] \\{`).test(src));
}), 'every theme defines the full variable contract with correct selector specificity');
check(themesPhp.includes("'/themes/cream.css'") && themesPhp.includes('array_unshift'), 'cream :root defaults imported first');
const aboutCss = read('root/assets/about.css');
const appsCss = read('root/assets/apps.css');
check(!/#[0-9a-fA-F]{3,6}|rgba?\(/.test(siteCss)
  && !/#[0-9a-fA-F]{3,6}/.test(stylesCss)
  && !/#[0-9a-fA-F]{3,6}|rgba?\(/.test(aboutCss)
  && !/#[0-9a-fA-F]{3,6}|rgba?\(/.test(read('root/assets/blog.css'))
  && !/#[0-9a-fA-F]{3,6}|rgba?\(/.test(appsCss)
  && !/rgba\(12, 11, 10/.test(stylesCss), 'structural CSS has no hardcoded palette colors');
check(deployYml.includes('blog/posts/**')
  && /\.blog-caption/.test(stylesCss) && /\.blog-date/.test(stylesCss) && /\.blog-back/.test(stylesCss),
  'blog posts are host-only, excluded from deploys, and use shared eyebrow typography');
const appThemeJs = read('root/assets/app-theme.js');
check(read('portfolio/.htaccess').includes('\\.webp\\.spec')
  && /galleryDerivativeUsable/.test(read('portfolio/api/gallery.php')),
  'gallery .htaccess denies derivative spec sidecars and indexer validates WebP derivatives');
check(read('portfolio/.htaccess').includes('refresh\\.json')
  && /GALLERY_REFRESH_COOLDOWN\s*=\s*60/.test(read('portfolio/api/gallery.php')),
  'refresh state is private and public forced refreshes are throttled');
check(/rootLayoutHead\(/.test(read('root/apps/index.php')) && /submodules:\s*recursive/.test(deployYml)
  && !/apps\/\*\*/.test(deployYml)
  && /\.app-back/.test(stylesCss) && /\.app-open/.test(stylesCss)
  && /app-frame/.test(appsCss),
  'apps page shares layout/themed controls and deploy supports submodules without excluding app drops');
check(/portfolio-theme/.test(appThemeJs) && /portfolio-density/.test(appThemeJs)
  && /portfolio:prefs/.test(appThemeJs) && /portfolio:prefs/.test(read('root/apps/index.php'))
  && ['snake', 'life'].every((name) => {
    const src = read(`root/apps/agent/${name}/index.html`);
    return src.includes('/assets/app-theme.js') && /v\(('--surface'|'--active')/.test(src)
      && !/:root\s*\{[^}]*--(?:bg|surface|ink|muted|hairline|active)\s*:/.test(src);
  })
  && read('root/apps/agent/baby-names/index.html').includes('/assets/app-theme.js')
  && /var\(--(?:bg|surface|ink|muted|hairline|active),/.test(read('root/apps/agent/baby-names/app.css'))
  && !/:root\s*\{[^}]*--(?:bg|surface|ink|muted|hairline|active)\s*:/.test(read('root/apps/agent/baby-names/app.css'))
  && /html\[data-density="spacious"\]\s*\{\s*--density:\s*1\.5/.test(read('root/apps/agent/baby-names/app.css'))
  && /\.bn-x\s*\{[^}]*border:\s*0/.test(read('root/apps/agent/baby-names/app.css'))
  && /--bn-radius:\s*2px/.test(read('root/apps/agent/baby-names/app.css'))
  && /\.bn-icon-btn\s*\{/.test(read('root/apps/agent/baby-names/app.css'))
  && (() => {
    const bn = read('root/apps/agent/baby-names/index.html');
    return bn.indexOf('id="bn-undo"') < bn.indexOf('class="bn-pair"')
      && bn.indexOf('bn-compare-hint') > bn.indexOf('class="bn-pair"')
      && bn.indexOf('id="bn-resume"') < bn.indexOf('class="bn-tabs"')
      && !bn.includes('id="bn-new"')
      && !bn.includes('id="bn-analytics-btn"')
      && !read('root/apps/agent/baby-names/app.js').includes('newSession')
      && bn.indexOf('class="bn-back-link"') < bn.indexOf('class="bn-app"')
      && bn.indexOf('id="bn-setup-btn"') < bn.indexOf('class="bn-app"')
      && /\.bn-back-link\s*\{[^}]*position:\s*fixed/.test(read('root/apps/agent/baby-names/app.css'))
      && /\.bn-setup-btn\s*\{[^}]*position:\s*fixed/.test(read('root/apps/agent/baby-names/app.css'))
      && !/× removes/.test(bn)
      && !read('root/apps/agent/baby-names/app.js').includes('analyticsBtn');
  })()
  && /<option value="25">25<\/option>/.test(read('root/apps/agent/baby-names/index.html'))
  && !/SSA #/.test(read('root/apps/agent/baby-names/app.js'))
  && !/bn-card-key/.test(read('root/apps/agent/baby-names/index.html') + read('root/apps/agent/baby-names/app.css'))
  && /id="bn-resume-session"/.test(read('root/apps/agent/baby-names/index.html'))
  && /<main class="bn-main">/.test(read('root/apps/agent/baby-names/index.html'))
  && /min-height:\s*100vh/.test(read('root/apps/agent/baby-names/app.css'))
  && /\.bn-main\s*\{\s*flex:\s*1/.test(read('root/apps/agent/baby-names/app.css'))
  && /function updateResumeButton/.test(read('root/apps/agent/baby-names/app.js'))
  && (read('root/apps/agent/baby-names/index.html').match(/class="bn-hint-line"/g) || []).length === 2
  && /bn-compare-hint/.test(read('root/apps/agent/baby-names/index.html'))
  && JSON.parse(read('root/apps/agent/baby-names/app.json')).entry === 'index.html'
  && /function pickWeighted/.test(read('root/apps/agent/baby-names/app.js'))
  && /function topCompared/.test(read('root/apps/agent/baby-names/app.js'))
  && !/state\.queue/.test(read('root/apps/agent/baby-names/app.js')),
  'apps can opt into site themes and example apps use them without overriding shared tokens');
check(/rootLayoutHead\(/.test(rootPhp) && /rootLayoutHead\(/.test(read('root/about/index.php'))
  && /href="\/assets\/site\.css/.test(layoutPhp)
  && !/href="assets\//.test(layoutPhp)
  && deployYml.includes('about/*.jpg'), 'root pages share layout helpers with root-absolute assets and deploys exclude uploaded about images');
check(/grid-template-columns:\s*minmax\(0, 1\.4fr\) minmax\(0, 1fr\)/.test(aboutCss)
  && !/60ch/.test(aboutCss)
  && /@media \(max-width: 760px\)/.test(aboutCss)
  && /\.about-copy \{ grid-column: 1; grid-row: 1; \}/.test(aboutCss)
  && /\.about-photo \{[^}]*grid-column: 2;\s*grid-row: 1;/.test(aboutCss)
  && /\.about-photo \{ grid-column: 1; grid-row: 2; \}/.test(aboutCss)
  && !/border/.test(aboutCss.match(/\.about-photo\s*\{([^}]*)\}/)?.[1] || ''),
  'about text sits left of an unbordered picture, stacking text above picture below 760px');
const aboutImgRule = aboutCss.match(/\.about-photo img\s*\{([^}]*)\}/)?.[1] || '';
check(/max-width:\s*min\(100%, calc\(20rem \* var\(--density\)\)\)/.test(aboutImgRule)
  && /max-height:\s*min\(55vh, calc\(26rem \* var\(--density\)\)\)/.test(aboutImgRule)
  && /\.about-caption/.test(stylesCss) && /\.about-caption/.test(aboutCss)
  && /'imageCaption'/.test(defaultsPhp) && /'imageCaption'/.test(examplePhp),
  'about picture scales with density/viewport and supports an optional caption');
check(/--dur-hover:\s*140ms/.test(stylesCss)
  && !/(?:140|160|220)ms\b/.test(`${stylesCss}\n${siteCss}\n${aboutCss}`.replace(/--dur-[a-z]+:\s*\d+ms/g, '')),
  'CSS durations use shared timing tokens instead of hardcoded values');
check((read('root/site_config.php').match(/function siteEscape\(/g) || []).length === 1
  && !/rootLayoutEscape|socialEscape/.test([layoutPhp, read('root/social.php'), rootPhp, read('root/about/index.php')].join('\n')),
  'HTML escaping uses a single shared helper');
check(!/\bdev\//.test([portfolioHtml, rootPhp, read('root/about/index.php'), read('scripts/serve.php'), deployYml, readme].join('\n'))
  && /siteConfigLoad\(/.test(read('scripts/serve.php'))
  && /vars\.PORTFOLIO_PATH/.test(deployYml),
  'repo uses portfolio/ naming and derives subpath from one config/variable per environment');
check([portfolioHtml, rootPhp, read('root/about/index.php'), read('root/blog/index.php'), read('root/apps/index.php')].every((src) => src.includes('<footer class="site-footer">'))
  && /margin-top:\s*var\(--gap-section\)/.test(stylesCss.match(/\.site-footer\s*\{([^}]*)\}/)?.[1] || '')
  && !/\.site-footer/.test(siteCss),
  'all pages share the same header-to-content and content-to-footer separator template');
const fontFamilies = [...`${stylesCss}\n${siteCss}`.matchAll(/font-family:\s*([^;]+);/g)].map((m) => m[1].trim());
check(fontFamilies.every((f) => /^(?:var\(--font-(sans|serif)\)|inherit)$/.test(f))
  && /--font-sans:/.test(stylesCss) && /--font-serif:/.test(stylesCss), 'all text uses the two shared font tokens');
for (const control of ['.toggle', '.chip', '.sort-select', '.text-button', '.icon-button', '.nav-button']) {
  const blocks = [...stylesCss.matchAll(/([^{}]+)\{([^}]*)\}/g)]
    .filter(([, selectors]) => selectors.split(',').some((s) => s.trim() === control));
  check(blocks.some(([, , body]) => /font(?:-family)?:\s*inherit/.test(body)), `${control} inherits the shared body font`);
}
check(/color:\s*var\(--muted\)/.test(read('portfolio/assets/styles.css').match(/\.social-link\s*\{([^}]*)\}/)?.[1] || '')
  && /class="site-social"/.test(portfolioHtml) && /socialRender\(/.test(rootPhp), 'social links are themed and shared across both headers');
check(!/:root|\.page\s*\{|\.site-header\s*\{|\.site-title\s*\{|\.site-tagline/.test(siteCss)
  && /<div class="site-heading">/.test(rootPhp) && /<div class="site-heading">/.test(portfolioHtml)
  && /\.site-meta, \.site-tagline,/.test(stylesCss)
  && /\.site-meta, \.site-tagline \{ margin: var\(--s-2\) 0 0; min-height: 1\.3em; \}/.test(stylesCss)
  && /<p class="site-tagline">/.test(rootPhp) && /<p class="site-meta"/.test(portfolioHtml),
  'both pages share identical header subtitle styling and min-height so separator and social links stay aligned');
const cardDescriptionRule = siteCss.match(/\.card-description\s*\{([^}]*)\}/)?.[1] || '';
check(/font-size:\s*0\.8rem/.test(cardDescriptionRule) && /color:\s*var\(--muted\)/.test(cardDescriptionRule),
  'card description uses the 0.8rem themed muted style');

console.log('Duplication');
for (const [file, source] of [['styles.css', stylesCss], ['site.css', siteCss]]) {
  const selectors = source.split('\n')
    .filter((line) => /^[.#:a-zA-Z\[][^{]*\{\s*$/.test(line))
    .map((line) => line.replace(/\s*\{\s*$/, '').trim());
  const duplicates = selectors.filter((sel, i) => selectors.indexOf(sel) !== i);
  check(duplicates.length === 0, `${file} has no duplicate top-level selectors${duplicates.length ? ': ' + duplicates.join(', ') : ''}`);
}
for (const helper of ['function setGlideOpen', 'function applyTheme', 'function applyDensity', 'function renderSwatches', 'function getPref']) {
  const inApp = appJs.includes(helper);
  const inSettings = settingsJs.includes(helper);
  check(!(inApp && inSettings), `${helper} defined in only one shared module`);
}

console.log('Config & docs');
for (const key of ['text', 'meta', 'social', 'about', 'blog', 'apps', 'portfolio', 'defaults', 'options', 'home', 'heading', 'cardTitle', 'cardDescription', 'titleSuffix', 'homeHref', 'homeLabel']) {
  check(defaultsPhp.includes(`'${key}'`) && examplePhp.includes(`'${key}'`) && readme.includes(`'${key}'`), `config key '${key}' present in defaults, example, and README`);
}
check(!/^  push:/m.test(deployYml) && deployYml.includes('needs: test') && testYml.includes('workflow_call'), 'deploy remains manual-only and gated on tests');

const tracked = execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8' })
  .split('\0')
  .filter((f) => f && f !== 'LICENSE' && !/\.(?:jpe?g|png|gif|webp|avif|ico|zip)$/i.test(f));
const personalPattern = new RegExp('holl' + 'ister|aholl' + 'ist', 'i');
const personalInTracked = tracked.filter((f) => personalPattern.test(read(f)));
check(personalInTracked.length === 0, `tracked site files contain no personal name${personalInTracked.length ? ': ' + personalInTracked.join(', ') : ''}`);

console.log(`\nResults: ${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
