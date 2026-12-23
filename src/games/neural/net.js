import { clamp, seeded } from '../kit/loop.js';

export const [columns, rowCount] = [16, 9];
export const layers = {
  conv: { name: 'Convolution', does: 'Quick shots at one target', cost: 60, range: 2.5, every: 0.34, damage: 9 },
  relu: { name: 'ReLU', does: 'A cut that goes through a whole line', cost: 85, range: 3.2, every: 1.15, damage: 26 },
  pool: { name: 'Pooling', does: 'Squashes everything in a patch', cost: 110, range: 2.8, every: 1.4, damage: 30, blast: 1.15 },
  drop: { name: 'Dropout', does: 'Slows noise, and drops some of it for good', cost: 90, range: 1.95, every: 0.5, damage: 0, slow: 0.42, luck: 0.035 },
  attend: { name: 'Attention', does: 'Holds the strongest target and heats up', cost: 160, range: 4.3, every: 0.1, damage: 2.2 },
  norm: { name: 'Normalize', does: 'Makes the layers beside it stronger', cost: 120, range: 1.6, every: 1, damage: 0 },
};
export const kinds = Object.keys(layers);
export const pests = {
  noise: { name: 'Noise', health: 26, speed: 1.35, pay: 5, cost: 3, size: 0.26 },
  outlier: { name: 'Outlier', health: 19, speed: 2.5, pay: 6, cost: 3, size: 0.22 },
  bias: { name: 'Bias', health: 125, speed: 0.75, pay: 13, cost: 8, size: 0.36, armour: 4 },
  overfit: { name: 'Overfit', health: 82, speed: 1.05, pay: 10, cost: 6, size: 0.34, splits: 3 },
  adversary: { name: 'Adversary', health: 95, speed: 1.25, pay: 15, cost: 8, size: 0.3, dodge: 0.38, steady: true },
  drift: { name: 'Concept Drift', health: 1150, speed: 0.52, pay: 120, cost: 34, size: 0.62, armour: 5, steady: true, brood: 'noise' },
  vanish: { name: 'Vanishing Gradient', health: 2300, speed: 0.46, pay: 200, cost: 60, size: 0.72, armour: 7, steady: true, brood: 'outlier', numbs: 2.1 },
};
export const maps = [
  { id: 'perceptron', name: 'Perceptron', line: 'One path, ten epochs', epochs: 10, tough: 1, growth: 1.17, start: 230, paths: [[[-1, 2], [4, 2], [4, 6], [8, 6], [8, 2], [12, 2], [12, 6], [16, 6]]] },
  { id: 'skip', name: 'Skip Connection', line: 'Two inputs that join up', epochs: 12, tough: 1.12, growth: 1.19, start: 300, paths: [[[-1, 1], [8, 1], [8, 4], [13, 4], [13, 7], [16, 7]], [[-1, 7], [3, 7], [3, 4], [13, 4], [13, 7], [16, 7]]] },
  { id: 'deep', name: 'Deep Network', line: 'Long, tangled, and fourteen epochs', epochs: 14, tough: 1.28, growth: 1.2, start: 340, paths: [[[-1, 4], [2, 4], [2, 1], [6, 1], [6, 7], [10, 7], [10, 1], [13, 1], [13, 4], [16, 4]], [[-1, 4], [2, 4], [2, 7], [6, 7], [6, 1], [10, 1], [10, 7], [13, 7], [13, 4], [16, 4]]] },
];

/** What arrives in each epoch: groups of [kind, how many, seconds apart, start]. */
export function epochPlan(map, number) {
  const last = number === map.epochs - 1;
  const groups = [['noise', 6 + Math.round(number * 1.5), Math.max(0.38, 0.95 - number * 0.05), 0]];
  if (number >= 1 && number % 2) groups.push(['outlier', 4 + number, 0.42, 3]);
  if (number >= 2) groups.push(['bias', Math.floor(number / 2), 2, 4]);
  if (number >= 3 && number % 3 !== 1) groups.push(['overfit', 1 + Math.floor(number / 2), 1.6, 6]);
  if (number >= 5) groups.push(['adversary', number - 3, 1.25, 8]);
  if (number === Math.floor(map.epochs / 2)) groups.push(['drift', 1, 1, 7]);
  if (last) groups.push(['vanish', 1, 1, 9]);
  return groups;
}
const upgrade = [1, 1.75, 2.9];
export const price = (tower) => Math.round(layers[tower.kind].cost * [0.85, 1.5][tower.level] / 5) * 5;
export const reachOf = (kind, level = 0) => layers[kind].range + level * 0.28;

/** The whole defence as plain numbers: towers on a grid, noise walking along a path. */
export function createNet(number, seed = 1) {
  const map = maps[number];
  const random = seeded(seed);
  const events = [];
  const road = new Set();
  const paths = map.paths.map((corners) => {
    const legs = [];
    let length = 0;
    for (let index = 0; index < corners.length - 1; index++) {
      const [[ax, ay], [bx, by]] = [corners[index], corners[index + 1]];
      const long = Math.abs(bx - ax) + Math.abs(by - ay);
      legs.push({ ax, ay, dx: Math.sign(bx - ax), dy: Math.sign(by - ay), from: length, long });
      for (let step = 0; step <= long; step++) road.add(`${ax + Math.sign(bx - ax) * step},${ay + Math.sign(by - ay) * step}`);
      length += long;
    }
    return { legs, length };
  });
  const net = { map, number, paths, road, events, towers: [], pests: [], shots: [], money: map.start, accuracy: 100, epoch: 0, active: false, queue: [], time: 0, clock: 0, state: 'play', killed: 0 };
  const where = (path, along) => {
    const { legs } = paths[path];
    const leg = legs.findLast(({ from }) => from <= along) ?? legs[0];
    return [leg.ax + leg.dx * (along - leg.from), leg.ay + leg.dy * (along - leg.from)];
  };
  const place = (pest) => { const [x, y] = where(pest.path, pest.along); pest.x = x + pest.sway; pest.y = y + pest.sway * 0.7; };

  function spawn(kind, path, along = 0) {
    const { health } = pests[kind];
    const grown = health * map.tough * map.growth ** net.epoch;
    const pest = { id: random(), kind, path, along, health: grown, full: grown, slow: 0, sway: pests[kind].size > 0.5 ? 0 : (random() - 0.5) * 0.36, brood: 3, hit: 0, age: random() * 9 };
    place(pest);
    net.pests.push(pest);
  }
  function hurt(pest, amount, from) {
    const { armour = 0, dodge = 0, splits, pay } = pests[pest.kind];
    if (pest.health <= 0) return;
    if (dodge && from !== 'pool' && from !== 'attend' && random() < dodge) { events.push({ type: 'miss', x: pest.x, y: pest.y }); return; }
    pest.health -= Math.max(amount * 0.25, amount - armour * (from === 'attend' ? 0.12 : 1));
    pest.hit = 0.12;
    if (pest.health > 0) return;
    net.money += pay;
    net.killed++;
    events.push({ type: 'gone', kind: pest.kind, x: pest.x, y: pest.y, pay });
    for (let piece = 0; piece < (splits ?? 0); piece++) spawn('noise', pest.path, Math.max(0, pest.along - 0.25 * piece));
  }

  const free = (x, y) => x >= 0 && y >= 0 && x < columns && y < rowCount && !road.has(`${x},${y}`) && !net.towers.some((tower) => tower.x === x && tower.y === y);
  net.free = free;
  net.where = where;
  net.at = (x, y) => net.towers.find((tower) => tower.x === x && tower.y === y);
  net.build = (kind, x, y) => {
    const { cost } = layers[kind];
    if (net.money < cost || !free(x, y)) { events.push({ type: 'no' }); return null; }
    net.money -= cost;
    const tower = { kind, x, y, level: 0, wait: 0, spent: cost, angle: -Math.PI / 2, heat: 0, target: null, fire: 0, boost: 0, numb: 0 };
    net.towers.push(tower);
    events.push({ type: 'built', x, y });
    return tower;
  };
  net.improve = (tower) => {
    if (tower.level > 1 || net.money < price(tower)) { events.push({ type: 'no' }); return false; }
    tower.spent += price(tower);
    net.money -= price(tower);
    tower.level++;
    events.push({ type: 'built', x: tower.x, y: tower.y });
    return true;
  };
  net.refund = (tower) => Math.round(tower.spent * 0.7 / 5) * 5;
  net.sell = (tower) => { net.money += net.refund(tower); net.towers.splice(net.towers.indexOf(tower), 1); events.push({ type: 'sold', x: tower.x, y: tower.y }); };
  net.begin = () => {
    if (net.active || net.state !== 'play') return;
    net.active = true;
    net.clock = 0;
    net.queue = epochPlan(map, net.epoch).flatMap(([kind, count, gap, start], group) => Array.from({ length: count }, (_, index) => ({ kind, at: start + index * gap, path: (index + group) % paths.length }))).sort((a, b) => a.at - b.at);
    events.push({ type: 'epoch', number: net.epoch + 1 });
  };

  function fire(tower, dt) {
    const base = layers[tower.kind];
    const reach = reachOf(tower.kind, tower.level);
    const strong = upgrade[tower.level] * (1 + tower.boost);
    tower.fire = Math.max(0, tower.fire - dt * 4);
    if (tower.kind === 'norm') return;
    tower.wait -= dt * (tower.numb > 0 ? 0.45 : 1) * (1 + tower.boost * 0.4);
    const near = net.pests.filter((pest) => pest.health > 0 && pest.along > 0.4 && Math.hypot(pest.x - tower.x, pest.y - tower.y) < reach + pests[pest.kind].size);
    if (tower.kind === 'attend') {
      if (!near.includes(tower.target)) { tower.target = near.reduce((best, pest) => (!best || pest.health > best.health ? pest : best), null); tower.heat = 0; }
      if (!tower.target) return;
      tower.heat = Math.min(1, tower.heat + dt / 2.6);
      tower.angle = Math.atan2(tower.target.y - tower.y, tower.target.x - tower.x);
      tower.fire = 1;
    }
    if (tower.wait > 0 || !near.length) return;
    tower.wait = base.every;
    if (tower.kind === 'attend') { hurt(tower.target, base.damage * strong * (1 + tower.heat * 3.4), 'attend'); return; }
    if (tower.kind === 'drop') {
      tower.fire = 1;
      for (const pest of near) {
        if (pests[pest.kind].steady) continue;
        pest.slow = 0.75;
        pest.drag = Math.max(pest.drag ?? 0, base.slow + tower.level * 0.09);
        if (random() < base.luck * (1 + tower.level * 0.7) * (1 + tower.boost)) { events.push({ type: 'dropped', x: pest.x, y: pest.y }); hurt(pest, pest.health * 5 + 99, 'attend'); }
      }
      return;
    }
    // Shoot at whatever is closest to the output.
    const target = near.reduce((best, pest) => (paths[pest.path].length - pest.along < paths[best.path].length - best.along ? pest : best));
    tower.angle = Math.atan2(target.y - tower.y, target.x - tower.x);
    tower.fire = 1;
    if (tower.kind === 'relu') {
      const [dx, dy] = [Math.cos(tower.angle), Math.sin(tower.angle)];
      for (const pest of net.pests) { const along = (pest.x - tower.x) * dx + (pest.y - tower.y) * dy; const off = Math.abs((pest.x - tower.x) * dy - (pest.y - tower.y) * dx); if (along > 0 && along < reach + 0.8 && off < 0.36 + pests[pest.kind].size * 0.6) hurt(pest, base.damage * strong, 'relu'); }
      events.push({ type: 'cut', x: tower.x, y: tower.y, angle: tower.angle, reach: reach + 0.8 });
    } else {
      net.shots.push({ kind: tower.kind, x: tower.x, y: tower.y, fromX: tower.x, fromY: tower.y, target, tx: target.x, ty: target.y, t: 0, damage: base.damage * strong, blast: (base.blast ?? 0) + (base.blast ? tower.level * 0.14 : 0) });
      if (tower.kind === 'conv') events.push({ type: 'shot' });
    }
  }

  net.step = (dt) => {
    if (net.state !== 'play') return;
    net.time += dt;
    if (net.active) {
      net.clock += dt;
      while (net.queue.length && net.queue[0].at <= net.clock) { const { kind, path } = net.queue.shift(); spawn(kind, path); if (pests[kind].size > 0.5) events.push({ type: 'boss', name: pests[kind].name }); }
    }
    for (const tower of net.towers) {
      tower.numb = Math.max(0, tower.numb - dt);
      tower.boost = net.towers.reduce((sum, other) => (other.kind === 'norm' && other !== tower && Math.hypot(other.x - tower.x, other.y - tower.y) < reachOf('norm', other.level) ? Math.max(sum, 0.3 + other.level * 0.15) : sum), 0);
    }
    for (const pest of net.pests) {
      const type = pests[pest.kind];
      pest.age += dt;
      pest.hit = Math.max(0, pest.hit - dt);
      pest.slow -= dt;
      if (pest.slow <= 0) pest.drag = 0;
      pest.along += type.speed * (1 - (pest.drag ?? 0)) * dt;
      place(pest);
      if (type.brood && (pest.brood -= dt) <= 0) { pest.brood = 3.4; spawn(type.brood, pest.path, pest.along); }
      if (type.numbs) for (const tower of net.towers) if (Math.hypot(tower.x - pest.x, tower.y - pest.y) < type.numbs) tower.numb = 0.3;
      if (pest.along >= paths[pest.path].length && pest.health > 0) {
        pest.health = 0;
        net.accuracy = clamp(net.accuracy - type.cost, 0, 100);
        events.push({ type: 'leak', x: columns - 0.4, y: pest.y, cost: type.cost });
      }
    }
    for (const tower of net.towers) fire(tower, dt);
    for (const shot of net.shots) {
      if (shot.target.health > 0 && shot.kind === 'conv') { shot.tx = shot.target.x; shot.ty = shot.target.y; }
      const away = Math.hypot(shot.tx - shot.x, shot.ty - shot.y);
      const reach = (shot.kind === 'conv' ? 13 : 6) * dt;
      shot.t += dt;
      if (away > reach) { shot.x += (shot.tx - shot.x) / away * reach; shot.y += (shot.ty - shot.y) / away * reach; continue; }
      shot.done = true;
      if (shot.kind === 'conv') { if (shot.target.health > 0) hurt(shot.target, shot.damage, 'conv'); } else {
        for (const pest of net.pests) if (Math.hypot(pest.x - shot.tx, pest.y - shot.ty) < shot.blast + pests[pest.kind].size) hurt(pest, shot.damage, 'pool');
        events.push({ type: 'squash', x: shot.tx, y: shot.ty, size: shot.blast });
      }
    }
    net.shots = net.shots.filter(({ done }) => !done);
    net.pests = net.pests.filter(({ health }) => health > 0);
    if (net.accuracy <= 0) { net.state = 'lost'; events.push({ type: 'lost' }); return; }
    if (net.active && !net.queue.length && !net.pests.length) {
      net.active = false;
      net.epoch++;
      const bonus = 35 + net.epoch * 9;
      net.money += bonus;
      if (net.epoch >= map.epochs) { net.state = 'won'; events.push({ type: 'won' }); } else events.push({ type: 'cleared', number: net.epoch, bonus });
    }
  };
  return net;
}
