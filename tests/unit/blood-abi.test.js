import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ABI_VERSION, FRAME_MAGIC, HEADER_WORDS, decodeHeader } from '../../src/games/blood-runtime/abi.js';
import { loadBloodWasmBytesSync } from '../../src/games/blood-runtime/loader.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const wasmDir = path.join(root, 'public/assets/games/blood');

const EXPECTED_EXPORTS = {
  circuit: [
    'memory', 'blood_alloc', 'blood_free', '__blood_last_trap_ptr',
    'circuit_shader_len', 'circuit_shader_copy',
    'circuit_create', 'circuit_dispose', 'circuit_start_race', 'circuit_step',
    'circuit_build_frame', 'circuit_pull_audio', 'circuit_header',
    'circuit_mesh_meta', 'circuit_mesh_copy', 'circuit_tex_meta', 'circuit_tex_copy',
    'circuit_copy_globals', 'circuit_copy_lights', 'circuit_copy_instances', 'circuit_copy_draws',
    'circuit_minimap_copy', 'circuit_drain_events', 'circuit_get_state',
    'circuit_best_trail_len', 'circuit_best_trail_copy', 'circuit_push_ghost', 'circuit_clear_ghost',
    'circuit_set_low', 'circuit_set_view', 'circuit_reset_car', 'circuit_horn',
    'circuit_set_calm', 'circuit_set_countdown', 'circuit_set_player_bot', 'circuit_set_car_state',
  ],
  island: [
    'memory', 'blood_alloc', 'blood_free', '__blood_last_trap_ptr',
    'island_shader_len', 'island_shader_copy',
    'island_create', 'island_dispose', 'island_start', 'island_step',
    'island_build_frame', 'island_pull_audio', 'island_header',
    'island_mesh_meta', 'island_mesh_copy', 'island_tex_meta', 'island_tex_copy',
    'island_copy_globals', 'island_copy_lights', 'island_copy_instances', 'island_copy_draws',
    'island_minimap_copy', 'island_drain_events', 'island_get_state',
    'island_copy_bones', 'island_look', 'island_set_low', 'island_set_calm', 'island_set_player_bot', 'island_aim_assist',
    'island_spot_count', 'island_spots_copy',
  ],
};

for (const [name, required] of Object.entries(EXPECTED_EXPORTS)) {
  test(`${name}.wasm has valid magic, zero imports, required exports, and matching frame ABI`, () => {
    const file = path.join(wasmDir, `${name}.wasm`);
    assert.ok(fs.existsSync(file), `${file} exists`);
    const bytes = fs.readFileSync(file);
    assert.deepEqual([...bytes.subarray(0, 8)], [0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00]);
    const mod = new WebAssembly.Module(bytes);
    assert.deepEqual(WebAssembly.Module.imports(mod), [], `${name}.wasm should be pure zero-import WASM`);
    const exportNames = new Set(WebAssembly.Module.exports(mod).map((e) => e.name));
    for (const sym of required) assert.ok(exportNames.has(sym), `missing export ${sym} in ${name}.wasm`);

    const wasm = loadBloodWasmBytesSync(bytes);
    const handle = name === 'circuit'
      ? wasm.call('circuit_create', 0, 48000, 1)
      : wasm.call('island_create', 1, 0.75, 48000, 1, 1);
    const headerArena = wasm.makeScratch(HEADER_WORDS * 4);
    const audioL = wasm.makeScratch(256 * 4);
    const audioR = wasm.makeScratch(256 * 4);
    try {
      if (name === 'circuit') {
        wasm.call('circuit_start_race', handle, 0, 0, 4, 0, 0, 1);
        wasm.call('circuit_build_frame', handle, 0.016, 16 / 9);
        wasm.call('circuit_header', handle, headerArena.ensure(HEADER_WORDS * 4, 4), HEADER_WORDS);
        const wrote = wasm.call('circuit_pull_audio', handle, audioL.ensure(1024, 4), 256, audioR.ensure(1024, 4), 256);
        assert.equal(wrote, 256);
      } else {
        wasm.call('island_start', handle, 1, 0.75, 1, 0, 1);
        wasm.call('island_build_frame', handle, 0.016, 1, 16 / 9);
        wasm.call('island_header', handle, headerArena.ensure(HEADER_WORDS * 4, 4), HEADER_WORDS);
        const wrote = wasm.call('island_pull_audio', handle, audioL.ensure(1024, 4), 256, audioR.ensure(1024, 4), 256);
        assert.equal(wrote, 256);
      }
      const hdr = decodeHeader(wasm.u32(), wasm.f32(), headerArena.ptr >>> 2);
      assert.equal(hdr.magic, FRAME_MAGIC);
      assert.equal(hdr.abiVersion, ABI_VERSION);
      assert.ok(hdr.meshCount > 0, `${name} exports procedural meshes`);
      assert.ok(hdr.drawCount > 0, `${name} emits draw commands`);
      assert.ok(hdr.instanceCount > 0, `${name} emits instances`);
    } finally {
      headerArena.dispose();
      audioL.dispose();
      audioR.dispose();
      wasm.call(`${name}_dispose`, handle);
    }
  });
}

test('Blood-rewritten games and runtime have zero Three.js imports', () => {
  for (const dir of ['src/games/circuit', 'src/games/island', 'src/games/blood-runtime']) {
    const abs = path.join(root, dir);
    for (const file of fs.readdirSync(abs)) {
      if (!/\.(?:js|jsx|mjs)$/.test(file)) continue;
      const src = fs.readFileSync(path.join(abs, file), 'utf8');
      assert.equal(/from\s+['"]three(?:\/[^'"]*)?['"]/.test(src), false, `${dir}/${file} must not import Three.js`);
    }
  }
});
