import assert from 'node:assert/strict';
import { chromium, webkit } from 'playwright';
import portfolio from '../../src/data/portfolio.json' with { type: 'json' };
import blogIndex from '../../src/generated/blog-index.json' with { type: 'json' };
import { writingEntries } from '../../src/patchbay/writingContent.js';
import { weatherEndpoint } from '../../src/patchbay/skyWeather.js';

const base = process.env.PREVIEW_URL || 'http://127.0.0.1:4186';
const seasons = ['Spring', 'Summer', 'Autumn', 'Winter'];
const conditions = { Daylight: 'sunlight', Rainy: 'rainy', Midnight: 'moonlight' };
const skySelector = '.sky-hero';
const cardSelector = '.sky-project-card';
const currentCard = `${cardSelector}[aria-current="true"]`;
const expectedLinks = portfolio.projects.map(project => `/work/${project.slug}/`).sort();

async function ready(page, route = '/') {
  await page.goto(base + route);
  await page.getByRole('button', { name: 'Sky controls' }).waitFor();
}

async function openSettings(page) {
  const trigger = page.getByRole('button', { name: 'Sky controls' });
  if (await trigger.getAttribute('aria-expanded') !== 'true') await trigger.click();
}

async function selectScene(page, name) {
  await openSettings(page);
  await page.locator('#sky-settings label').filter({ hasText: new RegExp(`^${name}$`) }).click();
}

async function current(page, slug) {
  await page.locator(`${currentCard}[data-project="${slug}"]`).waitFor();
}

async function checkWidth(page) {
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  assert.ok(await page.locator('.patch-header-inner').evaluate(node => {
    const rect = node.getBoundingClientRect();
    return rect.left >= 0 && rect.right <= innerWidth;
  }));
}

async function checkScenes(page) {
  await selectScene(page, 'Auto');
  const settings = page.locator('#sky-settings');
  assert.ok(await settings.evaluate(node => node.getBoundingClientRect().height < 135));
  const row = await settings.locator('.sky-detents label').evaluateAll(labels =>
    labels.map(label => Math.round(label.getBoundingClientRect().top)));
  assert.equal(new Set(row).size, 1);
  const markerAt = ({ min, max }) => {
    const marker = document.querySelector('.sky-detent-carriage');
    const offset = new DOMMatrixReadOnly(getComputedStyle(marker).transform).e;
    return offset >= min && offset <= max;
  };
  await page.waitForFunction(markerAt, { min: -.5, max: .5 });
  await page.getByRole('radio', { name: 'Auto' }).focus();
  await page.keyboard.press('ArrowRight');
  assert.ok(await page.getByRole('radio', { name: 'Daylight' }).isChecked());
  assert.equal(await page.locator(skySelector).getAttribute('data-weather'), 'sunlight');
  await page.waitForFunction(markerAt, { min: 40, max: 100 });
  await page.keyboard.press('Escape');
  assert.ok(await page.getByRole('button', { name: 'Sky controls' }).evaluate(node => node === document.activeElement));

  for (const [name, scene] of Object.entries(conditions)) {
    await selectScene(page, name);
    assert.ok(await page.getByRole('radio', { name }).isChecked());
    const colors = new Set();
    for (const season of seasons) {
      await page.getByLabel('Season', { exact: true }).selectOption(season);
      assert.equal(await page.locator(skySelector).getAttribute('data-weather'), scene);
      assert.equal(await page.locator(skySelector).getAttribute('data-season'), season.toLowerCase());
      colors.add(await page.locator(skySelector).evaluate(node => getComputedStyle(node).getPropertyValue('--sky-season-glow')));
    }
    assert.equal(colors.size, seasons.length);
    const [aboutInk, writingInk, snapshotSurface, articleSurface] = await page.evaluate(() => [
      getComputedStyle(document.querySelector('#about-me')).color,
      getComputedStyle(document.querySelector('#writing')).color,
      getComputedStyle(document.querySelector('.about-snapshot')).backgroundColor,
      getComputedStyle(document.querySelector('.home-article')).backgroundColor,
    ]);
    assert.equal(aboutInk, writingInk);
    assert.equal(snapshotSurface, articleSurface);
    await checkSharedNavigation(page, scene);
    await ready(page);
  }

  await selectScene(page, 'Rainy');
  await selectScene(page, 'Daylight');
  await selectScene(page, 'Midnight');
  await ready(page);
  await openSettings(page);
  assert.ok(await page.getByRole('radio', { name: 'Midnight' }).isChecked());
  assert.equal(await page.getByLabel('Season', { exact: true }).inputValue(), 'Winter');
  await page.keyboard.press('Escape');
  assert.equal(await page.getByRole('button', { name: 'Sky controls' }).getAttribute('aria-expanded'), 'false');
}

async function checkDrawer(page, scene) {
  const layer = scene === 'sunlight' ? '.sky-backdrop' : scene === 'rainy' ? '.sky-rain-color' : '.sky-night-color';
  const sceneGradient = await page.locator(layer).evaluate(node => getComputedStyle(node).backgroundImage);
  await page.getByRole('button', { name: 'Open menu' }).click();
  const panel = page.locator('.patch-menu[open] .patch-drawer-glass');
  await panel.waitFor();
  assert.ok(await panel.evaluate((node, gradient) => getComputedStyle(node).backgroundImage.includes(gradient), sceneGradient));
  await page.keyboard.press('Escape');
  return sceneGradient;
}

async function checkSharedNavigation(page, scene, routes = ['/work/', '/work/packetlark/', '/blog/', '/404.html']) {
  const readPill = () => page.locator('.patch-header-inner').evaluate(node => getComputedStyle(node, '::before').background);
  const pill = await readPill();
  const gradient = await checkDrawer(page, scene);
  for (const route of routes) {
    await page.goto(base + route);
    await page.locator(`.patch-shell[data-sky-scene="${scene}"]`).waitFor();
    await page.getByRole('button', { name: 'Open menu' }).click();
    assert.equal(await readPill(), pill);
    const panel = page.locator('.patch-menu[open] .patch-drawer-glass');
    await panel.waitFor();
    assert.ok(await panel.evaluate((node, expected) => getComputedStyle(node).backgroundImage.includes(expected), gradient));
    await page.keyboard.press('Escape');
  }
}

async function checkAuto(browser) {
  const day = new Date('2026-06-22T12:15:00Z');
  const night = new Date('2026-06-22T00:15:00Z');
  const clock = await browser.newPage({ timezoneId: 'UTC', reducedMotion: 'reduce' });
  let lookups = 0;
  await clock.route(`${weatherEndpoint}**`, async route => { lookups++; await route.abort(); });
  await clock.addInitScript(() => {
    navigator.geolocation.getCurrentPosition = (_success, reject) => reject({ code: 1 });
  });
  await clock.clock.setFixedTime(day);
  await ready(clock);
  await clock.locator('[data-sky-mode="auto"][data-weather="sunlight"]').waitFor();
  await clock.clock.setFixedTime(night);
  await clock.evaluate(() => window.dispatchEvent(new Event('focus')));
  await clock.locator('[data-sky-mode="auto"][data-weather="moonlight"]').waitFor();
  await openSettings(clock);
  await clock.getByRole('button', { name: 'Use local weather' }).click();
  await clock.getByText(/Allow location in your browser/).waitFor();
  assert.equal(await clock.locator(skySelector).getAttribute('data-weather'), 'moonlight');
  assert.equal(lookups, 0);
  await clock.close();

  const initialPaint = await browser.newPage({ timezoneId: 'UTC' });
  await initialPaint.clock.setFixedTime(night);
  await initialPaint.route('**/*.js', route => route.abort());
  await initialPaint.goto(base);
  await initialPaint.locator('.sky-static-main [data-weather="moonlight"]').waitFor();
  await initialPaint.goto(base + '/work/');
  await initialPaint.locator('.patch-static[data-sky-scene="moonlight"]').waitFor();
  await initialPaint.close();

  const location = { latitude: 9.7253, longitude: 6.9452 };
  const live = await browser.newPage({ timezoneId: 'UTC', geolocation: location, permissions: ['geolocation'], reducedMotion: 'reduce' });
  const formats = [
    [day, 'rainshowers_day', 'rainy'],
    [night, 'heavyrain', 'rainy-night'],
  ];
  for (const [date, symbol, scene] of formats) {
    await live.clock.setFixedTime(date);
    await live.route(`${weatherEndpoint}**`, async route => {
      const url = new URL(route.request().url());
      assert.equal(url.searchParams.get('lat'), '9.7');
      assert.equal(url.searchParams.get('lon'), '6.9');
      await route.fulfill({ json: { properties: { timeseries: [{
        time: date.toISOString(),
        data: { next_1_hours: { summary: { symbol_code: symbol } } },
      }] } } });
    });
    await ready(live);
    await live.locator(`[data-sky-mode="auto"][data-weather="${scene}"]`).waitFor();
    await openSettings(live);
    await live.getByText('Following local daylight and rain.').waitFor();
    await checkSharedNavigation(live, scene, ['/work/']);
    await live.unroute(`${weatherEndpoint}**`);
  }
  await live.route(`${weatherEndpoint}**`, route => route.fulfill({ status: 503 }));
  await ready(live);
  await openSettings(live);
  await live.getByText('Local forecast unavailable. Following local time.').waitFor();
  assert.equal(await live.locator(skySelector).getAttribute('data-weather'), 'moonlight');
  await live.close();
}

async function hasCanvasInk(page) {
  await page.waitForFunction(() => {
    const canvas = document.querySelector('.sky-atmosphere');
    const { data } = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
    return data.some((value, index) => index % 4 === 3 && value > 0);
  });
}

async function checkMotion(page) {
  await selectScene(page, 'Daylight');
  await page.keyboard.press('Escape');
  await page.locator('[data-sky-active="true"]').waitFor();
  await page.mouse.move(200, 220);
  await page.mouse.move(820, 265, { steps: 15 });
  await hasCanvasInk(page);
  await page.evaluate(() => window.scrollTo(0, 155));
  await page.waitForFunction(() => +document.querySelector('.sky-hero').style.getPropertyValue('--sky-name-exit') > 0);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForFunction(() => document.querySelector('.sky-hero').style.getPropertyValue('--sky-name-exit') === '0.000');

  await selectScene(page, 'Rainy');
  await page.keyboard.press('Escape');
  await hasCanvasInk(page);
  await page.getByRole('button', { name: 'Open menu' }).click();
  await page.locator('[data-sky-active="false"]').waitFor();
  await page.keyboard.press('Escape');
  await page.locator('[data-sky-active="true"]').waitFor();

  await page.locator('#writing').scrollIntoViewIfNeeded();
  await page.evaluate(() => window.scrollTo(0, document.querySelector('#writing').offsetTop + 120));
  await page.locator('[data-sky-active="false"]').waitFor();
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.locator('[data-sky-active="true"]').waitFor();

  await openSettings(page);
  await page.getByRole('button', { name: 'Pause motion' }).click();
  assert.equal(await page.locator(skySelector).getAttribute('data-motion'), 'off');
  assert.equal(await page.locator(skySelector).getAttribute('data-sky-canvas'), null);
  await page.getByRole('button', { name: 'Resume motion' }).click();
  await page.locator('[data-sky-active="true"]').waitFor();
  assert.equal(await page.locator(skySelector).getAttribute('data-intro'), 'off');
  await page.keyboard.press('Escape');
}

async function checkProjects(page) {
  const links = await page.locator(cardSelector).evaluateAll(cards => cards.map(card => card.getAttribute('href')).sort());
  assert.deepEqual(links, expectedLinks);
  for (const target of links) {
    const response = await page.request.get(base + target);
    assert.ok(response.ok(), target);
  }
  await current(page, 'packetlark');
  await page.getByRole('button', { name: 'Next project' }).click();
  await current(page, 'fixo-cli');
  await page.getByRole('button', { name: 'Previous project' }).click();
  await current(page, 'packetlark');

  await page.locator(currentCard).focus();
  await page.keyboard.press('ArrowLeft');
  await current(page, 'framecast-studio');
  assert.equal(await page.locator(':focus').getAttribute('data-project'), 'framecast-studio');
  await page.keyboard.press('End');
  await current(page, 'kids-space');
  assert.equal(await page.getByRole('button', { name: 'Next project' }).getAttribute('aria-disabled'), 'true');
  await page.keyboard.press('Enter');
  await page.waitForURL('**/work/kids-space/');
  await page.getByRole('heading', { level: 1, name: "Kid's Space (Android App)" }).waitFor();
}

async function checkDeepLinks(page) {
  for (const slug of ['fixo-flow', 'packetlark', 'framecast-studio']) {
    await ready(page, `/?project=${slug}`);
    await current(page, slug);
    assert.equal(await page.locator(currentCard).getAttribute('href'), `/work/${slug}/`);
  }
}

async function checkHomeChapters(page) {
  const chapters = await page.locator('#main-content > section').evaluateAll(sections => sections.map(section => section.id));
  assert.deepEqual(chapters, ['home', 'writing', 'about-me']);
}

async function checkWriting(page, { animated = false } = {}) {
  const writing = page.getByRole('region', { name: 'Inference Weather.' });
  const cards = writing.locator('.home-article');
  assert.equal(await cards.count(), 3);
  assert.equal(await writing.getByRole('link', { name: 'All writing' }).getAttribute('href'), '/blog/');
  for (const [index, card] of (await cards.all()).entries()) {
    assert.match(await card.getAttribute('href'), /^\/blog\/[^/]+\/$/);
    await card.scrollIntoViewIfNeeded();
    const image = card.locator('img');
    assert.equal(await image.getAttribute('src'), writingEntries(blogIndex.posts)[index].heroImage);
    await image.evaluate(img => img.decode());
    assert.ok(await card.locator('time').isVisible());
  }
  const first = cards.first();
  const print = writing.locator('.home-articles > li').first();
  assert.equal(await print.evaluate(node => getComputedStyle(node).animationName), animated ? 'writing-print' : 'none');
  if (animated) {
    const stages = await writing.locator('.writing-board').evaluate(async board => {
      const print = board.querySelector('.home-articles li');
      const { top, height } = board.getBoundingClientRect();
      const start = top + scrollY - innerHeight;
      const distance = innerHeight + height;
      const stages = [];
      for (const progress of [.16, .48, .81, .48]) {
        window.scrollTo(0, start + distance * progress);
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        stages.push(Number(getComputedStyle(print).opacity));
      }
      return stages;
    });
    assert.ok(stages[0] < stages[1] && stages[2] < stages[1], `Expected incoming and outgoing motion: ${stages}`);
    assert.equal(stages[1], stages[3]);
    await first.hover({ position: { x: 52, y: 78 } });
    assert.notEqual(await print.evaluate(node => node.style.getPropertyValue('--writing-tilt-y')), '');
    await page.mouse.move(0, 0);
    assert.equal(await print.evaluate(node => node.style.getPropertyValue('--writing-tilt-y')), '');
  }
  await checkWidth(page);
}

async function checkAbout(page, { animated = false, tap = false } = {}) {
  const about = page.getByRole('region', { name: 'Hi, I’m Abrar Akhunji.' });
  const portrait = about.locator('.about-portrait-frame');
  await portrait.scrollIntoViewIfNeeded();
  if (animated) await about.locator('.about-portrait-frame[data-arrived]').waitFor();
  assert.equal(await portrait.evaluate(node => getComputedStyle(node).animationName),
    animated ? 'about-set-portrait' : 'none');
  await page.waitForFunction(() => document.querySelector('.about-portrait img').naturalWidth > 0);
  const image = about.getByRole('img', { name: 'Illustrated portrait of Abrar Akhunji beside a waterfall' });
  assert.match(await image.evaluate(img => img.currentSrc), /\/assets\/v5\/about\/abrar-portrait(?:-small)?\.webp$/);
  assert.ok(await image.evaluate(img => Math.abs(img.clientWidth / img.clientHeight - 9 / 16) < .01));

  const details = about.locator('#experience details');
  assert.equal(await details.count(), portfolio.experience.length);
  const first = details.nth(0).locator('summary');
  if (tap) await first.tap();
  else await first.press('Enter');
  assert.ok(await details.nth(0).locator('p').isVisible());
  await details.nth(1).locator('summary').press('Enter');
  assert.equal(await details.nth(0).locator('p').isVisible(), false);
  assert.ok(await details.nth(1).locator('p').isVisible());
  assert.equal(await about.getByRole('link', { name: 'Background & experience' }).getAttribute('href'), '/about/');
  assert.ok(await about.locator('#activity').getByRole('link', { name: 'GitHub activity' }).isVisible());

  const projects = about.getByRole('list', { name: 'Project snapshots' });
  assert.deepEqual(await projects.getByRole('link').evaluateAll(links => links.map(a => a.getAttribute('href'))),
    ['/work/fixo-flow/', '/work/real-vs-ai/', '/work/framecast-studio/']);
  await projects.scrollIntoViewIfNeeded();
  if (animated) await projects.locator('li[data-arrived]').last().waitFor();
  assert.equal(await projects.locator('li').last().evaluate(node => getComputedStyle(node).animationName),
    animated ? 'about-set-snapshot' : 'none');
  await checkWidth(page);
}

async function checkFooter(page) {
  const footer = page.locator('#playground');
  assert.equal(await footer.getByRole('link', { name: 'Contact Abrar' }).getAttribute('href'), '/contact/');
  assert.equal(await footer.locator('#services').getAttribute('href'), '/hire/');
  for (const group of ['Explore', 'Elsewhere', 'Versions', 'Legal']) {
    assert.ok(await footer.getByRole('navigation', { name: group }).getByRole('link').count() > 0);
  }
  const scene = footer.locator('.footer-landscape');
  assert.equal(await scene.getAttribute('aria-hidden'), 'true');
  assert.equal((await scene.locator('.footer-wordmark').innerText()).replace(/\s+/g, ' '), 'Abrar Akhunji');
  await scene.evaluate(node => window.scrollTo(0, node.getBoundingClientRect().top + scrollY - innerHeight * .82));
  if (await footer.locator('.footer-rider').evaluate(node => !!node.closest('[data-sky-motion="on"]'))) {
    await page.waitForFunction(() => {
      const value = +document.querySelector('.footer-landscape').style.getPropertyValue('--horizon-progress');
      return value > 0 && value < .6;
    });
    await scene.evaluate(node => window.scrollTo(0, node.getBoundingClientRect().bottom + scrollY - innerHeight));
    await page.waitForFunction(() => +document.querySelector('.footer-landscape').style.getPropertyValue('--horizon-progress') > .9);
  } else {
    assert.equal(await scene.evaluate(node => node.style.getPropertyValue('--horizon-progress')), '');
    await scene.scrollIntoViewIfNeeded();
  }
  await page.waitForFunction(() => [...document.querySelectorAll('.footer-meadow img, .footer-rider img')]
    .every(img => img.complete && img.naturalWidth > 0));
  await page.evaluate(() => window.scrollTo(0, 0));
}

async function swipe(browserName, page) {
  const rail = page.locator('.sky-project-list');
  const before = await rail.evaluate(node => node.scrollLeft);
  if (browserName === 'chromium') {
    const cdp = await page.context().newCDPSession(page);
    const rect = await rail.boundingBox();
    const x = rect.x + rect.width * .79;
    const y = rect.y + rect.height * .4;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    for (let step = 1; step <= 12; step++) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x - step * rect.width * .049, y }] });
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await cdp.detach();
  } else {
    await rail.evaluate(node => node.scrollBy({ left: node.clientWidth * .86, behavior: 'instant' }));
  }
  await page.waitForFunction(offset => document.querySelector('.sky-project-list').scrollLeft > offset + 80, before);
}

for (const [name, engine] of [['chromium', chromium], ['webkit', webkit]]) {
  const browser = await engine.launch(name === 'chromium' && process.env.PATCHBAY_CHROME_CHANNEL
    ? { channel: process.env.PATCHBAY_CHROME_CHANNEL } : {});
  try {
    await checkAuto(browser);
    const errors = [];
    const desktop = await browser.newPage({ viewport: { width: 1385, height: 865 } });
    desktop.on('pageerror', error => errors.push(error.message));
    await ready(desktop);
    assert.equal(await desktop.getByRole('heading', { level: 1 }).innerText(), 'Abrar Akhunji');
    assert.equal(await desktop.locator('.patch-loading').count(), 0);
    await checkHomeChapters(desktop);
    await checkWriting(desktop, { animated: true });
    await checkAbout(desktop, { animated: true });
    await checkFooter(desktop);
    await checkMotion(desktop);
    await checkScenes(desktop);
    await checkProjects(desktop);
    await checkDeepLinks(desktop);

    const mobile = await browser.newPage({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      reducedMotion: 'reduce',
      isMobile: true,
    });
    mobile.on('pageerror', error => errors.push(error.message));
    await ready(mobile);
    await checkWidth(mobile);
    await checkHomeChapters(mobile);
    await checkWriting(mobile);
    await checkAbout(mobile, { tap: true });
    await checkFooter(mobile);
    assert.match(await mobile.locator('.footer-meadow img').evaluate(img => img.currentSrc), /meadow-small\.webp$/);
    await current(mobile, 'packetlark');
    assert.equal(await mobile.locator(skySelector).getAttribute('data-motion'), 'off');
    assert.equal(await mobile.getByRole('button', { name: 'Pause motion' }).count(), 0);
    await mobile.getByRole('button', { name: 'Sky controls' }).tap();
    await mobile.locator('#sky-settings label').filter({ hasText: /^Rainy$/ }).tap();
    assert.ok(await mobile.getByRole('radio', { name: 'Rainy' }).isChecked());
    await mobile.getByRole('button', { name: 'Sky controls' }).tap();
    await swipe(name, mobile);
    await mobile.locator(currentCard).tap();
    await mobile.waitForURL('**/work/**');

    for (const [width, height] of [[1868, 865], [1728, 1117], [820, 980], [320, 780], [844, 390]]) {
      await mobile.setViewportSize({ width, height });
      await ready(mobile);
      await checkWidth(mobile);
      if (width === 1868) {
        const pill = mobile.getByRole('button', { name: 'Sky controls' });
        assert.ok(await pill.evaluate(node => node.getBoundingClientRect().bottom <= innerHeight));
      }
      if (width === 320) {
        await openSettings(mobile);
        assert.ok(await mobile.locator('#sky-settings').evaluate(node => {
          const { left, right, height } = node.getBoundingClientRect();
          return left >= 0 && right <= innerWidth && height < 135;
        }));
      }
    }

    const still = await browser.newPage({ javaScriptEnabled: false, viewport: { width: 1385, height: 865 } });
    await still.goto(base);
    assert.ok(await still.getByRole('heading', { level: 1, name: 'Abrar Akhunji' }).isVisible());
    assert.deepEqual(await still.locator(cardSelector).evaluateAll(cards => cards.map(card => card.getAttribute('href')).sort()), expectedLinks);
    await checkHomeChapters(still);
    await checkWriting(still);
    await checkAbout(still);
    await checkFooter(still);
    assert.equal(await still.locator('#writing a[href^="/blog/"]').count(), 4);
    assert.equal(await still.locator(skySelector).getAttribute('data-weather'), 'sunlight');

    const canvasUnavailable = await browser.newPage();
    await canvasUnavailable.addInitScript(() => { HTMLCanvasElement.prototype.getContext = () => null; });
    await ready(canvasUnavailable);
    await selectScene(canvasUnavailable, 'Midnight');
    assert.equal(await canvasUnavailable.locator(skySelector).getAttribute('data-weather'), 'moonlight');
    assert.equal(await canvasUnavailable.locator(skySelector).getAttribute('data-sky-canvas'), null);
    assert.deepEqual(errors, []);
    console.log(`PASS ${name}: scenes, motion, responsive layouts, writing board, About disclosures and snapshots, project links, deep links, and static fallback`);
  } finally {
    await browser.close();
  }
}
