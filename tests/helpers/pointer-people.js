import { createMoodReader } from '../../src/patchbay/mood.js';

/** The same seed always makes the same person, so a failure can be repeated. */
function randomFrom(seed) {
  let state = seed * 2654435761 >>> 0;
  return () => {
    state = state + 0x6D2B79F5 | 0;
    let mixed = Math.imul(state ^ state >>> 15, 1 | state);
    mixed = mixed + Math.imul(mixed ^ mixed >>> 7, 61 | mixed) ^ mixed;
    return ((mixed ^ mixed >>> 14) >>> 0) / 4294967296;
  };
}

const view = { width: 1440, height: 900 };
// A homepage in miniature: menu links, two buttons, a row of projects, and text on open sky.
const places = [
  ...[560, 640, 720, 810].map((x, index) => ({ zone: 'control', id: `menu-${index}`, x, y: 34, width: 66, height: 40 })),
  ...[640, 790].map((x, index) => ({ zone: 'control', id: `button-${index}`, x, y: 440, width: 140, height: 46 })),
  ...[240, 480, 720, 960, 1200].map((x, index) => ({ zone: 'item', id: `project-${index}`, x, y: 660, width: 210, height: 210 })),
  { zone: 'text', x: 715, y: 170, width: 1000, height: 150 },
  { zone: 'text', x: 715, y: 340, width: 520, height: 90 },
];
const under = (x, y) => places.find(place => Math.abs(x - place.x) < place.width / 2 && Math.abs(y - place.y) < place.height / 2) ?? { zone: 'open' };

/**
 * A made-up person: their own speed, accuracy, hand tremor, curve and mouse rate.
 * Reaches follow the minimum-jerk profile and Fitts's law, with a small correction at the end.
 */
export function createPerson(seed) {
  const random = randomFrom(seed);
  const between = (low, high) => low + random() * (high - low);
  const pick = list => list[Math.floor(random() * list.length)];
  const traits = { slope: between(.1, .2), start: between(.08, .24), tremor: between(.3, 1.3), bow: between(.02, .12), gap: pick([16.7, 16.7, 8.3]), miss: between(.02, .08) };
  const events = [];
  let time = 1000;
  let x = between(300, 1100);
  let y = between(200, 700);
  let top = 0;

  function sample(nextX, nextY) {
    x = Math.min(view.width - 1, Math.max(1, nextX));
    y = Math.min(view.height - 1, Math.max(1, nextY));
    const seen = under(x, y);
    events.push({ type: 'move', x: Math.round(x), y: Math.round(y), time, zone: seen.zone, id: seen.id ?? null });
  }

  function glide(toX, toY, width = 60) {
    const fromX = x;
    const fromY = y;
    const distance = Math.hypot(toX - fromX, toY - fromY);
    if (distance < 2) return;
    const length = (traits.start + traits.slope * Math.log2(distance / width + 1)) * 1000;
    const bow = distance * between(-traits.bow, traits.bow);
    const begin = time;
    while (time - begin < length) {
      time += traits.gap * between(.9, 1.15);
      const share = Math.min(1, (time - begin) / length);
      const eased = share ** 3 * (10 - 15 * share + 6 * share ** 2);
      const side = Math.sin(eased * Math.PI) * bow;
      sample(fromX + (toX - fromX) * eased - (toY - fromY) / distance * side + between(-1, 1) * traits.tremor,
        fromY + (toY - fromY) * eased + (toX - fromX) / distance * side + between(-1, 1) * traits.tremor);
    }
  }

  function reach(place) {
    const toX = place.x + between(-.3, .3) * place.width;
    const toY = place.y + between(-.3, .3) * place.height;
    const distance = Math.hypot(toX - x, toY - y);
    glide(toX + between(-1, 1) * distance * traits.miss, toY + between(-1, 1) * distance * traits.miss, Math.min(place.width, place.height));
    if (random() < .6) { rest(between(40, 120)); glide(toX, toY, 20); }
  }

  function rest(length) { time += length; }

  function press({ dead = false, locked = false } = {}) {
    time += between(60, 130);
    events.push({ type: 'press', x: Math.round(x), y: Math.round(y), time, dead, locked });
  }

  function scroll(by, length = 500) {
    const from = top;
    const begin = time;
    while (time - begin < length) {
      time += 16.7;
      top = Math.max(0, from + by * Math.min(1, (time - begin) / length));
      events.push({ type: 'scroll', y: top, time, view: view.height });
    }
  }

  /** Idle fiddling: a slow, loose drift with no aim. */
  function wander(length) {
    const speeds = [between(.4, 1.3), between(.4, 1.3), between(.9, 2.1)];
    const size = between(25, 120);
    const offsets = [random() * 6, random() * 6, random() * 6];
    const fromX = x;
    const fromY = y;
    const begin = time;
    const at = now => [
      Math.sin(now * speeds[0] + offsets[0]) * size + Math.sin(now * speeds[2] + offsets[2]) * size * .35,
      Math.cos(now * speeds[1] + offsets[1]) * size * .7 + Math.cos(now * speeds[2]) * size * .25,
    ];
    const [zeroX, zeroY] = at(0);
    while (time - begin < length) {
      time += traits.gap;
      const [alongX, alongY] = at((time - begin) / 1000);
      sample(fromX + alongX - zeroX, fromY + alongY - zeroY);
    }
  }

  /** Some people follow the lines they read with the pointer. */
  function followLines(place) {
    for (let line = 0; line < 3; line++) {
      const y0 = place.y + (line - 1) * 26;
      glide(place.x - place.width * .4, y0, 60);
      const begin = time;
      const length = between(1300, 2600);
      while (time - begin < length) {
        time += traits.gap;
        sample(place.x + place.width * (-.4 + .75 * (time - begin) / length), y0 + between(-2, 2));
      }
    }
  }

  const find = zone => pick(places.filter(place => place.zone === zone));
  const openSpot = () => pick([{ x: 200, y: 330 }, { x: 1230, y: 330 }, { x: 180, y: 480 }, { x: 1200, y: 470 }]);

  const acts = {
    calm(length = 45000) {
      const end = time + length;
      while (time < end) {
        const roll = random();
        const quirk = random();
        if (quirk < .08) wander(between(1500, 4000));
        else if (quirk < .12) followLines(places.find(place => place.zone === 'text'));
        else if (quirk < .15) { reach(find('control')); for (let count = 0; count < 4; count++) { press(); rest(between(120, 380)); } }
        else if (quirk < .18) { reach({ ...openSpot(), width: 80, height: 60 }); press({ dead: true }); if (random() < .5) { rest(between(60, 200)); press({ dead: true }); } }
        if (roll < .3) { reach(find('control')); rest(between(150, 700)); press(); rest(between(600, 2500)); }
        else if (roll < .45) { reach(find('control')); rest(between(100, 900)); reach({ ...openSpot(), width: 80, height: 60 }); }
        else if (roll < .6) { reach(find('text')); rest(between(1500, 5000)); }
        else if (roll < .8) { scroll(between(300, 900), between(400, 1100)); rest(between(900, 3500)); }
        else if (roll < .86) { scroll(-between(200, 700), between(300, 800)); rest(between(700, 2000)); }
        else { reach({ ...openSpot(), width: 120, height: 80 }); rest(between(300, 1800)); }
      }
    },
    curious() {
      for (let count = 0; count < 3; count++) { reach(find('item')); rest(between(500, 1400)); glide(x + between(-25, 25), y + between(-20, 20), 15); rest(between(300, 700)); }
    },
    circles(centre) {
      reach({ ...centre, width: 20, height: 20 });
      const radius = between(35, 110);
      const turn = between(420, 1000);
      const way = pick([-1, 1]);
      const begin = time;
      while (time - begin < turn * between(2.6, 4)) {
        time += traits.gap;
        const angle = (time - begin) / turn * 2 * Math.PI * way;
        const wobble = radius * (1 + Math.sin(time / 300) * .15);
        sample(centre.x + Math.cos(angle) * wobble + between(-2, 2), centre.y + Math.sin(angle) * wobble * .85 + between(-2, 2));
      }
    },
    shake(centre) {
      reach({ ...centre, width: 20, height: 20 });
      const reachBy = between(45, 170);
      const swing = between(210, 400);
      const slant = between(-.6, .6);
      const begin = time;
      while (time - begin < 1700) {
        time += traits.gap;
        const side = Math.sin((time - begin) / swing * 2 * Math.PI) * reachBy;
        sample(centre.x + side + between(-3, 3), centre.y + side * slant + between(-6, 6));
      }
    },
    hesitate() {
      const control = find('control');
      if (random() < .5) {
        reach(control);
        const until = time + between(2400, 4000);
        while (time < until) { glide(control.x + between(-.4, .4) * control.width, control.y + between(-.35, .35) * control.height, 18); rest(between(60, 320)); }
      } else {
        for (let count = 0; count < 4; count++) { reach(control); rest(between(150, 500)); glide(control.x + between(-60, 60), control.y + pick([75, 90, 110]), 40); rest(between(150, 450)); }
      }
    },
    searching() {
      for (let count = 0; count < 5; count++) { scroll((count % 2 ? -1 : 1) * between(800, 2000), between(450, 1000)); rest(between(200, 900)); }
    },
    stuck(centre, locked = false) {
      reach({ ...centre, width: 20, height: 20 });
      for (let count = 0; count < 5; count++) { press({ dead: true, locked }); rest(between(60, 380)); }
    },
  };
  return { acts, events, rest, find, openSpot, now: () => time };
}

/** Plays recorded or made-up events back, reading as often as the site does. */
export function replay(events, tick = 60) {
  const reader = createMoodReader();
  const readings = [];
  let next = events[0].time;
  for (const event of [...events, { type: 'end', time: events.at(-1).time + 1200 }]) {
    while (next < event.time) {
      const { mood, level } = reader.read(next);
      readings.push({ time: next, mood, level });
      next += tick;
    }
    if (event.type !== 'end') reader[event.type](event);
  }
  return readings;
}

export const share = (readings, names) => readings.filter(({ mood }) => names.includes(mood)).length / (readings.length || 1);
