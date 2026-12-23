import { clamp, seeded } from '../kit/loop.js';
import { createLand, places } from './land.js';

export const weapons = {
  dropper: { name: 'Dropper', damage: 13, every: 0.27, spread: 0.012, speed: 85, life: 0.75, clip: 12, reload: 1.1, sound: 'shot', reach: 34 },
  sprayer: { name: 'Sprayer', damage: 11, every: 0.115, spread: 0.026, speed: 95, life: 0.8, clip: 30, reload: 1.7, sound: 'shot', auto: true, reach: 42 },
  scatter: { name: 'Scatter', damage: 11, every: 0.85, spread: 0.085, speed: 75, life: 0.3, clip: 6, reload: 1.9, sound: 'heavy', pellets: 8, reach: 13 },
  longshot: { name: 'Longshot', damage: 74, every: 1.25, spread: 0.002, speed: 210, life: 1, clip: 5, reload: 2.3, sound: 'long', zoom: 20, reach: 95 },
  splash: { name: 'Splash', damage: 62, every: 0.95, spread: 0.01, speed: 34, life: 3, clip: 4, reload: 2.2, sound: 'throw', drop: 15, blast: 5.2, reach: 28 },
};
export const levels = [{ id: 'easy', name: 'Drizzle', line: 'Rivals take their time', skill: 0.45 }, { id: 'normal', name: 'Downpour', line: 'A fair fight', skill: 0.75 }, { id: 'hard', name: 'Gale', line: 'They don’t miss much', skill: 1.1 }];
const names = ['Overfit', 'Softmax', 'Segfault', 'Null Pointer', 'Off By One', 'Race Condition', 'Merge Conflict', 'Cache Miss', 'Stack Trace', 'Deadlock', 'Epoch', 'Gradient', 'Regex', 'Kernel Panic', 'Tab Space'];
const colors = ['#ff7a45', '#f04f78', '#ffd34d', '#5ad1a4', '#4aa8ff', '#a678ff', '#ff9ed1', '#7be0ff', '#c6e05a', '#ff5a3c', '#35c2c2', '#e8a13a', '#8a8dff', '#e86ad6', '#7ccf6a'];
const rings = [[34, 28, 104, 1], [22, 24, 62, 2], [17, 20, 33, 4], [12, 17, 13, 7], [8, 16, 0.5, 11]];
const wrap = (angle) => Math.atan2(Math.sin(angle), Math.cos(angle));
const gravity = 21;
const eye = 1.55;

/** One match from the drop to the last one standing. It knows nothing about drawing, so a test can play it too. */
export function createMatch({ seed = 1, skill = 0.75, land = createLand(), player = true } = {}) {
  const random = seeded(seed);
  const events = [];
  const balls = [];
  const loot = [];
  const heading = random() * Math.PI * 2;
  const plane = { x: 0, y: 88, z: 0, dx: Math.cos(heading), dz: Math.sin(heading), t: -165, side: (random() - 0.5) * 60 };
  const storm = { x: 0, z: 0, radius: 185, from: { x: 0, z: 0, radius: 185 }, next: { x: 0, z: 0, radius: 185 }, stage: -1, moving: false, left: 26, damage: 1 };
  const fighters = Array.from({ length: 16 }, (_, index) => ({
    index, name: index ? names[index - 1] : player ? 'You' : 'Abrar', color: index ? colors[index - 1] : '#ff7a45', bot: index > 0 || !player,
    x: 0, y: 88, z: 0, vx: 0, vy: 0, vz: 0, yaw: heading, pitch: 0, health: 100, shield: 0, alive: true, mode: 'aboard', kills: 0, place: 0,
    slots: [{ kind: 'dropper', ammo: weapons.dropper.clip }, null], slot: 0, cool: 0, loading: 0, step: 0, grounded: false, hurt: 0, kick: 0, aiming: false,
    mind: { leap: 60 + random() * 210, think: random(), aim: 0, seen: 0, jink: 1, side: 1, burst: 0, rest: 0, skill: skill * (0.7 + random() * 0.6), stuck: 0, turn: 0, detour: 0, goal: null, foe: null, lastX: 0, lastZ: 0 },
  }));
  const match = { land, fighters, balls, loot, events, storm, plane, time: 0, alive: 16, over: false, player: fighters[0] };

  function drop(kind, x, y, z) { loot.push({ id: match.time + loot.length + random(), kind, x, y, z }); }
  for (const spot of land.spots) {
    const roll = random();
    const kind = roll < 0.27 ? 'sprayer' : roll < 0.45 ? 'scatter' : roll < 0.57 ? 'longshot' : roll < 0.68 ? 'splash' : roll < 0.86 ? 'shield' : 'patch';
    drop(kind, spot.x, spot.y, spot.z);
    if (random() < 0.45) drop(random() < 0.55 ? 'shield' : 'patch', spot.x + 1.1, spot.y, spot.z + 0.5);
  }

  function hurt(target, amount, from, headshot = false) {
    if (!target.alive || match.over) return;
    const soaked = Math.min(target.shield, amount);
    target.shield -= soaked;
    target.health -= amount - soaked;
    target.hurt = 0.35;
    target.hurtBy = from ? { x: from.x, z: from.z } : null;
    if (from?.bot === false || !target.bot) events.push({ type: 'hurt', target, from, amount: Math.round(amount), headshot, shielded: soaked >= amount });
    if (target.bot && from && !target.mind.foe) Object.assign(target.mind, { foe: from, seen: 0.2, think: 0 });
    if (target.health > 0) return;
    target.alive = false;
    target.health = 0;
    target.place = match.alive;
    match.alive--;
    if (from && from !== target) {
      from.kills++;
      // Clearing a rival gives a little back, which keeps the winner of one fight ready for the next.
      from.shield = Math.min(100, from.shield + 25);
    }
    events.push({ type: 'out', target, from });
    for (const slot of target.slots) if (slot && slot.kind !== 'dropper') drop(slot.kind, target.x + random() - 0.5, target.y, target.z + random() - 0.5);
    drop(random() < 0.6 ? 'shield' : 'patch', target.x + 0.9, target.y, target.z);
    if (match.alive === 1) {
      match.over = true;
      const winner = fighters.find((fighter) => fighter.alive);
      winner.place = 1;
      events.push({ type: 'won', target: winner });
    }
  }

  const direction = (yaw, pitch) => [Math.cos(yaw) * Math.cos(pitch), Math.sin(pitch), Math.sin(yaw) * Math.cos(pitch)];
  /** Where the third-person camera sits, pulled in if a wall is behind you. */
  function camera(fighter) {
    const [dx, dy, dz] = direction(fighter.yaw, fighter.pitch);
    const flying = fighter.mode !== 'foot';
    const shoulder = flying ? 0 : 0.62;
    const [px, py, pz] = [fighter.x - Math.sin(fighter.yaw) * shoulder, fighter.y + (flying ? 2.4 : 1.72), fighter.z + Math.cos(fighter.yaw) * shoulder];
    const want = flying ? 9 : fighter.aiming ? 2 : 3.6;
    const room = Math.max(0.3, land.trace(px, py, pz, -dx, -dy, -dz, want + 0.3) - 0.3);
    return { x: px - dx * room, y: Math.max(py - dy * room, land.height(px - dx * room, pz - dz * room) + 0.35), z: pz - dz * room, dx, dy, dz };
  }
  function firstBody(shooter, x, y, z, dx, dy, dz, reach, wide = 0.46) {
    let [best, hit] = [reach, null];
    for (const other of fighters) {
      if (!other.alive || other === shooter || other.mode === 'aboard') continue;
      const [ox, oz] = [other.x - x, other.z - z];
      const flat = dx * dx + dz * dz || 1e-9;
      const t = clamp((ox * dx + oz * dz) / flat, 0, best);
      const height = y + dy * t - other.y;
      if (Math.hypot(ox - dx * t, oz - dz * t) < wide && height > -0.1 && height < 1.95 && t < best) { best = t; hit = { other, t, head: height > 1.42 }; }
    }
    return hit;
  }

  function shoot(fighter) {
    const held = fighter.slots[fighter.slot];
    const gun = weapons[held.kind];
    let [dx, dy, dz] = direction(fighter.yaw, fighter.pitch);
    const [x, y, z] = [fighter.x + dx * 0.55 - Math.sin(fighter.yaw) * 0.28, fighter.y + 1.42, fighter.z + dz * 0.55 + Math.cos(fighter.yaw) * 0.28];
    if (!fighter.bot) {
      // Paint leaves the launcher but lands where the crosshair points.
      const view = camera(fighter);
      const wall = land.trace(view.x, view.y, view.z, dx, dy, dz, 160);
      const far = Math.max(4.5, firstBody(fighter, view.x, view.y, view.z, dx, dy, dz, wall)?.t ?? wall);
      const [tx, ty, tz] = [view.x + dx * far - x, view.y + dy * far - y, view.z + dz * far - z];
      const length = Math.hypot(tx, ty, tz) || 1;
      [dx, dy, dz] = [tx / length, ty / length, tz / length];
    }
    held.ammo--;
    fighter.cool = gun.every;
    fighter.kick = 1;
    const loose = gun.spread * (fighter.aiming ? 0.45 : 1) * (Math.hypot(fighter.vx, fighter.vz) > 3 ? 1.35 : 1);
    for (let pellet = 0; pellet < (gun.pellets ?? 1); pellet++) {
      const [a, b, c] = [dx + (random() - 0.5) * 2 * loose, dy + (random() - 0.5) * 2 * loose, dz + (random() - 0.5) * 2 * loose];
      const length = Math.hypot(a, b, c);
      balls.push({ x, y, z, dx: a / length, dy: b / length, dz: c / length, fall: 0, life: gun.life, gun, from: fighter, big: Boolean(gun.blast) });
    }
    events.push({ type: 'shot', from: fighter, sound: gun.sound });
    if (held.ammo <= 0) fighter.loading = gun.reload;
  }

  function splash(ball, x, y, z) {
    events.push({ type: 'splash', x, y, z, color: ball.from.color });
    for (const other of fighters) {
      if (!other.alive || other.mode === 'aboard') continue;
      const away = Math.hypot(other.x - x, other.y + 0.9 - y, other.z - z);
      if (away < ball.gun.blast) hurt(other, ball.gun.damage * (1 - away / ball.gun.blast * 0.65) * (other === ball.from ? 0.4 : 1), ball.from);
    }
  }

  function moveBalls(dt) {
    for (const ball of balls) {
      ball.life -= dt;
      const { gun } = ball;
      if (gun.drop) ball.fall += gun.drop * dt;
      let [vx, vy, vz] = [ball.dx * gun.speed, ball.dy * gun.speed - ball.fall, ball.dz * gun.speed];
      const speed = Math.hypot(vx, vy, vz);
      const reach = speed * dt;
      [vx, vy, vz] = [vx / speed, vy / speed, vz / speed];
      const wall = land.trace(ball.x, ball.y, ball.z, vx, vy, vz, reach);
      const body = firstBody(ball.from, ball.x, ball.y, ball.z, vx, vy, vz, wall);
      const went = body?.t ?? wall;
      [ball.x, ball.y, ball.z] = [ball.x + vx * went, ball.y + vy * went, ball.z + vz * went];
      if (body || wall < reach) {
        ball.life = 0;
        if (gun.blast) splash(ball, ball.x, ball.y, ball.z);
        else {
          if (body) hurt(body.other, gun.damage * (body.head ? 1.5 : 1), ball.from, body.head);
          events.push({ type: 'splat', x: ball.x, y: ball.y, z: ball.z, dx: vx, dy: vy, dz: vz, color: ball.from.color, body: Boolean(body) });
        }
      } else if (ball.life <= 0 && gun.blast) splash(ball, ball.x, ball.y, ball.z);
    }
    for (let index = balls.length - 1; index >= 0; index--) if (balls[index].life <= 0) balls.splice(index, 1);
  }

  function collect(fighter, swap) {
    for (let index = loot.length - 1; index >= 0; index--) {
      const item = loot[index];
      if (Math.abs(item.x - fighter.x) > 1.5 || Math.abs(item.z - fighter.z) > 1.5 || Math.abs(item.y - fighter.y) > 1.6) continue;
      if (item.kind === 'shield') { if (fighter.shield >= 100) continue; fighter.shield = Math.min(100, fighter.shield + 50); }
      else if (item.kind === 'patch') { if (fighter.health >= 100) continue; fighter.health = Math.min(100, fighter.health + 50); }
      else {
        if (fighter.slots.some((slot) => slot?.kind === item.kind)) continue;
        let free = fighter.slots.findIndex((slot) => !slot || slot.kind === 'dropper');
        if (free < 0) { if (!swap) continue; free = fighter.slot; }
        const old = fighter.slots[free];
        if (old && old.kind !== 'dropper') drop(old.kind, fighter.x + 0.2, fighter.y, fighter.z);
        fighter.slots[free] = { kind: item.kind, ammo: weapons[item.kind].clip };
        fighter.slot = free;
        fighter.loading = 0;
        swap = false;
      }
      loot.splice(index, 1);
      if (!fighter.bot) events.push({ type: 'found', kind: item.kind });
    }
  }

  function act(fighter, intent, dt) {
    fighter.yaw = intent.yaw;
    fighter.pitch = clamp(intent.pitch, -1.35, 1.25);
    fighter.hurt = Math.max(0, fighter.hurt - dt);
    fighter.kick = Math.max(0, fighter.kick - dt * 9);
    if (fighter.mode === 'aboard') {
      Object.assign(fighter, { x: plane.x, y: plane.y, z: plane.z });
      if (!intent.jump && plane.t < 150) return;
      Object.assign(fighter, { mode: 'glide', vx: plane.dx * 16, vz: plane.dz * 16, vy: -2, y: plane.y - 3 });
      events.push({ type: 'leapt', target: fighter });
      return;
    }
    const [forward, right] = [intent.forward, intent.right];
    const push = Math.hypot(forward, right) || 1;
    const force = Math.min(1, push);
    const [wx, wz] = [(Math.cos(fighter.yaw) * forward - Math.sin(fighter.yaw) * right) / push * force, (Math.sin(fighter.yaw) * forward + Math.cos(fighter.yaw) * right) / push * force];
    if (fighter.mode === 'glide') {
      const dive = clamp(-fighter.pitch, 0, 1.2);
      const speed = 15 + dive * 9;
      const steer = 1 - Math.exp(-dt * 1.8);
      fighter.vx += (wx * speed - fighter.vx) * steer;
      fighter.vz += (wz * speed - fighter.vz) * steer;
      fighter.vy += ((intent.dive ? -30 : -8.5 - dive * 11) - fighter.vy) * steer;
      const [x, z] = [fighter.x + fighter.vx * dt, fighter.z + fighter.vz * dt];
      // Nobody lands in the sea: the wind carries strays back over the island.
      const back = Math.hypot(x, z) > 118 ? 26 * dt / Math.hypot(x, z) : 0;
      fighter.x = x - x * back;
      fighter.z = z - z * back;
      fighter.y += fighter.vy * dt;
      const ground = land.floor(fighter.x, fighter.z, fighter.y + 0.6);
      if (fighter.y <= ground) {
        Object.assign(fighter, { y: ground, vy: 0, mode: 'foot', grounded: true });
        for (let ring = 1; land.blocked(fighter.x, fighter.z, fighter.y) && ring < 60; ring++) { const angle = ring * 2.4; const reach = ring * 0.4; if (!land.blocked(fighter.x + Math.cos(angle) * reach, fighter.z + Math.sin(angle) * reach, land.height(fighter.x + Math.cos(angle) * reach, fighter.z + Math.sin(angle) * reach))) { fighter.x += Math.cos(angle) * reach; fighter.z += Math.sin(angle) * reach; fighter.y = land.floor(fighter.x, fighter.z, land.height(fighter.x, fighter.z) + 0.2); } }
        events.push({ type: 'landed', target: fighter });
      }
      return;
    }

    fighter.aiming = Boolean(intent.aim);
    const speed = fighter.aiming ? 3.7 : forward < -0.2 ? 5 : 7.3;
    const grip = 1 - Math.exp(-dt * (fighter.grounded ? 14 : 3.5));
    fighter.vx += (wx * speed - fighter.vx) * grip;
    fighter.vz += (wz * speed - fighter.vz) * grip;
    if (intent.jump && fighter.grounded) { fighter.vy = 8.3; fighter.grounded = false; if (!fighter.bot) events.push({ type: 'jumped' }); }
    const [nx, nz] = [fighter.x + fighter.vx * dt, fighter.z + fighter.vz * dt];
    if (!land.blocked(nx, fighter.z, fighter.y)) fighter.x = nx; else fighter.vx = 0;
    if (!land.blocked(fighter.x, nz, fighter.y)) fighter.z = nz; else fighter.vz = 0;
    fighter.vy -= gravity * dt;
    const rise = fighter.y + fighter.vy * dt;
    if (fighter.vy > 0 && land.trace(fighter.x, fighter.y + 1.7, fighter.z, 0, 1, 0, 0.3) < 0.2) fighter.vy = 0;
    const ground = land.floor(fighter.x, fighter.z, fighter.y);
    if (rise <= ground || (fighter.grounded && fighter.vy <= 0 && fighter.y - ground < 0.45)) { fighter.y = ground; fighter.vy = 0; fighter.grounded = true; }
    else { fighter.y = rise; fighter.grounded = false; }
    if (fighter.grounded) fighter.step += Math.hypot(fighter.vx, fighter.vz) * dt;

    if (intent.slot !== undefined && fighter.slots[intent.slot] && fighter.slot !== intent.slot) { fighter.slot = intent.slot; fighter.loading = 0; fighter.cool = 0.25; }
    collect(fighter, intent.use);
    const held = fighter.slots[fighter.slot];
    const gun = weapons[held.kind];
    fighter.cool -= dt;
    if (fighter.loading > 0) {
      fighter.loading -= dt;
      if (fighter.loading <= 0) { held.ammo = gun.clip; if (!fighter.bot) events.push({ type: 'loaded' }); }
    } else if ((intent.reload && held.ammo < gun.clip) || held.ammo <= 0) fighter.loading = gun.reload;
    else if (intent.fire && fighter.cool <= 0) shoot(fighter);
  }

  function weather(dt) {
    const last = storm.stage >= rings.length - 1 && !storm.moving && storm.left <= 0;
    if (!last) storm.left -= dt;
    if (storm.moving) {
      const total = rings[storm.stage][1];
      const done = clamp(1 - storm.left / total, 0, 1);
      for (const key of ['x', 'z', 'radius']) storm[key] = storm.from[key] + (storm.next[key] - storm.from[key]) * done;
    }
    if (storm.left <= 0 && !last) {
      if (storm.moving || storm.stage < 0) {
        storm.moving = false;
        storm.stage++;
        if (storm.stage >= rings.length) { storm.stage = rings.length - 1; storm.left = 0; }
        else {
          const [wait, , radius, damage] = rings[storm.stage];
          const angle = random() * Math.PI * 2;
          const slack = (storm.radius - radius) * (storm.stage ? 0.75 : 0.42) * random();
          storm.from = { x: storm.x, z: storm.z, radius: storm.radius };
          storm.next = { x: storm.x + Math.cos(angle) * slack, z: storm.z + Math.sin(angle) * slack, radius };
          storm.damage = damage;
          storm.left = wait;
          events.push({ type: 'forecast', stage: storm.stage });
        }
      } else {
        storm.moving = true;
        storm.left = rings[storm.stage][1];
        events.push({ type: 'closing' });
      }
    }
    for (const fighter of fighters) {
      if (!fighter.alive || fighter.mode !== 'foot') continue;
      fighter.fogged = Math.hypot(fighter.x - storm.x, fighter.z - storm.z) > storm.radius;
      if (fighter.fogged) {
        fighter.health -= storm.damage * dt;
        if (fighter.health <= 0) hurt(fighter, 0.01 + fighter.shield, null);
      }
    }
  }

  // Rivals decide a few times a second and act on every step, through the same controls you have.
  function route(fighter, goal) {
    const inside = (house, x, z) => Math.abs(x - house.x) < house.w && Math.abs(z - house.z) < house.d;
    for (const house of land.houses) {
      const [here, there] = [inside(house, fighter.x, fighter.z), inside(house, goal.x, goal.z)];
      if (here === there) continue;
      const lane = Math.abs(fighter.x - house.x) < 0.75;
      if (there && lane && Math.abs(fighter.z - house.z) < house.d + 2.2) return { x: house.x, z: house.z };
      const [first, second] = house.doors;
      const score = (door) => Math.hypot(door.x - fighter.x, door.z - fighter.z) + (here ? Math.hypot(door.x - goal.x, door.z - goal.z) : 0);
      const door = score(first) < score(second) ? first : second;
      return here && !lane ? { x: house.x, z: fighter.z } : door;
    }
    return goal;
  }

  function decide(fighter) {
    const { mind } = fighter;
    let [best, foe] = [Infinity, null];
    for (const other of fighters) {
      if (other === fighter || !other.alive || other.mode !== 'foot') continue;
      const away = Math.hypot(other.x - fighter.x, other.z - fighter.z);
      const facing = Math.abs(wrap(Math.atan2(other.z - fighter.z, other.x - fighter.x) - fighter.yaw));
      if (away > 68 || away >= best || (facing > 1.25 && away > 9 && other !== mind.foe)) continue;
      const [dx, dy, dz] = [other.x - fighter.x, other.y - fighter.y, other.z - fighter.z];
      const length = Math.hypot(dx, dy, dz) || 1;
      if (land.trace(fighter.x, fighter.y + eye, fighter.z, dx / length, dy / length, dz / length, length) < length - 0.6) continue;
      best = away;
      foe = other;
    }
    if (foe !== mind.foe) mind.seen = 0;
    mind.foe = foe;
    if (random() < 0.4) mind.side = -mind.side;
    mind.jink = 0.4 + random() * 0.6;
    const armed = fighter.slots.some((slot) => slot && slot.kind !== 'dropper');
    const want = (item) => item.kind === 'shield' ? fighter.shield < 60 : item.kind === 'patch' ? fighter.health < 65 : !armed || (!fighter.slots[1] || fighter.slots.some((slot) => slot?.kind === 'dropper'));
    const circle = storm.stage >= 0 ? storm.next : storm;
    const safe = Math.hypot(fighter.x - circle.x, fighter.z - circle.z) < circle.radius * 0.86;
    const late = storm.moving || storm.left < 9;
    if (!safe && (late || fighter.fogged)) {
      if (!mind.goal?.safe || Math.hypot(mind.goal.x - circle.x, mind.goal.z - circle.z) > circle.radius) {
        const angle = Math.atan2(fighter.z - circle.z, fighter.x - circle.x) + (random() - 0.5) * 1.4;
        const reach = circle.radius * (0.15 + random() * 0.5);
        mind.goal = { x: circle.x + Math.cos(angle) * reach, z: circle.z + Math.sin(angle) * reach, safe: true };
      }
      return;
    }
    let [close, found] = [armed ? 34 : 90, null];
    for (const item of loot) {
      if (item.y > fighter.y + 2.6 || !want(item) || mind.skip === item) continue;
      const away = Math.hypot(item.x - fighter.x, item.z - fighter.z);
      if (away < close && Math.hypot(item.x - storm.x, item.z - storm.z) < storm.radius) { close = away; found = item; }
    }
    if (found) mind.goal = { x: found.x, z: found.z, item: found };
    else if (!mind.goal || mind.goal.item || Math.hypot(mind.goal.x - fighter.x, mind.goal.z - fighter.z) < 3 || random() < 0.03) {
      const angle = random() * Math.PI * 2;
      const reach = Math.min(circle.radius * 0.8, 105) * Math.sqrt(random());
      mind.goal = { x: circle.x + Math.cos(angle) * reach, z: circle.z + Math.sin(angle) * reach };
    }
  }

  function think(fighter, dt) {
    const { mind } = fighter;
    const intent = { yaw: fighter.yaw, pitch: fighter.pitch, forward: 0, right: 0 };
    if (fighter.mode === 'aboard') return { ...intent, jump: plane.t > mind.leap - 165 };
    if (fighter.mode === 'glide') {
      if (!mind.goal) { const place = places[Math.floor(random() * places.length)]; mind.goal = { x: place.x + (random() - 0.5) * 40, z: place.z + (random() - 0.5) * 40 }; }
      const away = Math.hypot(mind.goal.x - fighter.x, mind.goal.z - fighter.z);
      return { ...intent, yaw: Math.atan2(mind.goal.z - fighter.z, mind.goal.x - fighter.x), pitch: away < 26 ? -0.9 : -0.25, forward: away > 6 ? 1 : 0 };
    }
    mind.think -= dt;
    if (mind.think <= 0) { mind.think = 0.22 + random() * 0.2; decide(fighter); }
    const { foe } = mind;
    let walk = null;
    if (foe?.alive) {
      const [dx, dz] = [foe.x - fighter.x, foe.z - fighter.z];
      const away = Math.hypot(dx, dz);
      // Pick the launcher that suits the distance.
      const suits = (slot) => { if (!slot) return -9; const { reach, damage } = weapons[slot.kind]; return -Math.abs(Math.log((away + 3) / reach)) + (slot.kind === 'dropper' ? -0.9 : 0) + damage * 0.001 + (slot.ammo > 0 ? 0 : -0.7); };
      const better = suits(fighter.slots[1 - fighter.slot]) > suits(fighter.slots[fighter.slot]) + 0.35 ? 1 - fighter.slot : undefined;
      const gun = weapons[fighter.slots[fighter.slot].kind];
      mind.seen += dt;
      const lead = away / gun.speed;
      const wobble = (0.13 / (1 + mind.seen * 1.7) + 0.022) / Math.max(0.3, mind.skill);
      mind.aim += dt * 2.3;
      const yaw = Math.atan2(dz + foe.vz * lead, dx + foe.vx * lead) + Math.sin(mind.aim * 1.9 + fighter.index) * wobble;
      const lob = gun.drop ? gun.drop * lead * lead / 2 / Math.max(4, away) : 0;
      const pitch = Math.atan2(foe.y + (gun.blast ? 0.1 : 1) - fighter.y - 1.42, away) + lob + Math.cos(mind.aim * 2.7 + fighter.index) * wobble * 0.55;
      const turn = 1 - Math.exp(-dt * (5 + mind.skill * 5));
      intent.yaw = fighter.yaw + wrap(yaw - fighter.yaw) * turn;
      intent.pitch = fighter.pitch + (pitch - fighter.pitch) * turn;
      intent.slot = better;
      const lined = Math.abs(wrap(yaw - intent.yaw)) < 0.14 && mind.seen > 0.75 - mind.skill * 0.35;
      mind.rest -= dt;
      if (lined && mind.rest <= 0) {
        intent.fire = true;
        mind.burst += dt;
        if (mind.burst > 0.35 + mind.skill * 0.5) { mind.burst = 0; mind.rest = 0.75 - mind.skill * 0.38 + random() * 0.4; }
      }
      const ideal = Math.min(gun.reach * 0.75, 30);
      if (!mind.goal?.safe) {
        intent.forward = away > ideal + 4 ? 1 : away < ideal * 0.4 ? -0.8 : 0;
        intent.right = mind.side * mind.jink;
        intent.jump = random() < dt * 0.35 * mind.skill;
      } else walk = mind.goal;
      if (fighter.shield + fighter.health < 45 && mind.goal?.item) walk = mind.goal;
    } else walk = mind.goal;
    if (walk) {
      const via = route(fighter, walk);
      let bearing = Math.atan2(via.z - fighter.z, via.x - fighter.x);
      mind.stuck += dt;
      if (mind.stuck > 0.55) {
        const moved = Math.hypot(fighter.x - mind.lastX, fighter.z - mind.lastZ);
        [mind.lastX, mind.lastZ, mind.stuck] = [fighter.x, fighter.z, 0];
        if (moved < 1.2) {
          mind.turn = (random() < 0.5 ? 1 : -1) * (0.9 + random() * 0.8);
          mind.detour = 0.5 + random() * 0.5;
          intent.jump = true;
          mind.tries = (mind.tries ?? 0) + 1;
          if (mind.tries > 5) { mind.tries = 0; mind.skip = walk.item; mind.goal = null; }
        } else mind.tries = 0;
      }
      if (mind.detour > 0) { mind.detour -= dt; bearing += mind.turn; }
      if (!foe?.alive) {
        intent.yaw = fighter.yaw + wrap(bearing - fighter.yaw) * (1 - Math.exp(-dt * 9));
        intent.pitch = fighter.pitch * (1 - dt * 3);
      }
      const angle = bearing - intent.yaw;
      intent.forward = Math.cos(angle);
      intent.right = Math.sin(angle);
    }
    return intent;
  }

  match.camera = camera;
  match.direction = direction;
  match.aimBody = (fighter, wide) => { const view = camera(fighter); return firstBody(fighter, view.x, view.y, view.z, view.dx, view.dy, view.dz, land.trace(view.x, view.y, view.z, view.dx, view.dy, view.dz, 90), wide); };
  match.step = (intent, dt) => {
    match.time += dt;
    plane.t += dt * 24;
    plane.x = plane.dx * plane.t - plane.dz * plane.side;
    plane.z = plane.dz * plane.t + plane.dx * plane.side;
    weather(dt);
    for (const fighter of fighters) if (fighter.alive) act(fighter, fighter.bot ? think(fighter, dt) : intent, dt);
    moveBalls(dt);
  };
  match.step({ yaw: heading, pitch: -0.2, forward: 0, right: 0 }, 0);
  return match;
}
