import { clamp, mix, seeded } from '../kit/loop.js';

export const span = 340;
export const cell = 2.125;
const side = span / cell + 1;
const pocket = 8;
const smooth = (value) => { const t = clamp(value, 0, 1); return t * t * (3 - 2 * t); };

export const places = [
  { name: 'Painted Row', x: -62, z: -58, houses: 6, radius: 34 },
  { name: 'Foghorn Point', x: 88, z: -70, houses: 3, radius: 24 },
  { name: 'Server Farm', x: 92, z: 44, houses: 5, radius: 32 },
  { name: 'Print Shop', x: -98, z: 34, houses: 4, radius: 28 },
  { name: 'Cypress Camp', x: 8, z: 104, houses: 3, radius: 24 },
  { name: 'Lighthouse Hill', x: 6, z: 2, houses: 4, radius: 32 },
];
const paints = ['#f0b7a4', '#f5d38c', '#9fc9c0', '#a8bfe4', '#e9a0ac', '#f4efe4', '#c5b3dd', '#b9d39a'];

/** The island: its ground, its buildings, and where things may be put. The same seed always gives the same island. */
export function createLand(seed = 7) {
  const random = seeded(seed);
  const lattice = Float32Array.from({ length: 4096 }, () => random() * 2 - 1);
  const at = (x, z) => lattice[((x & 63) + (z & 63) * 64)];
  function noise(x, z) {
    const [cx, cz] = [Math.floor(x), Math.floor(z)];
    const [u, v] = [smooth(x - cx), smooth(z - cz)];
    return mix(mix(at(cx, cz), at(cx + 1, cz), u), mix(at(cx, cz + 1), at(cx + 1, cz + 1), u), v);
  }

  const field = new Float32Array(side * side);
  for (let row = 0; row < side; row++) for (let column = 0; column < side; column++) {
    const x = column * cell - span / 2;
    const z = row * cell - span / 2;
    const reach = Math.hypot(x, z) / 150 + noise(x / 38 + 9, z / 38) * 0.13;
    const shore = 1 - smooth((reach - 0.74) / 0.3);
    const hills = 5.5 + noise(x / 46, z / 46 + 20) * 6.5 + noise(x / 19, z / 19) * 2.2 + noise(x / 7, z / 7) * 0.35;
    const peak = 9 * smooth(1 - Math.hypot(x - 6, z - 2) / 62);
    field[row * side + column] = mix(-5, Math.max(1.5, hills) + peak, shore);
  }
  const height = (x, z) => {
    const u = clamp((x + span / 2) / cell, 0, side - 1.001);
    const v = clamp((z + span / 2) / cell, 0, side - 1.001);
    const [column, row] = [Math.floor(u), Math.floor(v)];
    const index = row * side + column;
    return mix(mix(field[index], field[index + 1], u - column), mix(field[index + side], field[index + side + 1], u - column), v - row);
  };
  // Building plots are levelled before anything stands on them.
  for (const place of places) {
    const level = Math.max(2.4, height(place.x, place.z));
    place.y = level;
    for (let row = 0; row < side; row++) for (let column = 0; column < side; column++) {
      const away = Math.hypot(column * cell - span / 2 - place.x, row * cell - span / 2 - place.z);
      const flat = 1 - smooth((away - place.radius) / 18);
      if (flat > 0) field[row * side + column] = mix(field[row * side + column], level, flat);
    }
  }

  const solids = [];
  const pockets = new Map();
  function solid(x0, y0, z0, x1, y1, z1, color, kind = 'wall') {
    const box = { x0, y0, z0, x1, y1, z1, color, kind, mark: 0 };
    solids.push(box);
    for (let cx = Math.floor((x0 - 2) / pocket); cx <= Math.floor((x1 + 2) / pocket); cx++) for (let cz = Math.floor((z0 - 2) / pocket); cz <= Math.floor((z1 + 2) / pocket); cz++) {
      const key = cx * 4096 + cz;
      if (!pockets.has(key)) pockets.set(key, []);
      pockets.get(key).push(box);
    }
    return box;
  }
  const none = [];
  const near = (x, z) => pockets.get(Math.floor(x / pocket) * 4096 + Math.floor(z / pocket)) ?? none;

  const houses = [];
  const spots = [];
  function house(x, z, width, depth, color) {
    const y = height(x, z) - 0.05;
    const tall = 3.35;
    const wall = 0.34;
    const [w, d] = [width / 2, depth / 2];
    const door = 1.15;
    for (const face of [-1, 1]) {
      const edge = z + face * d;
      const [z0, z1] = [edge - wall / 2, edge + wall / 2];
      solid(x - w, y, z0, x - door, y + tall, z1, color);
      solid(x + door, y, z0, x + w, y + tall, z1, color);
      solid(x - door, y + 2.45, z0, x + door, y + tall, z1, color);
      const flank = x + face * w;
      const [x0, x1] = [flank - wall / 2, flank + wall / 2];
      solid(x0, y, z - d, x1, y + 1.05, z + d, color);
      solid(x0, y + 2.3, z - d, x1, y + tall, z + d, color);
      solid(x0, y + 1.05, z - d, x1, y + 2.3, z - d * 0.42, color);
      solid(x0, y + 1.05, z + d * 0.42, x1, y + 2.3, z + d, color);
    }
    solid(x - w - 0.45, y + tall, z - d - 0.45, x + w + 0.45, y + tall + 0.32, z + d + 0.45, '#fffaf0', 'roof');
    solid(x - w + 0.6, y + tall + 0.32, z - d + 0.6, x - w + 2.4, y + tall + 1.5, z - d + 2.1, color, 'crate');
    // Two crates make a staircase to the roof.
    solid(x + w + 0.5, y - 0.4, z - 0.9, x + w + 2.1, y + 1.2, z + 0.7, '#b98a56', 'crate');
    solid(x + w + 0.5, y - 0.4, z + 0.7, x + w + 2.1, y + 2.35, z + 2.3, '#a57743', 'crate');
    houses.push({ x, z, y, w, d, doors: [{ x, z: z - d - 1.6 }, { x, z: z + d + 1.6 }] });
    spots.push({ x: x - w * 0.45, z: z - d * 0.3 }, { x: x + w * 0.45, z: z + d * 0.35 });
    if (random() < 0.5) spots.push({ x, z, roof: true });
  }
  for (const place of places) {
    let built = 0;
    for (let tries = 0; built < place.houses && tries < 400; tries++) {
      const angle = random() * Math.PI * 2;
      const away = place.name === 'Lighthouse Hill' ? 15 + random() * (place.radius - 17) : random() * (place.radius - 6);
      const [x, z] = [place.x + Math.cos(angle) * away, place.z + Math.sin(angle) * away];
      const [width, depth] = [8 + random() * 4, 7.5 + random() * 4];
      if (houses.some((other) => Math.abs(other.x - x) < other.w + width / 2 + 5.2 && Math.abs(other.z - z) < other.d + depth / 2 + 5.2)) continue;
      house(x, z, width, depth, paints[Math.floor(random() * paints.length)]);
      built++;
    }
    spots.push({ x: place.x + 4, z: place.z + 9 }, { x: place.x - 8, z: place.z - 7 });
  }

  // The lighthouse, and the bridge tower standing where the road leaves the island.
  const hill = places.at(-1);
  const lighthouse = { x: hill.x, z: hill.z, y: hill.y };
  solid(hill.x - 2.6, hill.y - 1, hill.z - 2.6, hill.x + 2.6, hill.y + 19, hill.z + 2.6, '#f7f3e8', 'hidden');
  const bridge = { x: 118, z: -98 };
  for (const across of [-6, 6]) solid(bridge.x + across * 0.7 - 1.3, -4, bridge.z + across * 0.7 - 1.3, bridge.x + across * 0.7 + 1.3, 40, bridge.z + across * 0.7 + 1.3, '#c0432c', 'hidden');

  const clear = (x, z, room) => houses.every((other) => Math.abs(other.x - x) > other.w + room || Math.abs(other.z - z) > other.d + room) && Math.hypot(x - hill.x, z - hill.z) > 7 + room;
  const trees = [];
  const rocks = [];
  for (let tries = 0; trees.length < 330 && tries < 5000; tries++) {
    const [x, z] = [(random() - 0.5) * 290, (random() - 0.5) * 290];
    const y = height(x, z);
    if (y < 2 || !clear(x, z, 3.4) || noise(x / 26 + 40, z / 26) < -0.12 + random() * 0.3) continue;
    const size = 0.8 + random() * 0.65;
    trees.push({ x, y, z, size, turn: random() * 6.28, tone: random() });
    solid(x - 0.34, y - 1, z - 0.34, x + 0.34, y + 3.4 * size, z + 0.34, '', 'hidden');
  }
  for (let tries = 0; rocks.length < 90 && tries < 2000; tries++) {
    const [x, z] = [(random() - 0.5) * 290, (random() - 0.5) * 290];
    const y = height(x, z);
    if (y < 0.7 || !clear(x, z, 3.4)) continue;
    const size = 0.8 + random() ** 2 * 2.2;
    rocks.push({ x, y, z, size, turn: random() * 6.28, tone: random() });
    solid(x - size * 0.72, y - 1, z - size * 0.72, x + size * 0.72, y + size * 0.72, z + size * 0.72, '', 'hidden');
  }
  for (let tries = 0, camps = 0; camps < 26 && tries < 900; tries++) {
    const [x, z] = [(random() - 0.5) * 260, (random() - 0.5) * 260];
    if (height(x, z) < 2.2 || !clear(x, z, 9)) continue;
    const y = height(x, z);
    solid(x - 0.8, y - 0.8, z - 0.8, x + 0.8, y + 1.2, z + 0.8, '#b98a56', 'crate');
    if (random() < 0.6) solid(x + 0.9, y - 0.8, z - 0.6, x + 2.3, y + 0.95, z + 0.8, '#a57743', 'crate');
    spots.push({ x: x - 1.8, z: z + 0.4 });
    camps++;
  }
  for (const spot of spots) spot.y = spot.roof ? height(spot.x, spot.z) + 3.65 : height(spot.x, spot.z);

  /** The highest thing under your feet that you could be standing on. */
  function floor(x, z, y) {
    let best = height(x, z);
    for (const box of near(x, z)) if (x > box.x0 - 0.3 && x < box.x1 + 0.3 && z > box.z0 - 0.3 && z < box.z1 + 0.3 && box.y1 <= y + 0.5 && box.y1 > best) best = box.y1;
    return best;
  }
  function blocked(x, z, y, radius = 0.4) {
    if (height(x, z) < -0.7) return true;
    for (const box of near(x, z)) if (x > box.x0 - radius && x < box.x1 + radius && z > box.z0 - radius && z < box.z1 + radius && box.y1 > y + 0.5 && box.y0 < y + 1.7) return true;
    return false;
  }
  let stamp = 0;
  /** How far a straight line gets before it meets the ground or a wall. */
  function trace(x, y, z, dx, dy, dz, reach) {
    let hit = reach;
    stamp++;
    for (let walked = 0; walked <= hit + 2; walked += 4) {
      const t = Math.min(walked, reach);
      for (const box of near(x + dx * t, z + dz * t)) {
        if (box.mark === stamp) continue;
        box.mark = stamp;
        let [from, to] = [0, hit];
        for (const [start, step, low, high] of [[x, dx, box.x0, box.x1], [y, dy, box.y0, box.y1], [z, dz, box.z0, box.z1]]) {
          if (Math.abs(step) < 1e-9) { if (start < low || start > high) to = -1; continue; }
          const a = (low - start) / step;
          const b = (high - start) / step;
          from = Math.max(from, Math.min(a, b));
          to = Math.min(to, Math.max(a, b));
        }
        if (from <= to) hit = Math.min(hit, from);
      }
    }
    for (let t = Math.min(1.2, hit); t <= hit; t += 1.2) if (y + dy * t < height(x + dx * t, z + dz * t)) return Math.max(0, t - 0.6);
    return hit;
  }
  return { near, height, floor, blocked, trace, solids, houses, trees, rocks, spots, lighthouse, bridge, field, side };
}
