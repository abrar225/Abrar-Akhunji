// Synthesized fallbacks keep gestures responsive while recordings are loading.
// Both paths run through the same stereo pan and limiter.
const timbres = {
  click: [1130, 630, 0.04],
  key: [890, 485, 0.034],
  toggle: [700, 1280, 0.086],
  open: [430, 790, 0.141],
  close: [679, 284, 0.129],
  minimize: [590, 162, 0.19],
  expand: [355, 915, 0.143],
  pop: [545, 952, 0.115],
  success: [660, 988, 0.29],
};
export function makeInstrument(context, samples = new Map()) {
  const bus = context.createGain();
  const limiter = context.createDynamicsCompressor();
  limiter.threshold.value = -14;
  limiter.ratio.value = 5;
  limiter.attack.value = 0.005;
  limiter.release.value = 0.14;
  bus.connect(limiter).connect(context.destination);
  const buffer = context.createBuffer(1, 2 * context.sampleRate, context.sampleRate);
  const noise = buffer.getChannelData(0);
  for (let i = 0; i < noise.length; i++) noise[i] = Math.random() * 2 - 1;
  const last = {};
  function cue(kind, pan = 0) {
    const now = context.currentTime;
    if (now - last[kind] < (kind === 'key' ? 0.055 : 0.035)) return;
    last[kind] = now;
    const location = context.createStereoPanner();
    location.pan.value = Math.max(-0.75, Math.min(0.75, pan));
    location.connect(bus);
    const sample = samples.get(kind);
    if (sample) {
      const src = context.createBufferSource();
      src.buffer = sample;
      src.connect(location);
      src.onended = () => {
        src.disconnect();
        location.disconnect();
      };
      src.start(now);
      return;
    }
    const tune = 0.978 + Math.random() * 0.044;
    let count = 0;
    function layer(start, length, from, to, level, attack, isNoise = false) {
      const t = now + start;
      const env = context.createGain();
      const src = isNoise ? context.createBufferSource() : context.createOscillator();
      const pitch = isNoise ? context.createBiquadFilter() : src;
      if (isNoise) {
        src.buffer = buffer;
        pitch.type = 'bandpass';
        pitch.Q.value = 0.73;
        src.connect(pitch);
      }
      pitch.frequency.setValueAtTime(from, t);
      pitch.frequency.exponentialRampToValueAtTime(to, t + length);
      env.gain.setValueAtTime(0, t);
      env.gain.linearRampToValueAtTime(level, t + attack);
      env.gain.exponentialRampToValueAtTime(0.00001, t + length);
      pitch.connect(env).connect(location);
      count++;
      src.onended = () => {
        src.disconnect();
        pitch.disconnect();
        env.disconnect();
        if (!--count) location.disconnect();
      };
      src.start(t);
      src.stop(t + length + 0.008);
    }
    const tap = (at, amp) => {
      layer(at, 0.032, 3800 * tune, 1340, amp, 0.001, true);
      layer(at, 0.05, 445 * tune, 190, amp * 0.65, 0.001);
    };
    if (kind === 'boot' || kind === 'return') {
      const entering = kind === 'boot';
      tap(0, 0.16);
      // Air rises behind the dolly. A quiet added-ninth chord resolves at the glass.
      layer(0.06, 1.68, entering ? 190 : 1540, entering ? 1500 : 160, 0.066, 0.69, true);
      const notes = entering ? [146.83, 220, 293.66, 369.99, 659.25] : [440, 293.66, 220];
      notes.forEach((f, i) => {
        const start = 0.035 + i * 0.043;
        layer(start, 1.36, f * 0.995, f, 0.072 / (1 + i * 0.23), 0.039);
        layer(start, 1.1, f * 2.001, f * 2.001, 0.014, 0.016);
      });
    } else if (kind === 'switch' || kind === 'shutter') {
      const photo = kind === 'shutter';
      tap(0, 0.28);
      tap(photo ? 0.107 : 0.048, 0.19);
      layer(0.015, photo ? 0.155 : 0.062, photo ? 1600 : 2950, 445, 0.204, 0.003, true);
      layer(0.005, 0.082, 221, 139, 0.09, 0.001);
    } else {
      const [low, high, duration] = timbres[kind] || timbres.click;
      const dry = kind === 'key' || kind === 'click';
      if (dry) tap(0, kind === 'key' ? 0.065 : 0.12);
      layer(0, duration, low * tune, high * tune, dry ? 0.043 : 0.093, dry ? 0.001 : 0.009);
      if (!dry) layer(0.023, duration * 1.25, high * 1.495, high * 1.49, 0.02, 0.008);
    }
  }
  let initialized = false;
  function volume(value) {
    if (!initialized) bus.gain.value = value;
    else bus.gain.setTargetAtTime(value, context.currentTime, 0.012);
    initialized = true;
  }
  return { cue, volume };
}

export function createStudioSound() {
  let ctx, instrument;
  const samples = new Map();
  // An offline decoder never requests speaker access. A cold cache or failed
  // transfer must not queue stale clicks to play when a download finishes.
  function preload(tracks) {
    if (!window.OfflineAudioContext) return;
    const ctrl = new AbortController();
    let decoder;
    for (const [path, url] of Object.entries(tracks)) {
      const kind = path.split('/').at(-1).replace(/\.mp3$/, '');
      if (kind === 'welcome' || samples.has(kind)) continue;
      fetch(url, { signal: ctrl.signal, priority: 'low' })
        .then(async (response) => {
          if (!response.ok) return;
          const bytes = await response.arrayBuffer();
          decoder ??= new OfflineAudioContext(2, 1, 48000);
          const buffer = await decoder.decodeAudioData(bytes);
          if (!ctrl.signal.aborted) samples.set(kind, buffer);
        })
        .catch(() => { /* Use the synthesized cue. */ });
    }
    return () => ctrl.abort();
  }
  function play(name, pan = 0, level = 0.55) {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio || document.hidden || level <= 0) return;
    try {
      if (!ctx) {
        ctx = new Audio();
        instrument = makeInstrument(ctx, samples);
      }
      if (ctx.state === 'suspended' || ctx.state === 'interrupted') ctx.resume().catch(() => {});
      instrument.volume(level);
      instrument.cue(name, pan);
    } catch {
      /* Keep navigation available when sound output is blocked. */
    }
  }
  return {
    preload,
    play,
    volume(value) {
      instrument?.volume(value);
    },
    dispose() {
      ctx?.close().catch(() => {});
      instrument = ctx = null;
      samples.clear();
    },
  };
}
