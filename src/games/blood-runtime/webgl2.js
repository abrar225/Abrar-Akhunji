import {
  ABI_VERSION, BONE_TEXELS, CAMERA_GLOBALS_FLOATS, DRAW_CMD_WORDS, DRAW_FLAG, FRAME_FLAG, FRAME_MAGIC, HEADER_WORDS,
  INSTANCE_FLOATS, INSTANCE_STRIDE, LIGHT_FLOATS, NO_TEX, SHADER, SHADER_SOURCES, TEX_FLAG, TEX_FMT, VERTEX_STRIDE,
  decodeHeader,
} from './abi.js';

const MATERIALS = 25;
const UNIT = { uAlbedo: 0, uSrc: 0, uScene: 0, uDepth: 0, uMatA: 1, uMatB: 2, uShadowMap: 3, uTerrainDepth: 4, uShadowFarMap: 5, uProbeMap: 6, uBones: 7, uBloom0: 1, uBloom1: 2, uBloom2: 3, uAo: 4 };

/** Pulls every GLSL source straight out of a Blood WASM module. */
export function pullBloodShaders(wasm, prefix) {
  const scratch = wasm.makeScratch(32768);
  try {
    return Object.fromEntries(SHADER_SOURCES.map((name, id) => {
      const len = wasm.call(`${prefix}_shader_len`, id) >>> 0;
      const ptr = scratch.ensure(len || 1, 1);
      const wrote = wasm.call(`${prefix}_shader_copy`, id, ptr, len) >>> 0;
      return [name, wasm.readUtf8(ptr, wrote)];
    }));
  } finally {
    scratch.dispose();
  }
}

// Cube map faces: [forward, up]
const FACES = [
  [[1, 0, 0], [0, -1, 0]], [[-1, 0, 0], [0, -1, 0]], [[0, 1, 0], [0, 0, 1]],
  [[0, -1, 0], [0, 0, -1]], [[0, 0, 1], [0, -1, 0]], [[0, 0, -1], [0, -1, 0]],
];
function faceMatrix([f, up], eye, near, far) {
  const s = [f[1] * up[2] - f[2] * up[1], f[2] * up[0] - f[0] * up[2], f[0] * up[1] - f[1] * up[0]];
  const u = [s[1] * f[2] - s[2] * f[1], s[2] * f[0] - s[0] * f[2], s[0] * f[1] - s[1] * f[0]];
  const dot = (a) => a[0] * eye[0] + a[1] * eye[1] + a[2] * eye[2];
  const a = (far + near) / (near - far);
  const b = (2 * far * near) / (near - far);
  const m = new Float32Array(16);
  for (let c = 0; c < 3; c++) {
    m[c * 4] = s[c];
    m[c * 4 + 1] = u[c];
    m[c * 4 + 2] = -f[c] * a;
    m[c * 4 + 3] = f[c];
  }
  m[12] = -dot(s);
  m[13] = -dot(u);
  m[14] = dot(f) * a + b;
  m[15] = -dot(f);
  return m;
}

/** Everything that lives on the graphics card. Rebuilt whole if the browser drops the context. */
function createGpu(gl, sources, small) {
  const hdr = Boolean(gl.getExtension('EXT_color_buffer_float'));
  gl.getExtension('OES_texture_float_linear');
  const aniso = gl.getExtension('EXT_texture_filter_anisotropic');
  const maxAniso = aniso ? Math.min(8, gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT) || 1) : 1;
  const colorFormat = hdr ? gl.RGBA16F : gl.RGBA8;
  const colorType = hdr ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE;
  const offered = gl.getInternalformatParameter(gl.RENDERBUFFER, colorFormat, gl.SAMPLES) ?? [];
  const samples = Math.min(4, offered.length ? Math.max(...offered) : 0);

  function compile(type, source, defines) {
    const shader = gl.createShader(type);
    const fragment = type === gl.FRAGMENT_SHADER;
    const head = ['#version 300 es', fragment ? '#define FRAGMENT' : '', ...defines.map((name) => `#define ${name}`),
      'precision highp float;', 'precision highp int;', 'precision highp sampler2DArray;', fragment ? sources.scales : ''].join('\n');
    gl.shaderSource(shader, `${head}\n${source.replace('//@common', () => sources.common)}`);
    gl.compileShader(shader);
    return shader;
  }
  const pending = [];
  function program(label, vs, fs, defines = []) {
    const entry = { prog: gl.createProgram(), u: {} };
    const parts = [compile(gl.VERTEX_SHADER, vs, defines), compile(gl.FRAGMENT_SHADER, fs, defines)];
    for (const part of parts) gl.attachShader(entry.prog, part);
    gl.linkProgram(entry.prog);
    pending.push({ label, entry, parts });
    return entry;
  }
  const s = sources;
  const programs = {
    [SHADER.PBR]: program('pbr', s.pbrVs, s.pbrFs),
    [SHADER.SKIN]: program('skin', s.pbrVs, s.pbrFs, ['SKINNED']),
    [SHADER.GLASS]: program('glass', s.pbrVs, s.pbrFs, ['GLASS']),
    [SHADER.TERRAIN]: program('terrain', s.pbrVs, s.terrainFs),
    [SHADER.GRASS]: program('grass', s.grassVs, s.grassFs),
    [SHADER.SKY]: program('sky', s.skyVs, s.skyFs),
    [SHADER.OCEAN]: program('ocean', s.oceanVs, s.oceanFs),
    [SHADER.FOG_WALL]: program('fog', s.fogVs, s.fogFs),
    [SHADER.PARTICLE]: program('particle', s.particleVs, s.particleFs),
    [SHADER.HOLO]: program('holo', s.holoVs, s.holoFs),
  };
  programs[SHADER.DECAL] = programs[SHADER.PBR];
  const shadow = program('shadow', s.shadowVs, s.shadowFs);
  const shadowSkin = program('shadow-skin', s.shadowVs, s.shadowFs, ['SKINNED']);
  const bake = program('bake', s.quadVs, s.bakeFs);
  const ao = program('ao', s.quadVs, s.aoFs);
  const bright = program('bright', s.quadVs, s.brightFs);
  const blur = program('blur', s.quadVs, s.blurFs);
  const composite = program('composite', s.quadVs, s.compositeFs);
  // Checked only after every program has been queued, so the driver can build them side by side.
  for (const { label, entry: { prog, u }, parts } of pending) {
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      const log = [...parts.map((part) => gl.getShaderInfoLog(part)), gl.getProgramInfoLog(prog)].filter(Boolean).join('\n');
      throw new Error(`WebGL2 program failed (${label}):\n${log}`);
    }
    for (const part of parts) gl.deleteShader(part);
    gl.useProgram(prog);
    for (let i = gl.getProgramParameter(prog, gl.ACTIVE_UNIFORMS) - 1; i >= 0; i--) {
      const name = gl.getActiveUniform(prog, i).name.replace(/\[0\]$/, '');
      u[name] = gl.getUniformLocation(prog, name);
      if (u[name] && name in UNIT) gl.uniform1i(u[name], UNIT[name]);
    }
    for (const [block, point] of [['Frame', 0], ['Lights', 1]]) {
      const index = gl.getUniformBlockIndex(prog, block);
      if (index !== gl.INVALID_INDEX) gl.uniformBlockBinding(prog, index, point);
    }
  }

  const frameUbo = gl.createBuffer();
  gl.bindBuffer(gl.UNIFORM_BUFFER, frameUbo);
  gl.bufferData(gl.UNIFORM_BUFFER, CAMERA_GLOBALS_FLOATS * 4, gl.DYNAMIC_DRAW);
  gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, frameUbo);
  const lightUbo = gl.createBuffer();
  gl.bindBuffer(gl.UNIFORM_BUFFER, lightUbo);
  gl.bufferData(gl.UNIFORM_BUFFER, 8 * LIGHT_FLOATS * 4, gl.DYNAMIC_DRAW);
  gl.bindBufferBase(gl.UNIFORM_BUFFER, 1, lightUbo);

  const emptyVao = gl.createVertexArray();
  const instanceBuf = gl.createBuffer();

  function texture(target, unit, min, mag, wrap) {
    const tex = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(target, tex);
    gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, min);
    gl.texParameteri(target, gl.TEXTURE_MAG_FILTER, mag);
    gl.texParameteri(target, gl.TEXTURE_WRAP_S, wrap);
    gl.texParameteri(target, gl.TEXTURE_WRAP_T, wrap);
    return tex;
  }
  const white = texture(gl.TEXTURE_2D, 0, gl.NEAREST, gl.NEAREST, gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255, 255, 255, 255]));
  const flatGround = texture(gl.TEXTURE_2D, UNIT.uTerrainDepth, gl.NEAREST, gl.NEAREST, gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32F, 1, 1, 0, gl.RED, gl.FLOAT, new Float32Array([0]));
  const bones = texture(gl.TEXTURE_2D, UNIT.uBones, gl.NEAREST, gl.NEAREST, gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, BONE_TEXELS, 20, 0, gl.RGBA, gl.FLOAT, null);

  // Surface materials: painted once by the bake shader into two mipmapped arrays.
  const matSize = small ? 256 : 512;
  const levels = Math.log2(matSize) + 1;
  const matA = texture(gl.TEXTURE_2D_ARRAY, UNIT.uMatA, gl.LINEAR_MIPMAP_LINEAR, gl.LINEAR, gl.REPEAT);
  if (aniso) gl.texParameterf(gl.TEXTURE_2D_ARRAY, aniso.TEXTURE_MAX_ANISOTROPY_EXT, maxAniso);
  gl.texStorage3D(gl.TEXTURE_2D_ARRAY, levels, gl.SRGB8_ALPHA8, matSize, matSize, MATERIALS);
  const matB = texture(gl.TEXTURE_2D_ARRAY, UNIT.uMatB, gl.LINEAR_MIPMAP_LINEAR, gl.LINEAR, gl.REPEAT);
  if (aniso) gl.texParameterf(gl.TEXTURE_2D_ARRAY, aniso.TEXTURE_MAX_ANISOTROPY_EXT, maxAniso);
  gl.texStorage3D(gl.TEXTURE_2D_ARRAY, levels, gl.RGBA8, matSize, matSize, MATERIALS);
  const bakeFbo = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, bakeFbo);
  gl.viewport(0, 0, matSize, matSize);
  gl.disable(gl.DEPTH_TEST);
  gl.disable(gl.CULL_FACE);
  gl.disable(gl.BLEND);
  gl.useProgram(bake.prog);
  gl.bindVertexArray(emptyVao);
  for (let layer = 0; layer < MATERIALS; layer++) {
    gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, matA, 0, layer);
    gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, matB, 0, layer);
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
    gl.uniform1i(bake.u.uLayer, layer);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.deleteFramebuffer(bakeFbo);
  gl.activeTexture(gl.TEXTURE0 + UNIT.uMatA);
  gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
  gl.activeTexture(gl.TEXTURE0 + UNIT.uMatB);
  gl.generateMipmap(gl.TEXTURE_2D_ARRAY);

  function depthMap(unit, size) {
    const tex = texture(gl.TEXTURE_2D, unit, gl.LINEAR, gl.LINEAR, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, size, size);
    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, tex, 0);
    gl.drawBuffers([gl.NONE]);
    gl.readBuffer(gl.NONE);
    gl.clearDepth(1);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    return { tex, fbo, size };
  }
  const nearShadow = depthMap(UNIT.uShadowMap, small ? 1024 : 2048);
  const farShadow = depthMap(UNIT.uShadowFarMap, small ? 2048 : 4096);

  // Reflection probe of the still scenery, with mips standing in for rough reflections.
  function cube(size, mips) {
    const tex = texture(gl.TEXTURE_CUBE_MAP, UNIT.uProbeMap, mips > 1 ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR, gl.LINEAR, gl.CLAMP_TO_EDGE);
    gl.texStorage2D(gl.TEXTURE_CUBE_MAP, mips, colorFormat, size, size);
    return tex;
  }
  const noProbe = cube(1, 1);
  const probe = hdr ? { size: small ? 64 : 256, fbo: gl.createFramebuffer(), depth: gl.createRenderbuffer() } : null;
  if (probe) {
    probe.tex = cube(probe.size, Math.log2(probe.size) + 1);
    gl.bindRenderbuffer(gl.RENDERBUFFER, probe.depth);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, probe.size, probe.size);
    gl.bindFramebuffer(gl.FRAMEBUFFER, probe.fbo);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, probe.depth);
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);

  return {
    hdr, aniso, maxAniso, colorFormat, colorType, samples, programs, shadow, shadowSkin, ao, bright, blur, composite,
    frameUbo, lightUbo, emptyVao, instanceBuf, instanceCap: 0, white, flatGround, bones, nearShadow, farShadow, noProbe, probe,
    probeReady: false, worldGen: -1, ground: flatGround, meshes: new Map(), textures: new Map(), targets: null,
  };
}

/**
 * Draws the frames that Blood describes. It holds no game rules: meshes, textures, shaders, lights,
 * cameras, instances and draw commands all arrive through Blood's slice-copy exports.
 */
export function createWebGL2Host(canvas, wasm, prefix) {
  const gl = canvas.getContext('webgl2', { antialias: false, powerPreference: 'high-performance', alpha: false, depth: false, stencil: false });
  if (!gl) throw new Error('WebGL2 unavailable');
  const small = window.matchMedia('(pointer: coarse)').matches;
  const sources = pullBloodShaders(wasm, prefix);
  let gpu = createGpu(gl, sources, small);

  const scratch = {
    header: wasm.makeScratch(HEADER_WORDS * 4), meta: wasm.makeScratch(64), globals: wasm.makeScratch(CAMERA_GLOBALS_FLOATS * 4),
    lights: wasm.makeScratch(8 * LIGHT_FLOATS * 4), draws: wasm.makeScratch(256 * DRAW_CMD_WORDS * 4),
    instances: wasm.makeScratch(4096 * INSTANCE_STRIDE), upload: wasm.makeScratch(262144), index: wasm.makeScratch(65536 * 4),
    bones: wasm.makeScratch(BONE_TEXELS * 20 * 16),
  };
  const globals = new Float32Array(CAMERA_GLOBALS_FLOATS);
  const lights = new Float32Array(8 * LIGHT_FLOATS);
  let ratio = Math.min(window.devicePixelRatio || 1, small ? 1.5 : 2);
  let slow = 0;
  let frames = 0;
  let lost = false;

  function freeTargets() {
    const t = gpu.targets;
    if (!t) return;
    for (const tex of t.textures) gl.deleteTexture(tex);
    for (const fbo of t.fbos) gl.deleteFramebuffer(fbo);
    for (const rb of t.buffers) gl.deleteRenderbuffer(rb);
    gpu.targets = null;
  }
  function makeTargets(w, h) {
    freeTargets();
    const t = { w, h, textures: [], fbos: [], buffers: [] };
    const colour = (tw, th, format, type) => {
      const tex = gl.createTexture();
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, format, tw, th, 0, gl.RGBA, type, null);
      for (const [key, value] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, key, value);
      const fbo = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      t.textures.push(tex);
      t.fbos.push(fbo);
      return { tex, fbo, w: tw, h: th };
    };
    t.scene = colour(w, h, gpu.colorFormat, gpu.colorType);
    t.depth = gl.createTexture();
    t.textures.push(t.depth);
    gl.bindTexture(gl.TEXTURE_2D, t.depth);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, w, h);
    for (const [key, value] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, key, value);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, t.depth, 0);
    if (gpu.samples > 1) {
      t.msaa = gl.createFramebuffer();
      t.fbos.push(t.msaa);
      gl.bindFramebuffer(gl.FRAMEBUFFER, t.msaa);
      for (const [format, point] of [[gpu.colorFormat, gl.COLOR_ATTACHMENT0], [gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT]]) {
        const rb = gl.createRenderbuffer();
        t.buffers.push(rb);
        gl.bindRenderbuffer(gl.RENDERBUFFER, rb);
        gl.renderbufferStorageMultisample(gl.RENDERBUFFER, gpu.samples, format, w, h);
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER, point, gl.RENDERBUFFER, rb);
      }
    }
    const half = [Math.max(2, w >> 1), Math.max(2, h >> 1)];
    if (!small) t.ao = [colour(...half, gl.RGBA8, gl.UNSIGNED_BYTE), colour(...half, gl.RGBA8, gl.UNSIGNED_BYTE)];
    t.bloom = [1, 2, 3].map((step) => [0, 1].map(() => colour(Math.max(2, w >> step), Math.max(2, h >> step), gpu.colorFormat, gpu.colorType)));
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gpu.targets = t;
  }

  function fit() {
    const cw = Math.max(1, canvas.clientWidth || 1280);
    const ch = Math.max(1, canvas.clientHeight || 720);
    // Keep the pixel count sane on large and very dense screens.
    const k = Math.min(ratio, Math.sqrt((small ? 1.3e6 : 3.6e6) / (cw * ch)));
    const w = Math.max(2, Math.round(cw * k));
    const h = Math.max(2, Math.round(ch * k));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    if (!gpu.targets || gpu.targets.w !== w || gpu.targets.h !== h) makeTargets(w, h);
    return { w, h, aspect: cw / ch };
  }
  const observer = new ResizeObserver(() => { if (!lost) fit(); });
  observer.observe(canvas);
  fit();

  const onLost = (event) => { event.preventDefault(); lost = true; };
  const onRestored = () => { gpu = createGpu(gl, sources, small); lost = false; fit(); };
  canvas.addEventListener('webglcontextlost', onLost);
  canvas.addEventListener('webglcontextrestored', onRestored);

  function layout(mesh) {
    gl.bindVertexArray(mesh.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.vbo);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, mesh.ibo);
    for (const [at, size, type, unit, offset] of [[0, 3, gl.FLOAT, false, 0], [1, 3, gl.FLOAT, false, 12], [2, 2, gl.FLOAT, false, 24], [3, 4, gl.UNSIGNED_BYTE, true, 32], [4, 4, gl.UNSIGNED_BYTE, true, 36]]) {
      gl.enableVertexAttribArray(at);
      gl.vertexAttribPointer(at, size, type, unit, VERTEX_STRIDE, offset);
    }
    for (let at = 5; at <= 10; at++) {
      gl.enableVertexAttribArray(at);
      gl.vertexAttribDivisor(at, 1);
    }
    gl.bindVertexArray(null);
  }
  function bindMesh(mesh, first) {
    gl.bindVertexArray(mesh.vao);
    if (mesh.first === first && mesh.cap === gpu.instanceCap) return;
    mesh.first = first;
    mesh.cap = gpu.instanceCap;
    gl.bindBuffer(gl.ARRAY_BUFFER, gpu.instanceBuf);
    for (let i = 0; i < 6; i++) gl.vertexAttribPointer(5 + i, 4, gl.FLOAT, false, INSTANCE_STRIDE, first * INSTANCE_STRIDE + i * 16);
  }

  function syncAssets(handle, hdr) {
    const mp = scratch.meta.ensure(64, 4);
    for (let i = 0; i < hdr.meshCount; i++) {
      wasm.call(`${prefix}_mesh_meta`, handle, i, mp, 5);
      const [id, vertBytes, idxCount, gen, flags] = wasm.u32().subarray(mp >>> 2, (mp >>> 2) + 5);
      let mesh = gpu.meshes.get(id);
      if (mesh?.gen === gen) continue;
      if (!mesh) {
        mesh = { vao: gl.createVertexArray(), vbo: gl.createBuffer(), ibo: gl.createBuffer(), count: 0, gen: 0, first: -1 };
        layout(mesh);
        gpu.meshes.set(id, mesh);
      }
      mesh.gen = gen;
      mesh.count = vertBytes ? idxCount : 0;
      if (!mesh.count) continue;
      const vp = scratch.upload.ensure(vertBytes, 16);
      const ip = scratch.index.ensure(idxCount * 4, 4);
      wasm.call(`${prefix}_mesh_copy`, handle, i, vp, vertBytes, ip, idxCount);
      const usage = flags & 1 ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW;
      gl.bindVertexArray(null);
      gl.bindBuffer(gl.ARRAY_BUFFER, mesh.vbo);
      gl.bufferData(gl.ARRAY_BUFFER, wasm.u8().subarray(vp, vp + vertBytes), usage);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, mesh.ibo);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, wasm.u32().subarray(ip >>> 2, (ip >>> 2) + idxCount), usage);
    }
    for (let i = 0; i < hdr.texCount; i++) {
      wasm.call(`${prefix}_tex_meta`, handle, i, mp, 7);
      const [id, w, h, fmt, flags, bytes, gen] = wasm.u32().subarray(mp >>> 2, (mp >>> 2) + 7);
      let entry = gpu.textures.get(id);
      if (entry?.gen === gen) continue;
      if (!entry) {
        entry = { tex: gl.createTexture(), gen: 0 };
        gpu.textures.set(id, entry);
      }
      entry.gen = gen;
      if (!w || !h || !bytes) continue;
      const tp = scratch.upload.ensure(bytes, 16);
      wasm.call(`${prefix}_tex_copy`, handle, i, tp, bytes);
      const float = fmt === TEX_FMT.R32F_LINEAR;
      gl.activeTexture(gl.TEXTURE0 + (float ? UNIT.uTerrainDepth : 0));
      gl.bindTexture(gl.TEXTURE_2D, entry.tex);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      if (float) {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32F, w, h, 0, gl.RED, gl.FLOAT, wasm.f32().subarray(tp >>> 2, (tp >>> 2) + w * h));
        gpu.ground = entry.tex;
      } else {
        gl.texImage2D(gl.TEXTURE_2D, 0, fmt === TEX_FMT.RGBA8_SRGB ? gl.SRGB8_ALPHA8 : gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, wasm.u8().subarray(tp, tp + bytes));
      }
      const wrap = flags & TEX_FLAG.REPEAT ? gl.REPEAT : gl.CLAMP_TO_EDGE;
      const mips = (flags & TEX_FLAG.MIPMAP) && !float;
      const nearest = (flags & TEX_FLAG.NEAREST) || (float && !gl.getExtension('OES_texture_float_linear'));
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, nearest ? gl.NEAREST : mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, nearest ? gl.NEAREST : gl.LINEAR);
      if (mips) {
        gl.generateMipmap(gl.TEXTURE_2D);
        if (gpu.aniso) gl.texParameterf(gl.TEXTURE_2D, gpu.aniso.TEXTURE_MAX_ANISOTROPY_EXT, gpu.maxAniso);
      }
    }
  }

  function bind(unit, target, tex) {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(target, tex);
  }
  function setFrame(block) {
    gl.bindBuffer(gl.UNIFORM_BUFFER, gpu.frameUbo);
    gl.bufferSubData(gl.UNIFORM_BUFFER, 0, block);
  }

  function shadowPass(map, matrix, draws, time, still) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, map.fbo);
    gl.viewport(0, 0, map.size, map.size);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.disable(gl.BLEND);
    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(1.6, 2.4);
    let last = null;
    for (const d of draws) {
      if (!(d.flags & DRAW_FLAG.CAST_SHADOW) || d.flags & (still ? DRAW_FLAG.DYNAMIC | DRAW_FLAG.NEAR_SHADOW : DRAW_FLAG.FAR_SHADOW)) continue;
      const p = d.shader === SHADER.SKIN ? gpu.shadowSkin : gpu.shadow;
      if (p !== last) {
        gl.useProgram(p.prog);
        gl.uniformMatrix4fv(p.u.uLightVP, false, matrix);
        if (p.u.uClock) gl.uniform1f(p.u.uClock, time);
        last = p;
      }
      if (p.u.uFlags) gl.uniform1ui(p.u.uFlags, d.flags);
      if (p.u.uUvScale) gl.uniform2f(p.u.uUvScale, d.ux, d.uy);
      if (d.flags & DRAW_FLAG.DOUBLE_SIDED) gl.disable(gl.CULL_FACE);
      else gl.enable(gl.CULL_FACE);
      bindMesh(d.mesh, d.first);
      gl.drawElementsInstanced(gl.TRIANGLES, d.mesh.count, gl.UNSIGNED_INT, 0, d.count);
    }
    gl.disable(gl.POLYGON_OFFSET_FILL);
  }

  function scenePass(draws, probing) {
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    let last = null;
    for (const blended of [false, true]) {
      for (const d of draws) {
        if (d.shader === SHADER.SHADOW_ONLY || Boolean(d.flags & (DRAW_FLAG.ALPHA_BLEND | DRAW_FLAG.ADDITIVE)) !== blended) continue;
        if (probing && (d.flags & DRAW_FLAG.DYNAMIC || d.shader === SHADER.GRASS)) continue;
        const p = gpu.programs[d.shader] ?? gpu.programs[SHADER.PBR];
        if (p !== last) { gl.useProgram(p.prog); last = p; }
        if (d.flags & DRAW_FLAG.DOUBLE_SIDED) gl.disable(gl.CULL_FACE);
        else gl.enable(gl.CULL_FACE);
        gl.depthMask(!(d.flags & DRAW_FLAG.DEPTH_WRITE_OFF));
        if (blended) {
          gl.enable(gl.BLEND);
          gl.blendFuncSeparate(gl.SRC_ALPHA, d.flags & DRAW_FLAG.ADDITIVE ? gl.ONE : gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
        } else {
          gl.disable(gl.BLEND);
        }
        const leafy = d.flags & DRAW_FLAG.LEAF && gpu.samples > 1 && !probing;
        if (leafy) gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
        else gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
        if (d.shader === SHADER.DECAL) {
          gl.enable(gl.POLYGON_OFFSET_FILL);
          gl.polygonOffset(-2, -4);
        } else {
          gl.disable(gl.POLYGON_OFFSET_FILL);
        }
        const own = d.albedo !== NO_TEX && gpu.textures.get(d.albedo);
        if (p.u.uAlbedo) bind(0, gl.TEXTURE_2D, own ? own.tex : gpu.white);
        if (p.u.uFlags) gl.uniform1ui(p.u.uFlags, own ? d.flags | DRAW_FLAG.TEXTURED : d.flags);
        if (p.u.uUvScale) gl.uniform2f(p.u.uUvScale, d.ux, d.uy);
        if (p.u.uExtra) gl.uniform2f(p.u.uExtra, d.ea, d.eb);
        bindMesh(d.mesh, d.shader === SHADER.GRASS ? 0 : d.first);
        gl.drawElementsInstanced(gl.TRIANGLES, d.mesh.count, gl.UNSIGNED_INT, 0, d.count);
      }
    }
    gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    gl.disable(gl.POLYGON_OFFSET_FILL);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
  }

  function probePass(draws) {
    const { fbo, tex, size } = gpu.probe;
    const eye = [globals[120], globals[121], globals[122]];
    const block = globals.slice();
    block[64] = eye[0];
    block[65] = eye[1];
    block[66] = eye[2];
    block[126] = 0;
    bind(UNIT.uProbeMap, gl.TEXTURE_CUBE_MAP, gpu.noProbe);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.viewport(0, 0, size, size);
    for (let face = 0; face < 6; face++) {
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_CUBE_MAP_POSITIVE_X + face, tex, 0);
      gl.clearColor(globals[92], globals[93], globals[94], 1);
      gl.depthMask(true);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      block.set(faceMatrix(FACES[face], eye, 0.2, 900), 32);
      setFrame(block);
      scenePass(draws, true);
    }
    bind(UNIT.uProbeMap, gl.TEXTURE_CUBE_MAP, tex);
    gl.generateMipmap(gl.TEXTURE_CUBE_MAP);
    gpu.probeReady = true;
  }

  function quad(p, target, tex) {
    gl.useProgram(p.prog);
    gl.bindFramebuffer(gl.FRAMEBUFFER, target?.fbo ?? null);
    gl.viewport(0, 0, target?.w ?? canvas.width, target?.h ?? canvas.height);
    if (tex) bind(0, gl.TEXTURE_2D, tex);
  }

  function renderFrame(handle, passed) {
    if (lost || gl.isContextLost()) return null;
    frames++;
    if (frames > 30) {
      slow = passed > 0.025 ? slow + 1 : Math.max(0, slow - 0.6);
      if (slow > 45 && ratio > 0.8) { ratio = Math.max(0.8, Math.min(ratio, canvas.width / Math.max(1, canvas.clientWidth)) * 0.82); slow = 0; }
    }
    const { w, h, aspect } = fit();

    const hp = scratch.header.ensure(HEADER_WORDS * 4, 4);
    wasm.call(`${prefix}_header`, handle, hp, HEADER_WORDS);
    const hdr = decodeHeader(wasm.u32(), wasm.f32(), hp >>> 2);
    if (hdr.magic !== FRAME_MAGIC || hdr.abiVersion !== ABI_VERSION) throw new Error(`Blood ABI mismatch: magic=0x${hdr.magic.toString(16)} ver=${hdr.abiVersion}`);
    syncAssets(handle, hdr);

    const gp = scratch.globals.ensure(CAMERA_GLOBALS_FLOATS * 4, 4);
    wasm.call(`${prefix}_copy_globals`, handle, gp, CAMERA_GLOBALS_FLOATS);
    globals.set(wasm.f32().subarray(gp >>> 2, (gp >>> 2) + CAMERA_GLOBALS_FLOATS));
    if (hdr.lightCount) {
      const lp = scratch.lights.ensure(8 * LIGHT_FLOATS * 4, 4);
      wasm.call(`${prefix}_copy_lights`, handle, lp, hdr.lightCount * LIGHT_FLOATS);
      lights.set(wasm.f32().subarray(lp >>> 2, (lp >>> 2) + hdr.lightCount * LIGHT_FLOATS));
      gl.bindBuffer(gl.UNIFORM_BUFFER, gpu.lightUbo);
      gl.bufferSubData(gl.UNIFORM_BUFFER, 0, lights);
    }
    const dp = scratch.draws.ensure(Math.max(1, hdr.drawCount) * DRAW_CMD_WORDS * 4, 4);
    wasm.call(`${prefix}_copy_draws`, handle, dp, hdr.drawCount * DRAW_CMD_WORDS);
    const ip = scratch.instances.ensure(Math.max(1, hdr.instanceCount) * INSTANCE_STRIDE, 16);
    wasm.call(`${prefix}_copy_instances`, handle, ip, hdr.instanceCount * INSTANCE_FLOATS);
    const bytes = hdr.instanceCount * INSTANCE_STRIDE;
    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER, gpu.instanceBuf);
    if (bytes > gpu.instanceCap) {
      gpu.instanceCap = Math.ceil(bytes * 1.4);
      gl.bufferData(gl.ARRAY_BUFFER, gpu.instanceCap, gl.DYNAMIC_DRAW);
    }
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, wasm.u8().subarray(ip, ip + bytes));
    if (hdr.boneRows) {
      const floats = hdr.boneRows * BONE_TEXELS * 4;
      const bp = scratch.bones.ensure(floats * 4, 16);
      wasm.call(`${prefix}_copy_bones`, handle, bp, floats);
      bind(UNIT.uBones, gl.TEXTURE_2D, gpu.bones);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, BONE_TEXELS, hdr.boneRows, gl.RGBA, gl.FLOAT, wasm.f32().subarray(bp >>> 2, (bp >>> 2) + floats));
    }

    const u32 = wasm.u32();
    const f32 = wasm.f32();
    const draws = [];
    for (let i = 0; i < hdr.drawCount; i++) {
      const at = (dp >>> 2) + i * DRAW_CMD_WORDS;
      const mesh = gpu.meshes.get(u32[at + 1]);
      if (!mesh?.count || !u32[at + 6]) continue;
      draws.push({ shader: u32[at], mesh, albedo: u32[at + 2], first: u32[at + 5], count: u32[at + 6], flags: u32[at + 7], ux: f32[at + 8], uy: f32[at + 9], ea: f32[at + 10], eb: f32[at + 11] });
    }

    // Depth maps must not be bound for reading while they are being drawn into.
    bind(UNIT.uTerrainDepth, gl.TEXTURE_2D, gpu.ground);
    globals[124] = hdr.time;
    globals[125] = hdr.lightCount;
    const moved = hdr.worldGen !== gpu.worldGen;
    if (hdr.flags & FRAME_FLAG.SHADOWS) {
      bind(UNIT.uShadowMap, gl.TEXTURE_2D, null);
      shadowPass(gpu.nearShadow, globals.subarray(48, 64), draws, hdr.time, false);
      if (moved) {
        bind(UNIT.uShadowFarMap, gl.TEXTURE_2D, null);
        shadowPass(gpu.farShadow, globals.subarray(104, 120), draws, hdr.time, true);
      }
    }
    bind(UNIT.uShadowMap, gl.TEXTURE_2D, gpu.nearShadow.tex);
    bind(UNIT.uShadowFarMap, gl.TEXTURE_2D, gpu.farShadow.tex);
    if (moved && gpu.probe) probePass(draws);
    gpu.worldGen = hdr.worldGen;
    globals[126] = gpu.probeReady ? 1 : 0;
    globals[127] = small ? 1 : 0;
    setFrame(globals);
    bind(UNIT.uProbeMap, gl.TEXTURE_CUBE_MAP, gpu.probeReady ? gpu.probe.tex : gpu.noProbe);

    const t = gpu.targets;
    gl.bindFramebuffer(gl.FRAMEBUFFER, t.msaa ?? t.scene.fbo);
    gl.viewport(0, 0, w, h);
    gl.clearColor(globals[92], globals[93], globals[94], 1);
    gl.depthMask(true);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    scenePass(draws, false);
    if (t.msaa) {
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, t.msaa);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, t.scene.fbo);
      gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT, gl.NEAREST);
      gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]);
    }

    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    gl.bindVertexArray(gpu.emptyVao);
    const shaded = t.ao && hdr.aoRadius > 0;
    if (shaded) {
      const near = globals[16 + 14] / (globals[16 + 10] - 1);
      const far = globals[16 + 14] / (globals[16 + 10] + 1);
      quad(gpu.ao, t.ao[0], t.depth);
      gl.uniform4f(gpu.ao.u.uLens, 1 / globals[16], 1 / globals[16 + 5], near, far);
      gl.uniform2f(gpu.ao.u.uReach, hdr.aoRadius, hdr.aoRadius * 130);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      for (const [from, to, x, y] of [[0, 1, 1, 0], [1, 0, 0, 1]]) {
        quad(gpu.blur, t.ao[to], t.ao[from].tex);
        gl.uniform1f(gpu.blur.u.uGuide, 1);
        gl.uniform2f(gpu.blur.u.uStep, x / t.ao[0].w, y / t.ao[0].h);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
    }

    let from = t.scene.tex;
    for (const [i, [a, b]] of t.bloom.entries()) {
      quad(gpu.bright, a, from);
      gl.uniform1f(gpu.bright.u.uThreshold, i ? 0 : hdr.bloomThreshold);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      for (const [src, dst, x, y] of [[a, b, 1, 0], [b, a, 0, 1]]) {
        quad(gpu.blur, dst, src.tex);
        gl.uniform1f(gpu.blur.u.uGuide, 0);
        gl.uniform2f(gpu.blur.u.uStep, (x * 1.5) / a.w, (y * 1.5) / a.h);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
      from = a.tex;
    }

    // Material arrays keep their own binding point on units 1 and 2; the shadow and ground maps are bound again next frame.
    const c = gpu.composite;
    quad(c, null, t.scene.tex);
    for (let i = 0; i < 3; i++) bind(1 + i, gl.TEXTURE_2D, t.bloom[i][0].tex);
    bind(UNIT.uAo, gl.TEXTURE_2D, shaded ? t.ao[0].tex : gpu.white);
    gl.uniform1f(c.u.uExposure, hdr.exposure);
    gl.uniform1f(c.u.uBloomIntensity, hdr.bloomIntensity);
    gl.uniform1f(c.u.uRadialBlur, hdr.radialBlur);
    gl.uniform1f(c.u.uAoAmount, shaded ? 0.9 : 0);
    gl.uniform4f(c.u.uVignette, hdr.vignetteR, hdr.vignetteG, hdr.vignetteB, hdr.vignetteStrength);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindVertexArray(null);
    return { hdr, aspect };
  }

  return {
    small,
    get aspect() { return (canvas.clientWidth || 1280) / Math.max(1, canvas.clientHeight || 720); },
    renderFrame,
    dispose() {
      observer.disconnect();
      canvas.removeEventListener('webglcontextlost', onLost);
      canvas.removeEventListener('webglcontextrestored', onRestored);
      for (const arena of Object.values(scratch)) arena.dispose();
      // Dropping the context frees every texture, buffer and program at once.
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    },
  };
}
