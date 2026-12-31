import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadBloodWasmBytesSync } from './loader.js';
import { desk, props, tracks, width } from '../circuit/tracks.js';
import { laps, liveries } from '../circuit/race.js';
import { cell, places, span } from '../island/land.js';
import { levels, weapons } from '../island/match.js';

export { desk, props, tracks, width, laps, liveries, cell, places, span, levels, weapons };

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const circuitBytes = fs.readFileSync(path.join(root, 'public/assets/games/blood/circuit.wasm'));
const islandBytes = fs.readFileSync(path.join(root, 'public/assets/games/blood/island.wasm'));

const CIRCUIT_EV_NAMES = ['', 'count', 'go', 'drift', 'charged', 'boost', 'scrape', 'bump', 'leap', 'landed', 'fell', 'lap', 'finish', 'gear'];
const TRACK_INDEX = Object.fromEntries(tracks.map((t, i) => [t.id, i]));
const WEAPON_KEYS = ['dropper', 'sprayer', 'scatter', 'longshot', 'splash'];
const MODE_NAMES = ['aboard', 'glide', 'foot'];

export function buildTrack(plan) {
  const wasm = loadBloodWasmBytesSync(circuitBytes);
  const trackId = typeof plan === 'number' ? plan : (TRACK_INDEX[plan.id] ?? 0);
  const count = wasm.call('circuit_road_slice_count', trackId) >>> 0;
  const scratch = wasm.makeScratch(Math.max(16, count * 12));
  const ptr = scratch.ensure(Math.max(16, count * 12), 4);
  const wrote = wasm.call('circuit_road_slices_copy', trackId, ptr, count * 3) >>> 0;
  const f32 = wasm.f32();
  const base = ptr >>> 2;
  const slices = [];
  for (let i = 0; i < wrote; i++) {
    slices.push({ at: [f32[base + i * 3], f32[base + i * 3 + 1], f32[base + i * 3 + 2]] });
  }
  scratch.dispose();
  const handle = wasm.call('circuit_create', trackId, 48000, 1);
  const stateArena = wasm.makeScratch(64 * 4);
  const statePtr = stateArena.ensure(64 * 4, 4);
  wasm.call('circuit_get_state', handle, statePtr, 46);
  const sf = wasm.f32();
  const sb = statePtr >>> 2;
  const length = sf[sb + 5];
  const start = sf[sb + 6];
  const gapFrom = sf[sb + 7];
  const gapTo = sf[sb + 8];
  stateArena.dispose();
  wasm.call('circuit_dispose', handle);
  return {
    id: trackId,
    plan: typeof plan === 'number' ? tracks[trackId] : plan,
    width,
    slices,
    length,
    start,
    gap: tracks[trackId]?.gap ? { from: gapFrom, to: gapTo } : null,
  };
}

export function createRace({ road, solo = false, seed = 1, auto = false, tier = 2 }) {
  const wasm = loadBloodWasmBytesSync(circuitBytes);
  const trackId = road.id ?? (TRACK_INDEX[road.plan?.id] ?? 0);
  const handle = wasm.call('circuit_create', trackId, 48000, 1);
  wasm.call('circuit_start_race', handle, trackId, solo ? 1 : 0, seed >>> 0, auto ? 1 : 0, 0, tier);

  const stateArena = wasm.makeScratch(64 * 4);
  const eventArena = wasm.makeScratch(256 * 16);
  const sp = stateArena.ensure(64 * 4, 4);
  const ep = eventArena.ensure(256 * 16, 4);
  const events = [];

  const readState = () => {
    wasm.call('circuit_get_state', handle, sp, 46);
    const f = wasm.f32();
    const b = sp >>> 2;
    return f.subarray(b, b + 46);
  };

  const setPlayerField = (patch) => {
    const s = readState();
    const nextS = patch.s ?? s[9];
    const nextD = patch.d ?? s[10];
    const nextV = patch.v ?? s[11];
    const nextLap = patch.lap ?? Math.round(s[14]);
    const nextMarks = patch.marks ? patch.marks.length : Math.round(s[18]);
    const nextLast = patch.marks ? (patch.marks.at(-1) ?? 0) : s[17];
    wasm.call('circuit_set_car_state', handle, 0, nextS, nextD, nextV, nextLap, nextMarks, nextLast);
  };

  const player = {
    get s() { return readState()[9]; },
    set s(val) { setPlayerField({ s: val }); },
    get d() { return readState()[10]; },
    set d(val) { setPlayerField({ d: val }); },
    get v() { return readState()[11]; },
    set v(val) { setPlayerField({ v: val }); },
    get charge() { return readState()[12]; },
    get boost() { return readState()[13]; },
    get lap() { return Math.round(readState()[14]); },
    set lap(val) { setPlayerField({ lap: val }); },
    get place() { return Math.round(readState()[15]); },
    get fell() { return readState()[16]; },
    get done() { return readState()[17]; },
    get marks() {
      const count = Math.round(readState()[18]);
      return Array.from({ length: count }, (_, i) => (i + 1) * 10);
    },
    set marks(val) { setPlayerField({ marks: val }); },
    set bot(val) { wasm.call('circuit_set_player_bot', handle, val ? 1 : 0); },
  };

  return {
    road,
    events,
    player,
    get time() { return readState()[0]; },
    get countdown() { return readState()[1]; },
    set countdown(val) { wasm.call('circuit_set_countdown', handle, val); },
    get over() { return readState()[2] > 0.5; },
    get cars() {
      const s = readState();
      const count = Math.round(s[3]);
      return Array.from({ length: count }, (_, i) => {
        const off = 22 + i * 6;
        return { index: Math.round(s[off]), place: Math.round(s[off + 1]), s: s[off + 2], done: s[off + 3], bot: s[off + 4] > 0.5 };
      });
    },
    step(intent = {}, dt = 1 / 60) {
      wasm.call('circuit_step', handle, intent.steer ?? 0, intent.gas ? 1 : 0, intent.brake ? 1 : 0, intent.drift ? 1 : 0, dt);
      let drained = 0;
      do {
        drained = wasm.call('circuit_drain_events', handle, ep, 256 * 4) >>> 0;
        const f = wasm.f32();
        const b = ep >>> 2;
        for (let i = 0; i < drained; i++) {
          const kind = Math.round(f[b + i * 4]);
          events.push({ type: CIRCUIT_EV_NAMES[kind] ?? '', carIdx: Math.round(f[b + i * 4 + 1]), a: f[b + i * 4 + 2], b: f[b + i * 4 + 3] });
        }
      } while (drained === 256);
    },
    dispose() {
      stateArena.dispose();
      eventArena.dispose();
      wasm.call('circuit_dispose', handle);
    },
  };
}

export function createLand(seed = 7) {
  const wasm = loadBloodWasmBytesSync(islandBytes);
  const count = wasm.call('island_spot_count', seed >>> 0) >>> 0;
  const arena = wasm.makeScratch(Math.max(16, count * 12));
  const ptr = arena.ensure(Math.max(16, count * 12), 4);
  const wrote = wasm.call('island_spots_copy', seed >>> 0, ptr, count * 3) >>> 0;
  const f = wasm.f32();
  const b = ptr >>> 2;
  const spots = [];
  for (let i = 0; i < wrote; i++) {
    spots.push({ x: f[b + i * 3], y: f[b + i * 3 + 1], z: f[b + i * 3 + 2] });
  }
  arena.dispose();
  return { spots };
}

export function createMatch({ seed = 1, skill = 0.75, player: hasPlayer = true, tier = 2 } = {}) {
  const wasm = loadBloodWasmBytesSync(islandBytes);
  const handle = wasm.call('island_create', seed >>> 0, skill, 48000, 1, hasPlayer ? 1 : 0);
  wasm.call('island_start', handle, seed >>> 0, skill, hasPlayer ? 1 : 0, 0, tier);

  const stateArena = wasm.makeScratch(128 * 4);
  const sp = stateArena.ensure(128 * 4, 4);
  const readState = () => {
    wasm.call('island_get_state', handle, sp, 128);
    const f = wasm.f32();
    const b = sp >>> 2;
    return f.subarray(b, b + 128);
  };

  const player = {
    get alive() { return readState()[3] > 0.5; },
    get mode() { return MODE_NAMES[Math.round(readState()[4])] ?? 'foot'; },
    get x() { return readState()[5]; },
    get y() { return readState()[6]; },
    get z() { return readState()[7]; },
    get kills() { return Math.round(readState()[12]); },
    get place() { return Math.round(readState()[13]); },
    get slots() {
      const s = readState();
      const build = (ki, ai) => (s[ki] < 0 ? null : { kind: WEAPON_KEYS[Math.round(s[ki])] ?? 'dropper', ammo: Math.round(s[ai]) });
      return [build(15, 16), build(17, 18), build(112, 113)];
    },
    get chute() { return readState()[119] > 0.5; },
    get stance() { return ['stand', 'crouch', 'prone'][Math.round(readState()[114])]; },
    set bot(val) { wasm.call('island_set_player_bot', handle, val ? 1 : 0); },
  };

  return {
    player,
    get time() { return readState()[0]; },
    get alive() { return Math.round(readState()[1]); },
    get over() { return readState()[2] > 0.5; },
    get fighters() {
      const s = readState();
      return Array.from({ length: 16 }, (_, i) => {
        const off = 32 + i * 5;
        return { alive: s[off] > 0.5, place: Math.round(s[off + 1]), x: s[off + 2], y: s[off + 3], z: s[off + 4] };
      });
    },
    step(intent = {}, dt = 1 / 60) {
      // Same bits as src/games/island/index.js
      const bits = { jump: 1, dive: 2, fire: 4, aim: 8, reload: 16, use: 32, sprint: 64, crouch: 128, prone: 256 };
      const flags = Object.entries(bits).reduce((sum, [name, bit]) => (intent[name] ? sum | bit : sum), 0);
      wasm.call('island_step', handle, intent.yaw ?? 0, intent.pitch ?? 0, intent.forward ?? 0, intent.right ?? 0, flags, intent.slot ?? -1, dt);
    },
    dispose() {
      stateArena.dispose();
      wasm.call('island_dispose', handle);
    },
  };
}
