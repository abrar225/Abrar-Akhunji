import { createBloodAudioSink } from '../blood-runtime/audio';
import { createGamepad } from '../blood-runtime/gamepad';
import { loadBloodWasm } from '../blood-runtime/loader';
import { createWebGL2Host } from '../blood-runtime/webgl2';
import { clamp, createLoop } from '../kit/loop';
import { WEAPON_KEYS, levels, weapons } from './match';
import { Hud, Menu, Over } from './ui';

const ISLAND_WASM_URL = '/assets/games/blood/island.wasm';
const MINIMAP_SIZE = 256;
const STATE_FLOATS = 128;

const MODE_NAMES = ['aboard', 'glide', 'foot'];
const FIGHTER_NAMES = [
  'You', 'Overfit', 'Softmax', 'Segfault', 'Null Pointer', 'Off By One', 'Race Condition', 'Merge Conflict',
  'Cache Miss', 'Stack Trace', 'Deadlock', 'Epoch', 'Gradient', 'Regex', 'Kernel Panic', 'Tab Space',
];
const FIGHTER_COLORS = [
  '#ff7a45', '#f04f78', '#ffd34d', '#5ad1a4', '#4aa8ff', '#a678ff', '#ff9ed1', '#7be0ff',
  '#c6e05a', '#ff5a3c', '#35c2c2', '#e8a13a', '#8a8dff', '#e86ad6', '#7ccf6a', '#ff7a45',
];

// Event kinds and step flags mirror blood-games/island
const EV_OUT = 5;
const EV_WON = 6;
const EV_LANDED = 10;
const EV_LEAPT = 11;
const EV_FORECAST = 12;
const EV_CLOSING = 13;
const FLAG = { jump: 1, dive: 2, fire: 4, aim: 8, reload: 16, use: 32, sprint: 64, crouch: 128, prone: 256, leanLeft: 512, leanRight: 1024, heal: 2048, grenade: 4096, mode: 8192 };

const ordinal = (place) => `${place}${place % 100 > 10 && place % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][place % 10] ?? 'th'}`;

async function mount({ canvas, input, audio, calm, read, write, onHud, onOver, onPause }) {
  const wasm = await loadBloodWasm(ISLAND_WASM_URL);
  const host = createWebGL2Host(canvas, wasm, 'island');
  const sink = createBloodAudioSink(audio.gain ?? 0.5);
  const pad = createGamepad();
  const stopAudioLink = audio.onControl?.(({ quiet, volume }) => {
    if (quiet !== undefined) sink.hush(quiet);
    if (volume !== undefined) sink.volume(volume);
  });

  const handle = wasm.call('island_create', 1, 0.75, sink.sampleRate, calm ? 1 : 0, 1);
  if (host.small) wasm.call('island_set_low', handle, 1);

  // Reusable WASM scratch arenas
  const stateArena = wasm.makeScratch(STATE_FLOATS * 4);
  const eventArena = wasm.makeScratch(256 * 16);
  const aimArena = wasm.makeScratch(16);
  const minimapArena = wasm.makeScratch(MINIMAP_SIZE * MINIMAP_SIZE * 4);
  const audioArenaL = wasm.makeScratch(1024 * 4);
  const audioArenaR = wasm.makeScratch(1024 * 4);

  sink.attach((outL, outR, count) => {
    const ptrL = audioArenaL.ensure(count * 4, 4);
    const ptrR = audioArenaR.ensure(count * 4, 4);
    const wrote = wasm.call('island_pull_audio', handle, ptrL, count, ptrR, count) >>> 0;
    const f32 = wasm.f32();
    const n = Math.min(count, wrote);
    outL.set(f32.subarray(ptrL >>> 2, (ptrL >>> 2) + n));
    outR.set(f32.subarray(ptrR >>> 2, (ptrR >>> 2) + n));
    if (n < count) {
      outL.fill(0, n);
      outR.fill(0, n);
    }
  });

  const miniOff = document.createElement('canvas');
  miniOff.width = MINIMAP_SIZE;
  miniOff.height = MINIMAP_SIZE;
  const miniCtx = miniOff.getContext('2d');
  const miniImg = miniCtx.createImageData(MINIMAP_SIZE, MINIMAP_SIZE);

  let yaw = 0;
  let pitch = -0.32;
  let freeYaw = 0;
  let freePitch = 0;
  let level = levels[0];
  let feed = [];
  let ended = 0;
  let note = null;
  let noteLeft = 0;
  let tick = 0;
  let mouse = 0;
  let wheel = 0;
  let stance = 0; // 0 standing, 1 crouched, 2 prone
  let aimHeld = false; // touch taps the aim button instead of holding it
  let bigMap = false;
  let shown = '';
  let map = null;
  let compass = null;
  let locked = false;
  let postcardMode = true;
  const fingers = new Map();

  const tell = (text, duration = 2.4) => { note = text; noteLeft = duration; };

  function readState() {
    const ptr = stateArena.ensure(STATE_FLOATS * 4, 4);
    wasm.call('island_get_state', handle, ptr, STATE_FLOATS);
    const b = ptr >>> 2;
    return wasm.f32().subarray(b, b + STATE_FLOATS);
  }

  function drainEvents() {
    const ptr = eventArena.ensure(256 * 16, 4);
    const queued = [];
    let count = 0;
    do {
      count = wasm.call('island_drain_events', handle, ptr, 256 * 4) >>> 0;
      const f = wasm.f32();
      const b = ptr >>> 2;
      for (let i = 0; i < count; i++) queued.push([Math.round(f[b + i * 4]), Math.round(f[b + i * 4 + 1]), Math.round(f[b + i * 4 + 2])]);
    } while (count === 256);
    for (const [kind, a, bVal] of queued) react(kind, a, bVal);
  }

  function react(kind, a, bVal) {
    if (kind === EV_OUT) {
      const hasKiller = bVal < 16 && bVal !== a;
      const by = hasKiller ? (FIGHTER_NAMES[bVal] ?? 'Unknown') : 'The fog';
      const color = hasKiller ? (FIGHTER_COLORS[bVal] ?? '#cfd6e4') : '#cfd6e4';
      const who = FIGHTER_NAMES[a] ?? 'Rival';
      feed = [...feed, { id: `${a}-${tick}`, by, color, who, own: bVal === 0 || a === 0 }].slice(-4);
      if (bVal === 0 && a !== 0) tell(`You painted ${who}`);
      if (a === 0) {
        const place = Math.round(readState()[13]) || 16;
        ended = 3.6;
        tell(`${hasKiller ? `${by} got you` : 'The fog got you'}. You placed ${ordinal(place)}.`, 3.6);
      }
    } else if (kind === EV_WON) {
      if (a === 0) tell('Last one standing!', 4);
      ended = ended || 3.4;
    } else if (kind === EV_LANDED && a === 0) {
      stance = 0;
      tell(level.tier === 1 ? 'Look inside houses for armour and more guns' : 'Get inside a house and find a gun', 4);
    } else if (kind === EV_LEAPT && a === 0) {
      tell(host.small ? 'Push the stick to glide. Your parachute opens by itself.' : 'Look down and hold W to glide. F opens your parachute.', 4);
    } else if (kind === EV_FORECAST && a < 5) {
      tell('The next safe circle is on your map', 3);
    } else if (kind === EV_CLOSING) {
      tell('The fog is moving in', 3);
    }
  }

  function drawMap() {
    if (!map?.isConnected) return;
    const byteLen = MINIMAP_SIZE * MINIMAP_SIZE * 4;
    const ptr = minimapArena.ensure(byteLen, 4);
    wasm.call('island_minimap_copy', handle, ptr, byteLen);
    miniImg.data.set(wasm.u8().subarray(ptr, ptr + byteLen));
    miniCtx.putImageData(miniImg, 0, 0);
    const ctx = map.getContext('2d');
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(miniOff, 0, 0, map.width, map.height);
  }

  /** Heading strip across the top, redrawn every frame so it turns smoothly. */
  function drawCompass() {
    if (!compass?.isConnected) return;
    const ctx = compass.getContext('2d');
    const { width, height } = compass;
    const heading = (((yaw + freeYaw) * 180) / Math.PI + 90 + 3600) % 360;
    const scale = width / 110;
    ctx.clearRect(0, 0, width, height);
    ctx.textAlign = 'center';
    for (let step = Math.floor((heading - 60) / 5) * 5; step <= heading + 60; step += 5) {
      const x = width / 2 + (step - heading) * scale;
      const fade = 1 - Math.min(1, Math.abs(step - heading) / 55);
      const degrees = ((step % 360) + 360) % 360;
      const cardinal = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' }[degrees];
      ctx.globalAlpha = fade;
      ctx.fillStyle = '#fff';
      if (cardinal || degrees % 15 === 0) {
        ctx.font = cardinal ? `700 ${height * 0.42}px system-ui, sans-serif` : `600 ${height * 0.28}px system-ui, sans-serif`;
        ctx.fillText(cardinal ?? degrees, x, height * 0.94);
      }
      ctx.fillRect(x - 1, 0, 2, height * (degrees % 15 === 0 ? 0.36 : 0.2));
    }
    ctx.globalAlpha = 1;
  }

  function report() {
    const s = readState();
    const aliveFlag = s[3] > 0.5;
    const mode = aliveFlag ? (MODE_NAMES[Math.round(s[4])] ?? 'foot') : 'out';
    const slotObj = (kind, ammo) => {
      if (kind < 0) return null;
      const { name, clip } = weapons[WEAPON_KEYS[Math.round(kind)] ?? 'dropper'];
      return { name, ammo: Math.round(ammo), clip };
    };
    const held = weapons[WEAPON_KEYS[Math.round(s[124])] ?? 'dropper'];
    const offerIdx = Math.round(s[26]);
    const hurtRaw = s[31];
    const health = Math.ceil(Math.max(0, s[10]));
    const kits = Math.round(s[115]);
    const hud = {
      mode,
      health,
      shield: Math.round(s[11]),
      slot: Math.round(s[14]),
      slots: [slotObj(s[15], s[16]), slotObj(s[17], s[18]), slotObj(s[112], s[113])],
      loading: s[19] > 0,
      alive: Math.round(s[1]),
      kills: Math.round(s[12]),
      storm: s[24] > 0.5 ? 'Fog closing' : s[23] < 0 ? 'Fog forms in' : 'Fog moves in',
      left: Math.max(0, Math.ceil(s[25])),
      outside: s[21] > 0.5 && aliveFlag && mode === 'foot',
      touch: host.small,
      note,
      feed,
      hit: { id: Math.round(s[27]), amount: Math.round(s[28]), head: s[29] > 0.5, shield: s[30] > 0.5 },
      scoped: s[22] > 0.5,
      aiming: s[20] > 0.5,
      sight: s[122] > 0.85 ? held.sight : null,
      offer: offerIdx >= 0 ? weapons[WEAPON_KEYS[offerIdx]].name : null,
      hurt: hurtRaw < 900 ? Math.round((hurtRaw * 57.3) / 10) * 10 : null,
      stance: Math.round(s[114]),
      kits,
      nades: Math.round(s[116]),
      healing: s[117] > 0,
      single: held.auto ? s[118] > 0.5 : null,
      chute: s[119] > 0.5,
      height: mode === 'glide' ? Math.max(0, Math.round(s[120] / 2) * 2) : null,
      fallSpeed: mode === 'glide' ? Math.round((s[121] * 3.6) / 5) * 5 : null,
      tip: mode === 'foot' && kits > 0 && health < 55 && s[117] <= 0,
      bigMap,
      spread: s[123] > 0.5 ? 3 : s[114] > 0.5 ? 1 : 2,
    };
    const key = JSON.stringify(hud);
    if (key !== shown) { shown = key; onHud(hud); }
    drawMap();
  }

  function finish() {
    loop.stop();
    free();
    const s = readState();
    const { wins, best, kills, matches } = read();
    const place = Math.round(s[13]) || 1;
    const myKills = Math.round(s[12]);
    write({
      wins: wins + (place === 1 ? 1 : 0),
      best: Math.min(best || 16, place),
      kills: Math.max(kills, myKills),
      matches: matches + 1,
    });
    onOver({ place, ordinal: ordinal(place), kills: myKills, time: s[0], level: level.id });
  }

  function step(dt) {
    if (postcardMode) return;
    const s = readState();
    const mode = MODE_NAMES[Math.round(s[4])] ?? 'foot';
    const onFoot = mode === 'foot';
    const aiming = s[20] > 0.5;
    const scoped = s[22] > 0.5;
    const plugged = pad.poll();
    const fine = scoped ? 0.22 : aiming ? 0.45 : 1;
    const turn = input.axis('turnLeft', 'turnRight') * 2.5 + pad.axis(2) * 3.4;
    const tilt = input.axis('lookDown', 'lookUp') * 1.5 - pad.axis(3) * 2.2;
    yaw += turn * dt * fine;
    pitch += tilt * dt * fine;
    mouse -= dt;

    const firing = input.down('fire') || pad.value(7) > 0.4;
    if (host.small && input.take('aim')) aimHeld = !aimHeld;
    const wantsAim = (host.small ? aimHeld : input.down('aim')) || pad.value(6) > 0.4;
    if (onFoot) {
      const ptr = aimArena.ensure(8, 4);
      const b = ptr >>> 2;
      wasm.f32().set([yaw, pitch], b);
      wasm.call('island_aim_assist', handle, dt, (firing || aiming ? 1 : 0) | (mouse > 0 && !plugged ? 2 : 0), ptr, ptr + 4);
      [yaw, pitch] = wasm.f32().subarray(b, b + 2);
    }
    pitch = clamp(pitch, -1.35, 1.25);

    // Stances toggle; jumping or sprinting gets you back on your feet
    const jumpPressed = input.take('jump') || pad.take(0);
    if (input.take('crouch') || pad.take(1)) stance = stance === 1 ? 0 : 1;
    if (input.take('prone')) stance = stance === 2 ? 0 : 2;
    const forward = clamp(input.axis('back', 'ahead') - input.stick.y - pad.axis(1), -1, 1);
    const right = clamp(input.axis('left', 'right') + input.stick.x + pad.axis(0), -1, 1);
    // On a phone, pushing the stick all the way is the sprint button
    const sprint = input.down('sprint') || pad.down(10) || (host.small && input.stick.y < -0.86 && Math.abs(input.stick.x) < 0.5);
    if (sprint && forward > 0.35) stance = 0;
    let flags = 0;
    if (onFoot && jumpPressed && stance) stance = 0;
    else if (jumpPressed || (onFoot && !stance && input.down('jump'))) flags |= FLAG.jump;
    if (mode === 'glide' && (input.down('jump') || input.down('sprint') || pad.down(10))) flags |= FLAG.dive;
    if (onFoot && firing) flags |= FLAG.fire;
    if (wantsAim) flags |= FLAG.aim;
    if (input.take('reload') || pad.take(2)) flags |= FLAG.reload;
    if (input.take('use') || (pad.down(2) && mode !== 'foot') || pad.take(5)) flags |= mode === 'aboard' ? FLAG.jump : FLAG.use;
    if (sprint) flags |= FLAG.sprint;
    if (stance === 1) flags |= FLAG.crouch;
    if (stance === 2) flags |= FLAG.prone;
    if (input.down('leanLeft')) flags |= FLAG.leanLeft;
    if (input.down('leanRight')) flags |= FLAG.leanRight;
    if (input.take('heal') || pad.take(12)) flags |= FLAG.heal;
    if (input.take('grenade') || pad.take(4)) flags |= FLAG.grenade;
    if (input.take('mode') || pad.take(13)) flags |= FLAG.mode;
    if (input.take('map') || pad.take(8)) { bigMap = !bigMap; shown = ''; }

    const slots = [s[15] >= 0, s[17] >= 0, s[112] >= 0];
    const held = Math.round(s[14]);
    const next = (dir) => { for (let i = 1; i < 3; i++) { const at = (held + dir * i + 6) % 3; if (slots[at]) return at; } return -1; };
    let slotReq = -1;
    if (input.take('one')) slotReq = 0;
    else if (input.take('two')) slotReq = 1;
    else if (input.take('three')) slotReq = 2;
    else if (input.take('other') || pad.take(3)) slotReq = next(1);
    else if (wheel) slotReq = next(Math.sign(wheel));
    wheel = 0;
    if (flags & FLAG.reload || slotReq >= 0) aimHeld = false;

    if (!input.down('free')) {
      freeYaw *= Math.exp(-dt * 12);
      freePitch *= Math.exp(-dt * 12);
    }
    wasm.call('island_look', handle, freeYaw, freePitch, bigMap ? 1 : 0);
    wasm.call('island_step', handle, yaw, pitch, forward, right, flags, slotReq, dt);
    drainEvents();

    noteLeft -= dt;
    if (noteLeft <= 0) note = null;
    if (ended && (ended -= dt) <= 0) finish();
    if (++tick % 6 === 0) report();
  }

  function draw(passed, alpha = 1) {
    if (!postcardMode) {
      const s = readState();
      const sway = s[22] > 0.5 ? 0.20 : s[20] > 0.5 ? 0.55 : 1;
      const [dx, dy] = [input.look.x * 0.0023 * sway, input.look.y * 0.0023 * sway];
      input.look.x = input.look.y = 0;
      if (input.down('free')) {
        freeYaw = clamp(freeYaw + dx, -2.6, 2.6);
        freePitch = clamp(freePitch - dy, -0.9, 0.9);
      } else {
        yaw += dx;
        pitch = clamp(pitch - dy, -1.35, 1.25);
      }
      drawCompass();
    }
    const dt = Math.max(passed, 0.0001);
    wasm.call('island_build_frame', handle, dt, alpha, host.aspect);
    host.renderFrame(handle, dt);
  }

  const loop = createLoop(step, draw);

  // Pointer lock on desktop, drag-to-look fallback & touch drag
  const grab = () => {
    if (matchMedia('(pointer: fine)').matches && document.pointerLockElement !== canvas) {
      try { canvas.requestPointerLock()?.catch?.(() => {}); } catch { /* Dragging still works. */ }
    }
  };
  const free = () => {
    locked = false;
    if (document.pointerLockElement === canvas) document.exitPointerLock();
  };
  const playing = () => loop.running && !postcardMode;
  const buttons = { 0: 'fire', 2: 'aim' };
  function onDown(event) {
    if (!playing()) return;
    if (event.pointerType === 'touch') {
      if (!event.target.closest?.('.play-stick, .play-corner')) fingers.set(event.pointerId, [event.clientX, event.clientY]);
      return;
    }
    if (event.target !== canvas) return;
    grab();
    if (buttons[event.button]) input.set(buttons[event.button], 'mouse', true);
  }
  function onMove(event) {
    if (!playing()) return;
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
  function onWheel(event) {
    if (!playing()) return;
    event.preventDefault();
    if (Math.abs(event.deltaY) > 3) wheel = event.deltaY;
  }
  const onLock = () => {
    const now = document.pointerLockElement === canvas;
    if (locked && !now && playing()) onPause();
    locked = now;
  };
  const noMenu = (event) => event.preventDefault();
  window.addEventListener('pointerdown', onDown);
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
  window.addEventListener('pointercancel', onUp);
  document.addEventListener('pointerlockchange', onLock);
  canvas.addEventListener('contextmenu', noMenu);
  canvas.addEventListener('wheel', onWheel, { passive: false });

  const matchProxy = {
    player: {
      get alive() { return readState()[3] > 0.5; },
      get mode() { return MODE_NAMES[Math.round(readState()[4])] ?? 'foot'; },
      get kills() { return Math.round(readState()[12]); },
      get place() { return Math.round(readState()[13]); },
      get stance() { return ['stand', 'crouch', 'prone'][Math.round(readState()[114])]; },
      get chute() { return readState()[119] > 0.5; },
      get held() { return WEAPON_KEYS[Math.round(readState()[124])]; },
      get ammo() { return Math.round(readState()[125]); },
      get slots() {
        const s = readState();
        const mk = (kind, ammo) => {
          if (kind < 0) return null;
          const key = WEAPON_KEYS[Math.round(kind)] ?? 'dropper';
          return { kind: key, name: weapons[key].name, ammo: Math.round(ammo) };
        };
        return [mk(s[15], s[16]), mk(s[17], s[18]), mk(s[112], s[113])];
      },
      set bot(val) { wasm.call('island_set_player_bot', handle, val ? 1 : 0); },
    },
    get time() { return readState()[0]; },
    get alive() { return Math.round(readState()[1]); },
    get over() { return readState()[2] > 0.5; },
    get tier() { return Math.round(readState()[126]); },
    step(intent = {}, dt = 1 / 60) {
      let flags = 0;
      for (const [name, bit] of Object.entries(FLAG)) if (intent[name]) flags |= bit;
      wasm.call('island_step', handle, intent.yaw ?? yaw, intent.pitch ?? pitch, intent.forward ?? 0, intent.right ?? 0, flags, intent.slot ?? -1, dt);
    },
  };

  /** The menu picture. It keeps breathing unless motion is turned down. */
  const postcard = () => {
    postcardMode = true;
    wasm.call('island_look', handle, 0, 0, 0);
    wasm.call('island_start', handle, 1, 0.75, 1, 1, 2);
    // The first few frames also bake the far shadows and reflections
    for (let i = 0; i < 4; i++) draw(0.05);
    if (!calm) loop.start();
  };
  postcard();

  return {
    play(option) {
      loop.stop();
      level = levels.find(({ id }) => id === option) ?? levels[0];
      postcardMode = false;
      const seed = Math.floor(Math.random() * 1e9) >>> 0;
      wasm.call('island_start', handle, seed, level.skill, 1, 0, level.tier);
      write({ difficulty: level.id });
      yaw = readState()[8];
      pitch = -0.32;
      freeYaw = freePitch = 0;
      feed = [];
      ended = 0;
      shown = '';
      mouse = 0;
      wheel = 0;
      tick = 0;
      stance = 0;
      aimHeld = bigMap = false;
      tell(host.small ? 'Tap Jump to leave the plane' : 'Press Space to jump out', 7);
      sink.wake();
      grab();
      loop.start();
    },
    pause() { loop.stop(); sink.hush(true); free(); },
    resume() { sink.hush(false); grab(); loop.start(); },
    stop() { loop.stop(); free(); postcard(); },
    chart(element) { map = element; },
    heading(element) { compass = element; },
    peek: () => matchProxy,
    aim(nextYaw, nextPitch) { yaw = nextYaw; pitch = nextPitch; },
    dispose() {
      stopAudioLink?.();
      loop.stop();
      sink.dispose();
      free();
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      document.removeEventListener('pointerlockchange', onLock);
      canvas.removeEventListener('contextmenu', noMenu);
      canvas.removeEventListener('wheel', onWheel);
      for (const arena of [stateArena, eventArena, aimArena, minimapArena, audioArenaL, audioArenaR]) arena.dispose();
      wasm.call('island_dispose', handle);
      host.dispose();
    },
  };
}

export default {
  Menu, Hud, Over, mount,
  blank: { wins: 0, best: 0, kills: 0, matches: 0, level: 'normal', difficulty: 'easy' },
  keys: {
    ahead: ['KeyW'], back: ['KeyS'], left: ['KeyA'], right: ['KeyD'], jump: ['Space'], sprint: ['ShiftLeft', 'ShiftRight'],
    crouch: ['KeyC'], prone: ['KeyZ'], leanLeft: ['KeyQ'], leanRight: ['KeyE'], free: ['AltLeft', 'AltRight'],
    turnLeft: ['ArrowLeft'], turnRight: ['ArrowRight'], lookUp: ['ArrowUp'], lookDown: ['ArrowDown'],
    fire: ['Enter'], aim: ['KeyV'], reload: ['KeyR'], use: ['KeyF'], mode: ['KeyB'], grenade: ['KeyG'], heal: ['KeyH'], map: ['KeyM'],
    one: ['Digit1'], two: ['Digit2'], three: ['Digit3'], other: ['KeyX'],
  },
  touch: { stick: true, right: [['fire', 'Fire'], ['aim', 'Aim'], ['jump', 'Jump'], ['crouch', 'Crouch'], ['reload', 'Reload'], ['use', 'Take'], ['other', 'Switch'], ['heal', 'Heal'], ['grenade', 'Throw']] },
  controls: [
    ['Move', 'W A S D'], ['Sprint', 'Shift'], ['Jump', 'Space'], ['Crouch', 'C'], ['Lie down', 'Z'], ['Look', 'Mouse'], ['Fire', 'Left click'], ['Aim', 'Right click'],
    ['Reload', 'R'], ['Take, open parachute', 'F'], ['Change gun', '1 2 3 or wheel'], ['Grenade', 'G'], ['Bandage', 'H'], ['Lean', 'Q E'], ['Fire mode', 'B'], ['Look around', 'Alt'], ['Map', 'M'],
  ],
};
