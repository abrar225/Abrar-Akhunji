import services from '../../src/data/services.json' with { type: 'json' };

const mode = scene => localStorage.setItem('patchbay-sky', JSON.stringify({ mode: scene }));
const inView = () => {
  const { top, bottom, left, right } = document.querySelector('.fly-layer canvas').getBoundingClientRect();
  return (top + bottom) / 2 > 0 && (top + bottom) / 2 < innerHeight && (left + right) / 2 > -20 && (left + right) / 2 < innerWidth + 20;
};

const landed = () => {
  const plane = document.querySelector('.fly-layer canvas').getBoundingClientRect();
  const landing = document.querySelector('.fly-landing').getBoundingClientRect();
  return plane.top + 130 > landing.top && plane.top + 130 < landing.bottom + 40;
};
/**
 * The plane flies to the new position after a jump, and takes longer at a low
 * frame rate. True once `test` has held for 600ms, false if it never does.
 */
const settles = (page, test) => page.evaluate(`(async () => {
  const test = ${test};
  const start = performance.now();
  let since = null;
  while (performance.now() - start < 20000) {
    since = test() ? since ?? performance.now() : null;
    if (since !== null && performance.now() - since >= 600) return true;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  return false;
})()`);

async function open(browser, url, settings = {}) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, ...settings });
  await context.addInitScript(mode, 'sunlight');
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(url);
  return { context, page, errors };
}

async function checkRoute(browser, base, check) {
  const { context, page, errors } = await open(browser, `${base}/hire/`);
  await page.locator('.fly-layer[data-ready]').waitFor();
  const proofs = await page.locator('.fly-service').evaluateAll(items => items.map(item =>
    [...item.querySelectorAll('.fly-proofs a')].map(link => link.getAttribute('href')).join()));
  check('each service links the projects that prove it',
    proofs.join(' ') === services.services.map(({ proof }) => proof.map(slug => `/work/${slug}/`).join()).join(' '));
  const seen = [await settles(page, inView)];
  const height = await page.evaluate(() => document.querySelector('.flight-page').offsetHeight - innerHeight);
  for (const part of [.2, .4, .6, .8, 1]) {
    await page.evaluate(top => scrollTo({ top, behavior: 'instant' }), height * part);
    seen.push(await settles(page, inView));
  }
  check('the plane stays on screen from take-off to landing', seen.every(Boolean), seen.join());
  check('the plane lands beside the way to write', await settles(page, landed));
  check('every stop is reached by the end', await page.locator('[data-fly-stop]:not([data-arrived])').count() === 0);
  check('the Hire flight runs without errors', errors.length === 0, errors.join(' | '));
  await context.close();
}

async function checkDock(browser, base, check) {
  const { context, page } = await open(browser, `${base}/hire/`);
  await page.evaluate(() => document.getElementById('capabilities').scrollIntoView());
  const dock = page.getByRole('navigation', { name: 'Hire page sections' });
  await dock.getByRole('link', { name: 'Options' }).click();
  await dock.locator('a[href="#engagements"][aria-current="location"]').waitFor();
  check('the Hire dock moves focus to the chosen section', await page.evaluate(() => document.activeElement.id === 'engagements-heading'));
  await dock.getByRole('button', { name: 'Pause motion' }).click();
  await page.locator('.patch-shell[data-sky-motion="off"]').waitFor();
  await page.waitForFunction(() => !document.querySelector('[data-arrived]'));
  check('Pause parks the plane and shows the whole page', await settles(page, () =>
    document.querySelectorAll('.fly-layer[data-ready]').length === 1
    && getComputedStyle(document.querySelector('.fly-proofs li')).transform === 'none'));
  await page.locator('.fly-pass').nth(1).click();
  await page.waitForURL('**/contact/?topic=project-sprint');
  check('a pass opens the letter with its topic chosen', await page.getByRole('radio', { name: 'Project sprint' }).isChecked());
  await context.close();
}

async function checkSizes(browser, base, check) {
  for (const [width, height] of [[320, 640], [390, 844], [768, 1024], [1280, 720]]) {
    const { context, page } = await open(browser, `${base}/hire/`, { viewport: { width, height }, reducedMotion: 'reduce' });
    const fits = await page.evaluate(() => ({
      wide: document.documentElement.scrollWidth - innerWidth,
      clipped: [...document.querySelectorAll('.flight-page :is(h1, h2, h3, p, a)')].filter(item => {
        const box = item.getBoundingClientRect();
        return box.width && (box.left < -1 || box.right > innerWidth + 1) && !item.closest('.fly-proofs');
      }).map(item => item.textContent.slice(0, 30)),
    }));
    check(`Hire fits ${width}×${height} with reduced motion`, fits.wide <= 0 && !fits.clipped.length, JSON.stringify(fits));
    await context.close();
  }
}

export async function checkHire(browser, base, check) {
  await Promise.all([checkRoute, checkDock, checkSizes].map(run => run(browser, base, check)));
}
