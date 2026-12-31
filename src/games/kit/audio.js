// [wave, from Hz, to Hz, seconds, loudness, noise]
const effects = {
  jump: ['triangle', 320, 620, 0.16, 0.3], land: ['sine', 160, 70, 0.09, 0.3], star: ['square', 880, 1320, 0.09, 0.1], prize: ['triangle', 520, 1560, 0.42, 0.28],
  power: ['sawtooth', 220, 880, 0.4, 0.14], hurt: ['sawtooth', 300, 70, 0.3, 0.22, 0.2], stomp: ['square', 260, 90, 0.13, 0.18], throw: ['sine', 700, 280, 0.12, 0.2, 0.1],
  boom: ['sine', 120, 30, 0.5, 0.5, 0.5], shot: ['square', 420, 140, 0.08, 0.1, 0.16], heavy: ['sawtooth', 220, 50, 0.24, 0.2, 0.4], long: ['sawtooth', 900, 90, 0.3, 0.18, 0.3],
  hit: ['square', 1100, 700, 0.05, 0.12], build: ['triangle', 260, 520, 0.14, 0.24], sell: ['triangle', 520, 220, 0.16, 0.2], pop: ['sine', 480, 900, 0.07, 0.16], no: ['square', 170, 130, 0.14, 0.1],
  boost: ['sawtooth', 160, 900, 0.5, 0.16, 0.2], scrape: ['sawtooth', 190, 120, 0.1, 0.08, 0.3], count: ['sine', 440, 440, 0.18, 0.3], go: ['sine', 880, 880, 0.5, 0.3], win: ['triangle', 523, 1046, 0.7, 0.3], lose: ['triangle', 330, 110, 0.8, 0.3],
};
const note = step => 220 * 2 ** (step / 12);

/** Every sound is synthesised here, so the games ship no recordings. */
export function createAudio(volume) {
  let context;
  let master;
  let noise;
  let timer;
  let tune;
  let beat = 0;
  let next = 0;
  let level = volume;
  const listeners = new Set();

  function open() {
    const Audio = window.AudioContext ?? window.webkitAudioContext;
    if (context || !Audio) return Boolean(context);
    try {
      context = new Audio();
      master = context.createGain();
      master.gain.value = level;
      const limit = context.createDynamicsCompressor();
      master.connect(limit).connect(context.destination);
      noise = context.createBuffer(1, context.sampleRate / 2, context.sampleRate);
      const samples = noise.getChannelData(0);
      for (let index = 0; index < samples.length; index++) samples[index] = Math.random() * 2 - 1;
    } catch { context = undefined; }
    return Boolean(context);
  }

  function tone(wave, from, to, length, loud, at = context.currentTime) {
    const source = context.createOscillator();
    const gain = context.createGain();
    source.type = wave;
    source.frequency.setValueAtTime(from, at);
    source.frequency.exponentialRampToValueAtTime(Math.max(20, to), at + length);
    gain.gain.setValueAtTime(loud, at);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
    source.connect(gain).connect(master);
    source.start(at);
    source.stop(at + length);
  }

  function schedule() {
    while (next < context.currentTime + 0.25) {
      const { lead, bass, every } = tune;
      const step = lead[beat % lead.length];
      if (step !== null) tone('triangle', note(step), note(step), every * 1.7, 0.055, next);
      if (beat % 4 === 0) tone('sine', note(bass[(beat / 4) % bass.length] - 12), note(bass[(beat / 4) % bass.length] - 12), every * 3.4, 0.1, next);
      beat++;
      next += every;
    }
  }

  return {
    play(name, loud = 1) {
      if (level <= 0 || !open()) return;
      const [wave, from, to, length, power, hiss] = effects[name];
      const bend = 0.96 + Math.random() * 0.08;
      tone(wave, from * bend, to * bend, length, power * loud);
      if (!hiss) return;
      const source = context.createBufferSource();
      const gain = context.createGain();
      source.buffer = noise;
      gain.gain.setValueAtTime(hiss * loud, context.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + length);
      source.connect(gain).connect(master);
      source.start();
      source.stop(context.currentTime + length);
    },
    /** A held engine note. Returns a function that retunes it, or silences it with null. */
    drone() {
      if (level <= 0 || !open()) return () => {};
      const source = context.createOscillator();
      const gain = context.createGain();
      const filter = context.createBiquadFilter();
      source.type = 'sawtooth';
      filter.frequency.value = 520;
      gain.gain.value = 0;
      source.connect(filter).connect(gain).connect(master);
      source.start();
      return (pitch) => {
        if (pitch === null) {
          gain.gain.setTargetAtTime(0, context.currentTime, 0.05);
          source.stop(context.currentTime + 0.4);
        } else {
          source.frequency.setTargetAtTime(pitch, context.currentTime, 0.05);
          gain.gain.setTargetAtTime(pitch ? 0.05 : 0, context.currentTime, 0.08);
        }
      };
    },
    music(song) {
      clearInterval(timer);
      tune = song;
      if (!song || level <= 0 || !open()) return;
      beat = 0;
      next = context.currentTime + 0.1;
      timer = setInterval(schedule, 90);
    },
    get gain() {
      return level;
    },
    onControl(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    hush(quiet) {
      if (quiet) void context?.suspend();
      else void context?.resume();
      for (const listener of listeners) listener({ quiet });
    },
    volume(value) {
      level = value;
      if (master) master.gain.value = value;
      if (!value) clearInterval(timer);
      else if (tune) this.music(tune);
      for (const listener of listeners) listener({ volume: value });
    },
    dispose() {
      clearInterval(timer);
      void context?.close().catch(() => {});
      context = undefined;
      level = 0;
    },
  };
}
