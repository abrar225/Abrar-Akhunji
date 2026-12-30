import { projects } from '../lib/projects';
import { createWeather } from './cursorWeather';
import { dartCursors } from './cursorDart';
import { createMoodReader } from './mood';
import './cursor.css';

const images = new Map(projects.map(({ slug, image }) => [`/work/${slug}/`, image]));
const quiet = 'dialog, .reader-content, .patch-article, input, textarea, select, [contenteditable]';
const controls = 'a, button, summary, label, [role="switch"]';
const words = 'p, h1, h2, h3, h4, li, dt, dd, blockquote, figcaption, table';
const readEvery = 60;

/** What is under the pointer: the word to show, and the kind of place it is for reading the mood. */
function placeOf(target) {
  const named = target.closest('[data-cursor]');
  if (named) {
    const label = named.dataset.grab === 'false' ? '' : named.dataset.cursorNow || named.dataset.cursor;
    // Signing is part of a form, so it gets a word but is not read for mood.
    if (named.closest('form')) return { label, zone: 'quiet' };
    const opens = label === 'Read' || label === 'Open';
    return { label, zone: opens ? 'item' : 'stage', element: opens ? named : null };
  }
  if (target.closest(quiet) || (target.closest('form') && !target.closest('button'))) return { zone: 'quiet' };
  const locked = target.closest(':disabled, [aria-disabled="true"]');
  if (locked) return { zone: 'locked', element: locked };
  const video = target.closest('video');
  if (video) return video.paused ? { label: 'Play', zone: 'item', element: video } : { zone: 'quiet' };

  const link = target.closest('a');
  const image = link && images.get(new URL(link.href, location.href).pathname);
  // A link that already shows its project, or a list with its own preview, needs no second picture.
  if (image) return { label: 'View', zone: 'item', element: link, image: link.querySelector('img') || link.closest('[data-own-preview]') ? '' : image };
  const control = target.closest(controls);
  // Lingering on a large card is reading it. Lingering on a small control is hesitating.
  if (control) return { zone: control.offsetWidth * control.offsetHeight > 20000 ? 'item' : 'control', element: control };
  return { zone: target.closest(words) ? 'text' : 'open' };
}

function create(tag, className) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  return element;
}

/**
 * A paper dart that the browser itself draws at the pointer, and a small piece of weather that follows it.
 * The weather changes with how the visit is going. See mood.js for what is read. None of it leaves the page.
 */
export function mountCursor() {
  const root = document.documentElement;
  const pointer = create('span', 'patch-global-cursor');
  pointer.setAttribute('aria-hidden', 'true');
  const sky = create('canvas');
  const label = create('b');
  const preview = create('img');
  preview.alt = '';
  pointer.append(sky, preview, label);
  document.body.append(pointer);
  for (const [name, value] of Object.entries(dartCursors())) root.style.setProperty(name, value);
  root.dataset.dart = '';

  const weather = createWeather(sky);
  const reader = createMoodReader();
  const spot = { x: 0, y: 0 };
  const place = { x: 0, y: 0, vx: 0, vy: 0 };
  let side = 1;
  let shown = false;
  let present = false;
  let held = false;
  let frame = 0;
  let previous = 0;
  let lastRead = 0;
  let fading = 0;
  let mood = 'calm';
  let page = '';
  let down = null;
  let theme = {};
  let lab = null;

  const shell = () => document.querySelector('.patch-shell');

  function send(type, event) {
    reader[type](event);
    lab?.note(type, event);
  }

  function wake() {
    if (!frame) {
      previous = 0;
      frame = requestAnimationFrame(paint);
    }
  }

  function show(value) {
    if (shown === value) return;
    shown = value;
    pointer.dataset.visible = String(value);
    wake();
  }

  /** Reads the page under the pointer again, so scrolling or moving content never leaves an old word behind. */
  function look(target) {
    const found = target?.closest?.('.patch-shell') ? placeOf(target) : { zone: 'quiet' };
    show(found.zone !== 'quiet' || Boolean(found.label));
    const hint = mood === 'lost' && !found.label ? 'The menu is up top' : '';
    const word = found.label || hint;
    if (word && label.textContent !== word) label.textContent = word;
    if (found.image && preview.getAttribute('src') !== found.image) preview.src = found.image;
    // The word steps aside while something is being dragged or drawn.
    pointer.dataset.label = String(Boolean(word) && !held);
    pointer.dataset.preview = String(Boolean(found.image));
    pointer.dataset.side = spot.x > innerWidth - 290 ? 'left' : 'right';
    return found;
  }

  function bearing() {
    const menu = document.querySelector('.patch-menu-button')?.getBoundingClientRect();
    if (!menu?.width) return null;
    const x = menu.x + menu.width / 2 - place.x;
    const y = menu.y + menu.height / 2 - place.y;
    return Math.hypot(x, y) > 110 ? Math.atan2(y, x) : null;
  }

  function read(time) {
    lastRead = time;
    if (page !== location.pathname) {
      page = location.pathname;
      send('visit', { path: page, time });
    }
    const { skyScene = '', skySeason } = shell()?.dataset ?? {};
    theme = { night: skyScene === 'moonlight' || skyScene === 'rainy-night', season: skySeason };
    if (present) {
      const { zone, element: id = null } = look(document.elementFromPoint(spot.x, spot.y));
      send('rest', { time, zone, id });
    }
    const reading = reader.read(time);
    mood = reading.mood;
    pointer.dataset.mood = mood;
    lab?.show(reading);
  }

  function paint(time) {
    const dt = previous ? Math.min(.04, (time - previous) / 1000) : .016;
    previous = time;
    if (time - lastRead >= readEvery) read(time);

    // The weather rides on a short, soft tether. It can trail the dart but never drift away from it.
    side += ((spot.x > innerWidth - 90 ? -1 : 1) - side) * (1 - Math.exp(-dt * 9));
    const below = spot.y > innerHeight - 80 ? -34 : 30;
    const homeX = spot.x + 32 * side;
    const homeY = spot.y + below;
    place.vx += ((homeX - place.x) * 210 - place.vx * 21) * dt;
    place.vy += ((homeY - place.y) * 210 - place.vy * 21) * dt;
    place.x += place.vx * dt;
    place.y += place.vy * dt;
    const away = Math.hypot(place.x - homeX, place.y - homeY);
    if (away > 34) {
      place.x = homeX + (place.x - homeX) * 34 / away;
      place.y = homeY + (place.y - homeY) * 34 / away;
    }
    pointer.style.transform = `translate3d(${place.x.toFixed(1)}px, ${place.y.toFixed(1)}px, 0)`;

    const speed = Math.hypot(place.vx, place.vy);
    weather.draw({ mood, dt, ...theme, bearing: mood === 'lost' ? bearing() : null,
      lean: Math.atan2(place.vy, place.vx), stretch: Math.min(1, speed / 1500) });

    // Nothing is painted once the weather has faded out: asleep, over an article, or away from the page.
    fading = shown && mood !== 'asleep' ? 0 : fading + dt;
    frame = fading > .7 ? 0 : requestAnimationFrame(paint);
  }

  function hide() {
    present = false;
    show(false);
  }

  function move(event) {
    if (event.pointerType !== 'mouse') return hide();
    present = true;
    const first = !shown;
    spot.x = event.clientX;
    spot.y = event.clientY;
    held = event.buttons > 0;
    const { zone, element = null } = look(event.target);
    if (first && shown) Object.assign(place, { x: spot.x + 32, y: spot.y + 30, vx: 0, vy: 0 });
    send('move', { x: spot.x, y: spot.y, time: event.timeStamp, zone, id: element, held });
    wake();
  }

  function press(event) {
    held = event.pointerType === 'mouse';
    down = held && event.button === 0
      ? { x: event.clientX, y: event.clientY, time: event.timeStamp, zone: event.target.closest?.('.patch-shell') ? placeOf(event.target).zone : 'quiet' } : null;
  }

  function lift(event) {
    held = false;
    const from = down;
    down = null;
    if (!from || from.zone === 'quiet' || event.timeStamp - from.time > 500
      || Math.hypot(event.clientX - from.x, event.clientY - from.y) > 6) return;
    // Selecting words by double-clicking them is not a press that failed.
    const selecting = from.zone === 'text' && !getSelection().isCollapsed;
    const locked = from.zone === 'locked';
    send('press', { x: from.x, y: from.y, time: event.timeStamp, locked, dead: locked || (!selecting && (from.zone === 'open' || from.zone === 'text')) });
    wake();
  }

  function scroll(event) {
    if (event.target !== document) return;
    send('scroll', { y: scrollY, view: innerHeight, time: event.timeStamp });
    if (shown) wake();
  }

  const typed = event => { if (event.key === 'Tab') hide(); };
  const listeners = [
    [document, 'pointermove', move], [document, 'pointerdown', press], [document, 'pointerup', lift],
    [document, 'scroll', scroll], [document, 'pointerleave', hide], [document, 'keydown', typed], [window, 'blur', hide],
  ];
  for (const [target, type, handler] of listeners) target.addEventListener(type, handler, { passive: true });

  let removed = false;
  // Local tool for recording real people and measuring how often the readings are right.
  if (import.meta.env.DEV && new URLSearchParams(location.search).has('mood-lab')) {
    import('./moodLab').then(({ mountMoodLab }) => { if (!removed) lab = mountMoodLab(); });
  }

  return () => {
    removed = true;
    lab?.remove();
    for (const [target, type, handler] of listeners) target.removeEventListener(type, handler);
    cancelAnimationFrame(frame);
    pointer.remove();
    delete root.dataset.dart;
    for (const name of ['--dart', '--dart-lit', '--dart-held']) root.style.removeProperty(name);
  };
}
