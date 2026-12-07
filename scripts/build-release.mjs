import { execFileSync } from 'node:child_process';

const run = (script) => execFileSync('npm', ['run', script], { stdio: 'inherit' });

run('build:app');
run('build:versions');
