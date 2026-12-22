import { contactTopics } from '../../src/patchbay/contactContent.js';

const selectors = {
  route: '.patch-route .crew-main',
  complete: '.crew-main [data-state="done"]',
  working: '.crew-main[data-crew-mode="following"]',
};

function contactContext(browser, settings = {}) {
  return browser.newContext({ viewport: { width: 1097, height: 864 }, ...settings });
}

export async function checkContact(browser, base, check) {
  const url = `${base}/contact/`;
  const context = await contactContext(browser);
  await context.addInitScript(() => localStorage.setItem('patchbay-sky', JSON.stringify({ mode: 'sunlight' })));
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const controls = page.getByRole('group', { name: 'Crew controls' });
  const skip = controls.getByRole('button', { name: 'Skip', exact: true });
  const rebuild = controls.getByRole('button', { name: 'Rebuild' });
  // The previous run's 23 blocks remain visible until the first clearing frame.
  const complete = () => page.waitForFunction(selector =>
    document.querySelector('.crew-main[data-crew-mode="done"]') && document.querySelectorAll(selector).length === 23,
    selectors.complete, { timeout: 20_000 });
  try {
    await page.goto(url);
    await page.locator(selectors.working).waitFor();
    const start = Date.now();
    await page.locator('.crew-email[data-state="done"]').waitFor({ timeout: 3000 });
    check('Contact email builds within three seconds and exposes the plain mailto',
      (Date.now() - start) < 3000 && (await page.locator('.crew-email a').getAttribute('href')).startsWith('mailto:'));
    await complete();
    check('the first Crew build completes all 23 blocks', await page.locator(selectors.complete).count() === 23);

    await rebuild.click();
    await page.locator('.crew-main[data-crew-mode="rebuilding"]').waitFor();
    check('Rebuild preserves focus', await rebuild.evaluate(button => button === document.activeElement));
    await skip.click();
    await page.waitForFunction(selector => document.querySelectorAll(selector).length === 23, selectors.complete, { timeout: 1000 });
    check('Skip reveals all the blocks in under one second', await skip.count() === 0);

    await rebuild.click();
    await page.locator('.crew-main[data-crew-mode="rebuilding"]').waitFor();
    await complete();
    check('a full Rebuild returns all 23 blocks to done', await page.locator(selectors.complete).count() === 23);

    await rebuild.click();
    await page.locator(selectors.working).waitFor();
    await page.mouse.move(360, 385);
    await page.mouse.wheel(0, 170);
    await page.mouse.wheel(0, 170);
    await page.locator('.crew-main[data-crew-mode="manual"]').waitFor();
    check('deliberate wheel input hands over while offscreen blocks wait',
      await page.locator('#elsewhere [data-state="empty"]').count() > 0);
    await page.keyboard.press('Tab');
    await complete();
    check('Tab completes the in-progress build', await page.locator(selectors.complete).count() === 23);

    await page.goto(`${url}?crew-test=pause`);
    await page.locator(selectors.route).waitFor();
    await rebuild.click();
    await page.locator('.crew-main[data-crew-mode="rebuilding"]').waitFor();
    await controls.getByRole('button', { name: 'Pause motion' }).click();
    await page.locator('.patch-shell[data-sky-motion="off"]').waitFor();
    check('Pause reveals the still page and leaves only the local Resume button',
      await page.locator('.crew-main [data-state]').count() === 0 && await controls.getByRole('button').count() === 1);
    await controls.getByRole('button', { name: 'Resume motion' }).click();
    check('Resume enables ambient motion without replaying the build', await page.locator(selectors.working).count() === 0);

    const brief = page.locator('#brief');
    const first = brief.getByRole('radio', { name: /^Full-time role/ });
    await first.focus();
    await first.press('ArrowRight');
    const sprint = contactTopics[1];
    const mail = brief.getByRole('link', { name: 'Open in my mail app' });
    const params = new URLSearchParams((await mail.getAttribute('href')).split('?')[1]);
    check('arrow keys select a topic and the mail app receives its full draft',
      await brief.getByRole('radio', { name: /^Project sprint/ }).getAttribute('aria-checked') === 'true'
      && params.get('subject') === sprint.subject && params.get('body').replaceAll('\r\n', '\n') === sprint.body);

    await page.goto(`${url}?topic=project-sprint`);
    await page.locator(selectors.route).waitFor();
    check('the Hire topic query selects Project sprint and opens the finished draft',
      await page.getByRole('radio', { name: /^Project sprint/ }).getAttribute('aria-checked') === 'true'
      && await page.locator('.crew-draft-body').textContent() === sprint.body);
    await rebuild.click();
    await page.locator('.crew-main[data-crew-mode="rebuilding"]').waitFor();
    await page.goto(`${base}/hire/`);
    await page.locator('.patch-route .flight-page').waitFor();
    await page.goBack();
    await page.locator(selectors.route).waitFor();
    await page.waitForFunction(() => !document.querySelector('.crew-cursors[data-active]'));
    check('leaving mid-build and returning with Back settles with no active crew or page errors',
      await page.locator('.crew-main[aria-busy="true"]').count() === 0 && errors.length === 0);
    const markup = await (await page.request.get(url)).text();
    check('Contact has no reply promise or Hire phone number', !/reply within|business hours|working days|\+91-79-4000-1234/i.test(markup)
      && !/reply within|business hours|working days|\+91-79-4000-1234/i.test(await page.locator(selectors.route).innerText()));
  } finally { await context.close(); }

  const still = await contactContext(browser, { reducedMotion: 'reduce', timezoneId: 'Asia/Kathmandu' });
  try {
    const page = await still.newPage();
    await page.goto(`${url}?topic=unrecognized`);
    await page.locator(selectors.route).waitFor();
    check('reduced motion shows the finished page and ignores unknown topics',
      await page.locator('[data-block]').count() === 23 && await page.locator('[data-block][data-state]').count() === 0
      && await page.getByRole('group', { name: 'Crew controls' }).count() === 0
      && await page.getByRole('button', { name: 'Copy draft' }).isDisabled()
      && /UTC\+5:45 · 15 min ahead/.test(await page.locator('.crew-clock-zone').last().innerText()));
  } finally { await still.close(); }

  const staticContext = await contactContext(browser, { javaScriptEnabled: false });
  try {
    const page = await staticContext.newPage();
    await page.goto(url);
    const staticTopics = await page.locator('#brief a.crew-chip-control').evaluateAll(links => links.map(link => link.href));
    check('Contact’s static page keeps its layout, four draft mailto links and the Ahmedabad time zone',
      staticTopics.length === 4 && staticTopics.every(link => link.startsWith('mailto:') && link.includes('%0D%0A'))
      && await page.locator('.crew-clock time').count() === 0
      && await page.locator('.crew-clock-zone').innerText() === 'IST · UTC+5:30'
      && await page.locator('.crew-lead').evaluate(lead => getComputedStyle(lead).backgroundImage.startsWith('linear-gradient'))
      && await page.getByRole('button', { name: /Copy (email|draft)/ }).count() === 0);
  } finally { await staticContext.close(); }
}
