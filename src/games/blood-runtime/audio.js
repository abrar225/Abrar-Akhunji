/** WebAudio sink that plays stereo f32 PCM blocks synthesized inside Blood WASM. */
export function createBloodAudioSink(initialVolume = 0.5) {
  let context = null;
  let master = null;
  let node = null;
  let level = initialVolume;
  let paused = false;
  let pullFn = null;

  function ensureOpen() {
    if (context) return true;
    const Ctx = window.AudioContext ?? window.webkitAudioContext;
    if (!Ctx) return false;
    try {
      context = new Ctx({ latencyHint: 'interactive' });
      master = context.createGain();
      master.gain.value = level;
      const comp = context.createDynamicsCompressor();
      comp.threshold.value = -10;
      comp.ratio.value = 6;
      master.connect(comp).connect(context.destination);

      // ScriptProcessorNode keeps the sink dependency-free across all browsers and
      // pulls directly from Blood's linear-memory ring buffer without extra Worker copies.
      node = context.createScriptProcessor(1024, 0, 2);
      node.onaudioprocess = (event) => {
        const outL = event.outputBuffer.getChannelData(0);
        const outR = event.outputBuffer.getChannelData(1);
        if (!pullFn || paused || level <= 0) {
          outL.fill(0);
          outR.fill(0);
          return;
        }
        try {
          pullFn(outL, outR, outL.length);
        } catch {
          outL.fill(0);
          outR.fill(0);
        }
      };
      node.connect(master);
      return true;
    } catch {
      context = null;
      return false;
    }
  }

  return {
    get sampleRate() {
      return context?.sampleRate ?? 48000;
    },
    attach(pullSamples) {
      pullFn = pullSamples;
      if (level > 0) ensureOpen();
    },
    wake() {
      if (level <= 0) return;
      if (!ensureOpen()) return;
      if (context.state === 'suspended' && !paused) {
        void context.resume().catch(() => {});
      }
    },
    hush(quiet) {
      paused = Boolean(quiet);
      if (!context) return;
      if (paused) void context.suspend().catch(() => {});
      else if (level > 0) void context.resume().catch(() => {});
    },
    volume(next) {
      level = next;
      if (master) master.gain.setTargetAtTime(level, context.currentTime, 0.03);
      if (level > 0 && !paused) ensureOpen();
    },
    dispose() {
      pullFn = null;
      try {
        node?.disconnect();
        master?.disconnect();
      } catch { /* ignore */ }
      node = null;
      master = null;
      void context?.close().catch(() => {});
      context = null;
    },
  };
}
