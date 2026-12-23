import { buildRoute, distanceAt, headingOn, pointOn } from './flightRoute';
import { drawSheet, foldSheet, foldsAt, planeAxes, projectSheet } from './paperPlane';

const ns = 'http://www.w3.org/2000/svg';
const canvasSize = 260;
const plane = foldSheet(foldsAt(1));
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const turnTo = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

/** Draws the route through every [data-fly] mark and flies the plane along it as the page scrolls. */
export function mountFlight({ page, layer, motion }) {
  const svg = layer.querySelector('svg');
  const canvas = layer.querySelector('canvas');
  const context = canvas.getContext('2d');
  const markers = [...page.querySelectorAll('[data-fly]')];
  const stopovers = [...page.querySelectorAll('[data-fly-stop]')];
  const hero = markers.filter(mark => mark.closest('#take-off')).length - 2;
  const menu = document.getElementById('patch-menu');
  let route;
  let marks = [];
  let lines = [];
  let origin = 0;
  let distance = 0;
  let speed = 0;
  let angle = -.3;
  let bank = 0;
  let facing = 1;
  let scale = 48;
  let time = 0;
  let lastTime = 0;
  let frame = 0;
  let still = 0;

  function paintPlane(drift = 0) {
    const place = pointOn(route, distance);
    canvas.style.transform = `translate3d(${(place.x - canvasSize / 2).toFixed(1)}px, ${(place.y - canvasSize / 2 + drift).toFixed(1)}px, 0)`;
    const ratio = canvas.width / canvasSize;
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.clearRect(0, 0, canvasSize, canvasSize);
    context.translate(canvasSize / 2, canvasSize / 2);
    drawSheet(context, projectSheet(plane, planeAxes(Math.cos(angle), Math.sin(angle), bank, .62), scale), { line: scale > 40 ? 1.5 : 1.2 });
  }

  function paintTrail() {
    for (const line of lines) {
      const flown = clamp(distance - line.start, 0, line.size);
      if (flown === line.flown) continue;
      line.flown = flown;
      for (const path of line.paths) {
        path.style.visibility = flown > 1 ? 'visible' : 'hidden';
        path.setAttribute('stroke-dasharray', `${flown.toFixed(1)} ${(line.size + 40).toFixed(1)}`);
      }
    }
  }

  function measure() {
    const bounds = page.getBoundingClientRect();
    const progress = route ? distance / route.length : 0;
    origin = bounds.top + scrollY;
    scale = innerWidth < 1000 ? 30 : 48;
    marks = markers.map(marker => {
      const box = marker.getBoundingClientRect();
      const loop = innerWidth < 1000 ? 0 : Number(marker.dataset.loop || 0) * Math.min(1.2, innerWidth / 1440);
      return { x: box.left - bounds.left + box.width / 2, y: box.top - bounds.top + box.height / 2, loop };
    });
    route = buildRoute(marks);
    const ratio = Math.min(devicePixelRatio || 1, 2);
    canvas.width = canvas.height = canvasSize * ratio;

    const groups = ['fly-ahead', 'fly-haze', 'fly-trail'].map(name => {
      const group = document.createElementNS(ns, 'g');
      group.setAttribute('class', name);
      return group;
    });
    lines = route.segments.map(({ path: shape, start, end }) => {
      const paths = groups.map(group => {
        const path = document.createElementNS(ns, 'path');
        path.setAttribute('d', shape);
        group.append(path);
        return path;
      });
      return { start, size: end - start, flown: -1, paths: paths.slice(1) };
    });
    svg.replaceChildren(...groups);

    stopovers.forEach(stop => {
      const index = markers.findIndex(marker => stop.contains(marker));
      stop.flightAt = index < 0 ? 0 : route.stops[index];
    });
    if (motion) distance = progress * route.length;
    else {
      distance = route.stops[hero];
      angle = -.42;
      bank = .42;
    }
    paintTrail();
    paintPlane();
    queue();
  }

  function goal() {
    return distanceAt(scrollY, marks.map(({ x, y }) => ({ x, y: y + origin })), route.stops, innerHeight * .56);
  }

  function paint(now) {
    frame = 0;
    const dt = lastTime ? Math.min((now - lastTime) / 1000, .034) : 1 / 60;
    lastTime = now;
    time += dt;
    const target = goal();
    // Long jumps from the section dock should not leave the plane far behind.
    if (Math.abs(target - distance) > 3200) distance = target - Math.sign(target - distance) * 3200;
    speed += ((target - distance) * 17 - speed * 7.6) * dt;
    distance = clamp(distance + speed * dt, 0, route.length);
    if (Math.abs(speed) > 26) facing = Math.sign(speed);

    const heading = headingOn(route, distance);
    const turn = turnTo(angle, Math.atan2(heading.y * facing, heading.x * facing));
    const step = turn * (1 - Math.exp(-dt * 7));
    angle += step;
    bank += (clamp(-step / dt * .24, -1, 1) + Math.sin(time * 1.3) * .16 - bank) * (1 - Math.exp(-dt * 5));

    for (const stop of stopovers) if (target >= stop.flightAt - 160 && !stop.hasAttribute('data-arrived')) {
      stop.setAttribute('data-arrived', '');
      stop.dispatchEvent(new CustomEvent('flightarrival'));
    }
    paintTrail();
    paintPlane(Math.sin(time * 1.7) * 4);

    const view = canvas.getBoundingClientRect();
    still = view.bottom < 0 || view.top > innerHeight ? still + 1 : 0;
    if (Math.abs(speed) > 2 || still < 3) queue();
    else lastTime = 0;
  }

  function queue() {
    if (motion && !frame && !document.hidden && !menu?.open) frame = requestAnimationFrame(paint);
  }

  function visibility() {
    lastTime = 0;
    queue();
  }

  const size = new ResizeObserver(measure);
  size.observe(page);
  const menuWatch = new MutationObserver(visibility);
  if (menu) menuWatch.observe(menu, { attributes: true, attributeFilter: ['open'] });
  if (motion) window.addEventListener('scroll', queue, { passive: true });
  document.addEventListener('visibilitychange', visibility);
  measure();
  layer.dataset.ready = '';

  return () => {
    cancelAnimationFrame(frame);
    size.disconnect();
    menuWatch.disconnect();
    window.removeEventListener('scroll', queue);
    document.removeEventListener('visibilitychange', visibility);
    delete layer.dataset.ready;
    svg.replaceChildren();
    for (const stop of stopovers) stop.removeAttribute('data-arrived');
  };
}
