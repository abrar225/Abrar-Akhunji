import { clamp, mix } from '../kit/loop.js';

/** Things on the desk that a track has to go around: [name, x, z, width, depth, height]. */
export const desk = { width: 224, depth: 118 };
export const props = {
  monitor: [0, -40, 30, 15, 12], keyboard: [-8, 21, 54, 18, 3.4], pad: [62, 23, 40, 30, 0.5], mini: [62, -39, 20, 20, 6],
  mug: [-83, -1, 13, 13, 13], books: [-80, -43, 30, 19, 12], plant: [93, -46, 15, 15, 24], notebook: [-68, 21, 25, 30, 1.6],
};
export const width = 9.6;

// Each point is [x, z, height]. The road is a smooth line through them.
export const tracks = [
  {
    id: 'morning', name: 'First Coffee', line: 'A fast lap with a full loop', light: 'day', skill: 0.55,
    points: [[-8, -19, 0.5], [-40, -20, 0.5], [-66, -20, 0.5], [-90, -17, 0.5], [-101, 2, 0.5], [-99, 26, 0.5], [-86, 42, 0.5], [-60, 47, 0.5], [-20, 47, 0.5], [20, 47, 0.5], [58, 47, 0.5], [90, 43, 0.5], [101, 24, 0.5], [98, 0, 0.5], [82, -12, 0.5], [52, -8, 0.5], [16, -6, 0.5]],
    loop: { radius: 10.5 }, start: 0.52, pads: [[0.03, 0], [0.37, -2], [0.7, 2.4], [0.93, 0]],
  },
  {
    id: 'lunch', name: 'Mind the Gap', line: 'Climb the ramp and clear the drop', light: 'evening', skill: 0.75,
    points: [[-10, 47, 0.5], [-50, 47, 0.5], [-84, 43, 0.5], [-101, 28, 0.5], [-102, 4, 0.5], [-92, -17, 1.4], [-68, -22, 4], [-42, -20, 8], [-22, -18, 12], [0, -18, 13.6], [22, -18, 11], [44, -17, 6], [66, -14, 2.2], [88, -14, 0.8], [101, 0, 0.5], [92, 15, 0.9], [68, 14, 1.1], [50, 20, 1.1], [42, 36, 0.8], [22, 47, 0.5]],
    gap: { from: [-20, -18], to: [13, -18] }, start: 0.985, pads: [[0.11, 2], [0.34, 0], [0.42, 0], [0.63, -2.2]],
  },
  {
    id: 'late', name: 'Night Build', line: 'A figure of eight over your own tail', light: 'night', skill: 0.95,
    points: [[-18, 47, 0.5], [18, 47, 0.5], [56, 47, 0.5], [89, 42, 0.5], [101, 22, 0.5], [98, -1, 0.5], [80, -13, 0.5], [50, -12, 0.6], [22, -16, 2], [-2, -15, 5], [-18, -2, 8.6], [-27, 14, 10.4], [-43, 28, 10.4], [-66, 34, 7.6], [-88, 28, 3.6], [-102, 10, 0.9], [-99, -10, 0.5], [-80, -20, 0.5], [-58, -17, 0.5], [-46, -2, 0.5], [-47, 18, 0.5], [-41, 38, 0.5]],
    start: 0.045, pads: [[0.1, 0], [0.3, -2.4], [0.42, 0], [0.74, 2.2], [0.93, 0]],
  },
];

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a) => { const length = Math.hypot(...a) || 1; return a.map((value) => value / length); };

/** Turns a list of points into evenly spaced slices of road, each with its own direction, up and curve. */
export function buildTrack(plan) {
  const spine = plan.points.map(([x, z, y]) => [x, y, z]);
  const open = Boolean(plan.loop);
  const dense = [];
  const count = spine.length;
  const pick = (index) => {
    if (!open) return spine[(index + count) % count];
    // Ghost points keep the road straight as it enters and leaves the loop.
    if (index < 0) return [spine[0][0] + 30, spine[0][1], spine[0][2]];
    if (index >= count) return [spine[count - 1][0] - 30, spine[count - 1][1], spine[count - 1][2]];
    return spine[index];
  };
  for (let index = 0; index < (open ? count - 1 : count); index++) {
    const [a, b, c, d] = [pick(index - 1), pick(index), pick(index + 1), pick(index + 2)];
    for (let step = 0; step < 60; step++) {
      const t = step / 60;
      dense.push({ at: [0, 1, 2].map((axis) => 0.5 * (2 * b[axis] + (c[axis] - a[axis]) * t + (2 * a[axis] - 5 * b[axis] + 4 * c[axis] - d[axis]) * t * t + (3 * b[axis] - a[axis] - 3 * c[axis] + d[axis]) * t ** 3)) });
    }
  }
  if (open) {
    const [enter, leave] = [spine[count - 1], spine[0]];
    // A straight run, then once around, sliding sideways so the road clears itself.
    const { radius } = plan.loop;
    const middle = (enter[0] + leave[0]) / 2;
    for (let x = enter[0]; x > middle; x -= 0.5) dense.push({ at: [x, enter[1], enter[2]] });
    for (let step = 0; step < 240; step++) {
      const t = step / 240;
      const angle = t * Math.PI * 2;
      dense.push({ at: [middle - radius * Math.sin(angle), enter[1] + radius * (1 - Math.cos(angle)), mix(enter[2], leave[2], 0.5 - 0.5 * Math.cos(t * Math.PI))], up: [Math.sin(angle), Math.cos(angle), 0], loop: true });
    }
    for (let x = middle; x > leave[0]; x -= 0.5) dense.push({ at: [x, leave[1], leave[2]] });
  }

  let length = 0;
  for (let index = 0; index < dense.length; index++) { dense[index].s = length; length += Math.hypot(...sub(dense[(index + 1) % dense.length].at, dense[index].at)); }
  const total = Math.round(length / 0.75);
  const pitch = length / total;
  const slices = [];
  for (let index = 0, cursor = 0; index < total; index++) {
    const s = index * pitch;
    while (cursor < dense.length - 1 && dense[cursor + 1].s <= s) cursor++;
    const [a, b] = [dense[cursor], dense[(cursor + 1) % dense.length]];
    const t = (s - a.s) / ((cursor === dense.length - 1 ? length : b.s) - a.s || 1);
    slices.push({ at: a.at.map((value, axis) => mix(value, b.at[axis], t)), up: a.up ?? [0, 1, 0], loop: Boolean(a.loop), gap: false, k: 0, bank: 0 });
  }
  const wrap = (index) => (index % total + total) % total;
  slices.forEach((slice, index) => { slice.t = unit(sub(slices[wrap(index + 1)].at, slices[wrap(index - 1)].at)); });
  slices.forEach((slice, index) => {
    slice.r = unit(cross(slice.t, slice.up));
    slice.k = dot(sub(slices[wrap(index + 1)].t, slices[wrap(index - 1)].t), slice.r) / (pitch * 2);
  });
  const soften = (key, reach) => { const values = slices.map((_, index) => { let sum = 0; for (let away = -reach; away <= reach; away++) sum += slices[wrap(index + away)][key]; return sum / (reach * 2 + 1); }); slices.forEach((slice, index) => { slice[key] = values[index]; }); };
  soften('k', 5);
  slices.forEach((slice) => { slice.bank = slice.loop ? 0 : clamp(slice.k * 5.5, -0.42, 0.42); });
  soften('bank', 12);
  for (const slice of slices) {
    // Lean the road into its corners.
    const flat = cross(slice.r, slice.t);
    const [cos, sin] = [Math.cos(slice.bank), Math.sin(slice.bank)];
    slice.n = unit(flat.map((value, axis) => value * cos + slice.r[axis] * sin));
    slice.r = unit(cross(slice.t, slice.n));
    slice.at[1] += Math.abs(Math.sin(slice.bank)) * width * 0.5;
  }
  const nearest = ([x, z]) => slices.reduce((best, slice, index) => (Math.hypot(slice.at[0] - x, slice.at[2] - z) + (slice.at[1] < 5 ? 40 : 0) < Math.hypot(slices[best].at[0] - x, slices[best].at[2] - z) + (slices[best].at[1] < 5 ? 40 : 0) ? index : best), 0);
  let gap = null;
  if (plan.gap) {
    const [from, to] = [nearest(plan.gap.from), nearest(plan.gap.to)];
    for (let index = from; index < to; index++) slices[index].gap = true;
    gap = { from: from * pitch, to: to * pitch };
  }
  const start = plan.start * length;
  const road = { plan, slices, length, pitch, gap, start, width, pads: plan.pads.map(([share, d]) => ({ s: share * length, d })) };
  road.index = (s) => wrap(Math.floor(((s % length) + length) % length / pitch));
  /** The road at any distance along it. */
  road.sample = (s) => {
    const along = ((s % length) + length) % length / pitch;
    const index = Math.floor(along);
    const t = along - index;
    const [a, b] = [slices[wrap(index)], slices[wrap(index + 1)]];
    const blend = (key) => [mix(a[key][0], b[key][0], t), mix(a[key][1], b[key][1], t), mix(a[key][2], b[key][2], t)];
    return { at: blend('at'), t: blend('t'), n: blend('n'), r: blend('r'), k: mix(a.k, b.k, t), gap: a.gap, loop: a.loop };
  };
  return road;
}
