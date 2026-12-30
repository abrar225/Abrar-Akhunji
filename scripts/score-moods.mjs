import { readdir, readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { replay, share } from '../tests/helpers/pointer-people.js';

// Scores recordings made with ?mood-lab. Usage: node scripts/score-moods.mjs <folder>
const folder = resolve(process.argv[2] ?? '.');
const files = (await readdir(folder)).filter(name => /^mood-.*\.json$/.test(name));
if (!files.length) {
  console.error(`No mood-*.json recordings in ${folder}`);
  process.exit(1);
}

const results = {};
const calm = [];
const people = new Set();
for (const file of files) {
  const { person, expected, events } = JSON.parse(await readFile(join(folder, file), 'utf8'));
  if (!events.length) continue;
  people.add(person);
  const readings = replay(events);
  if (expected === 'calm') {
    calm.push(share(readings, ['unsure', 'lost', 'frustrated']));
    continue;
  }
  const row = results[expected] ??= { caught: 0, recordings: 0, insteadRead: {} };
  row.recordings++;
  if (readings.some(({ mood }) => mood === expected)) row.caught++;
  else for (const mood of new Set(readings.map(reading => reading.mood))) row.insteadRead[mood] = (row.insteadRead[mood] ?? 0) + 1;
}

const total = Object.values(results).reduce((sum, row) => ({ caught: sum.caught + row.caught, recordings: sum.recordings + row.recordings }), { caught: 0, recordings: 0 });
console.log(`${people.size} people, ${files.length} recordings`);
console.table(Object.fromEntries(Object.entries(results).map(([mood, { insteadRead, ...row }]) => [mood, { ...row, missedAs: Object.keys(insteadRead).join(', ') }])));
if (total.recordings) console.log(`Caught ${total.caught} of ${total.recordings} (${Math.round(total.caught / total.recordings * 100)}%). Target: 80% or more.`);
if (calm.length) console.log(`Calm time wrongly flagged: ${(calm.reduce((sum, value) => sum + value, 0) / calm.length * 100).toFixed(1)}%. Target: under 3%.`);
