#!/usr/bin/env node
/** Waits until the live site serves the build in dist/, then checks its key routes. */
import fs from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';

const site = process.env.LIVE_URL || 'https://abrarakhunji.com';
const deadline = Date.now() + Number(process.env.LIVE_TIMEOUT_MS || 600_000);
const pages = { '/': 'dist/index.html', '/blog/': 'dist/blog/index.html' };

async function matches([route, file]) {
  try {
    const response = await fetch(site + route, { signal: AbortSignal.timeout(20_000), headers: { 'Cache-Control': 'no-cache' } });
    return response.ok && (await response.text()) === fs.readFileSync(file, 'utf8');
  } catch {
    return false;
  }
}

while (!(await Promise.all(Object.entries(pages).map(matches))).every(Boolean)) {
  if (Date.now() > deadline) {
    console.error(`[live] ${site} is not serving this build yet. Check the deployment in hPanel.`);
    process.exit(1);
  }
  await sleep(10_000);
}
console.log('[live] Home and blog match this build.');

const { posts } = JSON.parse(fs.readFileSync('src/generated/blog-latest.json', 'utf8'));
const expected = {
  [`/blog/${posts[0].slug}/`]: 200, '/hire/': 200, '/contact/': 200, '/sitemap.xml': 200, '/feed.xml': 200,
  '/api/newsletter.php': 405, '/this-page-does-not-exist/': 404,
};
let failed = false;
for (const [route, status] of Object.entries(expected)) {
  const response = await fetch(site + route, { redirect: 'manual', signal: AbortSignal.timeout(20_000) });
  const ok = response.status === status;
  failed ||= !ok;
  console.log(`[live] ${ok ? 'ok  ' : 'FAIL'} ${response.status} ${route}`);
}
if (failed) process.exit(1);
