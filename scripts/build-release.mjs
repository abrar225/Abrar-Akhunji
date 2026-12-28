import { execFileSync } from 'node:child_process';

// Newsletter signup posts to api/newsletter.php, which only exists on the live
// host. Release builds turn it on. Set VITE_NEWSLETTER_ENABLED=false to build without it.
const env = { VITE_NEWSLETTER_ENABLED: 'true', ...process.env };
const run = (script) => execFileSync('npm', ['run', script], { stdio: 'inherit', env });

run('build:app');
run('build:versions');
