import { createLoop, clamp } from '../kit/loop';
import { cell, createLand, span } from './land';
import { createMatch, levels, weapons } from './match';
import { createView } from './view';
import { Hud, Menu, Over } from './ui';

const wrap = (angle) => Math.atan2(Math.sin(angle), Math.cos(angle));
const ordinal = (place) => `${place}${place % 100 > 10 && place % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][place % 10] ?? 'th'}`;

function drawChart(land) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = land.side;
  const context = canvas.getContext('2d');
  const image = context.createImageData(land.side, land.side);
  land.field.forEach((y, index) => {
    const color = y < 0.3 ? [58, 128, 168] : y < 1.8 ? [236, 217, 168] : y < 8 ? [146, 178, 104] : [206, 184, 118];
    image.data.set([...color, 255], index * 4);
  });
  context.putImageData(image, 0, 0);
  context.fillStyle = '#fffaf0';
  for (const { x, z, w, d } of land.houses) context.fillRect((x - w + span / 2) / cell, (z - d + span / 2) / cell, w * 2 / cell, d * 2 / cell);
  return canvas;
}

async function mount({ canvas, input, audio, calm, read, write, onHud, onOver, onPause }) {
  const land = createLand();
  const chart = drawChart(land);
  let match = createMatch({ seed: 1, land });
  const view = createView(canvas, match, calm);
  let yaw = 0;
  let pitch = 0;
  let level = levels[1];
  let feed = [];
  let hit = { id: 0 };
  let hurtFrom = null;
  let ended = 0;
  let note = null;
  let noteLeft = 0;
  let tick = 0;
  let mouse = 0;
  let shown = '';
  let map = null;
  let locked = false;
  const fingers = new Map();

  const tell = (text, seconds = 2.4) => { note = text; noteLeft = seconds; };
  const heard = (x, z) => clamp(1 - Math.hypot(x - match.player.x, z - match.player.z) / 85, 0, 1) ** 2;

  function step(dt) {
    const { player } = match;
    view.remember();
    // Arrow keys turn, for anyone playing without a mouse.
    const [turn, tilt] = [input.axis('turnLeft', 'turnRight'), input.axis('lookDown', 'lookUp')];
    const fine = player.aiming ? 0.45 : 1;
    yaw += turn * dt * 2.5 * fine;
    pitch += tilt * dt * 1.5 * fine;
    mouse -= dt;
    if (mouse <= 0 && player.mode === 'foot') {
      // Without a mouse the crosshair leans gently towards whoever is closest to it.
      const near = match.aimBody(player, 3.4)?.other;
      if (near) {
        const from = match.camera(player);
        const [dx, dy, dz] = [near.x - from.x, near.y + 1.1 - from.y, near.z - from.z];
        const pull = 1 - Math.exp(-dt * (input.down('fire') || player.aiming ? 7 : 3));
        yaw += wrap(Math.atan2(dz, dx) - yaw) * pull;
        pitch += (Math.atan2(dy, Math.hypot(dx, dz)) - pitch) * pull;
      }
    }
    pitch = clamp(pitch, -1.35, 1.25);
    const slot = input.take('one') ? 0 : input.take('two') ? 1 : input.take('other') ? 1 - player.slot : undefined;
    const jump = input.take('jump');
    match.step({
      yaw, pitch, slot, jump: jump || (player.mode === 'foot' && input.down('jump')), dive: player.mode === 'glide' && input.down('jump'),
      forward: input.axis('back', 'ahead') || -input.stick.y, right: input.axis('left', 'right') || input.stick.x,
      fire: input.down('fire') && player.mode === 'foot', aim: input.down('aim'), reload: input.take('reload'), use: input.take('use'),
    }, dt);
    for (const event of match.events) react(event);
    match.events.length = 0;
    noteLeft -= dt;
    if (noteLeft <= 0) note = null;
    if (hurtFrom && (hurtFrom.left -= dt) <= 0) hurtFrom = null;
    if (ended && (ended -= dt) <= 0) finish();
    if (++tick % 6 === 0) report();
  }

  function react(event) {
    const { player } = match;
    const { type, target, from, x, y, z, color } = event;
    if (type === 'shot') { const loud = from === player ? 1 : heard(from.x, from.z) * 0.7; if (loud > 0.03) audio.play(event.sound, loud); }
    else if (type === 'splat') { view.burst(x, y, z, color, event.body ? 7 : 3, event.body ? 3.4 : 2.2, 0.07); if (!event.body) view.stain(x, y, z, color, 0.28); }
    else if (type === 'splash') {
      view.burst(x, y, z, color, 26, 9, 0.17); view.stain(x, y, z, color, 2);
      for (let drop = 0; drop < 7; drop++) { const [a, b] = [x + (Math.random() - 0.5) * 6, z + (Math.random() - 0.5) * 6]; view.stain(a, land.height(a, b), b, color, 0.6); }
      const loud = heard(x, z);
      if (loud > 0.03) audio.play('boom', loud);
      if (loud > 0.7 && !calm) view.view.shake = 0.3;
    } else if (type === 'hurt') {
      if (target === player) { audio.play('hurt', 0.8); if (from) hurtFrom = { x: from.x, z: from.z, left: 0.9 }; }
      if (from === player && target !== player) { hit = { id: hit.id + 1, amount: event.amount, head: event.headshot, shield: event.shielded }; audio.play('hit'); }
    } else if (type === 'out') {
      view.burst(target.x, target.y + 1, target.z, from?.color ?? '#cfc3ee', 34, 6, 0.16);
      feed = [...feed, { id: `${target.index}`, by: from && from !== target ? from.name : 'The fog', color: from?.color ?? '#cfc3ee', who: target.name }].slice(-4);
      if (from === player && target !== player) { audio.play('prize'); tell(`You painted ${target.name}`); }
      if (target === player) { audio.play('lose'); ended = 3; tell(`${from && from !== target ? `${from.name} got you` : 'The fog got you'}. You placed ${ordinal(target.place)}.`, 3); }
    } else if (type === 'won') { if (target === player) { audio.play('win'); tell('Last one standing!', 4); } ended = ended || 3.4; }
    else if (type === 'found') audio.play('power', 0.6);
    else if (type === 'loaded') audio.play('build', 0.5);
    else if (type === 'jumped') audio.play('jump', 0.4);
    else if (type === 'landed' && target === player) { audio.play('land'); tell('Find a launcher'); }
    else if (type === 'leapt' && target === player) { audio.play('throw'); tell('Steer to where you want to land', 3.4); }
    else if (type === 'forecast' && event.stage < 5) { audio.play('count', 0.6); tell('The next safe circle is on your map', 3); }
    else if (type === 'closing') { audio.play('go', 0.6); tell('The fog is moving in', 3); }
  }

  function finish() {
    loop.stop();
    free();
    const { player, time } = match;
    const { wins, best, kills, matches } = read();
    const place = player.place || 1;
    write({ wins: wins + (place === 1 ? 1 : 0), best: Math.min(best || 16, place), kills: Math.max(kills, player.kills), matches: matches + 1 });
    onOver({ place, ordinal: ordinal(place), kills: player.kills, time, level: level.id });
  }

  function report() {
    const { player, storm } = match;
    const held = player.slots[player.slot];
    const outside = Math.hypot(player.x - storm.x, player.z - storm.z) > storm.radius;
    const offer = player.mode === 'foot' && match.loot.find((item) => weapons[item.kind] && Math.abs(item.x - player.x) < 1.5 && Math.abs(item.z - player.z) < 1.5 && Math.abs(item.y - player.y) < 1.6 && !player.slots.some((slot) => slot?.kind === item.kind));
    const hud = {
      mode: player.alive ? player.mode : 'out', health: Math.ceil(Math.max(0, player.health)), shield: Math.round(player.shield), slot: player.slot,
      slots: player.slots.map((slot) => slot && { name: weapons[slot.kind].name, ammo: slot.ammo, clip: weapons[slot.kind].clip }), loading: player.loading > 0,
      alive: match.alive, kills: player.kills, storm: storm.moving ? 'Fog closing' : storm.stage < 0 ? 'Fog forms in' : 'Fog moves in', left: Math.max(0, Math.ceil(storm.left)), outside: outside && player.alive && player.mode === 'foot',
      touch: view.stage.small, note, feed, hit, scoped: player.aiming && Boolean(weapons[held.kind].zoom), aiming: player.aiming, offer: offer ? weapons[offer.kind].name : null,
      hurt: hurtFrom ? Math.round((Math.atan2(hurtFrom.z - player.z, hurtFrom.x - player.x) - yaw) * 57.3 / 10) * 10 : null,
    };
    const key = JSON.stringify(hud);
    if (key !== shown) { shown = key; onHud(hud); }
    if (map?.isConnected) drawMap();
  }

  function drawMap() {
    const context = map.getContext('2d');
    const { player, storm, fighters } = match;
    const size = map.width;
    const reach = player.mode === 'foot' ? 85 : 175;
    const scale = size / (reach * 2);
    const [cx, cz] = player.mode === 'foot' ? [player.x, player.z] : [0, 0];
    const place = (x, z) => [(x - cx) * scale + size / 2, (z - cz) * scale + size / 2];
    context.fillStyle = '#3a80a8';
    context.fillRect(0, 0, size, size);
    context.imageSmoothingEnabled = true;
    const [left, top] = place(-span / 2, -span / 2);
    context.drawImage(chart, left, top, span * scale, span * scale);
    context.fillStyle = '#b7a8e6a6';
    context.beginPath();
    context.rect(0, 0, size, size);
    context.arc(...place(storm.x, storm.z), storm.radius * scale, 0, Math.PI * 2, true);
    context.fill();
    if (storm.stage >= 0) { context.strokeStyle = '#fff'; context.lineWidth = 3; context.beginPath(); context.arc(...place(storm.next.x, storm.next.z), storm.next.radius * scale, 0, Math.PI * 2); context.stroke(); }
    for (const other of fighters) if (other !== player && other.alive && other.mode === 'foot' && (other.kick > 0 || other.fresh > 0)) { context.fillStyle = '#e2402c'; context.beginPath(); context.arc(...place(other.x, other.z), 6, 0, 7); context.fill(); }
    context.save();
    context.translate(...place(player.x, player.z));
    context.rotate(yaw);
    context.fillStyle = '#ff7a45';
    context.strokeStyle = '#fff';
    context.lineWidth = 3;
    context.beginPath();
    context.moveTo(13, 0); context.lineTo(-9, 9); context.lineTo(-5, 0); context.lineTo(-9, -9);
    context.closePath(); context.fill(); context.stroke();
    context.restore();
  }

  function draw(passed, alpha = 1) {
    const { player } = match;
    const gun = weapons[player.slots[player.slot].kind];
    const sway = player.aiming ? (gun.zoom ? 0.28 : 0.6) : 1;
    yaw += input.look.x * 0.0023 * sway;
    pitch = clamp(pitch - input.look.y * 0.0023 * sway, -1.35, 1.25);
    input.look.x = input.look.y = 0;
    view.view.zoom = player.aiming ? gun.zoom ?? 48 : player.mode === 'foot' ? 66 : 74;
    let from;
    if (player.alive) {
      const at = player.mode === 'aboard' ? match.plane : view.seen(0);
      from = match.camera({ ...player, x: player.mode === 'aboard' ? at.x - 8 * Math.cos(yaw) : at.x, y: at.y + (player.mode === 'aboard' ? 5 : 0), z: player.mode === 'aboard' ? at.z - 8 * Math.sin(yaw) : at.z, yaw, pitch });
      if (player.mode === 'aboard') { from.x -= from.dx * 16; from.y -= from.dy * 16 - 2; from.z -= from.dz * 16; }
    } else {
      // After you are out, the view drifts up over the spot where you fell.
      const angle = match.time * 0.3;
      const [x, y, z] = [player.x + Math.cos(angle) * 9, player.y + 6, player.z + Math.sin(angle) * 9];
      const length = Math.hypot(9, 5);
      from = { x, y: Math.max(y, land.height(x, z) + 1.5), z, dx: -Math.cos(angle) * 9 / length, dy: -5 / length, dz: -Math.sin(angle) * 9 / length };
    }
    view.draw(from, Math.max(passed, 0.0001), alpha, player.alive && player.mode === 'foot' && player.fogged);
  }

  const loop = createLoop(step, draw);

  // Mouse look uses pointer lock where the browser allows it, and plain dragging where it doesn't.
  const grab = () => { if (matchMedia('(pointer: fine)').matches && document.pointerLockElement !== canvas) { try { canvas.requestPointerLock()?.catch?.(() => {}); } catch { /* Dragging still works. */ } } };
  const free = () => { locked = false; if (document.pointerLockElement === canvas) document.exitPointerLock(); };
  const buttons = { 0: 'fire', 2: 'aim' };
  function onDown(event) {
    if (!loop.running) return;
    if (event.pointerType === 'touch') { if (!event.target.closest?.('.play-stick, .play-corner')) fingers.set(event.pointerId, [event.clientX, event.clientY]); return; }
    if (event.target !== canvas) return;
    grab();
    if (buttons[event.button]) input.set(buttons[event.button], 'mouse', true);
  }
  function onMove(event) {
    if (!loop.running) return;
    if (event.pointerType === 'touch') {
      const last = fingers.get(event.pointerId);
      if (!last) return;
      input.look.x += (event.clientX - last[0]) * 2.3;
      input.look.y += (event.clientY - last[1]) * 2.1;
      fingers.set(event.pointerId, [event.clientX, event.clientY]);
      return;
    }
    if (event.movementX || event.movementY) mouse = 4;
    input.look.x += event.movementX;
    input.look.y += event.movementY;
  }
  function onUp(event) {
    fingers.delete(event.pointerId);
    if (event.pointerType !== 'touch' && buttons[event.button]) input.set(buttons[event.button], 'mouse', false);
  }
  const onLock = () => { const now = document.pointerLockElement === canvas; if (locked && !now && loop.running) onPause(); locked = now; };
  const noMenu = (event) => event.preventDefault();
  window.addEventListener('pointerdown', onDown);
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
  window.addEventListener('pointercancel', onUp);
  document.addEventListener('pointerlockchange', onLock);
  canvas.addEventListener('contextmenu', noMenu);

  // The menu looks across the island from the hill.
  const postcard = () => { const [x, y, z] = [-52, 34, 96]; const length = Math.hypot(70, 24, 110); view.draw({ x, y, z, dx: 70 / length, dy: -22 / length, dz: -110 / length }, 0.016, 1, false); };
  postcard();
  const settle = setTimeout(() => { if (!loop.running) postcard(); }, 700);

  return {
    play(option) {
      level = levels.find(({ id }) => id === option) ?? levels[1];
      match = createMatch({ seed: Math.floor(Math.random() * 1e9), skill: level.skill, land });
      view.begin(match);
      yaw = match.player.yaw;
      pitch = -0.32;
      feed = [];
      hit = { id: 0 };
      hurtFrom = null;
      ended = 0;
      shown = '';
      mouse = 0;
      tell(view.stage.small ? 'Tap Jump to leave the plane' : 'Press Space to jump', 6);
      grab();
      loop.start();
    },
    pause() { loop.stop(); free(); },
    resume() { grab(); loop.start(); },
    stop() { loop.stop(); free(); postcard(); },
    chart(element) { map = element; },
    peek: () => match,
    aim(nextYaw, nextPitch) { yaw = nextYaw; pitch = nextPitch; },
    dispose() {
      clearTimeout(settle);
      loop.stop();
      free();
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      document.removeEventListener('pointerlockchange', onLock);
      canvas.removeEventListener('contextmenu', noMenu);
      view.dispose();
    },
  };
}

export default {
  Menu, Hud, Over, mount,
  blank: { wins: 0, best: 0, kills: 0, matches: 0, level: 'normal' },
  keys: {
    ahead: ['KeyW'], back: ['KeyS'], left: ['KeyA'], right: ['KeyD'], jump: ['Space'], turnLeft: ['ArrowLeft'], turnRight: ['ArrowRight'], lookUp: ['ArrowUp'], lookDown: ['ArrowDown'],
    fire: ['KeyF', 'Enter'], aim: ['ShiftLeft', 'ShiftRight'], reload: ['KeyR'], use: ['KeyE'], one: ['Digit1'], two: ['Digit2'], other: ['KeyQ'],
  },
  touch: { stick: true, right: [['fire', 'Fire'], ['jump', 'Jump'], ['aim', 'Aim'], ['reload', 'Reload'], ['use', 'Take'], ['other', 'Switch']] },
  controls: [['Move', 'W A S D'], ['Look', 'Mouse or arrows'], ['Fire', 'Click or F'], ['Aim', 'Right click or Shift'], ['Jump', 'Space'], ['Reload', 'R'], ['Take a launcher', 'E'], ['Switch', 'Q']],
};
