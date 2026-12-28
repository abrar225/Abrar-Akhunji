import portfolio from '../../src/data/portfolio.json' with {type:'json'};
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';
import { checkAbout } from './about.mjs';
import { checkContact } from './contact.mjs';
import { checkCursor } from './cursor.mjs';
import { checkHire } from './hire.mjs';
import { waitForLivePages } from './live-pages.mjs';
import { weatherEndpoint } from '../../src/patchbay/skyWeather.js';

const PORT = Number(process.env.PORTFOLIO_TEST_PORT || 4173);
const BASE = `http://127.0.0.1:${PORT}`;
const results = [];
let server;
let testBrowser;

function check(name, condition, detail = '') {
  const ok = Boolean(condition);
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok || !detail ? '' : ` — ${detail}`}`);
}

async function waitForServer(url, attempts = 60) {
  for (let i = 0; i < attempts; i += 1) {
    try {
      const res = await fetch(url);
      if (res.ok) return true;
    } catch {
      // not up yet
    }
    await sleep(500);
  }
  return false;
}

async function main() {
  // Not through npx: stopping npx can leave the server running, and then this process never exits.
  server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--host', '127.0.0.1', '--port', String(PORT), '--strictPort'], {
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let serverLog = '';
  server.stdout.on('data', (chunk) => { serverLog += chunk; });
  server.stderr.on('data', (chunk) => { serverLog += chunk; });

  if (!(await waitForServer(`${BASE}/`))) {
    throw new Error(`Preview server did not start.\n${serverLog}`);
  }

  const browser = await chromium.launch({ headless: true, channel: process.env.PATCHBAY_CHROME_CHANNEL || undefined, args: ['--enable-unsafe-swiftshader'] });
  testBrowser = waitForLivePages(browser);
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await context.route('**/*', route => new URL(route.request().url()).origin === BASE ? route.continue() : route.abort());

  const page = await context.newPage();
  const consoleErrors = [];
  const pageErrors = [];
  page.on('console', (message) => {
    if (message.type() === 'error' && !message.text().startsWith('Failed to load resource: net::ERR_FAILED')) consoleErrors.push([message.text(), message.location().url].filter(Boolean).join(' — '));
  });
  page.on('pageerror', (error) => pageErrors.push(error.message));

  // ── Home ────────────────────────────────────────────────────
  await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('h1', { timeout: 20_000 });
  await page.waitForTimeout(900);

  if (process.env.PORTFOLIO_CAPTURE_DIR) {
    await page.screenshot({ path: `${process.env.PORTFOLIO_CAPTURE_DIR}/desktop.png`, animations: 'disabled' });
  }
  const home = await page.evaluate(() => ({
    title: document.title,
    h1: document.querySelector('h1')?.innerText || '',
    canonical: document.querySelector('link[rel=canonical]')?.href,
    metaDescription: document.querySelector('meta[name=description]')?.content || '',
    hasServices: Boolean(document.querySelector('#services')),
    hasHireLink: [...document.querySelectorAll('a')].some((a) => a.getAttribute('href') === '/hire/'),
    imagesWithoutAlt: document.querySelectorAll('img:not([alt])').length,
  }));

  check('original desk layout controls', await page.locator('.desk-modes button').count() === 2);
  check('desk objects and Mac mini', await page.locator('.desk-object').count() === 7 && await page.locator('.desk-object[data-object=tools]').getAttribute('href') === '/setup/');
  check('home renders the V5 identity', /Abrar\s+Akhunji/i.test(home.h1), home.h1);
  check('home title targets Ahmedabad', /Ahmedabad/.test(home.title), home.title);
  check('home canonical is the root URL', home.canonical === 'https://abrarakhunji.com/', home.canonical);
  check('home description mentions Ahmedabad', /Ahmedabad/.test(home.metaDescription), home.metaDescription);
  check('home has the services section', home.hasServices);
  check('home links to the hire page', home.hasHireLink);
  check('every home image has an alt attribute', home.imagesWithoutAlt === 0, `${home.imagesWithoutAlt} missing`);
  const sky = page.locator('.sky-hero');
  await page.locator('.sky-hero[data-sky-active="true"]').waitFor();
  await page.mouse.move(340, 250);
  await page.mouse.move(770, 300, { steps: 12 });
  await page.waitForFunction(() => Number(document.querySelector('.sky-hero').style.getPropertyValue('--sky-pointer-x')) !== 0);
  check('the desktop sky responds to pointer movement', await sky.locator('.sky-atmosphere').count() === 1);

  const writingLinks = page.locator('#writing ol a');
  check('home presents three direct article links', await writingLinks.count() === 3);
  await writingLinks.first().focus();
  check('home article link is keyboard reachable', await writingLinks.first().evaluate(link => link === document.activeElement));

  const internalLinks = await page.evaluate(() => [...new Set(
    [...document.querySelectorAll('a[href^="/"]')]
      .map((a) => a.getAttribute('href').split('#')[0])
      .filter(Boolean)
  )].slice(0, 20));
  const brokenLinks = [];
  for (const href of internalLinks) {
    const response = await page.request.get(`${BASE}${href}`);
    if (response.status() >= 400) brokenLinks.push(`${href} → ${response.status()}`);
  }
  check('home internal links resolve', brokenLinks.length === 0, brokenLinks.join(', '));

  // ── Blog list ────────────────────────────────────────────────
  await page.goto(`${BASE}/blog/`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('h1');
  const blogList = await page.evaluate(() => ({
    h1: document.querySelector('h1')?.innerText || '',
    title: document.title,
    canonical: document.querySelector('link[rel=canonical]')?.href,
    postLinks: document.querySelectorAll('a[href^="/blog/"]').length,
  }));
  check('blog list uses the Inference Weather brand', /Inference\s+Weather/.test(blogList.h1), blogList.h1);
  check('blog list canonical has a trailing slash', blogList.canonical === 'https://abrarakhunji.com/blog/', blogList.canonical);
  check('blog list renders at least 50 posts', blogList.postLinks >= 50, `${blogList.postLinks} links`);

  await page.getByRole('button', { name: 'Tech Tree' }).click();
  await page.waitForTimeout(700);
  const treeText = await page.locator('body').innerText();
  check('tech tree renders branches', treeText.includes('Autonomous Agent Memory'), treeText.slice(0, 160));
  const firstBranch = page.locator('button').filter({ hasText: /\d+\/\d+/ }).first();
  if (await firstBranch.count()) {
    await firstBranch.click();
    await page.waitForTimeout(900);
    const expandedText = await page.locator('body').innerText();
    check('tech tree expands and shows node states', /(level \d|locked)/i.test(expandedText), expandedText.slice(-220));
  } else {
    check('tech tree expands and shows node states', false, 'no expandable branch');
  }

  // ── Blog post ────────────────────────────────────────────────
  const slug = 'hy-memory-2-0-tencent-30b-a3b-attributed-reinforcement-learning';
  await page.goto(`${BASE}/blog/${slug}/`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('article h1', { timeout: 20_000 });
  await page.waitForSelector('.markdown-body', { timeout: 20_000 });

  const post = await page.evaluate(() => ({
    canonical: document.querySelector('link[rel=canonical]')?.href,
    robots: document.querySelector('meta[name=robots]')?.content || '',
    jsonLd: document.querySelectorAll('script[type="application/ld+json"]').length,
    headline: document.querySelector('article h1')?.innerText || '',
    hasDeveloperMode: Boolean(document.querySelector('[aria-label="Developer mode"]')),
    hasArticle: Boolean(document.querySelector('.markdown-body')),
    hasFaqSchema: document.documentElement.innerHTML.includes('"@type":"FAQPage"')
      || document.documentElement.innerHTML.includes('"@type": "FAQPage"'),
  }));

  check('post canonical uses the trailing-slash URL', post.canonical === `https://abrarakhunji.com/blog/${slug}/`, post.canonical);
  check('post is indexable', /index/.test(post.robots), post.robots);
  check('post emits structured data', post.jsonLd >= 3, `${post.jsonLd} blocks`);
  check('post includes FAQ schema', post.hasFaqSchema);
  check('post has a reading-mode toggle', post.hasDeveloperMode);
  check('post renders article content', post.hasArticle);

  await page.getByRole('radio', { name: 'Developer mode' }).click();
  await page.waitForTimeout(500);
  const developerChecked = await page.getByRole('radio', { name: 'Developer mode' }).getAttribute('aria-checked');
  check('developer mode can be selected', developerChecked === 'true', developerChecked);

  // ── Hire ─────────────────────────────────────────────────────
  await page.goto(`${BASE}/hire/`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.patch-route .flight-page h1');
  const hire = await page.evaluate(() => ({
    h1: document.querySelector('h1')?.innerText || '',
    canonical: document.querySelector('link[rel=canonical]')?.href,
    faqCount: document.querySelectorAll('details').length,
    body: document.body.innerText,
  }));
  check('hire page loads', hire.h1.length > 10, hire.h1);
  check('hire canonical is /hire/', hire.canonical === 'https://abrarakhunji.com/hire/', hire.canonical);
  check('hire page covers every target location', ['Ahmedabad', 'Gandhinagar', 'Bangalore', 'Remote'].every((city) => hire.body.includes(city)));
  check('hire page has an FAQ', hire.faqCount >= 5, `${hire.faqCount} entries`);
  const flight = await page.locator('.flight-page').evaluate(node => ({
    chapters: [...node.querySelectorAll('section[id]')].map(section => section.id),
    tickets: node.querySelectorAll('.fly-service').length,
    stops: node.querySelectorAll('.fly-steps li').length,
    passes: [...node.querySelectorAll('a.fly-pass')].map(link => link.getAttribute('href')),
    cities: node.querySelectorAll('.fly-cities li').length,
    firstOpen: node.querySelector('.fly-faq details')?.open,
    questions: node.querySelectorAll('.fly-faq details').length,
    text: node.innerText,
  }));
  check('Hire shows all six chapters in order',
    flight.chapters.join(',') === 'take-off,capabilities,process,engagements,coverage,questions');
  check('Hire shows four services, steps and places', flight.tickets === 4 && flight.stops === 4 && flight.cities === 4);
  check('The three passes link to their Contact topics',
    flight.passes.join(',') === ['full-time-role', 'project-sprint', 'technical-advisory'].map(topic => `/contact/?topic=${topic}`).join(','));
  check('Hire opens the first of at least five native FAQs', flight.firstOpen && flight.questions >= 5);
  const replyTime = /reply within|business hours|working days/i;
  const staticHire = await (await page.request.get(`${BASE}/hire/`)).text();
  const staticContact = await (await page.request.get(`${BASE}/contact/`)).text();
  check('Hire and pre-rendered Contact have no reply-time promise',
    !replyTime.test(flight.text) && !replyTime.test(staticHire) && !replyTime.test(staticContact));

  // ── 404 ──────────────────────────────────────────────────────
  await page.goto(`${BASE}/this-page-does-not-exist/`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(700);
  const notFound = await page.evaluate(() => ({
    h1: document.querySelector('h1')?.innerText || '',
    body: document.body.innerText,
    robots: document.querySelector('meta[name=robots]')?.content || '',
  }));
  check('unknown route shows the custom 404', /This signal ends here/.test(`${notFound.h1}\n${notFound.body}`), notFound.h1);
  check('404 is noindex', /noindex/.test(notFound.robots), notFound.robots);

  // Header branding and version navigation.
  await page.goto(`${BASE}/`);
  const header = page.locator('.patch-header-inner');
  const favicon = await page.locator('link[rel="icon"]').getAttribute('href');
  const brand = header.getByRole('link', { name: 'Abrar Akhunji, home' }).locator('img');
  check('the header logo and favicon use the same artwork', await brand.getAttribute('src') === favicon
    && await brand.evaluate(async image => { await image.decode(); return image.naturalWidth > 0; }));
  const primary = header.getByRole('navigation', { name: 'Primary' });
  check('the header links straight to Work, About and Contact',
    (await primary.getByRole('link').evaluateAll(links => links.map(link => link.getAttribute('href')))).join() === '/work/,/about/,/contact/');
  const heroActions = page.locator('.sky-actions a');
  check('the hero offers the résumé and a contact link',
    /^https:\/\/drive\.google\.com\//.test(await heroActions.first().getAttribute('href'))
    && await heroActions.last().getAttribute('href') === '/contact/');
  await header.getByRole('button', { name: 'Open menu' }).click();
  const drawer = page.getByRole('dialog', { name: 'Portfolio menu' });
  check('the site menu has no independent theme switch', await drawer.getByRole('button', { name: /Switch to .* theme/ }).count() === 0);
  const versionLinks = drawer.getByRole('navigation', { name: 'Portfolio versions' }).getByRole('link');
  check('the menu lists the current site and all four archives',
    await versionLinks.count() === 5 && await versionLinks.and(page.locator('[aria-current="true"]')).getAttribute('href') === '/');
  await drawer.getByRole('button', { name: 'Close menu' }).click();

  // ── Mobile ───────────────────────────────────────────────────
  const mobileContext = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const mobile = await mobileContext.newPage();
  await mobile.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' });
  await mobile.waitForSelector('h1');
  await mobile.waitForTimeout(800);

  if (process.env.PORTFOLIO_CAPTURE_DIR) {
    await mobile.screenshot({ path: `${process.env.PORTFOLIO_CAPTURE_DIR}/mobile.png`, animations: 'disabled', fullPage: true });
  }
  const mobileLayout = await mobile.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  check('mobile home has no horizontal overflow', mobileLayout.scrollWidth <= mobileLayout.innerWidth + 2, JSON.stringify(mobileLayout));

  check('touch devices start with a centered, scrollable project rail',
    await mobile.locator('.sky-project-card[aria-current="true"]').getAttribute('data-project') === 'packetlark');

  const navButton = mobile.locator('button[aria-label="Open menu"]');
  check('mobile navigation trigger exists', (await navButton.count()) === 1);
  if (await navButton.count()) {
    const drawer = mobile.getByRole('dialog', { name: 'Portfolio menu' });
    await navButton.click();
    await drawer.waitFor();
    check('opening the drawer focuses its close button', await drawer.getByRole('button', { name: 'Close menu' })
      .evaluate(button => document.activeElement === button));
    const delays = await drawer.locator('.patch-drawer-layer, .patch-drawer-glass').evaluateAll(panels =>
      panels.map(panel => getComputedStyle(panel).transitionDelay));
    check('mobile drawer stages three color layers', delays.join(',') === '0s,0.07s,0.14s', delays.join(','));
    await mobile.keyboard.press('Escape');
    check('Escape closes the mobile navigation and restores focus', await navButton.evaluate(button => document.activeElement === button));
    await drawer.waitFor({ state:'hidden' });
    await navButton.click();
    await drawer.waitFor();
    await mobile.touchscreen.tap(30, mobile.viewportSize().height - 2);
    await drawer.waitFor({ state:'hidden' });
    check('tapping the page beneath the drawer dismisses it', await navButton.getAttribute('aria-expanded') === 'false');
    await navButton.click();
    const hireItem = mobile.getByRole('navigation', { name: 'Site directory' }).getByRole('link', { name: 'Hire' });
    if (await hireItem.count()) {
      await hireItem.first().click();
      await mobile.waitForURL('**/hire/', { timeout: 10_000 });
      check('mobile hire navigation works', mobile.url().endsWith('/hire/'), mobile.url());
    } else {
      check('mobile hire navigation works', false, 'Hire item not found');
    }
  }
  await mobile.goto(`${BASE}/work/`);
  const mobileSpiral = mobile.locator('.patch-work-page[data-view="spiral"]');
  await mobileSpiral.waitFor();
  check('the single Work stage fits at 390px', await mobileSpiral.evaluate(stage =>
    stage.querySelectorAll('.work-stage').length === 1 && document.documentElement.scrollWidth <= innerWidth));
  const mobileFilter = mobile.getByRole('combobox', { name: 'Filter projects' });
  const mobileSpotlight = mobile.locator('.work-spotlight');
  await mobileFilter.selectOption('COMPUTER VISION');
  await mobileSpotlight.getByRole('heading', { name: 'Real vs AI Image Detector' }).waitFor();
  const detector = mobileSpotlight.getByRole('link', { name: 'View case study' });
  check('mobile can filter projects with a shareable URL', new URL(mobile.url()).searchParams.get('category') === 'COMPUTER VISION'
    && await mobile.getByRole('combobox', { name: 'Choose project' }).count() === 0);
  await mobile.reload();
  await detector.tap();
  await mobile.waitForURL('**/work/real-vs-ai/');
  await mobile.goBack();
  await detector.waitFor();
  check('mobile opens the case study and Back restores the filter', await mobileFilter.inputValue() === 'COMPUTER VISION');
  await mobileFilter.selectOption('All');
  await mobile.getByRole('status').filter({ hasText: portfolio.projects.length + ' projects' }).waitFor();
  check('All clears the category query', !new URL(mobile.url()).searchParams.has('category'));
  await mobileSpiral.getByRole('link', { name: 'Site links' }).tap();
  await mobile.waitForFunction(() => document.getElementById('playground').getBoundingClientRect().top < 100);
  check('mobile can leave the endless stage and reach the footer', await mobile.getByRole('contentinfo').isVisible());

  await page.setViewportSize({ width: 1153, height: 865 });
  await page.goto(`${BASE}/work/`);
  const workChooser = page.getByRole('combobox', { name: 'Choose project' });
  const workViewport = page.locator('.work-viewport');
  const spotlight = page.locator('.work-spotlight');
  const workSpiral = page.locator('.patch-work-page[data-view="spiral"]');
  await workSpiral.waitFor();
  check('all projects are available from the main stage and the index is removed',
    await workChooser.locator('option').count() === portfolio.projects.length && await page.getByRole('heading', { name: 'Project index' }).count() === 0);
  check('the 3D spiral fills the 1153 × 865 viewport', await workSpiral.locator('canvas').evaluate(canvas => {
    const gl = canvas.getContext('webgl2');
    const bounds = canvas.getBoundingClientRect();
    return Boolean(gl && !gl.isContextLost()) && bounds.height === innerHeight
      && document.documentElement.scrollWidth <= innerWidth;
  }));
  const pauseRotation = page.getByRole('button', { name: 'Pause rotation' });
  await pauseRotation.waitFor();
  await spotlight.getByRole('heading', { name: 'PacketLark' }).waitFor();
  check('Work rotates without pressing Play', await pauseRotation.isVisible());
  await page.mouse.move(570, 400);
  await page.mouse.wheel(0, 240);
  await spotlight.getByRole('heading', { name: 'Framecast Studio' }).waitFor();
  await page.mouse.down();
  await page.mouse.move(570, 250, { steps: 5 });
  await page.mouse.up();
  await workChooser.selectOption({ label: 'Fixo Flow' });
  await spotlight.getByRole('heading', { name: 'Fixo Flow' }).waitFor();
  await spotlight.getByRole('heading', { name: 'PacketLark' }).waitFor();
  check('scrolling, dragging, and the picker leave automatic rotation running', await pauseRotation.isVisible());
  await pauseRotation.press('Enter');
  await workChooser.selectOption({ label: 'Fixo Flow' });
  await spotlight.getByRole('heading', { name: 'Fixo Flow' }).waitFor();
  await workViewport.evaluate(element => { element.scrollTop -= 240; });
  await spotlight.getByRole('heading', { name: "Kid's Space (Android App)" }).waitFor();
  await page.mouse.wheel(0, 240);
  await spotlight.getByRole('heading', { name: 'Fixo Flow' }).waitFor();
  check('wheel input wraps across the first and last projects in both directions', await page.evaluate(() => scrollY === 0));
  await workViewport.evaluate(element => { element.scrollTop = element.scrollHeight - element.clientHeight; });
  await page.waitForFunction(() => {
    const viewport = document.querySelector('.work-viewport');
    return viewport.scrollTop < (viewport.scrollHeight - viewport.clientHeight) * .8;
  });
  await spotlight.getByRole('heading', { name: "Kid's Space (Android App)" }).waitFor();
  await page.mouse.wheel(0, 240);
  await spotlight.getByRole('heading', { name: 'Fixo Flow' }).waitFor();
  await page.mouse.wheel(0, 240);
  await spotlight.getByRole('heading', { name: 'PacketLark' }).waitFor();
  check('scrolling still advances after the native scroll range recenters',
    await spotlight.getByRole('link').getAttribute('href') === '/work/packetlark/');

  const workFilter = page.getByRole('combobox', { name: 'Filter projects' });
  await workFilter.selectOption('Featured');
  await page.getByRole('status').filter({ hasText: '3 projects' }).waitFor();
  check('Featured shows the three featured projects', await workChooser.locator('option').count() === 3);
  await spotlight.getByRole('heading', { name: 'Fixo Flow' }).waitFor();
  await workChooser.selectOption({ label: 'Framecast Studio' });
  await spotlight.getByRole('heading', { name: 'Framecast Studio' }).waitFor();
  const nextWork = page.getByRole('button', { name: 'Next project' });
  await nextWork.press('ArrowRight');
  await spotlight.getByRole('heading', { name: 'Fixo Flow' }).waitFor();
  await nextWork.press('ArrowRight');
  await spotlight.getByRole('heading', { name: 'PacketLark' }).waitFor();
  check('spiral keyboard controls keep a visible focus ring', await nextWork.evaluate(button =>
    button.matches(':focus-visible') && getComputedStyle(button).outlineStyle === 'solid'));
  await spotlight.getByRole('link', { name: 'View case study' }).press('Enter');
  await page.waitForURL('**/work/packetlark/');
  const zoom = page.getByRole('button', { name: 'Look closer' });
  await zoom.click();
  const dialog = page.getByRole('dialog', { name: 'PacketLark interface' });
  await dialog.waitFor();
  await page.keyboard.press('Escape');
  check('project image can be expanded and dismissed with focus restored',
    !await dialog.isVisible() && await zoom.evaluate(button => document.activeElement === button));
  await page.goBack();
  await spotlight.getByRole('heading', { name: 'PacketLark' }).waitFor();
  check('desktop Back restores the gallery filter and selected project', await workFilter.inputValue() === 'Featured');
  await page.getByRole('button', { name: 'Play rotation' }).press('Enter');
  await spotlight.getByRole('heading', { name: 'Framecast Studio' }).waitFor();
  await page.getByRole('button', { name: 'Pause rotation' }).press('Enter');
  check('Play advances and Pause stays on the current project',
    await page.getByRole('button', { name: 'Play rotation' }).count() === 1
    && await spotlight.getByRole('link').getAttribute('href') === '/work/framecast-studio/');
  await page.setViewportSize({ width: 1440, height: 900 });

  for (const slug of ['fixo-flow','packetlark','framecast-studio','get-vanished','knackhound','taped-wall','cattle-breed']) {
    const response = await page.goto(`${BASE}/work/${slug}/`);
    await page.waitForSelector('.patch-case-body');
    check(`${slug} case study loads directly`, response.status() === 200 && await page.locator('.patch-case-body h2').count() >= 6);
    check(`${slug} explains its problem, architecture and proof`,
      await page.locator('.case-flow li').count() >= 3 && await page.locator('.case-proof li').count() >= 1
      && !/Part of the project architecture/.test(await page.locator('.patch-case-body').innerText()));
    check(`${slug} has the canonical URL`, await page.locator('link[rel=canonical]').getAttribute('href') === `https://abrarakhunji.com/work/${slug}/`);
  }
  await page.goto(`${BASE}/work/not-a-project/`);
  await page.waitForSelector('meta[name=robots][content*=noindex]', {state:'attached'});
  check('unknown project is noindex', /noindex/.test(await page.locator('meta[name=robots]').getAttribute('content')));
  await page.goto(`${BASE}/?project=packetlark`);
  const packetLark = page.locator('.sky-project-card[data-project="packetlark"]');
  await packetLark.waitFor();
  check('the project query selects the corresponding hero card', await packetLark.getAttribute('aria-current') === 'true');
  check('writing follows the homepage hero', await page.locator('#home + #writing').count() === 1);
  check('the removed work and engineering sections are absent', await page.locator('#main-content > :is(#work, #engineering)').count() === 0);
  await packetLark.focus();
  await packetLark.press('Enter');
  await page.waitForURL('**/work/packetlark/');
  await page.getByRole('heading', { level: 1, name: 'PacketLark' }).waitFor();
  check('hero project links open the case study from the keyboard',
    /PacketLark/i.test(await page.locator('h1').innerText()));
  await page.goto(`${BASE}/?project=unknown`);
  const activeProject = page.locator('.sky-project-card[aria-current="true"]');
  await activeProject.waitFor();
  check('unknown project query uses the default', await activeProject.getAttribute('data-project') === 'packetlark');

  check('the closed navigation is a compact centered pill', await page.locator('.patch-header-inner').evaluate(header => {
    const { left, right, width } = header.getBoundingClientRect();
    return width <= 400 && Math.abs((left + right) / 2 - document.documentElement.clientWidth / 2) <= 2;
  }));
  await page.getByRole('button', { name: 'Open menu' }).press('Enter');
  const navigation = page.getByRole('navigation', { name: 'Site directory' });
  await navigation.getByRole('link', { name: 'Work' }).click();
  await page.locator('.patch-work-page h1').waitFor();
  check('page transition focuses the new content and leaves one route',
    await page.locator('.patch-route:focus').count() === 1
    && await page.locator('.patch-route').count() === 1
    && await page.locator('#main-content').count() === 0);
  await page.locator('.patch-header-inner').getByRole('link', { name: 'Abrar Akhunji, home' }).click();
  await page.locator('#patch-name').waitFor();
  check('returning home after a transition restores focus to the route',
    await page.locator('.patch-route:focus').count() === 1);

  const footer = page.getByRole('contentinfo');
  const homeFooter = await footer.locator('.footer-directory').innerHTML();
  for (const path of ['work/', 'work/packetlark/', 'blog/', `blog/${slug}/`, 'about/', 'hire/', 'contact/', 'terms/', 'privacy/', 'missing-page/']) {
    await page.goto(`${BASE}/${path}`);
    await page.locator('.patch-route h1').waitFor();
    check(`/${path} shares V5 chrome`, await page.locator('.patch-header').count() === 1
      && await page.locator('.patch-footer').count() === 1 && await page.locator('.site-header').count() === 0);
    check(`/${path} matches the illustrated homepage footer`, await footer.count() === 1
      && await footer.locator('.footer-landscape').count() === 1
      && await footer.locator('.footer-directory').innerHTML() === homeFooter);
  }

  await Promise.all([
    checkAbout(browser, BASE, check), checkHire(browser, BASE, check),
    checkContact(browser, BASE, check), checkCursor(browser, BASE, check, slug),
  ]);

  await page.goto(`${BASE}/`);
  await page.getByRole('button', { name: 'Sky controls' }).click();
  await page.getByRole('button', { name: 'Pause motion' }).click();
  await footer.getByRole('link', { name: 'Contact Abrar' }).click();
  await page.waitForURL('**/contact/');
  await page.locator('.post-page').waitFor();
  check('paused Contact arrives with its letter ready', await page.locator('.post-letter[data-state="writing"]').count() === 1);
  check('the shared footer stays paused after client navigation',
    await footer.locator('.footer-directory').innerHTML() === homeFooter
    && await page.locator('.patch-shell[data-sky-motion="off"]').count() === 1
    && await footer.locator('.footer-landscape').evaluate(scene => !scene.style.getPropertyValue('--horizon-progress')));
  await page.goto(`${BASE}/work/`);
  await workChooser.selectOption({ label: 'PacketLark' });
  await spotlight.getByRole('heading', { name: 'PacketLark' }).waitFor();
  check('Work honors the site-wide pause setting', await page.locator('.patch-shell[data-sky-motion="off"]').count() === 1
    && await workSpiral.count() === 0 && await page.locator('.patch-global-cursor').count() === 0);

  const skyContext = await browser.newContext({ timezoneId: 'UTC', reducedMotion: 'reduce',
    geolocation: { latitude: 9.7, longitude: 6.9 }, permissions: ['geolocation'] });
  const sharedSky = await skyContext.newPage();
  const rainyDay = new Date('2026-06-22T17:10:00Z');
  const rainyNight = new Date('2026-06-22T18:40:00Z');
  let weatherLookups = 0;
  await sharedSky.route(`${weatherEndpoint}**`, async route => {
    weatherLookups++;
    await route.fulfill({ json: { properties: { timeseries: [
      { time: rainyDay.toISOString(), data: { next_1_hours: { summary: { symbol_code: 'rainshowers_day' } } } },
      { time: rainyNight.toISOString(), data: { next_1_hours: { summary: { symbol_code: 'heavyrain' } } } },
    ] } } });
  });
  await sharedSky.clock.setFixedTime(rainyDay);
  await sharedSky.goto(`${BASE}/`);
  const homeSkyControls = sharedSky.getByRole('button', { name: 'Sky controls' });
  await homeSkyControls.click();
  await sharedSky.locator('#sky-settings label').filter({ hasText: /^Auto$/ }).click();
  await sharedSky.getByLabel('Season', { exact: true }).selectOption('Winter');
  await sharedSky.locator('.sky-hero[data-weather="rainy"][data-season="winter"]').waitFor();
  await sharedSky.keyboard.press('Escape');
  await sharedSky.getByRole('button', { name: 'Open menu' }).click();
  await sharedSky.getByRole('navigation', { name: 'Site directory' }).getByRole('link', { name: 'Work' }).click();
  await sharedSky.locator('.work-stage[data-weather="rainy"][data-season="winter"]').waitFor();
  check('Work follows homepage Auto and the shared season without a separate control',
    await homeSkyControls.count() === 0 && await sharedSky.locator('.patch-shell[data-sky-mode="auto"]').count() === 1);
  await sharedSky.clock.setFixedTime(rainyNight);
  await sharedSky.evaluate(() => dispatchEvent(new Event('focus')));
  await sharedSky.locator('.work-stage[data-weather="rainy-night"]').waitFor();
  await sharedSky.getByRole('link', { name: 'View case study' }).click();
  await sharedSky.locator('.patch-route .patch-case .case-hero').waitFor();
  check('Auto night and rain propagate to the case-study palette without another fetch', weatherLookups === 1
    && await sharedSky.locator('.patch-case .case-hero').evaluate(lead => {
      const shell = lead.closest('.patch-shell');
      return shell.dataset.skyScene === 'rainy-night' && getComputedStyle(shell).colorScheme === 'dark'
        && getComputedStyle(shell).backgroundColor === 'rgb(23, 38, 57)'
        && getComputedStyle(lead).backgroundImage.includes('rgb(17, 29, 50)');
    }));
  await sharedSky.goto(`${BASE}/contact/`);
  await sharedSky.locator('.patch-shell[data-sky-mode="auto"][data-sky-season="winter"][data-sky-scene="rainy-night"]').waitFor();
  await sharedSky.locator('.post-page[data-weather="rainy-night"]').waitFor();
  check('the saved homepage setting applies on a direct visit to another route',
    await sharedSky.locator('meta[name="theme-color"]').getAttribute('content') === '#172639'
    && await sharedSky.locator('.post-page').evaluate(lead => getComputedStyle(lead).backgroundImage.includes('rgb(17, 29, 50)')));
  await skyContext.close();

  for (const path of ['about/', 'hire/', 'contact/', 'work/', 'work/packetlark/']) {
    const shiftContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const shiftPage = await shiftContext.newPage();
    await shiftPage.addInitScript(() => {
      window.layoutShift = 0;
      new PerformanceObserver(list => { for (const entry of list.getEntries()) window.layoutShift += entry.value; })
        .observe({ type: 'layout-shift', buffered: true });
    });
    await shiftPage.goto(`${BASE}/${path}`);
    await shiftPage.waitForTimeout(2500);
    const settled = await shiftPage.evaluate(() => ({ shift: window.layoutShift, y: window.scrollY }));
    check(`/${path} loads without jumping or scrolling itself`, settled.shift < 0.1 && settled.y === 0, JSON.stringify(settled));
    await shiftContext.close();
  }


  const fallbackContext = await browser.newContext({ reducedMotion: 'reduce', viewport: { width: 390, height: 844 } });
  const fallback = await fallbackContext.newPage();
  await fallback.goto(`${BASE}/`);
  const still = fallback.locator('.sky-hero[data-motion="off"]');
  await still.getByRole('button', { name: 'Next project' }).click();
  await still.locator('[data-project="get-vanished"][aria-current="true"]').waitFor();
  check('reduced motion keeps projects browsable', await still.locator('.sky-project-card').count() === portfolio.projects.length);
  await still.getByRole('button', { name: 'Sky controls' }).click();
  await still.locator('#sky-settings').getByText('Midnight', { exact: true }).click();
  check('reduced motion keeps the sky controls available without a running canvas',
    await still.getAttribute('data-weather') === 'moonlight' && await still.getAttribute('data-sky-canvas') === null);
  await fallback.goto(`${BASE}/work/`);
  await fallback.getByRole('combobox', { name: 'Choose project' }).selectOption({ label: 'Framecast Studio' });
  const stillWork = fallback.locator('.patch-work-page[data-view="still"]');
  check('Work inherits the night sky and keeps every project available with reduced motion',
    await stillWork.locator('[data-weather="moonlight"] .work-still-art').isVisible()
    && await stillWork.getByRole('heading', { name: 'Framecast Studio' }).isVisible()
    && !await stillWork.locator('.work-spiral').isVisible());
  await fallback.goto(`${BASE}/privacy/`);
  const mobileFooter = fallback.getByRole('contentinfo');
  const meadow = mobileFooter.locator('.footer-meadow img');
  await meadow.scrollIntoViewIfNeeded();
  check('the illustrated footer uses its mobile image and honors reduced motion on interior routes',
    await meadow.evaluate(async image => { await image.decode(); return image.currentSrc.endsWith('/meadow-small.webp'); })
    && await mobileFooter.locator('.footer-landscape').getAttribute('style') === null
    && await fallback.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 2));
  await fallbackContext.close();

  const staticContext = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 390, height: 844 } });
  const staticPage = await staticContext.newPage();
  const staticFooter = staticPage.getByRole('contentinfo');
  await staticPage.goto(`${BASE}/`);
  const staticHomeFooter = await staticFooter.innerHTML();
  check('archived versions are linked without JavaScript',
    await staticFooter.getByRole('navigation', { name: 'Versions' }).getByRole('link').count() === 4);
  for (const path of ['privacy/', `blog/${slug}/`, '404.html']) {
    await staticPage.goto(`${BASE}/${path}`);
    check(`/${path} keeps the illustrated footer without JavaScript`, await staticFooter.count() === 1
      && await staticFooter.innerHTML() === staticHomeFooter && await staticFooter.locator('.footer-landscape').isVisible());
  }
  await staticPage.goto(`${BASE}/work/`);
  await staticPage.locator('.work-static-projects summary').click();
  const staticWork = staticPage.getByRole('list', { name: 'Project case studies' });
  check('all case study links are available within the stage without JavaScript',
    await staticWork.getByRole('link').count() === portfolio.projects.length
    && await staticWork.getByRole('link', { name: 'PacketLark' }).getAttribute('href') === '/work/packetlark/');
  await staticContext.close();

  await mobileContext.close();

  check('no uncaught page errors', pageErrors.length === 0, pageErrors.join(' | '));
  check('no console errors', consoleErrors.length === 0, consoleErrors.join(' | '));

  await browser.close();

  const failed = results.filter((result) => !result.ok);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed.`);
  if (failed.length > 0) {
    console.error('\nFailures:');
    failed.forEach((failure) => console.error(`- ${failure.name}: ${failure.detail}`));
    process.exitCode = 1;
  }
  if (pageErrors.length > 0) console.error(`\nPage errors:\n${pageErrors.join('\n')}`);
  if (consoleErrors.length > 0) console.error(`\nConsole errors:\n${consoleErrors.join('\n')}`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    if (testBrowser) await testBrowser.close().catch(() => {});
    if (server) server.kill('SIGTERM');
  });
