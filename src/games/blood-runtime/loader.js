/** Loader and safe linear-memory wrapper for Blood wasm32-unknown-unknown modules. */
function wrapInstance(instance) {
  const exports = instance.exports;
  if (typeof exports.__wasm_call_ctors === 'function') {
    exports.__wasm_call_ctors();
  }
  const memory = exports.memory;
  if (!memory) {
    throw new Error('Blood WASM module does not export linear memory');
  }

  let buf = memory.buffer;
  let u8View = new Uint8Array(buf);
  let u32View = new Uint32Array(buf);
  let i32View = new Int32Array(buf);
  let f32View = new Float32Array(buf);
  let trapped = false;

  function sync() {
    if (memory.buffer !== buf) {
      buf = memory.buffer;
      u8View = new Uint8Array(buf);
      u32View = new Uint32Array(buf);
      i32View = new Int32Array(buf);
      f32View = new Float32Array(buf);
    }
  }

  function makeScratch(initBytes = 256) {
    let ptr = 0;
    let cap = 0;
    return {
      get ptr() { return ptr; },
      ensure(bytes, align = 16) {
        if (bytes <= cap && ptr) return ptr;
        const nextCap = Math.max(bytes, cap ? Math.ceil(cap * 1.5) : initBytes);
        const aligned = (nextCap + 15) & ~15;
        if (ptr && typeof exports.blood_free === 'function') {
          exports.blood_free(ptr >>> 0, cap >>> 0);
        }
        ptr = exports.blood_alloc(aligned >>> 0, align >>> 0) >>> 0;
        cap = aligned;
        sync();
        if (!ptr) throw new Error(`blood_alloc(${aligned}) returned null`);
        return ptr;
      },
      dispose() {
        if (ptr && typeof exports.blood_free === 'function') {
          exports.blood_free(ptr >>> 0, cap >>> 0);
        }
        ptr = 0;
        cap = 0;
      },
    };
  }

  function checkTrap(name) {
    if (trapped) throw new Error(`Blood WASM instance trapped prior to ${name}`);
    if (typeof exports.__blood_last_trap_ptr === 'function') {
      const p = exports.__blood_last_trap_ptr() >>> 0;
      if (p !== 0) {
        sync();
        const code = u32View[p >>> 2] >>> 0;
        if (code !== 0) {
          trapped = true;
          throw new Error(`Blood WASM trap (code=${code}) in ${name}`);
        }
      }
    }
  }

  const decoder = new TextDecoder('utf-8');

  return {
    exports,
    memory,
    makeScratch,
    get trapped() { return trapped; },
    u8() { sync(); return u8View; },
    u32() { sync(); return u32View; },
    i32() { sync(); return i32View; },
    f32() { sync(); return f32View; },
    readUtf8(ptr, len) {
      if (!ptr || !len) return '';
      sync();
      return decoder.decode(u8View.subarray(ptr >>> 0, (ptr >>> 0) + (len >>> 0)));
    },
    call(name, ...args) {
      if (trapped) throw new Error(`Blood WASM instance trapped; cannot call ${name}`);
      const fn = exports[name];
      if (typeof fn !== 'function') throw new Error(`Missing Blood export: ${name}`);
      try {
        const result = fn(...args);
        sync();
        checkTrap(name);
        return result;
      } catch (error) {
        trapped = true;
        throw error;
      }
    },
  };
}

/** Asynchronously fetches and instantiates a Blood .wasm module in the browser. */
export async function loadBloodWasm(url, imports = {}) {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Failed to fetch Blood WASM ${url}: HTTP ${response.status}`);
  }
  let instantiated;
  if (typeof WebAssembly.instantiateStreaming === 'function') {
    try {
      instantiated = await WebAssembly.instantiateStreaming(response.clone(), imports);
    } catch {
      const bytes = await response.arrayBuffer();
      instantiated = await WebAssembly.instantiate(bytes, imports);
    }
  } else {
    const bytes = await response.arrayBuffer();
    instantiated = await WebAssembly.instantiate(bytes, imports);
  }
  return wrapInstance(instantiated.instance);
}

/** Synchronously instantiates a Blood .wasm module from raw bytes (Node unit tests). */
export function loadBloodWasmBytesSync(bytes, imports = {}) {
  const mod = new WebAssembly.Module(bytes);
  const instance = new WebAssembly.Instance(mod, imports);
  return wrapInstance(instance);
}
