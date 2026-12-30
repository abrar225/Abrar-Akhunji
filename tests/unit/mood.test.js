import assert from 'node:assert/strict';
import test from 'node:test';
import { createMoodReader } from '../../src/patchbay/mood.js';
import { createPerson, replay, share } from '../helpers/pointer-people.js';

const people = Array.from({ length: 60 }, (_, index) => index + 1);
const button = { x: 640, y: 440 };
const heading = { x: 715, y: 175 };

/** How many people out of all of them were read as `mood` while they did `act`. */
function caught(mood, act) {
  return people.filter(seed => {
    const person = createPerson(seed + 1000);
    person.acts.calm(6000);
    person.rest(1500);
    const begin = person.now();
    act(person);
    return replay(person.events).some(reading => reading.time >= begin && reading.mood === mood);
  }).length / people.length;
}

// These people are simulated. They guard against regressions and are not an accuracy figure for real visitors.
const behaviours = [
  ['circles over open sky', 'playful', person => person.acts.circles(person.openSpot())],
  ['shaking over open sky', 'playful', person => person.acts.shake(person.openSpot())],
  ['circles over words', 'unsure', person => person.acts.circles(heading)],
  ['hovering near a link without pressing it', 'unsure', person => person.acts.hesitate()],
  ['scrolling back and forth', 'lost', person => person.acts.searching()],
  ['pressing where nothing happens', 'frustrated', person => person.acts.stuck(person.openSpot())],
  ['pressing a disabled control', 'frustrated', person => person.acts.stuck(button, true)],
  ['lingering over projects', 'curious', person => person.acts.curious()],
];
for (const [name, mood, act] of behaviours) test(`${name} reads as ${mood}`, () => {
  const rate = caught(mood, act);
  assert.ok(rate >= .9, `caught ${Math.round(rate * 100)}%`);
});

test('ordinary browsing is almost never read as trouble', () => {
  const flagged = people.map(seed => {
    const person = createPerson(seed);
    person.acts.calm(60000);
    return share(replay(person.events), ['unsure', 'lost', 'frustrated']);
  });
  const mean = flagged.reduce((sum, value) => sum + value, 0) / flagged.length;
  assert.ok(mean < .02, `flagged ${(mean * 100).toFixed(1)}% of calm time`);
});

test('quick presses on a working control are not frustration', () => {
  const reader = createMoodReader();
  reader.move({ x: 100, y: 100, time: 0, zone: 'control', id: 'next' });
  for (let count = 0; count < 8; count++) {
    reader.press({ x: 100, y: 100, time: 200 + count * 180 });
    assert.equal(reader.read(210 + count * 180).mood, 'calm');
  }
});

test('movement over an article is never judged', () => {
  const person = createPerson(4);
  person.acts.shake(heading);
  const events = person.events.map(event => ({ ...event, zone: 'quiet', id: null }));
  assert.ok(replay(events).slice(1).every(({ mood }) => mood === 'reading'));
});

test('a mood settles once the behaviour stops, then the cursor sleeps', () => {
  const person = createPerson(7);
  person.acts.stuck(person.openSpot());
  const reader = createMoodReader();
  let time = 0;
  for (const event of person.events) {
    for (; time < event.time; time += 60) reader.read(time);
    reader[event.type](event);
  }
  const end = time;
  const after = [];
  for (; time < end + 12000; time += 60) after.push({ mood: reader.read(time).mood, wait: time - end });
  assert.equal(after[5].mood, 'frustrated');
  assert.ok(after.find(({ mood }) => mood === 'calm').wait < 5000);
  assert.equal(after.at(-1).mood, 'asleep');
});

test('opening pages and coming straight back reads as lost', () => {
  const reader = createMoodReader();
  ['/', '/work/', '/', '/about/', '/'].forEach((path, index) => reader.visit({ path, time: index * 2000 }));
  for (let time = 8000; time < 9000; time += 60) reader.read(time);
  assert.equal(reader.read(9000).mood, 'lost');
});
