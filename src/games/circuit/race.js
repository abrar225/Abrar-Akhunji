import { clamp, seeded } from '../kit/loop.js';

export const laps = 4;
export const liveries = [
  { name: 'You', body: '#ff5a2f', stripe: '#fff6e0' }, { name: 'Cumulus', body: '#2f7fd6', stripe: '#ffd34d' }, { name: 'Undertow', body: '#1fae8a', stripe: '#fff6e0' }, { name: 'Night Shift', body: '#7a55d8', stripe: '#ff9ed1' },
];
const top = 31;
const rush = 45;
const leapSpeed = 20;
const wrap = (angle) => Math.atan2(Math.sin(angle), Math.cos(angle));

/** A race in road coordinates: how far along (s), how far across (d) and which way the nose points. */
export function createRace({ road, solo = false, seed = 1, best = null, auto = false }) {
  const random = seeded(seed);
  const events = [];
  const grid = solo ? 1 : 4;
  const cars = Array.from({ length: grid }, (_, index) => {
    // You start at the back, so there is always someone to pass.
    const slot = solo ? 0 : (index + 3) % 4;
    return {
      index, name: liveries[index].name, bot: index > 0 || auto, s: road.start - 5 - slot * 5.5, d: slot % 2 ? 2.3 : -2.3, nose: 0, way: 0, v: 0, drift: 0, charge: 0, boost: 0, air: 0, lift: 0, steer: 0,
      lap: 0, marks: [], done: 0, place: slot + 1, fell: 0, spin: 0, bump: 0, line: (random() - 0.5) * 2.4, skill: road.plan.skill * (0.86 + random() * 0.28),
    };
  });
  const race = { road, cars, events, time: 0, countdown: 3.2, solo, over: false, player: cars[0], trail: [], ghost: best, lapStart: 0, bestLap: Infinity, bestTrail: null };
  const half = road.width / 2 - 1.05;

  function steerFor(car) {
    const ahead = 5 + car.v * 0.32;
    const { k } = road.sample(car.s + ahead);
    const target = clamp(k * 42 + car.line, -half * 0.72, half * 0.72);
    let lane = target;
    for (const pad of road.pads) { const away = ((pad.s - car.s) % road.length + road.length) % road.length; if (away < 34) lane = pad.d; }
    for (const other of cars) if (other !== car && other.s > car.s && other.s - car.s < 11 && Math.abs(other.d - lane) < 2.1) lane += lane > other.d ? 1.9 : -1.9;
    const nose = Math.atan2(clamp(lane, -half + 0.5, half - 0.5) - car.d, ahead);
    return clamp((nose - car.nose) * 3.4 + k * car.v * 0.22, -1, 1);
  }

  function drive(car, intent, dt) {
    const here = road.sample(car.s);
    car.bump = Math.max(0, car.bump - dt);
    if (car.fell > 0) {
      car.fell -= dt;
      car.lift -= (1.6 - car.fell) * 34 * dt;
      car.spin += dt * 5;
      if (car.fell <= 0) Object.assign(car, { s: Math.floor(car.s / road.length) * road.length + road.gap.from - 46, d: 0, nose: 0, way: 0, v: 27, lift: 0, spin: 0, boost: 0.6, charge: 0, drift: 0 });
      return;
    }
    car.steer += (intent.steer - car.steer) * (1 - Math.exp(-dt * 12));
    const chase = car.bot ? clamp(1 + ((race.player.s - car.s) / 60) * 0.075, 0.93, 1.07) * (0.87 + car.skill * 0.12) : 1;
    const limit = (car.boost > 0 ? rush : top) * chase;
    const pull = car.boost > 0 ? 2.6 : 1.15;
    const flying = here.gap;
    if (!flying) {
      if (intent.brake) car.v += (-6 - car.v) * (1 - Math.exp(-dt * 1.9));
      else if (intent.gas) car.v += (limit - car.v) * (1 - Math.exp(-dt * pull));
      else car.v += (0 - car.v) * (1 - Math.exp(-dt * 0.55));
      if (!here.loop) car.v -= here.t[1] * 9 * dt;
      else car.v = Math.max(car.v, 25);
      car.v = Math.max(car.v, car.bot || intent.gas ? 3 : -4);
    }
    car.boost = Math.max(0, car.boost - dt);

    // Hold drift through a corner to charge, let go to shoot out of it.
    if (!car.drift && intent.drift && Math.abs(car.steer) > 0.3 && car.v > 16 && !flying) { car.drift = Math.sign(car.steer); car.charge = 0; if (!car.bot) events.push({ type: 'drift', car }); }
    if (car.drift) {
      const before = Math.floor(car.charge);
      car.charge = Math.min(3, car.charge + dt * (0.75 + Math.max(0, car.steer * car.drift) * 0.75));
      if (Math.floor(car.charge) > before && !car.bot) events.push({ type: 'charged', car, level: Math.floor(car.charge) });
      if (!intent.drift || car.v < 13) {
        const level = Math.floor(car.charge);
        if (level && car.v >= 13) { car.boost = Math.max(car.boost, [0, 0.55, 0.95, 1.5][level]); events.push({ type: 'boost', car }); }
        car.drift = 0;
        car.charge = 0;
      }
    }
    const speed = Math.max(0.2, Math.min(1, Math.abs(car.v) / 12));
    const turn = flying ? 0 : (car.drift ? car.drift * 0.85 + car.steer * 1.75 : car.steer * 2.25) * speed * Math.sign(car.v || 1);
    const along = car.v * Math.cos(car.way) / Math.max(0.45, 1 - here.k * car.d);
    // The road does part of the turning, the way a toy track guides a car.
    const guide = flying ? 1 : car.drift ? 0.5 : 0.58;
    car.nose = clamp(wrap(car.nose + (turn - here.k * along * (1 - guide)) * dt), -1.25, 1.25);
    if (!intent.steer && !car.drift) car.nose *= Math.exp(-dt * 2.4);
    car.way += wrap(car.nose - car.way) * (1 - Math.exp(-dt * (car.drift ? 3.6 : 11)));
    car.s += along * dt;
    car.d += car.v * Math.sin(car.way) * dt;
    if (Math.abs(car.d) > half) {
      const hard = Math.abs(car.v * Math.sin(car.way));
      car.d = clamp(car.d, -half, half);
      if (Math.sign(car.way) === Math.sign(car.d)) { car.way *= -0.25; car.nose *= 0.45; car.v *= 1 - Math.min(0.32, hard * 0.018 + dt * 0.7); }
      if (!car.bot && car.bump <= 0 && hard > 2) { car.bump = 0.22; events.push({ type: 'scrape', car, side: Math.sign(car.d) }); }
    }

    const next = road.sample(car.s);
    if (next.gap && !flying) {
      if (car.v < leapSpeed) { car.fell = 1.5; events.push({ type: 'fell', car }); return; }
      car.air = 0.001;
      events.push({ type: 'leap', car });
    }
    if (next.gap) {
      car.air += dt;
      const share = clamp((((car.s % road.length) + road.length) % road.length - road.gap.from) / (road.gap.to - road.gap.from), 0, 1);
      car.lift = Math.sin(share * Math.PI) * 2.2;
    } else if (car.air > 0) { car.air = 0; car.lift = 0; events.push({ type: 'landed', car }); }

    const spot = ((car.s % road.length) + road.length) % road.length;
    for (const pad of road.pads) if (Math.abs(spot - pad.s) < 3 && Math.abs(car.d - pad.d) < 2.4 && car.boost < 0.75) { car.boost = 1.05; events.push({ type: 'boost', car, pad }); }
  }

  function crowd() {
    for (let one = 0; one < cars.length; one++) for (let two = one + 1; two < cars.length; two++) {
      const [a, b] = [cars[one], cars[two]];
      const [ds, dd] = [b.s - a.s, b.d - a.d];
      if (a.fell > 0 || b.fell > 0 || Math.abs(ds) > 3.7 || Math.abs(dd) > 1.95) continue;
      if (Math.abs(dd) / 1.95 > Math.abs(ds) / 3.7) {
        const push = (1.95 - Math.abs(dd)) / 2 * (Math.sign(dd) || 1);
        a.d = clamp(a.d - push, -half, half); b.d = clamp(b.d + push, -half, half);
      } else {
        const push = (3.7 - Math.abs(ds)) / 2 * (Math.sign(ds) || 1);
        a.s -= push; b.s += push;
        const [front, back] = ds > 0 ? [b, a] : [a, b];
        if (back.v > front.v) { const swap = (back.v - front.v) * 0.6; back.v -= swap; front.v += swap; }
      }
      if ((!a.bot || !b.bot) && race.player.bump <= 0) { race.player.bump = 0.3; events.push({ type: 'bump', car: race.player }); }
    }
  }

  function count(car) {
    const passed = Math.floor((car.s - road.start) / road.length);
    if (car.done || passed < car.lap || car.s < road.start) return;
    if (passed > car.lap - 1 && passed >= 1 && car.marks.length < passed) {
      const since = car.marks.at(-1) ?? 0;
      car.marks.push(race.time);
      const lap = race.time - since;
      if (car === race.player) {
        if (lap < race.bestLap) { race.bestLap = lap; race.bestTrail = race.trail; }
        events.push({ type: 'lap', car, lap, number: passed });
        race.trail = [];
        race.lapStart = race.time;
      }
      if (passed >= laps) { car.done = race.time; if (car === race.player) { race.over = true; car.bot = true; events.push({ type: 'finish', car }); } }
    }
    car.lap = Math.min(laps - 1, passed);
  }

  race.step = (intent, dt) => {
    if (race.countdown > 0) {
      const before = Math.ceil(race.countdown - 0.2);
      race.countdown -= dt;
      const now = Math.ceil(race.countdown - 0.2);
      if (now !== before) events.push({ type: now > 0 ? 'count' : 'go' });
      if (race.countdown > 0.2) return;
    }
    race.time += dt;
    for (const car of cars) drive(car, car.bot ? { gas: true, brake: false, drift: false, steer: steerFor(car) } : intent, dt);
    crowd();
    for (const car of cars) count(car);
    const order = [...cars].sort((a, b) => (a.done || Infinity) - (b.done || Infinity) || b.s - a.s);
    order.forEach((car, index) => { if (!car.done || !car.fixed) car.place = index + 1; if (car.done) car.fixed = true; });
    const { player } = race;
    if (!player.done && race.time - race.lapStart >= race.trail.length * 0.1) race.trail.push([Math.round(((player.s - road.start) - player.lap * road.length) * 10) / 10, Math.round(player.d * 100) / 100, Math.round(player.nose * 100) / 100]);
  };
  /** Where the ghost of your best lap is right now. */
  race.shade = () => {
    if (!race.ghost?.length || race.time <= 0) return null;
    const at = (race.time - race.lapStart) * 10;
    const index = Math.floor(at);
    const [a, b] = [race.ghost[index], race.ghost[index + 1]];
    if (!a || !b) return null;
    const t = at - index;
    return { s: road.start + a[0] + (b[0] - a[0]) * t, d: a[1] + (b[1] - a[1]) * t, nose: a[2] + (b[2] - a[2]) * t };
  };
  return race;
}
