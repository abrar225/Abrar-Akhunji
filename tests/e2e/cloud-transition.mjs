import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';
import { chromium } from 'playwright';

const base = process.env.PREVIEW_URL || 'http://127.0.0.1:5173';
const browser = await chromium.launch({ headless: true, channel: process.env.PATCHBAY_CHROME_CHANNEL || undefined,
  args: ['--enable-unsafe-swiftshader'] });
const routeChunk = name => new RegExp(`/(?:src/pages/${name}\\.jsx(?:\\?|$)|assets/${name}-[^/]+\\.js$)`);
const articleChunk = slug => request => !request.isNavigationRequest() && request.url().includes(slug);

async function open(options = {}, prepare) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, ...options });
  const page = await context.newPage();
  await context.route('**/*', route => new URL(route.request().url()).origin === new URL(base).origin ? route.continue() : route.abort());
  await prepare?.(page);
  await page.goto(base);
  await page.locator('.patch-route h1').waitFor();
  await page.evaluate(() => {
    window.transitionAudit = [];
    const canvas = document.querySelector('.cloud-transition');
    new MutationObserver(() => window.transitionAudit.push({
      phase: canvas.dataset.phase || null, pathname: location.pathname, time: performance.now(),
    })).observe(canvas, { attributes: true, attributeFilter: ['data-phase'] });
  });
  return { page, context };
}

async function acquireDestination(page, name) {
  await page.getByRole('button', { name: 'Open menu' }).click();
  return page.getByRole('navigation', { name: 'Site directory' }).getByRole('link', { name, exact: true });
}

try {
  const { page, context } = await open();
  const work = await acquireDestination(page, 'Work');
  const workPrefetch = page.waitForRequest(request => routeChunk('Work').test(request.url()));
  await work.focus();
  await workPrefetch;
  assert.equal(new URL(page.url()).pathname, '/');
  await work.press('Enter');
  await page.waitForURL('**/work/');
  await page.locator('.cloud-transition').waitFor({ state: 'hidden' });
  const phases = await page.evaluate(() => window.transitionAudit);
  assert.ok(phases.some(item => item.phase === 'cover' && item.pathname === '/'), 'Start covering the outgoing route');
  assert.ok(phases.some(item => item.phase === 'reveal' && item.pathname === '/work/'), 'Reveal only on the destination route');
  const sweep = Math.round(phases.at(-1).time - phases[0].time);
  assert.ok(sweep < 1000, `A ready route finishes its sweep in under one second (${sweep} ms)`);
  await page.evaluate(() => { window.transitionAudit.length = 0; });
  await page.getByRole('combobox', { name: 'Filter projects' }).selectOption('Featured');
  await page.waitForURL('**/?category=Featured');
  await page.locator('.work-footer-link').click();
  await page.waitForURL(url => url.hash === '#playground');
  await page.goBack();
  await page.goBack();
  await page.waitForURL(`${base}/`);
  await page.goForward();
  await page.waitForURL('**/?category=Featured');
  assert.deepEqual(await page.evaluate(() => window.transitionAudit), [], 'Queries, hashes, and history navigation skip the cloud');
  await page.evaluate(() => {
    const excludedLinks = [
      { href: location.href }, { href: '/contact/', target: '_blank' },
      { href: '/contact/', download: '' }, { href: 'https://example.org/' },
      { href: 'mailto:hello@example.org' }, { href: '/v4/' },
      ...['metaKey', 'ctrlKey', 'shiftKey', 'altKey'].map(key => ({ href: '/contact/', key })),
    ];
    for (const { key, ...attributes } of excludedLinks) {
      const link = document.createElement('a');
      for (const [name, value] of Object.entries(attributes)) link.setAttribute(name, value);
      link.addEventListener('click', event => {
        if (event.defaultPrevented) window.transitionAudit.push({ intercepted: attributes });
        event.preventDefault();
      });
      document.querySelector('.patch-shell').append(link);
      link.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, ...(key ? { [key]: true } : {}) }));
      link.remove();
    }
  });
  assert.deepEqual(await page.evaluate(() => window.transitionAudit), [], 'Current, external, old-version, modified, new-tab and download links skip the cloud');
  await context.close();

  const article = await open();
  const articleLink = article.page.locator('#writing a.home-article').first();
  const slug = new URL(await articleLink.getAttribute('href'), base).pathname.split('/').filter(Boolean).at(-1);
  const bodyPrefetch = article.page.waitForRequest(articleChunk(slug));
  await articleLink.hover();
  await bodyPrefetch;
  assert.equal(new URL(article.page.url()).pathname, '/', 'Hover preloads the article before navigation');
  await article.context.close();

  const touch = await open({ hasTouch: true });
  const touchLink = touch.page.locator('#writing a.home-article').first();
  const touchPrefetch = touch.page.waitForRequest(articleChunk(slug));
  await touchLink.dispatchEvent('pointerdown', { pointerType: 'touch', bubbles: true });
  await touchPrefetch;
  assert.equal(new URL(touch.page.url()).pathname, '/', 'Touch intent preloads the article before navigation');
  await touch.context.close();

  const failed = await open({}, page => page.route(request => request.href.includes(slug) && /(?:\.js|\.md)$/.test(request.pathname), async route => {
    // Keep the cloud up long enough to observe a loading failure during the hold.
    await sleep(875);
    await route.abort();
  }));
  await failed.page.locator('#writing a.home-article').first().click();
  await failed.page.locator('.cloud-transition[data-phase="hold"]').waitFor();
  await failed.page.getByRole('heading', { name: 'This post could not be opened.' }).waitFor();
  const errorPhases = await failed.page.evaluate(() => window.transitionAudit.map(item => item.phase));
  assert.deepEqual(errorPhases, ['cover', 'hold', null], 'Article load failures clear the cloud immediately');
  await failed.context.close();

  const slow = await open({}, page => page.route(routeChunk('About'), async route => {
    await sleep(2400);
    await route.continue();
  }));
  const about = await acquireDestination(slow.page, 'About');
  await about.click();
  await slow.page.waitForURL('**/about/');
  await slow.page.locator('.cloud-transition[data-phase="hold"]').waitFor();
  await slow.page.locator('.cloud-transition').waitFor({ state: 'hidden' });
  const timing = await slow.page.evaluate(() => window.transitionAudit);
  assert.ok(timing.at(-1).time - timing[0].time < 2000, 'A delayed page cannot leave the overlay up');
  await slow.page.locator('.patch-route h1').waitFor();
  await slow.context.close();

  for (const condition of ['reduced motion', 'Pause', 'no WebGL']) {
    const fallback = condition === 'reduced motion'
      ? await open({ reducedMotion: 'reduce' })
      : condition === 'Pause' ? await open({}, page => page.addInitScript(() => {
        sessionStorage.setItem('patchbay-sky', JSON.stringify({ paused: true }));
      }))
      : await open({}, page => page.addInitScript(() => {
        const original = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function(type, ...args) {
          return type.startsWith('webgl') ? null : original.call(this, type, ...args);
        };
      }));
    const contact = await acquireDestination(fallback.page, 'Contact');
    await contact.click();
    await fallback.page.waitForURL('**/contact/');
    await fallback.page.locator('.patch-route h1').waitFor();
    assert.deepEqual(await fallback.page.evaluate(() => window.transitionAudit), [], `Route swap with ${condition} is instant`);
    await fallback.context.close();
  }
  console.log(`PASS cloud transition: ${sweep} ms normal sweep, focus/hover/touch prefetch, link exclusions, slow and failed loads, Pause, reduced motion, and WebGL fallback`);
} finally {
  await browser.close();
}
