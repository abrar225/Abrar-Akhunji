import { clamp } from '../kit/loop.js';
import { buildLevel, rows, worlds } from './levels.js';

export const tile = 48;
export const body = { width: 26, height: 68 };
const pace = 312;
const leap = 842;
const laserCycle = 3.2;

export const laserOn = (laser, time) => ((time / laserCycle + laser.phase) % 1) < 0.5;
const over = (a, b) => a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;

function liftPlace(lift, time) {
  const swing = (1 - Math.cos(time * 1.15 + lift.offset)) / 2;
  return { x: lift.homeX + lift.across * tile * swing, y: lift.homeY - lift.down * tile * swing };
}

/** One attempt at one world. Nothing here draws, so the same rules can be played by a test. */
export function createRun(number, { found = [] } = {}) {
  const world = worlds[number];
  const level = buildLevel(world);
  const things = level.things.map((thing) => ({ ...thing, x: thing.column * tile, y: thing.row * tile }));
  const pick = (kind) => things.filter((thing) => thing.kind === kind);
  const boxes = new Map(pick('box').map((box) => [`${box.column},${box.row}`, box]));
  const run = {
    world, level, number, time: 0, events: [], stars: 0, starTotal: 0, state: 'play', shots: [], bolts: [], waves: [], warnings: [], drops: [], boss: null,
    collectables: [...pick('star'), ...pick('token').filter(({ slug }) => !found.includes(slug))].map((item) => ({ ...item, x: item.x + 10, y: item.y + 10, width: 28, height: 28 })),
    veils: pick('veil'), springs: pick('spring').map((spring) => ({ ...spring, squash: 0 })), lasers: pick('laser'), flags: pick('flag').map((flag) => ({ ...flag, up: false })),
    lifts: pick('lift').map((lift, index) => ({ ...lift, homeX: lift.x, homeY: lift.y, offset: index * 1.3, width: lift.length * tile, dx: 0, dy: 0 })),
    foes: pick('foe').map((foe, index) => ({ ...foe, width: 38, height: 34, x: foe.x + 5, y: foe.y + 14, homeX: foe.x, homeY: foe.y + 14, way: -1, clock: index * 0.7, vy: 0 })),
    tokens: [], hits: 0,
    player: { x: 3 * tile, y: 12 * tile - body.height, ...body, vx: 0, vy: 0, facing: 1, grounded: true, coyote: 0, buffer: 0, hearts: 3, safe: 0, shield: false, power: null, cooldown: 0, gliding: false, step: 0, lift: null },
    respawn: { x: 3 * tile, y: 12 * tile - body.height },
  };
  run.starTotal = run.collectables.filter(({ kind }) => kind === 'star').length + [...boxes.values()].filter(({ prize }) => prize === 'star').length;
  const { player } = run;

  const at = (column, row) => (column < 0 ? '#' : row < 0 ? undefined : level.cells.get(`${column},${row}`));
  const solid = (cell) => cell === '#' || cell === '?' || cell === '!';
  const say = (sound, x = player.x + 13, y = player.y + 34, burst) => run.events.push({ sound, x, y, burst });
  const closed = () => run.boss && run.state === 'boss';

  function hurt(from) {
    if (player.safe > 0 || run.state === 'won') return;
    player.safe = 1.5;
    if (player.shield) {
      player.shield = false;
      return say('pop', undefined, undefined, 'cloud');
    }
    run.hits++;
    player.power = null;
    player.hearts--;
    player.vy = -420;
    player.vx = (player.x < from ? -1 : 1) * 260;
    say('hurt', undefined, undefined, 'hurt');
    if (player.hearts <= 0) fall();
  }

  function fall() {
    run.state = 'down';
    run.clock = 1.1;
    say('lose');
  }

  function revive() {
    Object.assign(player, { ...run.respawn, vx: 0, vy: 0, hearts: 3, safe: 1.6, grounded: false, lift: null, power: null });
    run.shots.length = run.bolts.length = run.waves.length = run.warnings.length = 0;
    run.boss = null;
    run.state = 'play';
  }

  function bonk(column, row) {
    const box = boxes.get(`${column},${row}`);
    if (!box || at(column, row) !== '?') return;
    level.cells.set(`${column},${row}`, '!');
    box.bump = 0.2;
    if (box.prize === 'star') {
      run.stars++;
      say('star', box.x + 24, box.y - 10, 'star');
    } else {
      run.drops.push({ kind: box.prize, x: box.x + 9, y: box.y - 32, width: 30, height: 30, vy: -260, vx: 46 });
      say('power', box.x + 24, box.y);
    }
  }

  function movePlayer(input, dt) {
    const p = player;
    const push = clamp(input.move, -1, 1);
    const wind = world.wind && run.state === 'play' ? Math.sin(run.time * 0.55) * world.wind : 0;
    const grip = p.grounded ? 2300 * world.grip : 1500;
    const wanted = push * pace;
    p.vx += clamp(wanted - p.vx, -grip * dt, grip * dt) + wind * dt * (p.grounded ? 0.35 : 1);
    if (push) p.facing = Math.sign(push);

    p.coyote = p.grounded ? 0.1 : p.coyote - dt;
    p.buffer = input.jump ? 0.13 : p.buffer - dt;
    if (p.buffer > 0 && p.coyote > 0) {
      p.vy = -leap * Math.sqrt(world.gravity) * (world.gravity < 1 ? 1.08 : 1);
      p.buffer = p.coyote = 0;
      p.grounded = false;
      p.lift = null;
      say('jump', undefined, p.y + p.height, 'dust');
    }
    const heavy = p.vy < 0 ? (input.hold || p.sprung ? 2240 : 4300) : 2650;
    p.vy = Math.min(980, p.vy + heavy * world.gravity * dt);
    if (p.vy >= 0) p.sprung = false;
    p.gliding = p.power === 'kite' && input.hold && p.vy > 0;
    if (p.gliding) p.vy = Math.min(p.vy, 118);

    if (p.lift) { p.x += p.lift.dx; p.y += p.lift.dy; }
    p.x += p.vx * dt;
    const front = p.vx > 0 ? p.x + p.width : p.x;
    for (let row = Math.floor(p.y / tile); row <= Math.floor((p.y + p.height - 1) / tile); row++) {
      if (!solid(at(Math.floor(front / tile), row))) continue;
      p.x = p.vx > 0 ? Math.floor(front / tile) * tile - p.width - 0.01 : (Math.floor(front / tile) + 1) * tile + 0.01;
      p.vx = 0;
      break;
    }
    if (closed()) p.x = clamp(p.x, (level.arena.from + 1) * tile, level.arena.to * tile - p.width);

    const before = p.y + p.height;
    p.y += p.vy * dt;
    const wasGrounded = p.grounded;
    p.grounded = false;
    const [left, right] = [Math.floor((p.x + 2) / tile), Math.floor((p.x + p.width - 2) / tile)];
    if (p.vy < 0) {
      const row = Math.floor(p.y / tile);
      const middle = Math.floor((p.x + p.width / 2) / tile);
      for (const column of [middle, left, right]) if (solid(at(column, row))) {
        p.y = (row + 1) * tile;
        p.vy = 40;
        bonk(column, row);
        break;
      }
    } else {
      const row = Math.floor((p.y + p.height) / tile);
      for (const column of [left, right]) {
        const cell = at(column, row);
        if (solid(cell) || (cell === '=' && before <= row * tile + 6 && !input.drop)) {
          if (!wasGrounded && p.vy > 420) say('land', undefined, row * tile, 'dust');
          p.y = row * tile - p.height;
          p.vy = 0;
          p.grounded = true;
          break;
        }
      }
    }
    const riding = p.vy >= 0 && run.lifts.find((lift) => p.x + p.width > lift.x + 3 && p.x < lift.x + lift.width - 3 && before <= lift.y + 12 && p.y + p.height >= lift.y - 5 - (p.lift === lift ? 8 : 0));
    p.lift = riding || null;
    if (riding) {
      p.y = riding.y - p.height;
      p.vy = 0;
      p.grounded = true;
    }
    p.step += Math.abs(p.vx) * dt;
    p.safe -= dt;
    p.cooldown -= dt;
    if (input.throw && p.power === 'plane' && p.cooldown <= 0) {
      p.cooldown = 0.34;
      run.shots.push({ x: p.x + (p.facing > 0 ? 24 : -20), y: p.y + 20, width: 24, height: 12, vx: p.facing * 640, life: 1.1 });
      say('throw');
    }
  }

  function touchWorld() {
    const p = player;
    for (let row = Math.floor((p.y + 8) / tile); row <= Math.floor((p.y + p.height - 1) / tile); row++) for (const x of [p.x + 5, p.x + p.width - 5]) {
      const column = Math.floor(x / tile);
      if (at(column, row) === '^' && p.y + p.height > row * tile + 20) hurt(x + p.facing);
    }
    for (const laser of run.lasers) if (laserOn(laser, run.time) && over(p, { x: laser.x + 18, y: laser.y, width: 12, height: laser.height * tile })) hurt(laser.x + 24);
    for (const spring of run.springs) {
      spring.squash = Math.max(0, spring.squash - 0.06);
      if (p.vy >= 0 && over(p, { x: spring.x + 4, y: spring.y + 22, width: 40, height: 26 })) {
        p.vy = -1290 * Math.sqrt(world.gravity);
        p.grounded = false;
        p.sprung = true;
        p.lift = null;
        spring.squash = 1;
        say('power', spring.x + 24, spring.y + 20, 'dust');
      }
    }
    run.collectables = run.collectables.filter((item) => {
      if (!over(p, item)) return true;
      if (item.kind === 'star') {
        run.stars++;
        say('star', item.x + 14, item.y + 14, 'star');
      } else {
        run.tokens.push(item.slug);
        say('prize', item.x + 14, item.y + 14, 'token');
      }
      return false;
    });
    run.drops = run.drops.filter((drop) => {
      if (!over(p, drop)) return drop.y < rows * tile;
      if (drop.kind === 'shield') p.shield = true;
      else p.power = drop.kind;
      run.events.push({ sound: 'power', x: drop.x, y: drop.y, burst: 'token', gained: drop.kind });
      return false;
    });
    for (const flag of run.flags) if (!flag.up && Math.abs(p.x + 13 - flag.x - 24) < 40 && p.y + p.height > flag.y - tile * 3) {
      flag.up = true;
      run.respawn = { x: flag.x, y: flag.y - body.height };
      p.hearts = 3;
      say('count', flag.x + 24, flag.y - 60, 'star');
    }
    if (p.y > rows * tile + 60 && run.state !== 'down') { p.hearts = 0; run.hits++; fall(); }
  }

  function strike(foe, sound = 'stomp') {
    foe.gone = true;
    say(sound, foe.x + foe.width / 2, foe.y + foe.height / 2, 'cloud');
  }

  function moveFoes(dt) {
    const p = player;
    for (const foe of run.foes) {
      if (Math.abs(foe.x - p.x) > 900) continue;
      foe.clock += dt;
      if (foe.type === 'gull') {
        foe.x = foe.homeX + Math.sin(foe.clock * 1.1) * tile * 2.4;
        foe.way = Math.cos(foe.clock * 1.1) > 0 ? 1 : -1;
        foe.y = foe.homeY + Math.sin(foe.clock * 2.6) * 26;
      } else if (foe.type === 'drone') {
        foe.y = foe.homeY + Math.sin(foe.clock * 2) * 12;
        foe.way = p.x > foe.x ? 1 : -1;
        if (foe.clock > 2.5 && Math.abs(p.x - foe.x) < tile * 9) {
          foe.clock = 0;
          const [dx, dy] = [p.x - foe.x, p.y + 30 - foe.y];
          const size = Math.hypot(dx, dy) || 1;
          run.bolts.push({ x: foe.x + 12, y: foe.y + 14, width: 14, height: 14, vx: dx / size * 205, vy: dy / size * 205, life: 4 });
          say('pop', foe.x, foe.y);
        }
      } else {
        foe.vy += 2200 * dt;
        if (foe.type === 'hopper' && foe.landed && foe.clock > 1.5) { foe.clock = 0; foe.vy = -690; foe.landed = false; }
        const step = foe.way * (foe.type === 'spiker' ? 46 : 64) * dt;
        const ahead = Math.floor((foe.way > 0 ? foe.x + foe.width + step : foe.x + step) / tile);
        const feet = Math.floor((foe.y + foe.height + 4) / tile);
        const wall = at(ahead, Math.floor((foe.y + foe.height / 2) / tile));
        if (solid(wall) || wall === '^' || (foe.landed && !at(ahead, feet))) foe.way *= -1;
        else foe.x += step;
        foe.y += foe.vy * dt;
        const floor = Math.floor((foe.y + foe.height) / tile);
        if (foe.vy > 0 && at(Math.floor((foe.x + foe.width / 2) / tile), floor)) { foe.y = floor * tile - foe.height; foe.vy = 0; foe.landed = true; }
      }
      if (!over(p, foe)) continue;
      if (p.vy > 60 && p.y + p.height < foe.y + foe.height * 0.72 && foe.type !== 'spiker') {
        strike(foe);
        p.vy = -520 * Math.sqrt(world.gravity);
        p.sprung = false;
      } else hurt(foe.x + foe.width / 2);
    }
    run.foes = run.foes.filter((foe) => !foe.gone && foe.y < rows * tile + 80);
  }

  function moveShots(dt) {
    for (const shot of run.shots) {
      shot.x += shot.vx * dt;
      shot.life -= dt;
      if (solid(at(Math.floor((shot.x + 12) / tile), Math.floor((shot.y + 6) / tile)))) shot.life = 0;
      const foe = run.foes.find((other) => over(shot, other));
      if (foe) { strike(foe, 'pop'); shot.life = 0; }
      if (run.boss && run.boss.safe <= 0 && over(shot, run.boss)) { shot.life = 0; woundBoss(0.5); }
    }
    for (const bolt of run.bolts) {
      bolt.x += bolt.vx * dt;
      bolt.y += bolt.vy * dt;
      bolt.life -= dt;
      if (over(player, bolt)) { hurt(bolt.x); bolt.life = 0; }
    }
    for (const wave of run.waves) {
      wave.x += wave.vx * dt;
      wave.life -= dt;
      if (over(player, wave)) hurt(wave.x + wave.width / 2);
    }
    for (const warning of run.warnings) {
      warning.life -= dt;
      if (warning.life < 0.26 && warning.life > 0.02 && over(player, { x: warning.x, y: 0, width: warning.width, height: 12 * tile })) hurt(warning.x + 20);
      if (warning.life < 0.26 && !warning.struck) { warning.struck = true; say('boom', warning.x + 24, 12 * tile, 'dust'); }
    }
    for (const key of ['shots', 'bolts', 'waves', 'warnings']) run[key] = run[key].filter(({ life }) => life > 0);
    for (const drop of run.drops) {
      drop.vy += 1500 * dt;
      drop.x += drop.vx * dt;
      drop.y += drop.vy * dt;
      const row = Math.floor((drop.y + drop.height) / tile);
      if (drop.vy > 0 && at(Math.floor((drop.x + 15) / tile), row)) { drop.y = row * tile - drop.height; drop.vy = 0; }
    }
    for (const box of boxes.values()) if (box.bump) box.bump = Math.max(0, box.bump - dt);
  }

  function woundBoss(amount = 1) {
    const { boss } = run;
    boss.hp -= amount;
    boss.safe = 0.7;
    say(boss.hp <= 0 ? 'boom' : 'stomp', boss.x + boss.width / 2, boss.y + 30, boss.hp <= 0 ? 'token' : 'cloud');
    if (boss.hp <= 0) {
      run.state = 'won';
      run.clock = 2.4;
      say('win');
      run.bolts.length = run.waves.length = run.warnings.length = 0;
    } else if (boss.mode === 'rest') nextMove();
  }

  function nextMove() {
    const { boss } = run;
    boss.index = (boss.index + 1) % world.boss.moves.length;
    boss.mode = world.boss.moves[boss.index];
    boss.clock = 0;
    boss.fired = 0;
    boss.fromX = boss.x;
    boss.side = boss.x + boss.width / 2 < (level.arena.from + 12.5) * tile ? 1 : -1;
  }

  function moveBoss(dt) {
    const { boss } = run;
    const p = player;
    const left = (level.arena.from + 1.4) * tile;
    const right = (level.arena.to - 0.4) * tile - boss.width;
    const floor = 12 * tile - boss.height;
    const high = 3 * tile;
    const quick = 1 + (world.boss.hp - boss.hp) * 0.09;
    boss.clock += dt * quick;
    boss.safe -= dt;
    const glide = (toX, toY, rate) => {
      boss.x += (clamp(toX, left, right) - boss.x) * (1 - Math.exp(-dt * rate * quick));
      boss.y += (toY - boss.y) * (1 - Math.exp(-dt * rate * quick));
    };
    if (boss.mode === 'hover') {
      glide(p.x - boss.width / 2, high + Math.sin(run.time * 3) * 16, 1.7);
      if (boss.clock > 1.8) nextMove();
    } else if (boss.mode === 'swoop') {
      const part = Math.min(1, Math.max(0, (boss.clock - 0.55) / 1.75));
      const [from, to] = boss.side > 0 ? [left, right] : [right, left];
      if (boss.clock < 0.55) glide(from, high, 7);
      else {
        boss.x = from + (to - from) * part;
        boss.y = high + Math.sin(part * Math.PI) * (floor - high - 4);
      }
      if (part >= 1) nextMove();
    } else if (boss.mode === 'rain') {
      glide((left + right) / 2, high - 20, 2.6);
      if (boss.clock > 0.35 + boss.fired * 0.42 && boss.fired < 5) {
        const x = clamp(boss.fired % 2 ? p.x - 16 : left + ((boss.fired * 7.3 + run.time * 3) % 20) * tile, left, right + 60);
        run.warnings.push({ x, width: 56, life: 1.05 });
        boss.fired++;
      }
      if (boss.clock > 3.4) nextMove();
    } else if (boss.mode === 'slam') {
      if (boss.clock < 0.95) glide(p.x - boss.width / 2 + 13, high - 30, 6);
      else if (!boss.landed) {
        boss.vy = (boss.vy || 0) + 3600 * dt;
        boss.y += boss.vy * dt;
        if (boss.y >= floor) {
          boss.y = floor;
          boss.vy = 0;
          boss.landed = true;
          boss.clock = 1;
          say('boom', boss.x + boss.width / 2, 12 * tile, 'dust');
          for (const way of [-1, 1]) run.waves.push({ x: boss.x + boss.width / 2 - 17, y: 12 * tile - 34, width: 34, height: 34, vx: way * 285, life: 2.2 });
        }
      } else if (boss.clock > 2.1) { boss.landed = false; nextMove(); }
    } else if (boss.mode === 'shots') {
      glide(boss.side > 0 ? left : right, floor - 60, 3);
      if (boss.clock > 0.7 + boss.fired * 0.62 && boss.fired < 3) {
        const angle = Math.atan2(p.y + 30 - boss.y - 50, p.x - boss.x - boss.width / 2);
        for (const spread of [-0.28, 0, 0.28]) run.bolts.push({ x: boss.x + boss.width / 2, y: boss.y + 50, width: 18, height: 18, vx: Math.cos(angle + spread) * 270, vy: Math.sin(angle + spread) * 270, life: 4 });
        boss.fired++;
        say('heavy', boss.x, boss.y);
      }
      if (boss.clock > 3) nextMove();
    } else {
      glide((left + right) / 2, floor, 4);
      if (boss.clock > 3) nextMove();
    }
    if (!over(p, { x: boss.x + 10, y: boss.y + 10, width: boss.width - 20, height: boss.height - 14 })) return;
    if (p.vy > 60 && p.y + p.height < boss.y + boss.height * 0.6) {
      if (boss.safe <= 0) woundBoss();
      p.vy = -640 * Math.sqrt(world.gravity);
    } else if (boss.safe <= 0) hurt(boss.x + boss.width / 2);
  }

  run.step = (input, dt) => {
    run.time += dt;
    for (const lift of run.lifts) {
      const place = liftPlace(lift, run.time);
      lift.dx = place.x - lift.x;
      lift.dy = place.y - lift.y;
      Object.assign(lift, place);
    }
    if (run.state === 'down') {
      run.clock -= dt;
      player.vy += 1800 * dt;
      player.y += player.vy * dt;
      if (run.clock <= 0) revive();
      return;
    }
    movePlayer(run.state === 'won' ? { move: 0, hold: false } : input, dt);
    if (run.state === 'won') {
      run.clock -= dt;
      if (run.boss) { run.boss.y += 260 * dt; run.boss.spin = (run.boss.spin || 0) + dt * 5; }
      if (run.clock <= 0) run.state = 'done';
      return;
    }
    touchWorld();
    moveFoes(dt);
    if (run.state === 'play' && player.x > (level.arena.from + 2.5) * tile) {
      run.state = 'boss';
      run.boss = { x: (level.arena.from + 12) * tile, y: -160, width: 118, height: 104, hp: world.boss.hp, mode: 'hover', index: 0, clock: -0.6, safe: 1.4, fired: 0, side: 1 };
      say('heavy');
    }
    if (run.boss && run.state === 'boss') moveBoss(dt);
    moveShots(dt);
  };
  run.at = at;
  run.boxes = boxes;
  return run;
}
