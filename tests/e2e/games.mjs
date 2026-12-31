import { chromium } from 'playwright';
import assert from 'node:assert/strict';

const base = process.env.PORTFOLIO_TEST_URL || 'http://127.0.0.1:4188';
const only = process.argv[2];
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'] });
const errors = [];

async function open(title, options = {}) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 760 }, ...options });
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  page.on('pageerror', (error) => errors.push(`${title}: ${error.message}`));
  await page.goto(base + '/setup/?os=1');
  await page.getByRole('button', { name: 'Open Boardwalk', exact: true }).click();
  await page.getByRole('button', { name: `Play ${title}`, exact: true }).click();
  await stage(page, 'menu');
  /** Reaches the running game, to set up a moment or read the score. */
  const session = (run, value) => page.evaluate(`(${run})(document.querySelector('.play > canvas').session, ${JSON.stringify(value ?? null)})`);
  return { page, context, session };
}
const stage = (page, name) => page.locator(`.play[data-stage=${name}]`).waitFor();
const saved = (page, id) => page.evaluate((key) => JSON.parse(localStorage.getItem(key)), `abrar.games.${id}`);

const checks = {
  async sky() {
    const { page, context, session } = await open('Skyward');
    assert.equal(await page.locator('.play-choices button:enabled').count(), 1, 'later worlds start locked');
    await page.keyboard.press('Enter');
    await stage(page, 'playing');
    await page.keyboard.down('ArrowRight');
    await page.waitForFunction(() => document.querySelector('.play > canvas').session.peek().player.x > 260);
    await page.keyboard.up('ArrowRight');
    await page.keyboard.press('Space');
    await page.waitForFunction(() => document.querySelector('.play > canvas').session.peek().player.vy < 0);
    await page.keyboard.press('p');
    await stage(page, 'paused');
    const still = await session((game) => game.peek().time);
    await page.waitForTimeout(250);
    assert.equal(await session((game) => game.peek().time), still, 'pause stops the clock');
    await page.keyboard.press('Escape');
    await stage(page, 'playing');
    await page.evaluate(() => window.dispatchEvent(new Event('blur')));
    await stage(page, 'paused');
    await page.getByRole('button', { name: 'Keep playing' }).click();
    // Finish the world: one project found, one hit left on the boss.
    await session((game) => { const run = game.peek(); run.player.x = (run.level.arena.from + 4) * 48; run.tokens.push('gourmetgo'); });
    await page.waitForFunction(() => document.querySelector('.play > canvas').session.peek().boss);
    await session((game) => { const run = game.peek(); Object.assign(run.boss, { hp: 0.4, safe: 0 }); Object.assign(run.player, { x: run.boss.x + 45, y: run.boss.y - 90, vy: 300, safe: 9 }); });
    await stage(page, 'over');
    const save = await saved(page, 'sky');
    assert.equal(save.unlocked, 2);
    assert.equal(save.found.length, 1);
    await page.getByRole('button', { name: 'All worlds' }).click();
    await stage(page, 'menu');
    assert.equal(await page.locator('.play-choices button:enabled').count(), 2);
    await page.keyboard.press('Escape');
    await page.locator('.play').waitFor({ state: 'detached' });
    assert.equal(await page.locator('.gg-os').getAttribute('inert'), null, 'the desktop works again');
    await context.close();
  },
  async island() {
    const { page, context, session } = await open('Fogline');
    assert.deepEqual(await page.locator('.play-choices strong').allTextContents(), ['Easy', 'Medium', 'Hard']);
    assert.match(await page.evaluate(() => document.activeElement.textContent), /^Easy/, 'a first visit starts on easy');
    await page.getByRole('button', { name: /^Medium/ }).click();
    await stage(page, 'playing');
    await page.waitForTimeout(500);
    await page.keyboard.press('Space');
    await page.waitForFunction(() => document.querySelector('.play > canvas').session.peek().player.mode === 'glide');
    await page.keyboard.down('Space');
    await page.waitForFunction(() => document.querySelector('.play > canvas').session.peek().player.mode === 'foot');
    await page.keyboard.up('Space');
    await page.locator('.isle-guns').getByText('Pistol').waitFor();
    const ammo = await session((game) => game.peek().player.ammo);
    await page.keyboard.down('Enter');
    await page.waitForFunction((full) => document.querySelector('.play > canvas').session.peek().player.ammo < full, ammo);
    await page.keyboard.up('Enter');
    for (const [key, stance] of [['c', 'crouch'], ['z', 'prone'], ['z', 'stand']]) {
      await page.keyboard.press(key);
      await page.waitForFunction((want) => document.querySelector('.play > canvas').session.peek().player.stance === want, stance);
    }
    await page.keyboard.press('m');
    await page.locator('.isle[data-map]').waitFor();
    await page.keyboard.press('m');
    // Let the player's side play itself to the end at full speed.
    await session((game) => { const match = game.peek(); match.player.bot = true; while (!match.over && match.player.alive) match.step({}, 1 / 60); });
    await stage(page, 'over');
    const save = await saved(page, 'island');
    assert.equal(save.matches, 1);
    assert.equal(save.difficulty, 'normal', 'the difficulty is remembered');
    await context.close();
  },
  async circuit() {
    const { page, context, session } = await open('Desk Circuit');
    assert.equal(await page.getByRole('radio', { name: 'Easy', exact: true }).getAttribute('aria-checked'), 'true', 'a first visit starts on easy');
    await page.getByRole('radio', { name: 'Hard', exact: true }).click();
    await page.getByRole('radio', { name: 'Time trial' }).click();
    await page.getByRole('button', { name: /First Coffee/ }).click();
    await stage(page, 'playing');
    assert.equal(await session((game) => game.peek().cars.length), 1);
    assert.equal(await session((game) => game.peek().tier), 3);
    await page.keyboard.down('ArrowUp');
    await page.waitForFunction(() => document.querySelector('.play > canvas').session.peek().player.v > 12);
    await page.keyboard.up('ArrowUp');
    await page.keyboard.down('ArrowDown');
    await page.waitForFunction(() => document.querySelector('.play > canvas').session.peek().player.v < -3 && Number(document.querySelector('.race-kmh').textContent) > 10);
    await page.keyboard.up('ArrowDown');
    await session((game) => { const race = game.peek(); race.player.bot = true; while (!race.over) race.step({}, 1 / 60); });
    await stage(page, 'over');
    const { ghosts } = await saved(page, 'circuit');
    assert.ok(ghosts.morning.time > 8 && ghosts.morning.trail.length > 80, 'the best lap becomes a ghost');
    await page.getByRole('button', { name: 'Race again' }).click();
    await page.waitForFunction(() => document.querySelector('.play > canvas').session.peek().shade(), null, { timeout: 9000 });
    await context.close();
  },
  async neural() {
    const { page, context, session } = await open('Neural Defense');
    await page.getByRole('button', { name: /Perceptron/ }).click();
    await stage(page, 'playing');
    await page.keyboard.press('1');
    await page.waitForTimeout(80);
    await page.keyboard.press('1');
    await page.waitForTimeout(80);
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => document.querySelector('.play > canvas').session.peek().towers.length === 1);
    await page.keyboard.press('Enter');
    await page.getByRole('button', { name: /^Upgrade for/ }).click();
    assert.equal(await session((game) => game.peek().towers[0].level), 1);
    await page.getByRole('button', { name: /^Sell for/ }).click();
    assert.equal(await session((game) => game.peek().towers.length), 0);
    await page.getByRole('button', { name: 'Start epoch 1' }).click();
    await page.waitForFunction(() => document.querySelector('.play > canvas').session.peek().pests.length > 0);
    await session((game) => { const net = game.peek(); while (net.state === 'play') { net.begin(); net.step(1 / 60); } });
    await stage(page, 'over');
    await page.getByRole('heading', { name: 'Training failed' }).waitFor();
    await context.close();
  },
  async phone() {
    for (const [title, start, action] of [['Skyward', /Low Cloud/, 'right'], ['Fogline', /^Easy/, 'jump'], ['Desk Circuit', /First Coffee/, 'drift'], ['Neural Defense', /Perceptron/, null]]) {
      const { page, context } = await open(title, { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
      await page.getByRole('button', { name: start }).tap();
      await stage(page, 'playing');
      if (action) assert.ok(await page.locator(`.play-touch [data-action=${action}]`).isVisible(), `${title} has touch buttons`);
      else await page.locator('.net-tray').waitFor();
      const outside = await page.evaluate(() => [...document.querySelectorAll('.play button')].filter((node) => { const box = node.getBoundingClientRect(); return box.width && (box.left < 0 || box.right > innerWidth + 1 || box.bottom > innerHeight + 1); }).map((node) => node.textContent || node.ariaLabel));
      assert.deepEqual(outside, [], `${title} keeps its buttons on screen`);
      await page.setViewportSize({ width: 844, height: 390 });
      await page.waitForFunction(() => { const canvas = document.querySelector('.play > canvas'); return canvas.clientWidth === 844 && canvas.width >= 844 * 0.8; });
      await context.close();
    }
  },
  async limits() {
    // No WebGL: the 3D games explain themselves, and leaving still works.
    const context = await browser.newContext({ viewport: { width: 1280, height: 760 }, reducedMotion: 'reduce' });
    await context.addInitScript(() => {
      const original = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (type, ...rest) { return type.startsWith('webgl') ? null : original.call(this, type, ...rest); };
      Storage.prototype.setItem = () => { throw new Error('Storage is full'); };
    });
    const page = await context.newPage();
    page.setDefaultTimeout(12000);
    await page.goto(base + '/setup/?os=1');
    await page.getByRole('button', { name: 'Open Boardwalk', exact: true }).click();
    await page.getByRole('button', { name: 'Play Desk Circuit', exact: true }).click();
    await stage(page, 'failed');
    await page.getByRole('button', { name: 'Back to Boardwalk' }).click();
    await page.getByRole('button', { name: 'Play Skyward', exact: true }).click();
    await stage(page, 'menu');
    await page.keyboard.press('Enter');
    await stage(page, 'playing');
    await context.close();
  },
};

try {
  for (const [name, check] of Object.entries(checks)) {
    if (only && only !== name) continue;
    await check();
    console.log(name, 'OK');
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
