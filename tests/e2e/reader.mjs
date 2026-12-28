// The article page: narrator, reading times, search text, charts, diagrams and study cards.
// Runs against an existing dist/, so build first.
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import assert from 'node:assert/strict';

const base = 'http://127.0.0.1:4192';
const slug = 'flashmap-flow-map-speculative-decoding';
const article = `/blog/${slug}/`;
const { posts } = JSON.parse(fs.readFileSync('src/generated/blog-index.json', 'utf8'));
const meta = posts.find((post) => post.slug === slug);
const errors = [];
const pass = (name) => console.log('PASS', name);

/** Replaces speech with a recorder, so no sound plays and each callback is under test control. */
function speechFixture() {
  const voice = (name, lang, extra) => ({ name, lang, voiceURI: name, localService: true, default: false, ...extra });
  const fixture = {
    utterances: [], current: null, speaking: false,
    voices: [
      voice('Rishi', 'en-IN', { default: true }), voice('Albert', 'en-US'), voice('Bad News', 'en-US'), voice('Zarvox', 'en-US'),
      voice('Eddy (English (United States))', 'en-US'), voice('Karen', 'en-AU'), voice('Samantha', 'en-US'), voice('Thomas', 'fr-FR'),
    ],
  };
  window.__speech = fixture;
  Object.defineProperty(window, 'SpeechSynthesisUtterance', { configurable: true, value: class { constructor(text) { this.text = text; } } });
  Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: {
    getVoices: () => fixture.voices,
    addEventListener() {}, removeEventListener() {},
    cancel() { fixture.speaking = false; },
    speak(utterance) { fixture.current = utterance; fixture.utterances.push(utterance); fixture.speaking = true; utterance.onstart?.(); },
  } });
}

async function open(browser, options = {}, path = article) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce', ...options });
  await context.addInitScript(speechFixture);
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(base + path);
  await page.locator('.markdown-body').first().waitFor();
  return page;
}
const button = (page, name) => page.getByRole('button', { name, exact: true });
const status = (page, text) => page.waitForFunction((value) => document.querySelector('.narrator-heading > span')?.textContent === value, text);
const spoken = (page) => page.evaluate(() => ({ text: __speech.current.text, rate: __speech.current.rate, voice: __speech.current.voice?.name }));

const server = spawn('node', ['node_modules/vite/bin/vite.js', 'preview', '--host', '127.0.0.1', '--port', '4192', '--strictPort'], { stdio: 'ignore' });
let browser;
try {
  for (let i = 0; i < 100; i++) {
    try { if ((await fetch(base)).ok) break; } catch { /* starting */ }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  browser = await chromium.launch({ channel: process.env.PATCHBAY_CHROME_CHANNEL || undefined });
  const page = await open(browser);

  // Search text and reading time
  const html = await (await page.request.get(base + article)).text();
  assert.equal(await page.title(), html.match(/<title>([^<]*)<\/title>/)[1]);
  assert.ok((await page.title()).length <= 60);
  assert.equal(await page.locator('.iw-heading h1').innerText(), meta.title);
  pass('Search title is short, identical before and after hydration, and leaves the headline alone');
  const minutes = () => page.locator('.iw-heading .iw-meta').innerText();
  assert.match(await minutes(), new RegExp(`/ ${meta.readingTime} min read`));
  assert.match(html, new RegExp(`/ ${meta.readingTime} min read`));
  await page.getByRole('radio', { name: 'Developer mode', exact: true }).click();
  await page.waitForFunction((value) => document.querySelector('.iw-heading .iw-meta').textContent.includes(`/ ${value} min read`), meta.devReadingTime);
  assert.ok(meta.devReadingTime > meta.readingTime);
  pass('Reading time follows the selected version');

  // Narrator
  await page.locator('.iw-listen summary').click();
  const voices = page.getByLabel('Narration voice', { exact: true });
  assert.deepEqual(await voices.locator('option').allTextContents(), ['Samantha · American', 'Karen · Australian', 'Rishi · Indian']);
  pass('Voice list leaves out novelty, flat and non-English voices');
  await button(page, 'Play narration').click();
  const first = await spoken(page);
  assert.equal(first.voice, 'Samantha');
  assert.ok(first.text.length <= 160 && !first.text.includes('Stage 01'));
  await page.evaluate(() => __speech.current.onboundary({ name: 'word', charIndex: 8 }));
  assert.equal(await page.evaluate(() => CSS.highlights.has('narration')), true);
  assert.equal(await page.locator('.is-narrating').count(), 1);
  pass('Narrator reads short article segments and highlights the current word');

  await page.getByLabel('Narration speed', { exact: true }).selectOption('1.5');
  assert.equal((await spoken(page)).rate, 1.5);
  await voices.selectOption('Karen');
  assert.equal((await spoken(page)).voice, 'Karen');
  await button(page, 'Pause narration').click();
  const count = await page.evaluate(() => __speech.utterances.length);
  await page.evaluate(() => __speech.current.onend());
  assert.equal(await page.evaluate(() => __speech.utterances.length), count);
  await status(page, 'Paused');
  pass('Voice and speed changes resume, and a late callback cannot restart playback');

  const progress = page.getByRole('slider', { name: 'Narration progress', exact: true });
  const position = async () => Number(await progress.inputValue());
  const before = await position();
  await progress.focus();
  await page.keyboard.press('ArrowRight');
  assert.ok(await position() > before);
  await button(page, 'Next narration section').click();
  assert.ok(await position() > before);
  await button(page, 'Restart narration').click();
  assert.equal(await position(), 0);
  await button(page, 'Play narration').click();
  await page.getByText('Estimated progress', { exact: true }).waitFor();
  await button(page, 'Pause article narration').click();
  pass('Narration supports keyboard seeking, sections, restart and estimated progress');

  await button(page, 'Play narration').click();
  await page.evaluate(() => __speech.current.onerror({ error: 'not-allowed' }));
  await page.getByRole('alert').filter({ hasText: 'blocked playback' }).waitFor();
  await button(page, 'Play narration').click();
  await page.getByRole('radio', { name: 'Plain language mode', exact: true }).click();
  await status(page, 'Article narrator');
  assert.equal(await page.locator('.is-narrating').count(), 0);
  assert.equal(await page.evaluate(() => __speech.speaking), false);
  pass('Speech errors are explained, and changing version stops narration');
  await button(page, 'Play narration').click();
  await page.evaluate(() => {
    for (let i = 0; i < 2000; i++) {
      const current = __speech.current;
      current.onend();
      if (__speech.current === current) break;
    }
  });
  await status(page, 'Finished');
  assert.equal(await position(), 100);
  pass('Narration reaches the end of the article');

  // Developer version: progress, chart and concept diagram
  await page.getByRole('radio', { name: 'Developer mode', exact: true }).click();
  const chart = page.locator('.interactive-chart').first();
  await chart.waitFor();
  await page.evaluate(() => {
    const end = document.querySelector('.reader-content').getBoundingClientRect().bottom;
    window.scrollTo({ top: scrollY + end - innerHeight + 120, behavior: 'instant' });
  });
  await page.waitForFunction(() => document.querySelector('[aria-label="Reading progress"]').getAttribute('aria-valuenow') === '100');
  pass('Reading progress completes at the end of the article');

  await chart.locator('.chart-data summary').click();
  const cells = (row) => row.locator('th,td').allTextContents();
  assert.equal(await chart.locator('tbody tr').count(), 8);
  assert.deepEqual(await cells(chart.locator('tbody tr').first()), ['Token 1', '88', '86', '93']);
  assert.deepEqual(await cells(chart.locator('tbody tr').last()), ['Token 8', '7', '38', '59']);
  const series = chart.locator('.chart-series button');
  await series.first().focus();
  await page.keyboard.press('Enter');
  assert.equal(await series.first().getAttribute('aria-pressed'), 'false');
  await page.keyboard.press('Enter');
  assert.equal(await series.first().getAttribute('aria-pressed'), 'true');
  pass('Charts keep every source value and toggle series by keyboard');

  const tabs = page.getByRole('tablist').first();
  await tabs.getByRole('tab').first().focus();
  await page.keyboard.press('ArrowDown');
  await page.waitForFunction(() => document.querySelector('[role=tablist] [aria-selected=true]').textContent.includes('Stage 02'));
  pass('Concept diagrams move between stages by keyboard');

  const cards = await open(browser, {}, '/blog/kimi-k3/');
  const card = cards.locator('.study-card');
  await card.click();
  assert.equal(await card.getAttribute('aria-expanded'), 'true');
  await button(cards, 'Next flashcard').click();
  assert.equal(await card.getAttribute('aria-expanded'), 'false');
  assert.match(await cards.locator('.study-deck output').innerText(), /Card 2 of/);
  await card.focus();
  await cards.keyboard.press('ArrowLeft');
  assert.match(await cards.locator('.study-deck output').innerText(), /Card 1 of/);
  pass('Study cards reveal and move by pointer and keyboard');

  // Browsers without speech
  const silent = await browser.newContext();
  await silent.addInitScript(() => Object.defineProperty(window, 'SpeechSynthesisUtterance', { value: undefined, configurable: true }));
  const fallback = await silent.newPage();
  await fallback.goto(base + article);
  await fallback.locator('.iw-listen summary').click();
  await fallback.getByRole('status').filter({ hasText: 'does not provide speech playback' }).waitFor();
  assert.equal(await button(fallback, 'Play narration').count(), 0);
  pass('Missing speech support has a readable fallback');

  for (const width of [360, 390, 768, 1440]) {
    const view = await open(browser, { viewport: { width, height: 900 } });
    await view.locator('.iw-listen summary').click();
    await view.locator('.narrator').waitFor();
    assert.ok(await view.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 2), `overflow at ${width}px`);
    await view.context().close();
  }
  pass('Article and narrator fit at 360, 390, 768 and 1440px');
  assert.deepEqual(errors, []);
  pass('No uncaught page errors');
} finally {
  await browser?.close();
  server.kill();
}
