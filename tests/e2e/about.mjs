import portfolio from '../../src/data/portfolio.json' with { type: 'json' };
import { getAboutContent } from '../../src/patchbay/aboutContent.js';

const chapters = ['study', 'experience', 'builds', 'now'];
const { orbit } = getAboutContent({ ...portfolio }, { days: [] , profileUrl: '' }, []);

async function open(browser, url, settings = {}, prepare) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, ...settings });
  await context.addInitScript(() => localStorage.setItem('patchbay-sky', JSON.stringify({ mode: 'sunlight' })));
  if (prepare) await context.addInitScript(prepare);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(url);
  await page.locator('.air-page').waitFor();
  return { context, page, errors };
}

const obscured = locator => locator.evaluate(element => {
  const { left, top, width, height } = element.getBoundingClientRect();
  const hit = document.elementFromPoint(left + width / 2, top + height / 2);
  return !hit || !(element === hit || element.contains(hit) || hit.contains(element));
});

async function checkStage(browser, base, check) {
  const { context, page, errors } = await open(browser, `${base}/about/`);
  await page.locator('.air-stage[data-ready]').waitFor();
  const gravity = page.getByRole('switch', { name: 'Zero gravity' });
  const caption = page.locator('.air-caption-link strong');
  check('About opens on the name with its two actions reachable',
    !await obscured(page.locator('.air-copy').getByRole('link', { name: 'View résumé' }))
    && !await obscured(page.locator('.air-copy').getByRole('link', { name: 'Get in touch' })));

  // From the last hero link, Tab must bring the orbit controls into view.
  await page.locator('.air-copy').getByRole('link', { name: 'Get in touch' }).focus();
  await page.keyboard.press('Tab');
  await page.locator('.air-stage[data-orbiting]').waitFor();
  await page.waitForTimeout(500);
  check('Tab reaches the orbit controls and shows them', await page.evaluate(() =>
    document.activeElement.getAttribute('aria-label') === 'Previous card' && scrollY > innerHeight * .5));

  await page.waitForFunction(title => document.querySelector('.air-caption-link strong').textContent === title, orbit[0].title);
  await page.getByRole('button', { name: 'Next card' }).click();
  await page.waitForFunction(title => document.querySelector('.air-caption-link strong').textContent === title, orbit[1].title);
  check('Next card turns the orbit and updates the caption', true);

  await gravity.focus();
  await page.keyboard.press('Space');
  check('the zero gravity switch works from the keyboard', await gravity.getAttribute('aria-checked') === 'true'
    && await page.locator('.air-stage[data-free]').count() === 1);
  await page.waitForTimeout(1200);
  const at = page.url();
  await page.mouse.move(720, 400);
  await page.mouse.down();
  await page.mouse.move(900, 330, { steps: 6 });
  await page.mouse.up();
  check('throwing something never opens a page', page.url() === at);
  await gravity.click();
  await page.getByRole('button', { name: 'Previous card' }).click();
  await page.waitForFunction(title => document.querySelector('.air-caption-link strong').textContent === title, orbit[0].title);
  await page.locator('a.air-caption-link').click();
  await page.waitForURL(`**${orbit[0].path}`);
  check('the caption opens the project in front', true);
  await page.goBack();
  await page.locator('.air-stage[data-ready]').waitFor();
  check('returning to About rebuilds the scene', await caption.count() === 1);
  check('the About stage runs without errors', errors.length === 0, errors.join(' | '));
  await context.close();
}

async function checkChapters(browser, base, check) {
  const { context, page, errors } = await open(browser, `${base}/about/`);
  check('About lists its four chapters in order', (await page.locator('.air-chapter').evaluateAll(
    items => items.map(item => item.dataset.chapter))).join() === chapters.join());
  check('internships run newest first', (await page.locator('.air-jobs h3').allTextContents()).join()
    === portfolio.experience.map(item => item.role).join());
  check('Builds links every project once', (await page.locator('.air-builds-list a').evaluateAll(
    links => links.map(link => link.getAttribute('href')))).join() === portfolio.projects.map(project => `/work/${project.slug}/`).join());
  const certificates = await page.locator('.air-chapter a[href*="drive.google.com/drive"]').evaluateAll(links => links.map(link => link.href));
  check('every certificate is linked once', certificates.length === portfolio.certifications.filter(item => item.driveLink).length
    && new Set(certificates).size === certificates.length);

  const dock = page.getByRole('navigation', { name: 'About page sections' });
  await page.evaluate(() => document.getElementById('builds').scrollIntoView());
  await dock.locator('a[href="#builds"][aria-current="location"]').waitFor();
  check('chapters stack: the previous one stays behind the current one', await page.evaluate(() => {
    const [work, builds] = ['experience', 'builds'].map(id => document.querySelector(`[data-chapter="${id}"]`).getBoundingClientRect());
    return Math.abs(builds.top) < 2 && Math.abs(work.bottom - innerHeight) < 2;
  }));
  await dock.getByRole('link', { name: 'Study' }).click();
  await dock.locator('a[href="#study"][aria-current="location"]').waitFor();
  check('the dock returns to a covered chapter', !await obscured(page.locator('#air-study-title')));

  await page.evaluate(() => document.getElementById('builds').scrollIntoView());
  await page.locator('.air-builds-list a').first().focus();
  await page.keyboard.press('Shift+Tab');
  await page.waitForTimeout(300);
  check('focus moving back into a covered chapter uncovers it', await page.evaluate(() =>
    document.activeElement.closest('.air-experience') !== null) && !await obscured(page.locator(':focus')));
  check('the About chapters run without errors', errors.length === 0, errors.join(' | '));
  await context.close();
}

async function checkFallbacks(browser, base, check) {
  for (const hash of ['experience', 'papers', 'now']) {
    const { context, page } = await open(browser, `${base}/about/#${hash}`);
    await page.waitForTimeout(900);
    check(`/about/#${hash} opens at that section`, await page.evaluate(id => {
      const { top } = document.getElementById(id).getBoundingClientRect();
      return top > -2 && top < innerHeight * .5;
    }, hash));
    await context.close();
  }

  const still = await open(browser, `${base}/about/`, { reducedMotion: 'reduce', viewport: { width: 390, height: 844 } });
  check('reduced motion shows a still page with nothing pinned', await still.page.evaluate(() =>
    !document.querySelector('.air-canvas') && !document.querySelector('.air-controls')
    && document.querySelector('.air-stage').offsetHeight <= innerHeight + 2
    && getComputedStyle(document.querySelector('.air-study')).position === 'relative'));
  await still.context.close();

  const plain = await open(browser, `${base}/about/`, {}, () => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
      return type.startsWith('webgl') ? null : original.call(this, type, ...rest);
    };
  });
  check('without WebGL the portrait and chapters still show', plain.errors.length === 0
    && await plain.page.locator('.air-slot img').isVisible() && await plain.page.locator('.air-canvas').count() === 0);
  await plain.context.close();

  for (const [width, height] of [[320, 640], [390, 844], [768, 1024], [844, 390], [1280, 720]]) {
    const { context, page } = await open(browser, `${base}/about/`, { viewport: { width, height } });
    const fits = await page.evaluate(async () => {
      const stage = document.querySelector('.air-stage');
      const wide = document.documentElement.scrollWidth > innerWidth;
      const actions = [...document.querySelectorAll('.air-copy a')].every(link => {
        const box = link.getBoundingClientRect();
        return box.left >= 0 && box.right <= innerWidth && box.bottom <= innerHeight;
      });
      scrollTo({ top: (stage.offsetHeight - innerHeight * 2) * .5, behavior: 'instant' });
      await new Promise(resolve => setTimeout(resolve, 700));
      const controls = [...document.querySelectorAll('.air-controls button')].every(button => {
        const box = button.getBoundingClientRect();
        return box.left >= 0 && box.right <= innerWidth && box.bottom <= innerHeight && box.height >= 44;
      });
      return { wide, actions, controls };
    });
    check(`About fits ${width}×${height}`, !fits.wide && fits.actions && fits.controls, JSON.stringify(fits));
    await context.close();
  }
}

export async function checkAbout(browser, base, check) {
  await Promise.all([checkStage, checkChapters, checkFallbacks].map(run => run(browser, base, check)));
}
