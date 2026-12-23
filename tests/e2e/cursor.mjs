/** The cursor speaks on work, stays quiet on reading and writing, and only exists for a mouse. */
export async function checkCursor(browser, base, check, article) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  const cursor = page.locator('.patch-global-cursor');
  const over = async (path, selector) => {
    if (path) await page.goto(`${base}${path}`);
    const target = page.locator(selector).first();
    await target.scrollIntoViewIfNeeded();
    await page.waitForTimeout(900);
    const box = await target.boundingBox();
    await page.mouse.move(box.x + box.width / 2 - 8, box.y + Math.min(box.height / 2, 300));
    await page.mouse.move(box.x + box.width / 2, box.y + Math.min(box.height / 2, 300), { steps: 3 });
    await page.waitForTimeout(120);
    return cursor.evaluate(node => ({ ...node.dataset, word: node.dataset.label === 'true' ? node.querySelector('b').textContent : '' }));
  };

  const project = await over('/hire/', '.fly-proofs a');
  check('the cursor says View over a project', project.visible === 'true' && project.word === 'View' && project.preview === 'false', JSON.stringify(project));
  const button = await over(null, '.fly-hero .fly-button');
  check('ordinary links only widen the ring', button.action === 'true' && button.word === '');
  const orbit = await over('/work/', '.work-spiral');
  check('the cursor says Drag over the project spiral', orbit.word === 'Drag', JSON.stringify(orbit));
  const field = await over('/contact/', '#letter-message');
  check('the cursor leaves writing alone', field.visible === 'false');
  const reading = await over(`/blog/${article}/`, '.reader-content p');
  check('the cursor leaves reading alone', reading.visible !== 'true');
  await context.close();

  const touch = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const phone = await touch.newPage();
  await phone.goto(`${base}/hire/`);
  await phone.waitForTimeout(600);
  check('touch devices have no custom cursor', await phone.locator('.patch-global-cursor').count() === 0);
  await touch.close();
}
