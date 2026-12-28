// Serves dist/ on port 4188 and runs the named suites in this folder against it.
// Usage: node tests/e2e/with-preview.mjs desk-os studio-apps
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const url = 'http://127.0.0.1:4188';
const suites = process.argv.slice(2);
if (!suites.length) throw new Error('Name at least one suite');
const server = spawn('node', ['node_modules/vite/bin/vite.js', 'preview', '--host', '127.0.0.1', '--port', '4188', '--strictPort'], { stdio: 'ignore' });
let stopped = false;
server.on('exit', () => { stopped = true; });
try {
  let ready = false;
  for (let i = 0; i < 100 && !ready && !stopped; i++) {
    ready = await fetch(url).then((response) => response.ok, () => false);
    if (!ready) await new Promise((resolve) => setTimeout(resolve, 100));
  }
  if (!ready || stopped) throw new Error('Preview did not start. Build first and check that port 4188 is free.');
  for (const suite of suites) {
    console.log(`\n${suite}`);
    const file = fileURLToPath(new URL(`${suite}.mjs`, import.meta.url));
    const { status } = spawnSync('node', [file], { stdio: 'inherit', env: { ...process.env, PORTFOLIO_TEST_URL: url } });
    if (status !== 0) {
      console.error(`FAIL ${suite}`);
      process.exitCode = 1;
    }
  }
} finally {
  server.kill();
}
