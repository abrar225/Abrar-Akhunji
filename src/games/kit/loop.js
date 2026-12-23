const tick = 1 / 60;

/** Fixed simulation steps, drawn as often as the screen allows. */
export function createLoop(step, draw) {
  let frame = 0;
  let last = 0;
  let spare = 0;
  let running = false;

  function run(now) {
    frame = requestAnimationFrame(run);
    const passed = Math.min(0.1, last ? (now - last) / 1000 : tick);
    last = now;
    spare += passed;
    while (spare >= tick) {
      step(tick);
      spare -= tick;
      if (!running) return;
    }
    // The last number says how far the screen is between two steps.
    draw(passed, spare / tick);
  }

  return {
    start() {
      if (running) return;
      running = true;
      last = spare = 0;
      frame = requestAnimationFrame(run);
    },
    stop() {
      running = false;
      cancelAnimationFrame(frame);
    },
    get running() { return running; },
  };
}

/** A repeatable stream of random numbers, so levels and tests come out the same every time. */
export function seeded(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = Math.imul(state ^ (state >>> 15), 1 | state);
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

export const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
export const mix = (from, to, amount) => from + (to - from) * amount;
