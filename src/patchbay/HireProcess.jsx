import { useEffect, useRef } from 'react';
import { horizontalProcessPath, planeMarkup, processWaypointY, staticProcessGeometry } from './flightContent.js';

const desktopQuery = '(min-width: 1000px)';
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const number = index => String(index + 1).padStart(2, '0');

function waypointsOnPath(path, length, waypoints) {
  return waypoints.map(({ x }) => {
    let low = 0;
    let high = length;
    for (let iteration = 0; iteration < 13; iteration += 1) {
      const middle = (low + high) / 2;
      if (path.getPointAtLength(middle).x < x) low = middle;
      else high = middle;
    }
    return (low + high) / 2;
  });
}

function useFlightRoute(route, motion, steps) {
  const arrivals = useRef(new Set());

  useEffect(() => {
    if (!motion || !steps.length) return;
    const field = route.current;
    const skyline = window.matchMedia(desktopQuery);
    const svg = field.querySelector('.flight-route-live');
    const flown = svg.querySelector('.flight-route-flown');
    const dotted = svg.querySelector('.flight-route-to-fly');
    const plane = svg.querySelector('.flight-route-plane');
    const stops = Array.from(field.querySelectorAll('.flight-process-stop'));
    const markers = stops.map(stop => stop.querySelector('.flight-process-marker'));
    let active = false;
    let frame = 0;
    let dirty = true;
    let desktop = false;
    let length = 0;
    let thresholds = [];
    let lastTime = 0;
    let lastScroll = window.scrollY;
    let lastTravel = -1;
    let lastWobble = 0;
    let wobble = 0;

    function measure() {
      desktop = skyline.matches;
      const frameBounds = field.getBoundingClientRect();
      const bandHeight = desktop ? svg.getBoundingClientRect().height : frameBounds.height;
      const waypoints = markers.map(marker => {
        const bounds = marker.getBoundingClientRect();
        return {
          x: bounds.left - frameBounds.left + bounds.width / 2,
          y: bounds.top - frameBounds.top + bounds.height / 2,
        };
      });
      const x = waypoints[0].x;
      const geometry = desktop ? horizontalProcessPath(waypoints, frameBounds.width) : `M${x} 0 V${bandHeight}`;
      svg.setAttribute('viewBox', `0 0 ${frameBounds.width} ${bandHeight}`);
      dotted.setAttribute('d', geometry);
      flown.setAttribute('d', geometry);
      length = flown.getTotalLength();
      thresholds = desktop ? waypointsOnPath(flown, length, waypoints) : waypoints.map(point => point.y);
      dirty = false;
      lastTravel = -1;
    }

    function paint(time) {
      frame = 0;
      if (!active || document.hidden) return;
      if (dirty) measure();

      const { top } = field.getBoundingClientRect();
      const progress = desktop
        ? clamp((innerHeight * .79 - top) / (innerHeight * .7), 0, 1)
        : clamp((innerHeight * .63 - top) / length, 0, 1);
      const traveled = progress * length;
      const delta = window.scrollY - lastScroll;
      const elapsed = lastTime ? clamp(time - lastTime, 8, 50) : 16;
      const lean = progress > 0 && progress < 1 ? clamp(delta / elapsed * 2, -6, 6) : 0;
      wobble += (lean - wobble) * (1 - Math.exp(-elapsed / 94));

      if (lastTravel !== traveled) {
        flown.setAttribute('stroke-dasharray', `${traveled} ${length}`);
        for (const [index, stop] of stops.entries()) {
          const arrived = traveled >= thresholds[index] - .5;
          stop.toggleAttribute('data-flown', arrived);
          if (arrived && !arrivals.current.has(steps[index].title)) {
            arrivals.current.add(steps[index].title);
            stop.setAttribute('data-arrived', '');
          }
        }
      }

      if (lastTravel !== traveled || Math.abs(wobble - lastWobble) > .04) {
        const from = flown.getPointAtLength(Math.max(0, traveled - 2));
        const to = flown.getPointAtLength(Math.min(length, traveled + 2));
        const point = flown.getPointAtLength(traveled);
        // The reference plane faces 38° above horizontal before it follows the route.
        const angle = Math.atan2(to.y - from.y, to.x - from.x) * 180 / Math.PI + 38 + wobble;
        plane.setAttribute('transform', `translate(${point.x} ${point.y}) rotate(${angle}) scale(${desktop ? .75 : .3}) translate(-62 -53)`);
        lastWobble = wobble;
      }
      lastTravel = traveled;
      lastTime = time;
      lastScroll = window.scrollY;
      field.setAttribute('data-route-ready', '');
      if (Math.abs(wobble) > .045) queue();
    }

    function queue() {
      if (active && !document.hidden && !frame) frame = requestAnimationFrame(paint);
    }

    function onGeometryChange() {
      dirty = true;
      queue();
    }

    function checkVisibility() {
      const moving = active && !document.hidden;
      field.toggleAttribute('data-route-active', moving);
      if (moving) {
        lastTime = 0;
        lastScroll = window.scrollY;
        queue();
      } else {
        cancelAnimationFrame(frame);
        frame = 0;
        wobble = 0;
      }
    }

    const viewport = new IntersectionObserver(([entry]) => {
      active = entry.isIntersecting;
      checkVisibility();
    });
    viewport.observe(field);
    const size = new ResizeObserver(onGeometryChange);
    size.observe(field);
    skyline.addEventListener('change', onGeometryChange);
    window.addEventListener('scroll', queue, { passive: true });
    window.addEventListener('resize', onGeometryChange, { passive: true });
    document.addEventListener('visibilitychange', checkVisibility);

    return () => {
      cancelAnimationFrame(frame);
      viewport.disconnect();
      size.disconnect();
      skyline.removeEventListener('change', onGeometryChange);
      window.removeEventListener('scroll', queue);
      window.removeEventListener('resize', onGeometryChange);
      document.removeEventListener('visibilitychange', checkVisibility);
      field.removeAttribute('data-route-ready');
      field.removeAttribute('data-route-active');
      for (const stop of stops) {
        stop.removeAttribute('data-flown');
        stop.removeAttribute('data-arrived');
      }
    };
  }, [route, motion, steps]);
}

export default function HireProcess({ steps, motion }) {
  const route = useRef(null);
  useFlightRoute(route, motion, steps);
  const still = staticProcessGeometry(steps.length);

  return (
    <section id="process" className="flight-section flight-process" aria-labelledby="process-heading">
      <p className="flight-label">02 — Process ({steps.length})</p>
      <h2 id="process-heading" className="flight-section-title" tabIndex={-1}>How an engagement runs</h2>
      <div className="flight-route" ref={route} data-motion={motion ? 'on' : 'off'} data-still={!motion ? '' : undefined}>
        <svg className="flight-route-static" viewBox="0 0 1280 220" preserveAspectRatio="none" aria-hidden="true">
          <path className="flight-route-flown" d={still.path} />
          {still.plane && <g className="flight-route-plane" transform={still.plane} dangerouslySetInnerHTML={{ __html: planeMarkup }} />}
        </svg>
        {motion && <svg className="flight-route-live" aria-hidden="true">
          <path className="flight-route-to-fly" />
          <path className="flight-route-flown" />
          <g className="flight-route-plane" dangerouslySetInnerHTML={{ __html: planeMarkup }} />
        </svg>}
        <ol className="flight-process-stops" role="list" style={{ '--flight-step-count': steps.length }}>
          {steps.map((step, index) => (
            <li className="flight-process-stop" key={step.title} style={{ '--waypoint-y': `${processWaypointY[index % processWaypointY.length]}px` }}>
              <span className="flight-process-marker" aria-hidden="true">{number(index)}</span>
              {index === steps.length - 1 && <svg className="flight-route-static-phone" viewBox="0 0 128 108" aria-hidden="true" dangerouslySetInnerHTML={{ __html: planeMarkup }} />}
              <article className="flight-process-card">
                <p className="flight-step-number" aria-hidden="true">{number(index)}</p>
                <h3>{step.title}</h3>
                <p>{step.description}</p>
              </article>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
