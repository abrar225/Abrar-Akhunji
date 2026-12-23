import services from '../../src/data/services.json' with { type: 'json' };
import { contactTopics, letterCopy } from '../../src/patchbay/contactContent.js';

const letter = { message: 'We are building a crop-health app and need help.\nCan we talk?', name: 'Riya Shah', email: 'riya@example.com' };

async function open(browser, url, { reply, ...settings } = {}) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, ...settings });
  await context.addInitScript(() => localStorage.setItem('patchbay-sky', JSON.stringify({ mode: 'sunlight' })));
  const page = await context.newPage();
  const errors = [];
  const posts = [];
  page.on('pageerror', error => errors.push(error.message));
  if (reply) await page.route('**/api/contact.php', route => {
    posts.push(new URLSearchParams(route.request().postData()));
    return route.fulfill(reply(posts.length));
  });
  await page.goto(url);
  return { context, page, errors, posts };
}

async function write(page, fields = letter) {
  for (const [name, value] of Object.entries(fields)) await page.locator(`#letter-${name}`).fill(value);
}
const send = page => page.getByRole('button', { name: letterCopy.send }).click();
const visible = locator => locator.evaluate(element => {
  const box = element.getBoundingClientRect();
  return box.height > 0 && box.top >= 0 && box.bottom <= innerHeight;
});

async function checkSending(browser, base, check) {
  const { context, page, errors, posts } = await open(browser, `${base}/contact/?topic=project-sprint`, {
    reply: () => ({ json: { ok: true, result: 'sent', fields: [] } }),
  });
  check('the Hire topic arrives chosen', await page.getByRole('radio', { name: 'Project sprint' }).isChecked());
  await send(page);
  check('an empty letter names what is missing and sends nothing', posts.length === 0
    && await page.locator('.post-error').count() === 3 && await page.evaluate(() => document.activeElement.id === 'letter-message'));
  await write(page);
  check('fixing a field clears its error', await page.locator('.post-error').count() === 0);
  const pad = page.locator('.post-signature canvas');
  await pad.scrollIntoViewIfNeeded();
  const box = await pad.boundingBox();
  await page.mouse.move(box.x + 40, box.y + 50);
  await page.mouse.down();
  await page.mouse.move(box.x + 200, box.y + 30, { steps: 12 });
  await page.mouse.up();
  await send(page);
  await page.locator('.post-flight:not([hidden])').waitFor();
  check('the letter folds up while the email address stays in view', await visible(page.locator('.post-email a')));
  const heading = page.getByRole('heading', { name: letterCopy.sentTitle });
  await heading.waitFor({ timeout: 15_000 });
  await page.waitForTimeout(100);
  check('the letter carries the words, topic and signature', posts.length === 1 && posts[0].get('message').replaceAll('\r\n', '\n') === letter.message
    && posts[0].get('topic') === 'project-sprint' && posts[0].get('website') === '' && posts[0].get('signature').startsWith('data:image/png;base64,'));
  check('the confirmation is on screen and takes focus', await visible(heading) && await heading.evaluate(item => item === document.activeElement));
  await page.getByRole('button', { name: 'Write another' }).click();
  await page.waitForFunction(() => document.activeElement.id === 'letter-message');
  check('another letter starts blank', await page.locator('#letter-message').inputValue() === '');
  check('sending runs without errors', errors.length === 0, errors.join(' | '));
  await context.close();
}

async function checkFailure(browser, base, check) {
  // No PHP runs behind the preview, so this is what a visitor sees when delivery is down.
  const { context, page } = await open(browser, `${base}/contact/`);
  await page.getByRole('radio', { name: 'Technical advisory' }).check();
  await write(page);
  await send(page);
  const fallback = page.getByRole('link', { name: 'Open my mail app' });
  await fallback.waitFor({ timeout: 15_000 });
  const link = new URL(await fallback.getAttribute('href'));
  check('a failed letter unfolds with its words kept and offers the mail app', await page.locator('#letter-message').inputValue() === letter.message
    && await page.locator('.post-paper').isVisible() && link.pathname === services.email
    && link.searchParams.get('subject') === contactTopics[2].subject && link.searchParams.get('body').includes('crop-health app'));
  await context.close();

  const busy = await open(browser, `${base}/contact/`, { reducedMotion: 'reduce', reply: count => count === 1
    ? { status: 429, json: { ok: false, result: 'busy', fields: [] } } : { status: 422, json: { ok: false, result: 'incomplete', fields: ['email'] } } });
  await write(busy.page);
  await send(busy.page);
  await busy.page.getByRole('alert').filter({ hasText: 'Too many letters' }).waitFor();
  await send(busy.page);
  await busy.page.locator('#letter-email-error').waitFor();
  check('the server’s own refusals are explained in place', await busy.page.locator('#letter-email').getAttribute('aria-invalid') === 'true'
    && await busy.page.locator('.post-flight').isHidden());
  await busy.context.close();
}

async function checkLayout(browser, base, check) {
  const url = `${base}/contact/`;
  const { context, page } = await open(browser, `${url}?topic=unrecognized`, { reducedMotion: 'reduce', timezoneId: 'Asia/Kathmandu' });
  check('unknown topics are ignored and the visitor’s time gap is shown', await page.getByRole('radio', { checked: true }).count() === 0
    && /15 min ahead/.test(await page.locator('.post-clocks').innerText()));
  await context.close();

  for (const [width, height] of [[320, 640], [390, 844], [768, 1024], [1440, 900]]) {
    const view = await open(browser, url, { viewport: { width, height } });
    check(`Contact fits ${width}×${height}`, await view.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth
      && [...document.querySelectorAll('.post-page :is(button, a, input:not([name=website]), textarea)')].every(item => {
        const box = item.getBoundingClientRect();
        return !box.width || (box.left >= 0 && box.right <= innerWidth);
      })));
    await view.context.close();
  }

  const plain = await open(browser, `${url}#letter-sent`, { javaScriptEnabled: false });
  const form = plain.page.locator('.post-letter form');
  check('without JavaScript the letter is a plain form with its own confirmation', await form.getAttribute('action') === '/api/contact.php'
    && await form.getAttribute('method') === 'post' && await plain.page.locator('.post-topics input').count() === 4
    && await plain.page.locator('#letter-sent').isVisible() && await plain.page.locator('#letter-returned').isHidden());
  const markup = await (await plain.page.request.get(url)).text();
  check('Contact has no reply promise or Hire phone number', !/reply within|business hours|working days|\+91-79-4000-1234/i.test(markup));
  await plain.context.close();
}

export async function checkContact(browser, base, check) {
  await Promise.all([checkSending, checkFailure, checkLayout].map(run => run(browser, base, check)));
}
