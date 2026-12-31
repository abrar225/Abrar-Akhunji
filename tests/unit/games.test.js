import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildTrack,
  createLand,
  createMatch,
  createRace,
  desk,
  laps,
  props,
  tracks,
  width,
} from '../../src/games/blood-runtime/node-games.js';
import { autoplay } from '../../src/games/neural/autoplay.js';
import { createNet, maps } from '../../src/games/neural/net.js';

test('Fogline matches always end with one winner', () => {
  const land = createLand();
  for (const spot of land.spots) assert.ok(spot.y > 1.5, 'loot is on dry land');
  for (const seed of [1, 2, 3, 4]) {
    const match = createMatch({ seed, land, player: false });
    try {
      while (!match.over && match.time < 400) match.step({}, 1 / 60);
      assert.ok(match.over, `match ${seed} never ended`);
      assert.equal(match.fighters.filter(({ alive }) => alive).length, 1);
      assert.deepEqual(match.fighters.map(({ place }) => place).sort((a, b) => a - b), Array.from({ length: 16 }, (_, index) => index + 1));
      assert.ok(match.fighters.every(({ x, y, z }) => Number.isFinite(x + y + z)));
    } finally {
      match.dispose();
    }
  }
});

test('standing still in Fogline does not win', () => {
  const match = createMatch({ seed: 5 });
  try {
    while (!match.over && match.player.alive && match.time < 400) match.step({ yaw: 0, pitch: 0, forward: 0, right: 0 }, 1 / 60);
    assert.equal(match.player.alive, false);
  } finally {
    match.dispose();
  }
});

test('Fogline: a jump, a parachute and a landing, then a change of stance', () => {
  const match = createMatch({ seed: 3, tier: 1 });
  try {
    assert.deepEqual(match.player.slots.map((slot) => slot?.kind ?? null), ['sprayer', null, 'dropper'], 'easy starts armed');
    let opened = false;
    while (match.player.mode !== 'foot' && match.time < 90) {
      match.step({ jump: match.time > 6 && match.player.mode === 'aboard', pitch: -0.4, forward: 1 }, 1 / 60);
      opened ||= match.player.chute;
    }
    assert.ok(opened, 'the parachute opens by itself');
    assert.equal(match.player.mode, 'foot');
    for (const stance of ['crouch', 'prone', 'stand']) {
      for (let tick = 0; tick < 30; tick++) match.step({ [stance]: true }, 1 / 60);
      assert.equal(match.player.stance, stance);
    }
  } finally {
    match.dispose();
  }
});

for (const plan of tracks) test(`${plan.name} is clear, and a full race finishes`, () => {
  const road = buildTrack(plan);
  const half = width / 2 + 1;
  for (const { at: [x, y, z] } of road.slices) {
    assert.ok(Math.abs(x) < desk.width / 2 - half && Math.abs(z) < desk.depth / 2 - half, 'the road stays on the desk');
    for (const [name, [px, pz, wide, deep, tall]] of Object.entries(props)) {
      if (name === 'pad' || y > tall + 0.8) continue;
      const gap = Math.hypot(Math.max(0, Math.abs(x - px) - wide / 2), Math.max(0, Math.abs(z - pz) - deep / 2));
      assert.ok(gap > half, `the road runs into the ${name}`);
    }
  }
  const race = createRace({ road, auto: true, seed: 2 });
  try {
    let fell = 0;
    while (!race.over && race.time < 200) { race.step({}, 1 / 60); fell += race.events.filter(({ type }) => type === 'fell').length; race.events.length = 0; }
    assert.ok(race.over);
    assert.equal(race.player.marks.length, laps);
    assert.equal(fell, 0);
    assert.deepEqual(race.cars.map(({ place }) => place).sort(), [1, 2, 3, 4]);
  } finally {
    race.dispose();
  }
});

test('falling into the gap costs time but not laps', () => {
  const road = buildTrack(tracks.find(({ gap }) => gap));
  const race = createRace({ road, solo: true });
  try {
    race.countdown = 0;
    Object.assign(race.player, { s: road.length * 2 + road.gap.from - 1, v: 12, lap: 2, marks: [10, 20] });
    let fell = false;
    for (let tick = 0; tick < 240; tick++) { race.step({ steer: 0, gas: true }, 1 / 60); fell ||= race.player.fell > 0; }
    assert.ok(fell);
    assert.ok(race.player.s > road.length * 2);
    assert.equal(race.player.marks.length, 2);
  } finally {
    race.dispose();
  }
});

test('letting go of a charged drift gives a boost', () => {
  const race = createRace({ road: buildTrack(tracks[0]), solo: true });
  try {
    race.countdown = 0;
    Object.assign(race.player, { v: 30, s: race.road.start + 4 });
    for (let tick = 0; tick < 70; tick++) race.step({ steer: -1, gas: true, drift: true }, 1 / 60);
    assert.ok(race.player.charge > 1);
    race.step({ steer: 0, gas: true, drift: false }, 1 / 60);
    assert.ok(race.player.boost > 0.3);
  } finally {
    race.dispose();
  }
});

for (const [number, { name, epochs }] of maps.entries()) {
  const train = (help) => {
    const net = createNet(number, 5);
    while (net.state === 'play' && net.time < 1500) {
      if (help) autoplay(net);
      if (!net.active) net.begin();
      for (let tick = 0; tick < 60; tick++) net.step(1 / 60);
      net.events.length = 0;
    }
    return net;
  };
  test(`${name} can be won, but not by watching`, () => {
    const won = train(true);
    assert.equal(won.state, 'won');
    assert.equal(won.epoch, epochs);
    const lost = train(false);
    assert.equal(lost.state, 'lost');
    assert.ok(lost.epoch < 5);
  });
}

test('layers respect money, the path and each other', () => {
  const net = createNet(0);
  assert.equal(net.build('conv', 4, 4), null, 'not on the path');
  const tower = net.build('conv', 5, 4);
  assert.ok(tower);
  assert.equal(net.build('conv', 5, 4), null, 'not on another layer');
  net.money = 0;
  assert.equal(net.improve(tower), false);
  const back = net.refund(tower);
  net.sell(tower);
  assert.equal(net.money, back);
  assert.equal(net.towers.length, 0);
});
