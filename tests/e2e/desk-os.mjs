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
        const hit = await target.boundingBox();
        const panel = await page.locator('.studio-screen').boundingBox();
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
        await phase('zoom');
      }
      await phase('desktop');
      assert.deepEqual(await page.locator('.gg-os').boundingBox(), { x: 0, y: 0, width, height: 863 });
      await snap('desktop');
      console.log(width, 'desktop ready');
      for (const app of [
        'Safari',
        'Photos',
        'Music',
        'Terminal',
        'Notes',
        'Preview',
        'Arcade',
        'System Settings',
        'Mail',
        'Finder',
      ]) {
        await click('Open ' + app);
        await page.locator('.gg-window[data-active=true][aria-label="' + app + '"]').waitFor();
        if (['Music', 'Safari', 'Arcade', 'Mail'].includes(app)) await snap(app);
      }
      await click('Open Mail');
      await page.getByLabel('Subject', { exact: true }).fill('Hello & hi');
      await page.getByLabel('Message', { exact: true }).fill('Golden Gate');
      assert.match(
        await page.getByRole('link', { name: 'Open email app' }).getAttribute('href'),
        /Hello%20%26%20hi/,
      );
      await click('Minimize Mail');
      await click('Open Mail');
      await click('Back to room');
      if (mode === 'Cinematic' && engine === 'chromium') {
        await phase('returning');
        await page.waitForFunction(() => document.querySelector('.studio-take')?.width === 1152);
      }
      await phase('room');
      await click('Open Golden Gate');
      await phase('desktop');
      assert.equal(await page.getByLabel('Message', { exact: true }).inputValue(), 'Golden Gate');
      await click('Spotlight');
      const search = page.getByRole('textbox', { name: 'Search or Ask' });
      await search.fill('PacketLark');
      await search.press('Enter');
      await page.locator('.gg-window[data-active=true] h2').filter({ hasText: 'PacketLark' }).waitFor();
      await click('Control Center');
      await page.getByLabel('Instant entry').check();
      await click('Dismiss');
      await click('Notification Center');
      await click('Clear notifications');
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
