import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildLevel, rows, worlds } from '../../src/games/sky/levels.js';
import { body, createRun, tile } from '../../src/games/sky/run.js';
import { reach } from '../helpers/skyward-solver.js';

const { projects } = JSON.parse(readFileSync(new URL('../../src/data/portfolio.json', import.meta.url)));

test('every project is hidden in exactly one world', () => {
  const hidden = worlds.flatMap((world) => buildLevel(world).things.filter(({ kind }) => kind === 'token').map(({ slug }) => slug));
  assert.deepEqual([...hidden].sort(), projects.map(({ slug }) => slug).sort());
});

for (const [index, world] of worlds.entries()) {
  const level = buildLevel(world);
  const stand = (column) => {
    for (; column >= 0; column--) for (let row = 0; row < rows; row++) if (level.cells.get(`${column},${row}`) === '#') return { x: column * tile + 8, y: row * tile - body.height };
    return undefined;
  };
  const flags = level.things.filter(({ kind }) => kind === 'flag').sort((a, b) => a.column - b.column);

  test(`${world.name} can be walked from start to boss`, () => {
    const stops = [...flags.map(({ column, row }) => ({ x: column * tile, y: row * tile - 100, width: 48, height: 100 })), { x: (level.arena.from + 2) * tile, y: 5 * tile, width: 48, height: 7 * tile }];
    let from;
    for (const stop of stops) {
      assert.ok(reach(index, stop, from), `column ${stop.x / tile} is out of reach`);
      from = { x: stop.x, y: stop.y + stop.height - body.height };
    }
  });

  test(`${world.name}'s projects can all be collected`, () => {
    for (const token of level.things.filter(({ kind }) => kind === 'token')) {
      const goal = { x: token.column * tile + 10, y: token.row * tile + 10, width: 28, height: 28 };
      const flag = flags.filter(({ column }) => column < token.column).at(-1);
      const found = reach(index, goal, stand(token.column - 10), 200000) || reach(index, goal, flag && { x: flag.column * tile, y: flag.row * tile - body.height });
      assert.ok(found, `${token.slug} is out of reach`);
    }
  });

  test(`${world.boss.name} can be beaten by jumping on it`, () => {
    const run = createRun(index);
    const { player } = run;
    Object.assign(player, { x: (level.arena.from + 3) * tile, y: 12 * tile - body.height });
    for (let tick = 0; tick < 60 * 150 && run.state !== 'done'; tick++) {
      player.hearts = 3;
      const { boss } = run;
      const away = boss ? boss.x + boss.width / 2 - player.x - body.width / 2 : 0;
      run.step({ move: Math.abs(away) > 12 ? Math.sign(away) : 0, hold: true, jump: player.grounded && Math.abs(away) < 190 }, 1 / 60);
      run.events.length = 0;
    }
    assert.equal(run.state, 'done');
  });
}
