import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const workspaceDir = path.join(root, 'blood-games');
const outDir = path.join(root, 'public/assets/games/blood');
const testMode = process.argv.includes('--test');

const homeBlood = path.join(os.homedir(), '.blood/bin/blood');
const bloodBin = fs.existsSync(homeBlood) ? homeBlood : 'blood';
const clangBin = fs.existsSync('/opt/homebrew/opt/llvm/bin/clang') ? '/opt/homebrew/opt/llvm/bin/clang' : process.env.BLOOD_CC;
const wasmLdBin = fs.existsSync('/opt/homebrew/opt/lld/bin/wasm-ld') ? '/opt/homebrew/opt/lld/bin/wasm-ld' : process.env.BLOOD_WASM_LD;

const env = {
  ...process.env,
  PATH: `${path.join(os.homedir(), '.blood/bin')}:${process.env.PATH || ''}`,
  ...(clangBin ? { BLOOD_CC: clangBin } : {}),
  ...(wasmLdBin ? { BLOOD_WASM_LD: wasmLdBin } : {}),
};

const runBlood = (args) => {
  console.log(`> blood ${args.join(' ')}`);
  execFileSync(bloodBin, args, { cwd: workspaceDir, env, stdio: 'inherit' });
};

if (testMode) {
  runBlood(['check', 'engine']);
  runBlood(['test', 'engine']);
  runBlood(['check', 'circuit']);
  runBlood(['test', 'circuit']);
  runBlood(['check', 'island']);
  runBlood(['test', 'island']);
} else {
  fs.mkdirSync(outDir, { recursive: true });
  for (const pkg of ['circuit', 'island']) {
    const outFile = path.join(outDir, `${pkg}.wasm`);
    runBlood(['build', pkg, '--target', 'wasm32-unknown-unknown', '--emit', 'cdylib', '-o', outFile]);
    const bytes = fs.readFileSync(outFile);
    const magic = bytes.subarray(0, 8);
    const expected = Buffer.from([0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00]);
    if (!magic.equals(expected)) {
      throw new Error(`Invalid WASM magic header in ${outFile}`);
    }
    const gz = zlib.gzipSync(bytes, { level: 9 }).length;
    console.log(`  ok ${pkg}.wasm: ${(bytes.length / 1024).toFixed(1)} KiB raw, ${(gz / 1024).toFixed(1)} KiB gzip`);
  }
}
