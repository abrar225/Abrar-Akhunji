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
  await check('Shipyard');
  // Windows rise from the dock; measure once they have arrived.
  await page.waitForTimeout(900);
  const title = active('Shipyard').locator('header.gg-titlebar');
  const box = await title.boundingBox();
  await page.mouse.move(box.x + 230, box.y + 14);
  await page.mouse.down();
  await page.mouse.move(box.x + 290, box.y + 44, { steps: 5 });
  await page.mouse.up();
  assert.ok(Math.abs((await title.boundingBox()).x - box.x - 60) < 6, 'no jump on release');
  await page.waitForTimeout(450);
  assert.ok(Math.abs((await title.boundingBox()).x - box.x - 60) < 2);
  const grip = active('Shipyard').locator('[data-grip=corner]');
  const corner = await grip.boundingBox();
  await page.mouse.move(corner.x + 6, corner.y + 6);
  await page.mouse.down();
  await page.mouse.move(corner.x + 46, corner.y + 50, { steps: 4 });
  await page.mouse.up();
  assert.ok((await title.boundingBox()).width > box.width + 30);
  await click('Maximize Shipyard');
  await click('Restore Shipyard');

  // Snapping: drag to the right edge, then pull the window free again.
  const drag = async (from, to) => {
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move((from.x + to.x) / 2, (from.y + to.y) / 2, { steps: 4 });
    await page.mouse.move(to.x, to.y, { steps: 4 });
  };
  const settled = async (name) => {
    await page.waitForTimeout(700);
    return active(name).boundingBox();
  };
  const own = await settled('Shipyard');
  await drag({ x: own.x + 260, y: own.y + 20 }, { x: 1249, y: 420 });
  await page.locator('.gg-zone').waitFor();
  await page.mouse.up();
  const half = await settled('Shipyard');
  assert.ok(half.x > 620 && half.x + half.width <= 1250 && half.width < 625, 'snapped to the right half');
  await drag({ x: half.x + 200, y: half.y + 20 }, { x: 500, y: 200 });
  await page.mouse.up();
  const freed = await settled('Shipyard');
  assert.ok(Math.abs(freed.width - own.width) < 2 && freed.x < 500, 'a snapped window returns to its own size');
  await page.keyboard.press('Control+Alt+ArrowLeft');
  assert.ok(Math.abs((await settled('Shipyard')).x - 10) < 2, 'snaps left from the keyboard');

  // Overview: every open window becomes a tile, and picking one brings it forward.
  await open('Helm');
  await check('Helm');
  await page.keyboard.press('Control+Alt+o');
  const tile = button('Show Shipyard');
  await tile.waitFor();
  await page.waitForTimeout(700);
  const [first, second] = [await tile.boundingBox(), await button('Show Helm').boundingBox()];
  assert.ok(first.x + first.width <= second.x || first.y + first.height <= second.y, 'tiles do not overlap');
  assert.ok(await page.locator('.gg-window[aria-label=Helm]').evaluate((node) => node.inert), 'windows rest during the overview');
  await tile.click();
  await check('Shipyard');
  assert.equal(await page.locator('.gg-overview').count(), 0);

  // The bay follows its slider, and the desktop turns dark with it.
  await click('Controls');
  await page.locator('.gg-popover').getByLabel(/^Time of day/).fill('13');
  await page.locator('.gg-os[data-tone=day]').waitFor();
  await page.locator('.gg-popover').getByLabel(/^Time of day/).fill('22');
  await page.locator('.gg-os[data-tone=night]').waitFor();
  await click('Follow Ahmedabad time');
  await click('Dismiss');
  await open('Ferry');
  await check('Ferry');
  await active('Ferry')
    .getByRole('button', { name: /^Work$/ })
    .click();
  await page.frameLocator('.gg-browser iframe').locator('.patch-work-page').waitFor();
  await click('Remove bookmark');
  await click('Add bookmark');
  await click('Back');
  await click('Forward');
  await click('New tab');
  await click('History');
  assert.ok((await active('Ferry').getByText('Work', { exact: true }).count()) >= 1);
  await click('Close tab 2');
  await click('Close Ferry');
  await open('Passport');
  await click('Education');
  await active('Passport').getByRole('heading', { name: 'Education' }).waitFor();
  await open('Engine Room');
  const term = page.locator('#gg-term-in');
  await term.fill('open fixo-flow');
  await term.press('Enter');
  await active('Shipyard').getByRole('heading', { name: 'Fixo Flow' }).waitFor();
  await open('Engine Room');
  await term.fill('vinyl');
  await term.press('Enter');
  await check('Pier Radio');
  assert.equal(await active('Pier Radio').locator('ol button').count(), 6);
  const playlist = async () =>
    new URL(await active('Pier Radio').locator('iframe').getAttribute('src')).searchParams
      .get('playlist')
      .split(',');
  assert.equal((await playlist())[0], 'Dk9GpFAYZks');
  await click('Next track');
  assert.equal((await playlist())[0], '0HWSvhNq0iU');
  await click('Next track');
  assert.match(
    await active('Pier Radio').getByRole('link', { name: 'Watch Still on YouTube' }).getAttribute('href'),
    /tVPD5XXdp94/,
  );
  assert.equal(await active('Pier Radio').locator('iframe').count(), 0);
  await click('Shorts');
  assert.equal(await active('Pier Radio').locator('ol button').count(), 24);
  await click('My Inspirations');
  assert.match(await active('Pier Radio').locator('iframe').getAttribute('src'), /6yTISEkX5TbyRHy4Zwa4iA/);
  await click('Workspace Ambient');
  await page.waitForFunction(() => document.querySelector('.gg-music audio')?.readyState > 0);
  assert.equal(await active('Pier Radio').locator('iframe').count(), 0);
  await click('Close Pier Radio');
  await open('Boardwalk');
  await check('Boardwalk');
  for (const game of ['Skyward', 'Fogline', 'Desk Circuit', 'Neural Defense']) assert.equal(await button(`Play ${game}`).count(), 1);
  await click('Play Skyward');
  await page.locator('.play[data-stage=menu]').waitFor();
  assert.notEqual(await page.locator('.gg-os').getAttribute('inert'), null);
  await click('Close Skyward');
  await page.locator('.play').waitFor({ state: 'detached' });
  await open('Gull Post');
  await check('Gull Post');
  await page.getByLabel('Message', { exact: true }).fill('Draft across rotation');
  for (const size of [
    [390, 844],
    [844, 390],
    [320, 680],
  ]) {
    await page.setViewportSize({ width: size[0], height: size[1] });
    assert.equal(await page.getByLabel('Message', { exact: true }).inputValue(), 'Draft across rotation');
    await page.waitForFunction((width) => {
      const { left, right } = document.querySelector('.gg-window[data-active=true]').getBoundingClientRect();
      return left >= 0 && right <= width + 1;
    }, size[0]);
  }
  await page.setViewportSize({ width: 943, height: 863 });
  await page.route('**/push-in.mp4', (route) => route.abort());
  await page.goto(base + '/setup/');
  await page.locator('.studio-options button').first().click();
  await click('Mac mini specifications');
  await check('Helm');
  await click('Back to room');
  await click('Play Strick9');
  await check('Pier Radio');
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
      return type.startsWith('webgl') ? null : original.call(this, type, ...rest);
    };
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
  await check('Shipyard');
  await page.locator('.gg-wallpaper[data-still]').waitFor();
  assert.deepEqual(errors, []);
  console.log(engine, 'App, window, rotation and fallback checks passed');
} finally {
  await browser.close();
}
