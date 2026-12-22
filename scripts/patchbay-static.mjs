import versions from '../versions/manifest.json' with { type: 'json' };
import { brandIcon, EMAIL as email, RESUME as resume, siteDirectory } from '../src/patchbay/chromeContent.js';
import { footerAvailability, footerGroups, footerName, footerNameParts, footerScene, footerTitle } from '../src/patchbay/homeFooterContent.js';
import { clockSky, readSkyPreferences, skyLabels, skyModes, skySeasons } from '../src/patchbay/skyWeather.js';

export { resume };
const activeSection = {
  home: '/', work: '/work/', case: '/work/', writing: '/blog/', article: '/blog/',
  about: '/about/', hire: '/hire/', contact: '/contact/',
};
const elsewhere = `<a href="${resume}">Résumé</a><a href="https://github.com/abrar225">GitHub</a><a href="https://www.linkedin.com/in/abrar-akhunji/">LinkedIn</a>`;
const mark = `<img class="patch-mark" src="${brandIcon}" alt="" width="28" height="28">`;
const switcher = `<details class="version-switcher" name="portfolio-header"><summary>Versions <b aria-hidden="true">v${versions.find(entry => entry.current).version}</b></summary><ul aria-label="Portfolio versions">${[...versions].reverse().map(({ version, current, slug, name, date }) =>
  `<li><a href="${current ? '/' : `/versions/${slug}/`}"${current ? ' aria-current="true"' : ''}><span>v${version} · ${name}</span><small>${date.slice(0, 4)} · ${current ? 'Current' : 'Archived'}</small></a></li>`).join('')}</ul></details>`;

function landscapeImage({ src, width, height }, className = '') {
  return `<img${className ? ` class="${className}"` : ''} src="${src}" width="${width}" height="${height}" alt="" loading="lazy" decoding="async">`;
}

const footer = `<footer class="patch-footer patch-home-footer" id="playground">
  <div class="patch-wide footer-directory">
    <div class="footer-contact" id="contact">
      <a class="footer-brand" href="/" aria-label="${footerName}, home">${mark}<span>${footerName}</span></a>
      <h2>${footerTitle}</h2><p>${footerAvailability.replace('&', '&amp;')}</p>
      <div class="footer-contact-actions"><a class="footer-contact-cta" href="/contact/">Contact Abrar <span aria-hidden="true">↗</span></a>
        <a class="footer-email" href="mailto:${email}">${email}</a></div>
    </div>
    ${footerGroups(resume).map(({ heading, links }) => `<nav class="footer-link-group" aria-label="${heading}">
      <h3>${heading}</h3><ul>${links.map(([label, href]) => `<li><a${href === '/hire/' ? ' id="services"' : ''} href="${href}">${label}</a></li>`).join('')}</ul>
    </nav>`).join('')}
  </div>
  <div class="footer-landscape" aria-hidden="true">
    <div class="footer-celestial"></div>
    ${footerScene.clouds.map(image => landscapeImage(image, 'footer-cloud')).join('')}
    <p class="footer-wordmark"><span>${footerNameParts[0]}</span> <span>${footerNameParts[1]}</span></p>
    <picture class="footer-meadow"><source media="(max-width: 860px)" srcset="${footerScene.smallMeadow}">${landscapeImage(footerScene.meadow)}</picture>
    <div class="footer-rider">${landscapeImage(footerScene.rider)}</div>
  </div>
</footer>`;

function setInitialSky() {
  const shell = document.currentScript.parentElement;
  const { mode, season } = readSkyPreferences();
  shell.dataset.skyScene = mode === 'auto' ? clockSky(new Date()) : mode;
  shell.dataset.skyMode = mode;
  shell.dataset.skySeason = season.toLowerCase();
  const themeColor = document.querySelector('meta[name="theme-color"]');
  const paper = getComputedStyle(shell).getPropertyValue('--home-paper').trim();
  if (themeColor && paper) themeColor.content = paper;
}

const bootSky = `<script>(() => {
 const skyModes = ${JSON.stringify(skyModes)}, skySeasons = ${JSON.stringify(skySeasons)};
 ${clockSky}
 ${readSkyPreferences}
 (${setInitialSky})();
})()</script>`;

const syncBlogSky = `<script>(() => {
 const shell = document.currentScript.parentElement;
 const header = shell.querySelector('[data-static-blog-sky]');
 if (!header) return;
 header.dataset.weather = shell.dataset.skyScene;
 header.dataset.season = shell.dataset.skySeason;
 const sky = header.querySelector('[data-edition-sky]');
 if (sky) sky.textContent = ${JSON.stringify(skyLabels)}[header.dataset.weather];
 const date = header.querySelector('[data-edition-date]');
 if (date) {
   const now = new Date();
   date.dateTime = new Intl.DateTimeFormat('sv-SE').format(now);
   date.textContent = new Intl.DateTimeFormat('en-GB', {day:'numeric',month:'long',year:'numeric'}).format(now);
 }
})()</script>`;

const syncInteriorSky = `<script>(() => {
 const shell = document.currentScript.parentElement;
 const scene = shell.dataset.skyScene;
 for (const sky of shell.querySelectorAll('[data-static-about-sky], [data-static-hire-sky], [data-static-contact-sky]')) {
   sky.dataset.weather = scene;
   sky.dataset.season = shell.dataset.skySeason;
 }
 const label = shell.querySelector('[data-static-about-weather], [data-static-hire-weather], [data-static-contact-weather]');
 if (label) label.textContent = 'Sky: ' + ${JSON.stringify(skyLabels)}[scene];
})()</script>`;

export function staticRoot(content, kind = 'page') {
  const route = activeSection[kind];
  const dir = siteDirectory.map(([name, href]) => `<a href="${href}"${href === route ? ' aria-current="page"' : ''}>${name}</a>`).join('');
  return `<div id="root"><div class="patch-shell patch-static patch-static-${kind}" data-portfolio-version="v5" data-sky-scene="sunlight" data-sky-mode="auto" data-sky-season="spring" data-sky-motion="off">
    ${bootSky}
    <a class="patch-skip" href="#route-content">Skip to content</a>
    <header class="patch-header"><div class="patch-header-inner"><a class="patch-brand" href="/" aria-label="Abrar Akhunji, home">${mark}</a>
      <div class="patch-header-actions patch-nav-controls">${switcher}<details class="patch-static-menu" name="portfolio-header"><summary>Menu</summary><nav aria-label="Site directory"><a href="/"${kind === 'home' ? ' aria-current="page"' : ''}>Home</a>${dir}${elsewhere}<a href="mailto:${email}">${email}</a></nav></details></div></div></header>
    <div id="route-content" class="patch-static-body" tabindex="-1">${content}</div>
    ${kind === 'article' || kind === 'writing' ? syncBlogSky : ''}
    ${kind === 'about' || kind === 'hire' || kind === 'contact' ? syncInteriorSky : ''}
    ${footer}
  </div></div>`;
}

export function staticNotFound(baseHtml) {
  const title = 'Page not found | Abrar Akhunji';
  const description = 'This address doesn’t point to a page. Pick up the portfolio, work, or writing from here.';
  return baseHtml
    .replace('</head>', `<title>${title}</title><meta name="description" content="${description}"><meta name="robots" content="noindex, follow"></head>`)
    .replace('<div id="root"></div>', staticRoot(`<main class="patch-wide patch-status">
      <p class="patch-label">404</p><h1>This signal ends here.</h1><p>${description}</p>
      <nav class="patch-actions" aria-label="Recovery links"><a href="/">Portfolio</a><a href="/work/">Work</a><a href="/blog/">Inference Weather</a><a href="/hire/">Work with me</a></nav>
    </main>`, 'missing'));
}
