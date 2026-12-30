/** One visitor with a mouse, and the questions the checks below ask about the cursor. */
async function openPage(browser, base) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  const { mouse } = page;
  const cursor = page.locator('.patch-global-cursor');
  const pause = length => page.waitForTimeout(length);
  const state = () => cursor.evaluate(node => ({ ...node.dataset, word: node.dataset.label === 'true' ? node.querySelector('b').textContent : '' }));
  const drawn = selector => page.locator(selector).first().evaluate(node => {
    const { cursor: value } = getComputedStyle(node);
    return value.includes('url(') ? 'dart' : value;
  });
  const waitFor = (test, wanted, timeout) => page.waitForFunction(test, wanted, { timeout }).then(() => true, () => false);
  const reads = (mood, timeout = 2500) => waitFor(wanted => document.querySelector('.patch-global-cursor')?.dataset.mood === wanted, mood, timeout);
  const says = word => waitFor(wanted => document.querySelector('.patch-global-cursor b')?.textContent === wanted, word, 5000);
  const over = async (path, selector) => {
    if (path) await page.goto(`${base}${path}`);
    await cursor.waitFor({ state: 'attached' });
    await pause(900);
    const target = page.locator(selector).first();
    await target.scrollIntoViewIfNeeded();
    await pause(500);
    const box = await target.boundingBox();
    const spot = { x: box.x + box.width / 2, y: box.y + Math.min(box.height / 2, 300) };
    await mouse.move(spot.x - 8, spot.y);
    await mouse.move(spot.x, spot.y, { steps: 3 });
    await pause(160);
    return spot;
  };
  return { context, page, mouse, pause, state, drawn, reads, says, over };
}

async function checkMoods(browser, base, check, capture) {
  const { context, page, mouse, pause, state, drawn, reads, over } = await openPage(browser, base);
  const circle = async ({ x, y }, turns = 3, radius = 55) => {
    for (let index = 0; index <= turns * 22; index++) {
      const angle = index / 22 * 2 * Math.PI;
      await mouse.move(x + Math.cos(angle) * radius, y + Math.sin(angle) * radius);
      await pause(14);
    }
  };

  await over('/', '.sky-project-card[aria-current]');
  const card = await state();
  check('the cursor says View over a project', card.visible === 'true' && card.word === 'View' && card.preview === 'false', JSON.stringify(card));
  check('lingering over a project reads as curious', await reads('curious'));
  await capture(page, 'curious');
  await mouse.wheel(0, 1000);
  await pause(900);
  const scrolled = await state();
  check('scrolling away clears the word and the mood', scrolled.word === '' && scrolled.mood === 'calm', JSON.stringify(scrolled));

  await page.goto(`${base}/`);
  await page.locator('.sky-hero[data-intro="off"]').waitFor();
  const sky = { x: 1080, y: 440 };
  await mouse.move(sky.x, sky.y);
  await circle(sky);
  check('circles over the sky read as playful', await reads('playful', 600), JSON.stringify(await state()));
  await capture(page, 'playful');
  await mouse.move(sky.x, sky.y, { steps: 6 });
  await reads('calm', 4000);
  for (let count = 0; count < 4; count++) { await mouse.down(); await mouse.up(); await pause(170); }
  check('pressing where nothing happens reads as frustrated', await reads('frustrated', 900), JSON.stringify(await state()));
  await capture(page, 'frustrated');
  check('the storm passes by itself', await reads('calm', 6000));
  await capture(page, 'after');

  const link = await over(null, '.sky-actions a:last-child');
  for (let count = 0; count < 16 && (await state()).mood !== 'unsure'; count++) {
    await mouse.move(link.x + (count % 2 ? 14 : -14), link.y + (count % 3 - 1) * 5, { steps: 4 });
    await pause(140);
  }
  check('hovering near a link without pressing reads as unsure', (await state()).mood === 'unsure', JSON.stringify(await state()));
  await capture(page, 'unsure');

  await mouse.move(sky.x, sky.y, { steps: 5 });
  for (const direction of [1, -1, 1, -1, 1]) {
    for (let count = 0; count < 6; count++) { await mouse.wheel(0, direction * 260); await pause(55); }
    await pause(420);
  }
  check('scrolling back and forth reads as lost', await reads('lost', 1200), JSON.stringify(await state()));
  await capture(page, 'lost');

  check('links and open sky show the dart', await drawn('.patch-primary a') === 'dart' && await drawn('.patch-shell') === 'dart');
  const next = await over(null, '.sky-project-nav button:last-child');
  for (let count = 0; count < 5; count++) { await mouse.click(next.x, next.y); await pause(150); }
  check('pressing a working button quickly is not frustration', (await state()).mood !== 'frustrated' && (await state()).visible === 'true', JSON.stringify(await state()));

  await context.close();
}

async function checkSpiral(browser, base, check) {
  const { context, page, mouse, state, says } = await openPage(browser, base);
  await page.goto(`${base}/work/`);
  await page.locator('.patch-work-page[data-view="spiral"]').waitFor();
  await page.locator('.work-dock button[aria-label="Pause rotation"]').click();
  await mouse.move(720, 400);
  await mouse.move(790, 450, { steps: 4 });
  check('the front project on the spiral says Open', await says('Open'), JSON.stringify(await state()));
  await mouse.move(560, 700, { steps: 6 });
  check('the rest of the spiral says Drag', await says('Drag'), JSON.stringify(await state()));
  await context.close();
}

async function checkQuietPlaces(browser, base, check, article) {
  const { context, state, drawn, over } = await openPage(browser, base);
  await over('/contact/', '#letter-message');
  check('the cursor leaves writing alone', (await state()).visible !== 'true' && await drawn('#letter-message') === 'auto');
  await over(`/blog/${article}/`, '.reader-content p');
  check('the cursor leaves reading alone', (await state()).visible !== 'true' && await drawn('.reader-content p') === 'auto');
  await context.close();
}

async function checkTouch(browser, base, check) {
  const touch = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const phone = await touch.newPage();
  await phone.goto(`${base}/hire/`);
  await phone.waitForTimeout(600);
  check('touch devices have no custom cursor', await phone.locator('.patch-global-cursor').count() === 0
    && await phone.locator('html[data-dart]').count() === 0);
  await touch.close();
}

/** The dart points exactly, its weather follows the mood, and it all stays quiet on reading and writing. */
export async function checkCursor(browser, base, check, article, capture = async () => {}) {
  await Promise.all([
    checkMoods(browser, base, check, capture), checkSpiral(browser, base, check),
    checkQuietPlaces(browser, base, check, article), checkTouch(browser, base, check),
  ]);
}
