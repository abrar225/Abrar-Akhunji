const steps = 36;
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

// A loop is flown before the plane carries on, entered at its lowest point.
function withLoops(marks) {
  return marks.flatMap((mark, index) => {
    if (!mark.loop) return [{ ...mark, mark: index }];
    const { x, y, loop: radius } = mark;
    const way = Math.sign(radius);
    const size = Math.abs(radius);
    // Eight points are enough for the curve to read as a circle.
    const ring = Array.from({ length: 8 }, (_, step) => {
      const angle = step / 8 * Math.PI * 2 - .35;
      return { x: x + way * Math.sin(angle) * size, y: y - size + Math.cos(angle) * size, mark: step ? undefined : index };
    });
    return [...ring, { x: x + way * size * .42, y: y - size * .02 }];
  });
}

/** One smooth line through every mark, sampled so drawing never has to ask the browser for its shape. */
export function buildRoute(marks) {
  const points = withLoops(marks);
  const samples = [];
  const stops = [];
  const segments = [];
  let length = 0;
  let previous = points[0];

  points.forEach((point, index) => {
    if (point.mark !== undefined) stops[point.mark] = length;
    const next = points[index + 1];
    if (!next) return;
    const before = points[index - 1] ?? point;
    const after = points[index + 2] ?? next;
    const c1 = { x: point.x + (next.x - before.x) / 6, y: point.y + (next.y - before.y) / 6 };
    const c2 = { x: next.x - (after.x - point.x) / 6, y: next.y - (after.y - point.y) / 6 };
    const start = length;
    for (let step = index ? 1 : 0; step <= steps; step++) {
      const t = step / steps;
      const u = 1 - t;
      const [a, b, c, d] = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
      const spot = { x: a * point.x + b * c1.x + c * c2.x + d * next.x, y: a * point.y + b * c1.y + c * c2.y + d * next.y };
      length += Math.hypot(spot.x - previous.x, spot.y - previous.y);
      samples.push({ ...spot, at: length });
      previous = spot;
    }
    const round = value => value.toFixed(1);
    segments.push({
      start, end: length,
      path: `M${round(point.x)} ${round(point.y)}C${round(c1.x)} ${round(c1.y)} ${round(c2.x)} ${round(c2.y)} ${round(next.x)} ${round(next.y)}`,
    });
  });

  return { samples, segments, stops, length };
}

export function pointOn({ samples, length }, distance) {
  const at = clamp(distance, 0, length);
  let low = 0;
  let high = samples.length - 1;
  while (high - low > 1) {
    const middle = (low + high) >> 1;
    if (samples[middle].at < at) low = middle;
    else high = middle;
  }
  const from = samples[low];
  const to = samples[high];
  const part = to.at > from.at ? (at - from.at) / (to.at - from.at) : 0;
  return { x: from.x + (to.x - from.x) * part, y: from.y + (to.y - from.y) * part };
}

export function headingOn(route, distance) {
  const back = pointOn(route, distance - 14);
  const ahead = pointOn(route, distance + 14);
  const size = Math.hypot(ahead.x - back.x, ahead.y - back.y) || 1;
  return { x: (ahead.x - back.x) / size, y: (ahead.y - back.y) / size };
}

/** The plane passes each mark as that mark crosses the reading line. */
export function distanceAt(scroll, marks, stops, line) {
  // A low mark never holds the plane back from a higher one after it, as in the take-off loop.
  const gates = [];
  for (let index = marks.length - 1; index >= 0; index--) {
    const gate = Math.max(0, marks[index].y - line);
    if (!gates.length || gate < gates[0].gate) gates.unshift({ gate, stop: stops[index] });
  }
  const next = gates.findIndex(({ gate }) => gate > scroll);
  if (next === 0) return gates[0].stop;
  if (next < 0) return gates.at(-1).stop;
  const from = gates[next - 1];
  const to = gates[next];
  return from.stop + (to.stop - from.stop) * (scroll - from.gate) / (to.gate - from.gate);
}
