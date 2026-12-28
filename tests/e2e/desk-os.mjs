import { chromium, webkit, firefox } from 'playwright';
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
const base = process.env.PORTFOLIO_TEST_URL || 'http://127.0.0.1:4188';
const engine = process.env.STUDIO_ENGINE || 'chromium';
const browser = await { chromium, webkit, firefox }[engine].launch(
  engine === 'chromium' ? { channel: 'chrome', args: ['--enable-unsafe-swiftshader'] } : {},
);
const capture = process.env.PORTFOLIO_CAPTURE_DIR;
if (capture) mkdirSync(capture, { recursive: true });
try {
  for (const width of [943, 390, 1440]) {
    const page = await browser.newPage({
      viewport: { width, height: 863 },
      hasTouch: width < 500,
      reducedMotion: width === 1440 ? 'no-preference' : 'reduce',
    });
    const errors = [];
    page.on('pageerror', (e) => {
      errors.push(e.message);
      console.log(e.message);
    });
    page.on('console', (m) => {
      if (m.type() === 'error') console.log('console', m.text().slice(0, 220));
    });
    page.setDefaultTimeout(9000);
    const snap = async (name) => {
      if (capture) await page.screenshot({ path: capture + '/' + name + width + '.png' });
    };
    const button = (name) => page.getByRole('button', { name, exact: true });
    const click = async (name) => button(name).click();
    const phase = async (name) => page.locator('[data-phase="' + name + '"]').waitFor();
    try {
      await page.goto(base + '/#about-me');
      const mac = page.locator('.desk-object[data-object=tools]');
      await mac.waitFor();
      await page.locator('#about-me').evaluate((el) => el.scrollIntoView({ block: 'center' }));
      await snap('home');
      assert.equal(await page.locator('.desk-object').count(), 7);
      await click('Tidy');
      await page.locator('[data-layout=tidy]').waitFor();
      await click('Scatter');
      await mac.click();
      await phase('choice');
      await page.locator('.studio-screen[style]').waitFor();
      await page.locator('.studio-photo').evaluate((image) => image.decode());
      const recommended = page.locator('.studio-options button').filter({ hasText: 'Recommended' });
      assert.match(await recommended.innerText(), width === 1440 ? /Cinematic/ : /Instant/);
      await snap('choice');
      const mode = width === 390 ? 'Instant' : 'Cinematic';
      await page.locator('.studio-options button').filter({ hasText: mode }).click();
      await phase('room');
      await page.locator('.studio-screen[style]').waitFor();
      if (mode === 'Cinematic' && engine === 'chromium') await page.locator('.studio-projection').waitFor();
      await page.waitForTimeout(450);
      await snap('room');
      const target = button('Enter Golden Gate');
      if (mode === 'Cinematic' && engine === 'chromium') {
        await page.mouse.move(width * 0.12, 460);
        await page.waitForTimeout(550);
        const previous = await target.boundingBox();
        await page.mouse.move(width * 0.88, 460);
        await page.waitForTimeout(550);
        // The camera may still be easing, so read both boxes in the same moment.
        const { hit, panel } = await target.evaluate((node) => {
          const box = (element) => {
            const { x, y, width, height } = element.getBoundingClientRect();
            return { x, y, width, height };
          };
          return { hit: box(node), panel: box(document.querySelector('.studio-screen')) };
        });
        assert.ok(Math.abs(hit.x - previous.x) > 2);
        for (const key in hit) assert.ok(Math.abs(hit[key] - panel[key]) < 1, 'Hit target ' + key);
      }
      if (width === 390) await target.tap();
      else await target.click();
      if (mode === 'Cinematic' && engine === 'chromium') {
        await phase('moving');
        await page.waitForFunction(() => document.querySelector('.studio-scene video')?.currentTime >= 0.7);
        await page.waitForFunction(() => document.querySelector('.studio-take')?.width === 1152);
        await snap('camera');
        // The zoom lasts half a second, so look for it on every frame.
        await page.waitForFunction(() => document.querySelector('[data-phase=zoom], [data-phase=desktop]'));
      }
      await phase('desktop');
      assert.deepEqual(await page.locator('.gg-os').boundingBox(), { x: 0, y: 0, width, height: 863 });
      await snap('desktop');
      console.log(width, 'desktop ready');
      for (const app of [
        'Ferry',
        'Viewfinder',
        'Pier Radio',
        'Engine Room',
        'Fog Notes',
        'Passport',
        'Boardwalk',
        'Helm',
        'Gull Post',
        'Shipyard',
      ]) {
        await click('Open ' + app);
        await page.locator('.gg-window[data-active=true][aria-label="' + app + '"]').waitFor();
        if (['Pier Radio', 'Ferry', 'Boardwalk', 'Gull Post'].includes(app)) await snap(app);
      }
      await click('Open Gull Post');
      await page.getByLabel('Message', { exact: true }).fill('Hello & hi');
      assert.match(
        await page.getByRole('link', { name: 'Open email app' }).getAttribute('href'),
        /Hello%20%26%20hi/,
      );
      await page.getByLabel('Message', { exact: true }).fill('Golden Gate');
      await click('Minimize Gull Post');
      await page.locator('.gg-window[aria-label="Gull Post"]').waitFor({ state: 'hidden' });
      await click('Open Gull Post');
      await click('Back to room');
      if (mode === 'Cinematic' && engine === 'chromium') {
        await phase('returning');
        await page.waitForFunction(() => document.querySelector('.studio-take')?.width === 1152);
      }
      await phase('room');
      await click('Open Golden Gate');
      await phase('desktop');
      assert.equal(await page.getByLabel('Message', { exact: true }).inputValue(), 'Golden Gate');
      await click('Search');
      const search = page.getByRole('textbox', { name: 'Search apps, projects and articles' });
      await search.fill('PacketLark');
      await search.press('Enter');
      await page.locator('.gg-window[data-active=true] h2').filter({ hasText: 'PacketLark' }).waitFor();
      await click('Controls');
      await page.getByLabel('Instant entry').check();
      await click('Dismiss');
      await click('Notices');
      await click('Clear notices');
      await click('Dismiss');
      await click('Portfolio');
      await mac.waitFor();
      assert.equal(new URL(page.url()).hash, '#about-me');
      await mac.click();
      await phase('room');
      await page.reload();
      await phase('room');
      await click('Enter Golden Gate');
      await phase('desktop');
      assert.equal(await page.locator('.studio-scene video').count(), 0);
      assert.deepEqual(errors, []);
      console.log(width, 'OK');
    } catch (e) {
      await snap('failure');
      throw e;
    } finally {
      await page.close();
    }
  }
} finally {
  await browser.close();
}
