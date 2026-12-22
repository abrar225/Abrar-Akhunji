import { chromium, webkit, firefox } from 'playwright';
import assert from 'node:assert/strict';

const base = process.env.PORTFOLIO_TEST_URL || 'http://127.0.0.1:4188';
const engine = process.env.STUDIO_ENGINE || 'chromium';
const browser = await { chromium, webkit, firefox }[engine].launch(
  engine === 'chromium' ? { channel: 'chrome', args: ['--enable-unsafe-swiftshader'] } : {},
);
const errors = [];
const page = await browser.newPage({ viewport: { width: 1250, height: 850 } });
page.setDefaultTimeout(9000);
page.on('pageerror', (e) => {
  errors.push(e.message);
  console.error(e.message);
});
const button = (name) => page.getByRole('button', { name, exact: true });
const click = async (name) => button(name).click();
const open = async (name) => click('Open ' + name);
const active = (name) => page.locator('.gg-window[data-active=true][aria-label="' + name + '"]');
const check = async (name) => {
  await active(name).waitFor();
  console.log(name, 'OK');
};
try {
  await page.goto(base + '/setup/?os=1');
  await check('Finder');
  const title = active('Finder').locator('header.gg-titlebar');
  const box = await title.boundingBox();
  await page.mouse.move(box.x + 230, box.y + 14);
  await page.mouse.down();
  await page.mouse.move(box.x + 290, box.y + 44, { steps: 5 });
  await page.mouse.up();
  assert.ok(Math.abs((await title.boundingBox()).x - box.x - 60) < 2);
  const grip = active('Finder').locator('.gg-resize-handle');
  const corner = await grip.boundingBox();
  await page.mouse.move(corner.x + 6, corner.y + 6);
  await page.mouse.down();
  await page.mouse.move(corner.x + 46, corner.y + 50, { steps: 4 });
  await page.mouse.up();
  assert.ok((await title.boundingBox()).width > box.width + 30);
  await click('Maximize Finder');
  await click('Restore Finder');
  await open('Safari');
  await check('Safari');
  await active('Safari')
    .getByRole('button', { name: /^Work$/ })
    .click();
  await page.frameLocator('.gg-browser iframe').locator('.patch-work-page').waitFor();
  await click('Remove bookmark');
  await click('Add bookmark');
  await click('Back');
  await click('Forward');
  await click('New tab');
  await click('History');
  assert.ok((await active('Safari').getByText('Work', { exact: true }).count()) >= 1);
  await click('Close tab 2');
  await click('Close Safari');
  await open('Preview');
  await click('Education');
  await active('Preview').getByRole('heading', { name: 'Education' }).waitFor();
  await open('Terminal');
  const term = page.locator('#gg-term-in');
  await term.fill('open fixo-flow');
  await term.press('Enter');
  await active('Finder').getByRole('heading', { name: 'Fixo Flow' }).waitFor();
  await open('Terminal');
  await term.fill('vinyl');
  await term.press('Enter');
  await check('Music');
  assert.equal(await active('Music').locator('ol button').count(), 6);
  const playlist = async () =>
    new URL(await active('Music').locator('iframe').getAttribute('src')).searchParams
      .get('playlist')
      .split(',');
  assert.equal((await playlist())[0], 'Dk9GpFAYZks');
  await click('Next track');
  assert.equal((await playlist())[0], '0HWSvhNq0iU');
  await click('Next track');
  assert.match(
    await active('Music').getByRole('link', { name: 'Watch Still on YouTube' }).getAttribute('href'),
    /tVPD5XXdp94/,
  );
  assert.equal(await active('Music').locator('iframe').count(), 0);
  await click('Shorts');
  assert.equal(await active('Music').locator('ol button').count(), 24);
  await click('My Inspirations');
  assert.match(await active('Music').locator('iframe').getAttribute('src'), /6yTISEkX5TbyRHy4Zwa4iA/);
  await click('Workspace Ambient');
  await page.waitForFunction(() => document.querySelector('.gg-music audio')?.readyState > 0);
  assert.equal(await active('Music').locator('iframe').count(), 0);
  await click('Close Music');
  await open('Arcade');
  await check('Arcade');
  await click('Flag mode');
  await button('Hidden tile').first().click();
  assert.equal(await button('Flagged').count(), 1);
  await click('Terminal Snake');
  await click('Start');
  await page.waitForFunction(() => Number(document.querySelector('.gg-game-bar strong')?.textContent) > 0);
  await click('Up');
  await click('Minimize Arcade');
  const board = await page.locator('.gg-snake').innerHTML();
  await page.waitForTimeout(350);
  assert.equal(await page.locator('.gg-snake').innerHTML(), board);
  await open('Arcade');
  await click('Token Typer');
  await page.locator('.gg-typer-input').fill('l');
  await page.locator('.gg-typer-input').fill(await page.locator('.gg-typer-target').textContent());
  await active('Arcade')
    .getByText(/Exact match/)
    .waitFor();
  await click('Signal Mines');
  assert.equal(await button('Flagged').count(), 1);
  await click('App switcher');
  await page.locator('.gg-popover button').filter({ hasText: 'Mail' }).click();
  await check('Mail');
  await page.getByLabel('Message', { exact: true }).fill('Draft across rotation');
  for (const size of [
    [390, 844],
    [844, 390],
    [320, 680],
  ]) {
    await page.setViewportSize({ width: size[0], height: size[1] });
    assert.equal(await page.getByLabel('Message', { exact: true }).inputValue(), 'Draft across rotation');
    const bounds = await active('Mail').boundingBox();
    assert.ok(bounds.x >= 0 && bounds.x + bounds.width <= size[0] + 1);
  }
  await page.setViewportSize({ width: 943, height: 863 });
  await page.route('**/push-in.mp4', (route) => route.abort());
  await page.goto(base + '/setup/');
  await page.locator('.studio-options button').first().click();
  await click('Mac mini specifications');
  await check('System Settings');
  await click('Back to room');
  await click('Play Strick9 in Music');
  await check('Music');
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw new Error('Storage unavailable');
      },
    });
  });
  await page.route('**/room.glb', (route) => route.abort());
  await page.goto(base + '/setup/');
  await page.locator('.studio-options button').first().click();
  await click('Enter Golden Gate');
  await check('Finder');
  assert.deepEqual(errors, []);
  console.log(engine, 'App, window, rotation and fallback checks passed');
} finally {
  await browser.close();
}
