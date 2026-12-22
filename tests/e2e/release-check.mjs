import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import versions from '../../versions/manifest.json' with { type: 'json' };

const origin = process.env.RELEASE_URL || 'https://abrarakhunji.com';
const setup = true;
const browser = await chromium.launch({ channel: process.env.PORTFOLIO_BROWSER_CHANNEL || 'chrome' });
try {
  const ctx = await browser.newContext({ reducedMotion: 'reduce' });
  ctx.setDefaultTimeout(18000);
  const page = await ctx.newPage();
  const failures = [];
  page.on('pageerror', (e) => failures.push(e.message));
  page.on('response', (r) => {
    if (
      r.status() >= 400 &&
      r.url().startsWith(origin) &&
      ['script', 'stylesheet', 'image', 'font'].includes(r.request().resourceType())
    )
      failures.push(r.url());
  });
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    for (const path of ['/', '/work/', '/about/', '/contact/', '/blog/', '/hire/']) {
      const result = await page.goto(origin + path, { waitUntil: 'domcontentloaded' });
      assert.equal(result.status(), 200, path);
      await page.locator('.patch-shell h1').first().waitFor({ state: 'attached' });
      if (path === '/') {
        await page.locator('.desk-stage').waitFor();
        assert.equal(await page.locator('.desk-object').count(), 7);
        assert.equal(await page.locator('.desk-stage [href="/setup/"]').count(), Number(setup));
        assert.equal(
          await page.evaluate(() =>
            performance.getEntriesByType('resource').some((r) => r.name.includes('/assets/desk-room/')),
          ),
          false,
        );
        await page.locator('[data-object="experience"]').click();
        await page.locator('dialog[open][data-panel="experience"]').waitFor();
        await page.keyboard.press('Escape');
        await page.locator('dialog[open]').waitFor({ state: 'detached' });
      }
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), path);
      console.log(width, path, 'OK');
    }
  }
  const expected = readFileSync('dist/index.html', 'utf8').match(/src="(\/assets\/index-[^"]+.js)"/)[1];
  const home = await ctx.request.get(origin);
  assert.ok((await home.text()).includes(expected), expected);
  console.log('Live bundle', expected);
  for (const suffix of ['/setup/', '/setup/?os=1']) {
    const res = await ctx.request.get(origin + suffix, { maxRedirects: 0 });
    assert.equal(res.status(), setup ? 200 : 302, suffix);
    if (!setup) assert.equal(new URL(res.headers().location, origin).href, origin + '/');
  }
  for (const { slug, current } of versions) {
    if (current) continue;
    const path = '/versions/' + slug + '/';
    const res = await page.goto(origin + path, { waitUntil: 'domcontentloaded' });
    assert.equal(res.status(), 200);
    await page.locator('#root h1').first().waitFor({ state: 'attached' });
    assert.ok(await page.locator('#portfolio-archive a[href="/"]').count());
    assert.match(res.headers()['x-robots-tag'] || '', /noindex/);
    assert.match(res.headers()['content-security-policy'] || '', /script-src 'self'/);
    if (slug !== 'serif') {
      const post = readdirSync('dist' + path + 'blog').find((s) => s !== 'index.html');
      assert.equal((await ctx.request.get(origin + path + 'blog/' + post + '/')).status(), 200);
    }
    assert.equal((await ctx.request.get(origin + path + 'missing-route/')).status(), 404);
    console.log(slug, 'OK');
  }
  assert.deepEqual(failures, []);
} finally {
  await browser.close();
}
