/**
 * Reads how a visit is going from pointer, press and scroll behaviour.
 * It describes the last few seconds of movement, never the person, and it stores and sends nothing.
 *
 * Zones say what is under the pointer, because the same movement means different things in different places:
 * open (empty sky), stage (a scene to drag), text, control, item (a project or article), locked (a disabled control)
 * and quiet (articles and forms, where movement is ignored).
 *
 * Moods are calm, curious, playful, unsure, lost, frustrated, reading (over a quiet zone) and asleep (no input for a while).
 */
const step = 14; // Path points are this far apart, so a 60 Hz trackpad and a 1000 Hz mouse draw the same path.
const memory = 8000;
const sleepAfter = 9000;
const enter = .6;
const leave = .32;
const holdFor = 900;
const priority = { frustrated: .15, lost: .1, playful: .05, unsure: 0, curious: -.05 };
const release = { frustrated: 850, lost: 1500, playful: 500, unsure: 520, curious: 480 };

const ramp = (value, from, to) => Math.min(1, Math.max(0, (value - from) / (to - from)));
const since = (list, time) => list.filter(entry => entry.time >= time);

/** Spread along the main direction of travel, and how thin the shape is: 0 for a line, 1 for a circle. */
function shapeOf(points) {
  const count = points.length || 1;
  const cx = points.reduce((sum, point) => sum + point.x, 0) / count;
  const cy = points.reduce((sum, point) => sum + point.y, 0) / count;
  let xx = 0;
  let yy = 0;
  let xy = 0;
  for (const { x, y } of points) {
    xx += (x - cx) ** 2;
    yy += (y - cy) ** 2;
    xy += (x - cx) * (y - cy);
  }
  const spread = Math.hypot(xx - yy, 2 * xy);
  const long = (xx + yy + spread) / 2;
  const short = Math.max(0, (xx + yy - spread) / 2);
  const angle = Math.atan2(2 * xy, xx - yy) / 2;
  return { angle, roundness: long ? Math.sqrt(short / long) : 0 };
}

/** The newest stretch that keeps bending. The straight journey to a circle is not part of the circle. */
function latestCurve(points) {
  let start = points.length;
  while (start > 0) {
    const stretch = points.slice(Math.max(0, start - 12), start);
    if (stretch.length === 12 && Math.abs(stretch.reduce((sum, point) => sum + point.turn, 0)) < .35) break;
    start--;
  }
  return points.slice(start);
}

/** Counts changes of direction, ignoring any swing smaller than `slack`. */
function reversals(values, slack) {
  let count = 0;
  let heading = 0;
  let edge = values[0];
  for (const value of values) {
    if (heading >= 0 && value > edge) { edge = value; heading ||= 1; }
    else if (heading <= 0 && value < edge) { edge = value; heading ||= -1; }
    else if (Math.abs(value - edge) >= slack) {
      count++;
      heading = -heading;
      edge = value;
    }
  }
  return count;
}

export function createMoodReader() {
  let path = [];
  let trail = [];
  let presses = [];
  let entries = [];
  let stays = [];
  let scrolls = [];
  let bounces = [];
  let page = null;
  let hover = null;
  let last = null;
  let lastInput = null;
  let readAt = null;
  let zone = 'open';
  let pace = 650;
  let mood = 'calm';
  let moodSince = 0;
  const levels = { frustrated: 0, lost: 0, playful: 0, unsure: 0, curious: 0 };

  function forget(time) {
    const old = time - memory;
    path = since(path, old);
    trail = since(trail, time - 1600);
    presses = since(presses, old);
    entries = since(entries, old);
    stays = since(stays, old);
    scrolls = since(scrolls, time - 16000);
    bounces = since(bounces, time - 30000);
  }

  /** What lies under the pointer now. Call it alone when the page moves and the pointer does not. */
  function rest({ time, zone: under = 'open', id = null }) {
    zone = under;
    if (under === 'quiet') {
      path = [];
      trail = [];
      hover = null;
      last = null;
      return false;
    }
    if (id === (hover?.id ?? null)) return false;
    if (hover) stays.push({ time, id: hover.id, zone: hover.zone, length: time - hover.time });
    hover = id === null ? null : { id, zone: under, time, pressed: false };
    return Boolean(hover);
  }

  function move({ x, y, time, zone: under = 'open', id = null, held = false }) {
    lastInput = time;
    if (rest({ time, zone: under, id })) entries.push({ time, id });
    if (under === 'quiet') return;
    const travelled = last ? Math.hypot(x - last.x, y - last.y) : 0;
    trail.push({ time, travelled, held: held && under === 'stage' });
    last = { x, y };

    const from = path.at(-1);
    const gap = from ? Math.hypot(x - from.x, y - from.y) : 0;
    if (from && gap < step) return;
    const heading = from ? Math.atan2(y - from.y, x - from.x) : 0;
    let turn = 0;
    // A pause ends one movement, so the angle across it is not a turn.
    if (from && path.length > 1 && time - from.time < 350) {
      turn = heading - from.heading;
      if (turn > Math.PI) turn -= 2 * Math.PI;
      if (turn < -Math.PI) turn += 2 * Math.PI;
    }
    if (from && time > from.time && time - from.time < 250) {
      const speed = gap / (time - from.time) * 1000;
      pace = Math.exp(Math.log(pace) + (Math.log(Math.max(40, speed)) - Math.log(pace)) * .015);
    }
    path.push({ x, y, time, heading, turn, zone: under });
  }

  /** `dead` means the press landed where nothing could happen. */
  function press({ x, y, time, dead = false, locked = false }) {
    lastInput = time;
    presses.push({ x, y, time, dead, locked });
    if (hover) hover.pressed = true;
    if (!dead) entries = entries.filter(entry => entry.id !== hover?.id);
  }

  function scroll({ y, time, view }) {
    lastInput = time;
    scrolls.push({ time, y: y / view });
  }

  /** Call on every page change, so quick returns can be noticed. */
  function visit({ time, path: next }) {
    lastInput = time;
    if (page && page.path !== next) {
      if (page.from === next && time - page.time < 4500) bounces.push({ time });
      page = { path: next, from: page.path, time };
    } else page ??= { path: next, from: null, time };
    scrolls = [];
    hover = null;
    path = [];
  }

  function evidence(time) {
    const recent = since(path, time - 1200);
    const around = since(path, time - 1700);
    const open = around.length ? around.filter(point => point.zone === 'open' || point.zone === 'stage').length / around.length : 0;
    const onOpen = ramp(open, .4, .7);

    const line = shapeOf(recent);
    const swings = recent.length > 5
      ? reversals(recent.map(({ x, y }) => x * Math.cos(line.angle) + y * Math.sin(line.angle)), 28) : 0;
    const shake = ramp(swings, 2, 3.6) * (1 - ramp(line.roundness, .3, .55));

    const curve = latestCurve(since(path, time - 3200));
    const signed = curve.reduce((sum, point) => sum + point.turn, 0);
    const total = curve.reduce((sum, point) => sum + Math.abs(point.turn), 0);
    const loops = Math.abs(signed) / (2 * Math.PI);
    const orbit = ramp(loops, .7, 1.25) * ramp(total ? Math.abs(signed) / total : 0, .55, .8)
      * ramp(shapeOf(curve).roundness, .15, .35);

    const latest = presses.at(-1);
    let dead = 0;
    if (latest?.dead && time - latest.time < 1600) {
      let weight = 0;
      let after = latest.time;
      for (const entry of presses.slice().reverse()) {
        if (!entry.dead || after - entry.time > 900 || Math.hypot(entry.x - latest.x, entry.y - latest.y) > 40) break;
        weight += entry.locked ? 1.5 : 1;
        after = entry.time;
      }
      dead = ramp(weight, 1.4, 3);
    }
    const trouble = since(presses, time - memory).some(entry => entry.dead) ? 1 : 0;

    const travel = trail.reduce((sum, entry) => sum + entry.travelled, 0);
    const speed = since(trail, time - 220).reduce((sum, entry) => sum + entry.travelled, 0) / .22;
    let hesitate = 0;
    if (hover?.zone === 'control' && !hover.pressed) {
      const circlingIt = ramp(travel, 8, 26) * (1 - ramp(travel, 280, 440));
      const returned = entries.filter(entry => entry.id === hover.id && time - entry.time < 7000).length;
      hesitate = Math.max(ramp(time - hover.time, 950, 2000) * circlingIt, ramp(returned, 1.5, 3.2));
    }

    const back = scrolls.length > 2 ? reversals(scrolls.map(entry => entry.y), .7) : 0;
    const moving = scrolls.length && time - scrolls.at(-1).time < 2500 ? 1 : 0;
    const lost = Math.max(ramp(back, 1.4, 3) * moving, ramp(bounces.length, .9, 2.2));

    let curious = 0;
    if (hover?.zone === 'item') {
      const looked = new Set(stays.filter(stay => stay.zone === 'item' && stay.length > 260 && time - stay.time < 5000).map(stay => stay.id));
      looked.delete(hover.id);
      const slow = 1 - ramp(speed / pace, .8, 1.6);
      curious = Math.max(ramp(time - hover.time, 450, 1100), ramp(looked.size, .6, 2)) * slow;
    }
    const dragged = trail.reduce((sum, entry) => sum + (entry.held ? entry.travelled : 0), 0);

    return {
      frustrated: Math.max(dead, shake * (trouble || .85 * (1 - onOpen))),
      lost,
      playful: Math.max(Math.max(shake, orbit) * onOpen * (1 - trouble), ramp(dragged, 70, 280) * .85),
      unsure: Math.max(orbit * (1 - onOpen), hesitate),
      curious,
    };
  }

  function read(time) {
    lastInput ??= time;
    const elapsed = Math.min(400, Math.max(0, time - (readAt ?? time)));
    readAt = time;
    forget(time);
    const found = evidence(time);
    for (const name of Object.keys(levels)) {
      const settle = found[name] > levels[name] ? 90 : release[name];
      levels[name] += (found[name] - levels[name]) * (1 - Math.exp(-elapsed / settle));
    }

    const wanted = choose(time);
    if (wanted !== mood) {
      mood = wanted;
      moodSince = time;
    }
    return { mood, level: levels[mood] ?? 1, levels: { ...levels } };
  }

  function choose(time) {
    if (time - lastInput > sleepAfter) return 'asleep';
    if (zone === 'quiet') return 'reading';
    const [best] = Object.keys(levels).filter(name => levels[name] >= enter)
      .sort((a, b) => levels[b] + priority[b] - levels[a] - priority[a]);
    const current = levels[mood];
    if (current === undefined) return best ?? 'calm';
    const urgent = best && (priority[best] > priority[mood] || levels[best] > current + .12);
    if (best && best !== mood && urgent && (time - moodSince > holdFor || priority[best] - priority[mood] > .04)) return best;
    if (current >= leave || time - moodSince < holdFor) return mood;
    return best ?? 'calm';
  }

  return { move, rest, press, scroll, visit, read };
}
