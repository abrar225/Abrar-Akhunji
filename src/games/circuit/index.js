import { createBloodAudioSink } from '../blood-runtime/audio';
import { createGamepad } from '../blood-runtime/gamepad';
import { loadBloodWasm } from '../blood-runtime/loader';
import { createWebGL2Host } from '../blood-runtime/webgl2';
import { createLoop } from '../kit/loop';
import { laps, levels, liveries } from './race';
import { tracks } from './tracks';
import { Hud, Menu, Over } from './ui';

const CIRCUIT_WASM_URL = '/assets/games/blood/circuit.wasm';
const MINIMAP_W = 420;
const MINIMAP_H = 230;
const STATE_FLOATS = 52;

// Event constants mirroring blood-games/circuit/race.blood
const EV_COUNT = 1;
const EV_GO = 2;
const EV_LEAP = 8;
const EV_FELL = 10;
const EV_LAP = 11;
const EV_FINISH = 12;

const seconds = (time) => `${Math.floor(time / 60)}:${(time % 60).toFixed(2).padStart(5, '0')}`;

async function mount({ canvas, input, audio, calm, read, write, onHud, onOver }) {
  const wasm = await loadBloodWasm(CIRCUIT_WASM_URL);
  const host = createWebGL2Host(canvas, wasm, 'circuit');
  const sink = createBloodAudioSink(audio.gain ?? 0.5);
  const pad = createGamepad();
  const stopAudioLink = audio.onControl?.(({ quiet, volume }) => {
    if (quiet !== undefined) sink.hush(quiet);
    if (volume !== undefined) sink.volume(volume);
  });

  const handle = wasm.call('circuit_create', 0, sink.sampleRate, calm ? 1 : 0);

  if (host.small) wasm.call('circuit_set_low', handle, 1);

  // Reusable WASM scratch buffers (zero per-frame heap churn)
  const stateArena = wasm.makeScratch(64 * 4);
  const eventArena = wasm.makeScratch(256 * 16);
  const ghostArena = wasm.makeScratch(4096 * 12);
  const minimapArena = wasm.makeScratch(MINIMAP_W * MINIMAP_H * 4);
  const audioArenaL = wasm.makeScratch(1024 * 4);
  const audioArenaR = wasm.makeScratch(1024 * 4);

  sink.attach((outL, outR, count) => {
    const ptrL = audioArenaL.ensure(count * 4, 4);
    const ptrR = audioArenaR.ensure(count * 4, 4);
    const wrote = wasm.call('circuit_pull_audio', handle, ptrL, count, ptrR, count) >>> 0;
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
  miniOff.width = MINIMAP_W;
  miniOff.height = MINIMAP_H;
  const miniCtx = miniOff.getContext('2d');
  const miniImg = miniCtx.createImageData(MINIMAP_W, MINIMAP_H);

  const tierOf = (id) => levels.find((entry) => entry.id === id)?.tier ?? 1;
  let choice = { track: 0, solo: false, level: 'easy' };
  let view = 0; // 0 chase, 1 further back, 2 bonnet
  let note = null;
  let noteLeft = 0;
  let big = null;
  let bigLeft = 0;
  let ended = 0;
  let tick = 0;
  let map = null;
  let touring = true;

  const tell = (text, duration = 1.8) => { note = text; noteLeft = duration; };
  const shout = (text, duration = 0.9) => { big = text; bigLeft = duration; };

  function readState() {
    const ptr = stateArena.ensure(64 * 4, 4);
    wasm.call('circuit_get_state', handle, ptr, STATE_FLOATS);
    const f = wasm.f32();
    const b = ptr >>> 2;
    return f.subarray(b, b + STATE_FLOATS);
  }

  function pushGhost(trail) {
    if (!Array.isArray(trail) || !trail.length) {
      wasm.call('circuit_clear_ghost', handle);
      return;
    }
    const flatLen = trail.length * 3;
    const ptr = ghostArena.ensure(flatLen * 4, 4);
    const f = wasm.f32();
    const b = ptr >>> 2;
    for (let i = 0; i < trail.length; i++) {
      const sample = trail[i];
      f[b + i * 3] = sample[0] ?? 0;
      f[b + i * 3 + 1] = sample[1] ?? 0;
      f[b + i * 3 + 2] = sample[2] ?? 0;
    }
    wasm.call('circuit_push_ghost', handle, ptr, flatLen);
  }

  function pullBestTrail() {
    const count = wasm.call('circuit_best_trail_len', handle) >>> 0;
    if (!count) return null;
    const ptr = ghostArena.ensure(count * 3 * 4, 4);
    const wrote = wasm.call('circuit_best_trail_copy', handle, ptr, count * 3) >>> 0;
    const f = wasm.f32();
    const b = ptr >>> 2;
    const trail = new Array(wrote);
    for (let i = 0; i < wrote; i++) {
      trail[i] = [
        Math.round(f[b + i * 3] * 100) / 100,
        Math.round(f[b + i * 3 + 1] * 100) / 100,
        Math.round(f[b + i * 3 + 2] * 1000) / 1000,
      ];
    }
    return trail;
  }

  function drainEvents() {
    const ptr = eventArena.ensure(256 * 16, 4);
    const queued = [];
    let count = 0;
    do {
      count = wasm.call('circuit_drain_events', handle, ptr, 256 * 4) >>> 0;
      const f = wasm.f32();
      const b = ptr >>> 2;
      for (let i = 0; i < count; i++) {
        queued.push([
          Math.round(f[b + i * 4]),
          Math.round(f[b + i * 4 + 1]),
          f[b + i * 4 + 2],
          f[b + i * 4 + 3],
        ]);
      }
    } while (count === 256);
    for (const [kind, carIdx, a, bVal] of queued) react(kind, carIdx, a, bVal);
  }

  function react(kind, carIdx, a, bVal) {
    if (kind === EV_COUNT) {
      const s = readState();
      shout(String(Math.ceil(s[1] - 0.2)));
    } else if (kind === EV_GO) {
      shout('Go');
    } else if (carIdx !== 0) {
      return;
    } else if (kind === EV_LEAP) {
      tell('Hold on', 0.9);
    } else if (kind === EV_FELL) {
      tell('Too slow for the gap');
    } else if (kind === EV_LAP) {
      const plan = tracks[choice.track];
      const known = read().ghosts[plan.id];
      const best = !known || a < known.time;
      if (best) {
        const trail = pullBestTrail();
        if (trail) {
          write({ ghosts: { ...read().ghosts, [plan.id]: { time: a, trail } } });
          pushGhost(trail);
        }
      }
      const lapNumber = Math.round(bVal);
      if (lapNumber < laps) {
        tell(best ? `Best lap, ${seconds(a)}` : lapNumber === laps - 1 ? 'Last lap' : seconds(a));
      }
    } else if (kind === EV_FINISH) {
      const place = Math.round(bVal) || 1;
      shout(choice.solo ? 'Finish' : ['1st', '2nd', '3rd', '4th'][place - 1], 3);
      ended = 3.2;
    }
  }

  function drawMap() {
    if (!map?.isConnected) return;
    const byteLen = MINIMAP_W * MINIMAP_H * 4;
    const ptr = minimapArena.ensure(byteLen, 4);
    wasm.call('circuit_minimap_copy', handle, ptr, byteLen);
    miniImg.data.set(wasm.u8().subarray(ptr, ptr + byteLen));
    miniCtx.putImageData(miniImg, 0, 0);
    const ctx = map.getContext('2d');
    ctx.clearRect(0, 0, map.width, map.height);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(miniOff, 0, 0, map.width, map.height);
  }

  function report() {
    const s = readState();
    const plan = tracks[choice.track];
    const bestRaw = s[4];
    const savedBest = read().ghosts[plan.id]?.time;
    const bestTime = Number.isFinite(bestRaw) && bestRaw < 1e8 ? bestRaw : savedBest;
    onHud({
      place: choice.solo ? null : Math.round(s[15]),
      field: Math.round(s[3]),
      lap: Math.min(laps, Math.round(s[14]) + 1),
      laps,
      time: seconds(s[0]),
      best: bestTime ? seconds(bestTime) : null,
      speed: Math.round(Math.abs(s[11]) * 5.4),
      charge: Math.round(s[12] * 20) / 20,
      boosting: s[13] > 0,
      gear: s[11] < -0.4 ? 'R' : Math.round(s[19]),
      rpm: Math.round(s[20] * 24) / 24,
      tow: s[48] > 0.45,
      note,
      big,
    });
    drawMap();
  }

  function finish() {
    loop.stop();
    const s = readState();
    const plan = tracks[choice.track];
    const place = Math.round(s[15]) || 1;
    const doneTime = s[17] || s[0];
    const bestLap = Number.isFinite(s[4]) && s[4] < 1e8 ? s[4] : doneTime;
    const { races, ghosts } = read();
    if (!choice.solo) {
      const old = races[plan.id];
      write({ races: { ...races, [plan.id]: { place: Math.min(old?.place ?? 4, place), time: Math.min(old?.time ?? Infinity, doneTime) } } });
    }
    const carCount = Math.round(s[3]);
    const table = choice.solo ? [] : Array.from({ length: carCount }, (_, i) => {
      const off = 22 + i * 6;
      const idx = Math.round(s[off]);
      return { name: liveries[idx]?.name ?? `Car ${idx}`, place: Math.round(s[off + 1]), you: idx === 0 };
    }).sort((a, b) => a.place - b.place);
    onOver({ ...choice, place, time: doneTime, lap: bestLap, record: ghosts[plan.id]?.time, table });
  }

  function step(dt) {
    if (touring) {
      wasm.call('circuit_step', handle, 0, 0, 0, 0, dt);
      return;
    }
    pad.poll();
    const steer = input.axis('left', 'right') || pad.axis(0) || (Math.abs(input.stick.x) > 0.12 ? input.stick.x : 0);
    const brake = input.down('brake') ? 1 : pad.value(6);
    // Phones accelerate by themselves and let go when you brake
    const gas = input.down('gas') || (host.small && !brake) ? 1 : pad.value(7);
    const drift = input.down('drift') || pad.down(0) || pad.down(5) ? 1 : 0;
    if (input.take('camera') || pad.take(3)) view = (view + 1) % 3;
    if (input.take('reset') || pad.take(1)) wasm.call('circuit_reset_car', handle);
    if (input.take('horn') || pad.take(10)) wasm.call('circuit_horn', handle);
    wasm.call('circuit_set_view', handle, view, input.down('behind') || pad.down(4) ? 1 : 0);
    wasm.call('circuit_step', handle, steer, gas, brake, drift, dt);
    drainEvents();
    if ((noteLeft -= dt) <= 0) note = null;
    if ((bigLeft -= dt) <= 0) big = null;
    if (ended && (ended -= dt) <= 0) finish();
    if (++tick % 4 === 0) report();
  }

  function draw(passed) {
    const dt = Math.max(0.001, passed);
    wasm.call('circuit_build_frame', handle, dt, host.aspect);
    host.renderFrame(handle, dt);
  }

  const loop = createLoop(step, draw);

  // Proxy object matching the contract expected by tests/e2e/games.mjs
  const raceProxy = {
    player: {
      get s() { return readState()[9]; },
      get d() { return readState()[10]; },
      get v() { return readState()[11]; },
      get lap() { return Math.round(readState()[14]); },
      get place() { return Math.round(readState()[15]); },
      set bot(val) { wasm.call('circuit_set_player_bot', handle, val ? 1 : 0); },
    },
    get time() { return readState()[0]; },
    get countdown() { return readState()[1]; },
    get over() { return readState()[2] > 0.5; },
    get cars() {
      const s = readState();
      const count = Math.round(s[3]);
      return Array.from({ length: count }, (_, i) => {
        const off = 22 + i * 6;
        return { index: Math.round(s[off]), place: Math.round(s[off + 1]), s: s[off + 2], done: s[off + 3], bot: s[off + 4] > 0.5 };
      });
    },
    get tier() { return Math.round(readState()[46]); },
    shade() {
      return readState()[21] > 0.5;
    },
    step(intent = {}, dt = 1 / 60) {
      wasm.call('circuit_step', handle, intent.steer ?? 0, intent.gas ? 1 : 0, intent.brake ? 1 : 0, intent.drift ? 1 : 0, dt);
    },
  };

  function tour() {
    touring = true;
    wasm.call('circuit_set_view', handle, 0, 0);
    wasm.call('circuit_start_race', handle, choice.track, 0, 4, 1, 1, 2);
    if (calm) {
      wasm.call('circuit_build_frame', handle, 0.016, host.aspect);
      host.renderFrame(handle, 0.016);
    } else {
      loop.start();
    }
  }
  tour();

  return {
    play(option) {
      choice = { level: 'easy', ...option };
      write({ difficulty: choice.level });
      touring = false;
      const plan = tracks[choice.track];
      const seed = Math.floor(Math.random() * 1e6) >>> 0;
      wasm.call('circuit_start_race', handle, choice.track, choice.solo ? 1 : 0, seed, 0, 0, tierOf(choice.level));
      pushGhost(read().ghosts[plan.id]?.trail);
      note = big = null;
      ended = 0;
      tick = 0;
      sink.wake();
      loop.start();
    },
    pause() { loop.stop(); sink.hush(true); },
    resume() { sink.hush(false); loop.start(); },
    stop() { loop.stop(); tour(); },
    preview(track) {
      if (!touring || track === choice.track) return;
      choice = { ...choice, track };
      tour();
    },
    chart(element) { map = element; },
    peek: () => raceProxy,
    dispose() {
      stopAudioLink?.();
      loop.stop();
      sink.dispose();
      stateArena.dispose();
      eventArena.dispose();
      ghostArena.dispose();
      minimapArena.dispose();
      audioArenaL.dispose();
      audioArenaR.dispose();
      wasm.call('circuit_dispose', handle);
      host.dispose();
    },
  };
}

export default {
  Menu, Hud, Over, mount,
  blank: { ghosts: {}, races: {}, difficulty: 'easy' },
  keys: {
    left: ['ArrowLeft', 'KeyA'], right: ['ArrowRight', 'KeyD'], gas: ['ArrowUp', 'KeyW'], brake: ['ArrowDown', 'KeyS'], drift: ['Space', 'ShiftLeft', 'ShiftRight'],
    camera: ['KeyC'], behind: ['KeyB'], reset: ['KeyR'], horn: ['KeyH'],
  },
  touch: { left: [['left', '←'], ['right', '→']], right: [['drift', 'Drift'], ['brake', 'Brake'], ['camera', 'View'], ['reset', 'Reset']] },
  controls: [['Accelerate', '↑ or W'], ['Brake, reverse', '↓ or S'], ['Steer', '← →'], ['Drift, let go to boost', 'Space'], ['Camera', 'C'], ['Look behind', 'B'], ['Back on track', 'R'], ['Horn', 'H'], ['Pause', 'P']],
};
