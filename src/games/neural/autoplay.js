import { columns, kinds, layers, price, reachOf, rowCount } from './net.js';

const wanted = ['conv', 'conv', 'pool', 'drop', 'relu', 'conv', 'attend', 'pool', 'norm', 'attend', 'relu', 'pool', 'attend', 'drop', 'conv', 'pool', 'attend', 'norm', 'attend', 'pool'];

/** Plays the way a sensible person would: strong spots first, a mix of layers, then upgrades. Tests use it to prove every map can be won. */
export function autoplay(net, only = kinds) {
  const plan = wanted.filter((kind) => only.includes(kind));
  if (!plan.length) return;
  const worth = (kind, x, y) => {
    if (kind === 'norm') return net.towers.filter((tower) => tower.kind !== 'norm' && Math.hypot(tower.x - x, tower.y - y) < reachOf('norm')).length * 3;
    let seen = 0;
    for (const cell of net.road) { const [cx, cy] = cell.split(',').map(Number); if (cx >= 0 && cx < columns && Math.hypot(cx - x, cy - y) < reachOf(kind)) seen++; }
    return seen;
  };
  for (let turn = 0; turn < 40; turn++) {
    const built = net.towers.length;
    const kind = plan[built % plan.length];
    const upgradable = net.towers.filter(({ level, kind: type }) => level < 2 && type !== 'norm').sort((a, b) => a.level - b.level || price(a) - price(b))[0];
    if (built >= 5 && upgradable && built > net.towers.filter(({ level }) => level).length * 1.6) { if (net.money < price(upgradable)) return; net.improve(upgradable); continue; }
    if (net.money < layers[kind].cost) return;
    let best = null;
    for (let x = 0; x < columns; x++) for (let y = 0; y < rowCount; y++) if (net.free(x, y)) { const score = worth(kind, x, y) - Math.abs(x - columns / 2) * 0.05; if (!best || score > best.score) best = { x, y, score }; }
    if (!best) return;
    net.build(kind, best.x, best.y);
  }
}
