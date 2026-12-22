import { bindVersions } from './disclosure.js';
import { createCloudWipe, depart } from '../src/patchbay/cloudWipe.js';

const nav = document.getElementById('portfolio-archive');
const control = nav.querySelector('details');
bindVersions(control);

// Router v2–v4 headers are replaced on navigation. Reuse one real disclosure
// across toolbar changes, keeping the standalone fallback for missing routes.
function placeMenu() {
  if (nav.isConnected && nav.parentElement.hasAttribute('data-version-slot')) return;
  const slot = document.querySelector('[data-version-slot]');
  const host = slot || document.body;
  if (host !== nav.parentElement) {
    control.open = false;
    host.append(nav);
  }
}
placeMenu();
const root = document.getElementById('root');
if (root) new MutationObserver(placeMenu).observe(root, { childList: true, subtree: true });

const canvas = document.createElement('canvas');
canvas.id = 'archive-sweep';
canvas.hidden = true;
canvas.setAttribute('aria-hidden', 'true');
document.body.append(canvas);
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
function animated() {
  if (reduced.matches) return false;
  try { return !JSON.parse(sessionStorage.getItem('patchbay-sky'))?.paused; }
  catch { return true; }
}
const wipe = createCloudWipe(canvas, animated);
let previousPath = location.pathname;
let replaying = false;
let waitFrame;

function revealWhenReady() {
  const started = performance.now();
  function ready() {
    if (canvas.hidden) return;
    if (location.pathname !== previousPath && root?.querySelector('h1')) {
      previousPath = location.pathname;
      wipe.reveal();
    } else if (performance.now() - started < 900) waitFrame = requestAnimationFrame(ready);
  }
  waitFrame = requestAnimationFrame(ready);
}

document.addEventListener('click', event => {
  if (replaying || event.defaultPrevented || event.button || event.altKey || event.ctrlKey ||
      event.metaKey || event.shiftKey || !animated()) return;
  const link = event.target.closest?.('a[href]');
  if (!link || link.hasAttribute('download') || (link.target && link.target !== '_self') ||
      link.origin !== location.origin || link.pathname.replace(/\/$/,'') === location.pathname.replace(/\/$/,'')) return;
  const leaveArchive = nav.contains(link) || link.pathname === '/contact/';
  if (!leaveArchive && !link.pathname.startsWith('/versions/')) return;
  if (/\.[a-z0-9]+$/i.test(link.pathname) && !link.pathname.endsWith('.html')) return;
  event.preventDefault();
  event.stopPropagation();
  control.open = false;
  cancelAnimationFrame(waitFrame);
  previousPath = location.pathname;
  const href = link.href;
  wipe.cover(() => {
    if (leaveArchive || !link.isConnected || link.pathname.includes('/agents-at-work/') ||
        previousPath.includes('/agents-at-work/')) return depart(href);
    // Give the historical router its original click after the outgoing page is covered.
    replaying = true;
    try { link.click(); } finally { replaying = false; }
    revealWhenReady();
  });
}, true);

window.addEventListener('popstate', () => {
  cancelAnimationFrame(waitFrame);
  if (location.pathname !== previousPath) wipe.enter();
  previousPath = location.pathname;
});
