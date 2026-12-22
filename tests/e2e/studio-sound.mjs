import { chromium, webkit, firefox } from 'playwright';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { RESUME } from '../../src/patchbay/chromeContent.js';

const base = process.env.PORTFOLIO_TEST_URL || 'http://127.0.0.1:4188';
const engine = process.env.STUDIO_ENGINE || 'chromium';
const browser = await { chromium, webkit, firefox }[engine].launch(
  engine === 'chromium' ? { channel: 'chrome', args: ['--enable-unsafe-swiftshader'] } : {},
);
try {
  const page = await browser.newPage({ viewport: { width: 943, height: 863 }, reducedMotion: 'reduce' });
  page.setDefaultTimeout(9000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const source = readFileSync(new URL('../../src/components/desk-os/sound.js', import.meta.url), 'utf8');
  const levels = await page.evaluate(async (source) => {
    const url = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }));
    const { makeInstrument } = await import(url);
    URL.revokeObjectURL(url);
    const levels = {};
    for (const kind of [
      'click',
      'key',
      'toggle',
      'open',
      'close',
      'minimize',
      'expand',
      'pop',
      'success',
      'switch',
      'shutter',
      'boot',
      'return',
    ]) {
      const ctx = new OfflineAudioContext(2, 96000, 48000);
      const instrument = makeInstrument(ctx);
      instrument.volume(0.55);
      instrument.cue(kind, 0.45);
      const buffer = await ctx.startRendering();
      levels[kind] = [0, 1].map((channel) =>
        buffer.getChannelData(channel).reduce((a, v) => Math.max(a, Math.abs(v)), 0),
      );
    }
    return levels;
  }, source);
  for (const [name, [left, right]] of Object.entries(levels)) {
    assert.ok(left > 0.001 && left < right && right < 0.98, name + ' peaks ' + left + ', ' + right);
  }
  console.log(engine, Object.keys(levels).length, 'stereo cues rendered without clipping');
  // Do not play the visitor's system voice during automation.
  await page.addInitScript(() => {
    window.voiceLog = [];
    Object.defineProperty(window, 'speechSynthesis', {
      value: {
        getVoices: () => [],
        speak: (voice) => window.voiceLog.push(voice.text),
        cancel: () => window.voiceLog.push('cancel'),
      },
    });
    Object.defineProperty(window, 'SpeechSynthesisUtterance', {
      value: class {
        constructor(text) {
          this.text = text;
        }
      },
    });
    window.audioStarts = 0;
    window.AudioContext = class extends window.AudioContext {
      constructor() {
        super();
        window.audioStarts++;
      }
    };
  });
  const button = (name) => page.getByRole('button', { name, exact: true });
  const click = async (name) => button(name).click();
  await page.goto(base + '/setup/');
  await button('Hear welcome').waitFor();
  assert.equal(await page.evaluate(() => window.audioStarts), 0);
  await click('Hear welcome');
  await page.locator('.studio-caption').waitFor();
  assert.match(await page.evaluate(() => window.voiceLog[0]), /Ahmedabad/);
  await click('Mute interface');
  assert.equal(await page.evaluate(() => window.voiceLog.at(-1)), 'cancel');
  await page.reload();
  await button('Unmute interface').waitFor();
  await page.locator('.studio-options button').filter({ hasText: 'Instant' }).click();
  await click('Turn lamp off');
  await page.locator('.gg-page[data-lit=false]').waitFor();
  assert.equal(await page.evaluate(() => window.audioStarts), 0);
  await click('Unmute interface');
  assert.equal(await page.evaluate(() => window.audioStarts), 1);
  await click('Résumé and selected work');
  assert.equal((await page.locator('dialog .studio-work').count()) > 0, true);
  assert.equal(await page.getByRole('link', { name: 'Open résumé' }).getAttribute('href'), RESUME);
  await page.keyboard.press('Escape');
  await page.setViewportSize({ width: 320, height: 568 });
  await click('Change experience');
  assert.equal(await page.locator('.gg-page').evaluate((el) => el.scrollLeft), 0);
  await page.locator('.studio-options button').last().click();
  await click('Explore objects');
  assert.equal(await page.locator('.studio-index button').count(), 11);
  await page.locator('.studio-index button').filter({ hasText: 'Stereo' }).click();
  await page.locator('.gg-music audio').waitFor();
  await click('Control Center');
  await page.getByLabel('Interface sounds').press('ArrowLeft');
  assert.equal(await page.evaluate(() => localStorage.getItem('abrar.studio.sound')), '0.5');
  await click('Dismiss');
  await click('Back to room');
  await page.locator('.gg-page[data-phase=room][data-lit=false]').waitFor();
  await click('Explore objects');
  await page.locator('.studio-index button').filter({ hasText: 'Headphones' }).click();
  await page.locator('.gg-music iframe[src*="6yTISEkX5TbyRHy4Zwa4iA"]').waitFor();
  assert.deepEqual(errors, []);
  console.log(engine, 'Greeting, mute, volume, lamp, résumé and mobile object shortcuts passed');
} finally {
  await browser.close();
}
