import { useEffect, useRef } from 'react';
import SkyBackdrop from './SkyBackdrop';
import { SkyMasthead } from './InnerSky';
import { useSkyMotion } from './useSkyMotion';
import { cloudPath, skyClouds } from './skyContent';
import { mountFlight } from './flyRoute';
import { foldAxes, foldSheet, foldsAt, paperColor, projectSheet, sheetMarkup } from './paperPlane';

export function Cloud({ name, className }) {
  const { width, height } = skyClouds.find(cloud => cloud.name === name);
  return <img className={className} src={cloudPath(name)} width={width} height={height} alt="" loading="lazy" decoding="async" />;
}

export function FlightRoute({ page, motion }) {
  const layer = useRef(null);
  useEffect(() => mountFlight({ page: page.current, layer: layer.current, motion }), [page, motion]);
  return <div className="fly-layer" ref={layer} aria-hidden="true"><svg /><canvas /></div>;
}

/** Folds from the previous step to this one when the plane arrives. */
export function FoldStep({ from, to, motion }) {
  const drawing = useRef(null);

  useEffect(() => {
    const svg = drawing.current;
    const stop = svg.closest('[data-fly-stop]');
    if (!motion || from === to) return;
    let frame = 0;
    function show(progress) {
      const shapes = projectSheet(foldSheet(foldsAt(progress)), foldAxes(progress), 58);
      // The number of sheets never changes, so their polygons are reused.
      const polygons = svg.querySelectorAll('polygon');
      shapes.forEach(({ points, shade }, index) => {
        polygons[index].setAttribute('points', points.map(point => point.map(value => value.toFixed(1)).join(',')).join(' '));
        polygons[index].setAttribute('fill', paperColor(shade));
      });
    }
    function play() {
      const began = performance.now();
      svg.querySelectorAll('line').forEach(line => line.remove());
      frame = requestAnimationFrame(function step(now) {
        const part = Math.min(1, (now - began) / 1100);
        show(from + (to - from) * part);
        if (part < 1) frame = requestAnimationFrame(step);
      });
    }
    if (!stop.hasAttribute('data-arrived')) show(from);
    stop.addEventListener('flightarrival', play, { once: true });
    return () => {
      cancelAnimationFrame(frame);
      stop.removeEventListener('flightarrival', play);
      show(to);
    };
  }, [from, to, motion]);

  return <svg className="fly-fold" data-flat={to === 0 || undefined} viewBox="-100 -100 200 200" ref={drawing} aria-hidden="true" focusable="false"
    dangerouslySetInnerHTML={{ __html: sheetMarkup(to, foldAxes(to), 58) }} />;
}

export function FlightTakeoff({ sky, children }) {
  const hero = useRef(null);
  const canvas = useRef(null);
  useSkyMotion(hero, canvas, null, sky.motion, sky.scene);

  return <section id="take-off" className="fly-hero" ref={hero}
    data-weather={sky.scene} data-motion={sky.motion ? 'on' : 'off'} data-season={sky.season.toLowerCase()}>
    <SkyBackdrop canvas={canvas} />
    <i data-fly="" className="fly-mark fly-start" /><i data-fly="" className="fly-mark fly-climb" />
    <i data-fly="" data-loop="92" className="fly-mark fly-loop" /><i data-fly="" className="fly-mark fly-rest" />
    <i data-fly="" className="fly-mark fly-turn" />
    <div className="fly-wrap">
      <SkyMasthead label="Work with me" scene={sky.scene} className="flight-strip" />
      {children}
    </div>
    <Cloud name="bank" className="fly-hero-cloud" />
  </section>;
}
