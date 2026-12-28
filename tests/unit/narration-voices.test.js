import test from 'node:test';
import assert from 'node:assert/strict';
import { pickNarrationVoices, voiceLabel } from '../../src/lib/content/narrationVoices.js';

const voice = (name, lang = 'en-US', extra = {}) => ({ name, lang, voiceURI: name, localService: true, default: false, ...extra });
const names = (list) => pickNarrationVoices(list).map((item) => item.name);

// The English voices Chromium reports on a stock Mac, December 2026.
const mac = [
  voice('Rishi', 'en-IN', { default: true }),
  ...['Albert', 'Bad News', 'Bahh', 'Bells', 'Boing', 'Bubbles', 'Cellos', 'Fred', 'Good News', 'Jester', 'Junior', 'Kathy', 'Organ', 'Ralph', 'Superstar', 'Trinoids', 'Whisper', 'Wobble', 'Zarvox'].map((name) => voice(name)),
  ...['Eddy', 'Flo', 'Grandma', 'Grandpa', 'Reed', 'Rocko', 'Sandy', 'Shelley'].flatMap((name) => [voice(`${name} (English (United Kingdom))`, 'en-GB'), voice(`${name} (English (United States))`)]),
  voice('Daniel', 'en-GB'), voice('Karen', 'en-AU'), voice('Moira', 'en-IE'), voice('Samantha'), voice('Tessa', 'en-ZA'), voice('Thomas', 'fr-FR'),
];

test('a stock Mac offers a short list of ordinary voices, warmest first', () => {
  assert.deepEqual(names(mac), ['Samantha', 'Karen', 'Moira', 'Tessa', 'Daniel']);
});

test('natural and enhanced voices win over basic ones and replace their basic copy', () => {
  assert.deepEqual(names([voice('Samantha'), voice('Google US English'), voice('Samantha (Enhanced)'), voice('Ava (Premium)')]), ['Ava (Premium)', 'Samantha (Enhanced)', 'Google US English']);
  const edge = [voice('Microsoft David - English (United States)'), voice('Microsoft Aria Online (Natural) - English (United States)')];
  assert.equal(names(edge)[0], edge[1].name);
});

test('no suitable voice leaves the browser default in charge', () => {
  assert.deepEqual(pickNarrationVoices([]), []);
  assert.deepEqual(pickNarrationVoices([voice('Zarvox'), voice('Thomas', 'fr-FR')]), []);
});

test('names with nested brackets are still recognised when few voices are installed', () => {
  assert.deepEqual(names([voice('Eddy (English (United States))'), voice('Grandma (English (United Kingdom))', 'en-GB'), voice('Samantha')]), ['Samantha']);
  assert.equal(voiceLabel(voice('Nora (English (United States))')), 'Nora · American');
});

test('labels name the voice and accent without engine details', () => {
  assert.equal(voiceLabel(voice('Samantha (Enhanced)')), 'Samantha · American');
  assert.equal(voiceLabel(voice('Microsoft Aria Online (Natural) - English (United States)')), 'Aria · American');
  assert.equal(voiceLabel(voice('Google UK English Female', 'en-GB')), 'Google Female · British');
  assert.equal(voiceLabel(voice('English United States', 'en_US')), 'Device voice · American');
});
