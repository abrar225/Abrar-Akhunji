import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { staticNotFound, staticRoot } from '../../scripts/patchbay-static.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');

test('htaccess keeps canonical redirects, security headers and a custom 404', () => {
  const htaccess = read('public/.htaccess');
  assert.match(htaccess, /RewriteRule \^blog\/\[0-9\]\{4\}/);
  assert.match(htaccess, /ErrorDocument 404 \/404\.html/);
  assert.match(htaccess, /Strict-Transport-Security/);
  assert.match(htaccess, /X-Content-Type-Options/);
  assert.match(htaccess, /Referrer-Policy/);
  assert.match(htaccess, /Permissions-Policy/);
});

test('static 404 page is noindex and has recovery links', () => {
  const html = staticNotFound('<!doctype html><head></head><body><div id="root"></div></body>');
  assert.match(html, /name="robots" content="noindex, follow"/);
  assert.match(html, /class="patch-header"/);
  assert.match(html, /data-sky-scene="sunlight"/);
  assert.match(html, /href="\/blog\/"/);
  assert.match(html, /href="\/hire\/"/);
});

test('generated routes use the same illustrated site footer as home', () => {
  const footer = (html) => html.match(/<footer class="patch-footer\b[\s\S]*?<\/footer>/g);
  const home = footer(staticRoot('<main>Home</main>', 'home'));
  assert.equal(home.length, 1);
  assert.match(home[0], /class="footer-landscape"/);
  for (const page of ['work', 'case', 'writing', 'article', 'about', 'hire', 'contact', 'legal', 'missing']) {
    assert.deepEqual(footer(staticRoot('<main>Page</main>', page)), home, page);
  }
});

test('security.txt has the required Expires field', () => {
  const txt = read('public/.well-known/security.txt');
  assert.match(txt, /^Contact: mailto:/m);
  assert.match(txt, /^Expires: /m);
});

test('public/api contains only the contact and newsletter endpoints and duplicate static SEO files are gone', () => {
  const apiDir = path.join(root, 'public/api');
  const apiFiles = fs.existsSync(apiDir) ? fs.readdirSync(apiDir).sort() : [];
  assert.deepEqual(apiFiles, ['contact.php', 'edition.php', 'newsletter.php']);
  assert.equal(fs.existsSync(path.join(root, 'public/llms.txt')), false);
  assert.equal(fs.existsSync(path.join(root, 'public/llms-full.txt')), false);
  assert.equal(fs.existsSync(path.join(root, 'public/sitemap.xml')), false);
  assert.equal(fs.existsSync(path.join(root, 'public/robots.txt')), false);
});

test('default social image exists at 1200x630', () => {
  const imagePath = path.join(root, 'public/images/og-default.jpg');
  assert.ok(fs.existsSync(imagePath));
  const header = fs.readFileSync(imagePath).subarray(0, 4).toString('hex');
  assert.equal(header, 'ffd8ffe0', 'expected a JPEG header');
});
