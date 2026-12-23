import { projects } from '../lib/projects';
import { gsap } from './scroll';

const images = new Map(projects.map(({ slug, image }) => [`/work/${slug}/`, image]));
const quiet = 'dialog, .reader-content, .patch-article, input, textarea, select, [contenteditable]';
const controls = 'a, button, summary, label, [role="switch"]';

/** What the cursor should say about the thing under it. An empty label keeps the plain ring. */
function cursorFor(target) {
  const named = target.closest('[data-cursor]');
  if (named) return { label: named.dataset.grab === 'false' ? '' : named.dataset.cursor };
  if (target.closest(quiet) || (target.closest('form') && !target.closest('button'))) return null;
  const video = target.closest('video');
  if (video) return video.paused ? { label: 'Play' } : null;

  const link = target.closest('a');
  const image = link && images.get(new URL(link.href, location.href).pathname);
  // A link that already shows its project, or a list with its own preview, needs no second picture.
  if (image) return { label: 'View', action: true, image: link.querySelector('img') || link.closest('[data-own-preview]') ? '' : image };
  return { label: '', action: Boolean(target.closest(controls)) };
}

export function mountCursor() {
  const pointer = document.createElement('span');
  pointer.className = 'patch-global-cursor';
  pointer.setAttribute('aria-hidden', 'true');
  const label = document.createElement('b');
  const preview = document.createElement('img');
  preview.alt = '';
  pointer.append(document.createElement('i'), preview, label);
  document.body.append(pointer);
  const x = gsap.quickTo(pointer, 'x', { duration: .24, ease: 'power3.out' });
  const y = gsap.quickTo(pointer, 'y', { duration: .24, ease: 'power3.out' });

  function hide() { pointer.dataset.visible = 'false'; }

  function move(event) {
    const state = event.pointerType === 'mouse' && event.target.closest?.('.patch-shell') ? cursorFor(event.target) : null;
    if (!state) return hide();
    if (pointer.dataset.visible !== 'true') {
      x(event.clientX, event.clientX);
      y(event.clientY, event.clientY);
    } else {
      x(event.clientX);
      y(event.clientY);
    }
    if (state.label && label.textContent !== state.label) label.textContent = state.label;
    if (state.image && preview.getAttribute('src') !== state.image) preview.src = state.image;
    pointer.dataset.visible = 'true';
    pointer.dataset.action = String(Boolean(state.action));
    // The word steps aside while something is being dragged or drawn.
    pointer.dataset.label = String(Boolean(state.label) && !event.buttons);
    pointer.dataset.preview = String(Boolean(state.image));
    pointer.dataset.side = event.clientX > innerWidth - 290 ? 'left' : 'right';
  }

  document.addEventListener('pointermove', move, { passive: true });
  document.addEventListener('pointerleave', hide);
  document.addEventListener('focusin', hide);
  window.addEventListener('blur', hide);
  return () => {
    document.removeEventListener('pointermove', move);
    document.removeEventListener('pointerleave', hide);
    document.removeEventListener('focusin', hide);
    window.removeEventListener('blur', hide);
    x.tween.kill();
    y.tween.kill();
    pointer.remove();
  };
}
