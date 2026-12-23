import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight, ArrowUpRight } from 'lucide-react';
import { RESUME } from '../lib/projects';
import SkyBackdrop from './SkyBackdrop';
import { SkyMasthead } from './InnerSky';
import { aboutClouds, aboutCopy, aboutPortrait } from './aboutContent';
import { cloudPath, skyClouds } from './skyContent';
import { useSkyMotion } from './useSkyMotion';

const clamp = value => Math.min(1, Math.max(0, value));
const orbitStarts = .24;
let webgl;

function hasWebGL() {
  if (webgl === undefined) {
    const context = document.createElement('canvas').getContext('webgl2');
    webgl = Boolean(context);
    context?.getExtension('WEBGL_lose_context')?.loseContext();
  }
  return webgl;
}

function Clouds({ layer }) {
  return <div className={`air-clouds air-clouds-${layer}`} aria-hidden="true">
    {aboutClouds[layer].map((name, index) => {
      const { width, height } = skyClouds.find(cloud => cloud.name === name);
      return <img key={index} src={cloudPath(name)} width={width} height={height} alt="" decoding="async" />;
    })}
  </div>;
}

function Caption({ card }) {
  const { kind, title, meta, path, href } = card;
  const body = <><span className="air-caption-meta">{meta}</span><strong>{title}</strong></>;
  if (kind === 'project') return <Link className="air-caption-link" to={path}>{body}<ArrowUpRight size={20} aria-hidden="true" /></Link>;
  if (href) return <a className="air-caption-link" href={href} target="_blank" rel="noreferrer">{body}<ArrowUpRight size={20} aria-hidden="true" /></a>;
  return <p className="air-caption-link">{body}</p>;
}

export default function AboutStage({ sky, cards, openWithCloud }) {
  const section = useRef(null);
  const stage = useRef(null);
  const weather = useRef(null);
  const canvas = useRef(null);
  const slot = useRef(null);
  const scene = useRef(null);
  const progress = useRef({ travel: 0, cover: 0 });
  const [lost, setLost] = useState(false);
  const [ready, setReady] = useState(false);
  const [orbiting, setOrbiting] = useState(false);
  const [free, setFree] = useState(false);
  const [front, setFront] = useState(0);
  const pinned = sky.motion && !lost && hasWebGL();
  useSkyMotion(stage, weather, null, sky.motion, sky.scene);

  useEffect(() => {
    if (!pinned) return;
    const wrapper = section.current;
    const view = stage.current;
    let frame = 0;

    function update() {
      frame = 0;
      const screen = view.offsetHeight;
      const scrolled = -wrapper.getBoundingClientRect().top;
      const run = Math.max(1, wrapper.offsetHeight - screen * 2);
      const travel = clamp(scrolled / run);
      progress.current = { travel, cover: clamp((scrolled - run) / screen) };
      view.style.setProperty('--travel', travel.toFixed(4));
      view.style.setProperty('--intro', clamp(travel / orbitStarts).toFixed(4));
      setOrbiting(travel > orbitStarts * .9);
    }
    function queue() {
      if (!frame) frame = requestAnimationFrame(update);
    }
    const size = new ResizeObserver(queue);
    size.observe(wrapper);
    window.addEventListener('scroll', queue, { passive: true });
    update();
    return () => {
      cancelAnimationFrame(frame);
      size.disconnect();
      window.removeEventListener('scroll', queue);
      view.style.removeProperty('--travel');
      view.style.removeProperty('--intro');
      setOrbiting(false);
    };
  }, [pinned]);

  useEffect(() => {
    if (!pinned) return;
    let cancelled = false;
    import('./gravityScene').then(({ mountGravityScene }) => {
      if (cancelled) return;
      scene.current = mountGravityScene({
        canvas: canvas.current, slot: slot.current, cards, figure: aboutPortrait, progress,
        onFront: setFront,
        onOpen: index => {
          const { path, href } = cards[index];
          if (path) openWithCloud(path);
          else if (href) window.open(href, '_blank', 'noopener');
        },
        onReady: () => setReady(true),
        onLost: () => { setReady(false); setLost(true); },
      });
      if (!scene.current) setLost(true);
    }).catch(() => { if (!cancelled) setLost(true); });
    return () => {
      cancelled = true;
      scene.current?.dispose();
      scene.current = null;
      setReady(false);
      setFree(false);
    };
  }, [pinned, cards, openWithCloud]);

  useEffect(() => { scene.current?.setTheme(sky.scene); }, [sky.scene, ready]);
  useEffect(() => { scene.current?.setFree(free); }, [free, ready]);

  function goTo(travel, behavior = 'smooth') {
    const wrapper = section.current;
    const run = wrapper.offsetHeight - stage.current.offsetHeight * 2;
    window.scrollTo({ top: wrapper.getBoundingClientRect().top + scrollY + run * travel, behavior });
  }

  // Keyboard focus brings the matching half of the scene into view.
  function followFocus(event) {
    if (!pinned || !event.target.matches(':focus-visible')) return;
    const controls = Boolean(event.target.closest('.air-controls'));
    if (controls !== orbiting) goTo(controls ? .5 : 0, 'instant');
  }

  return <section id="take-off" className="air-stage" ref={section} data-pinned={pinned || undefined} data-ready={ready || undefined}
    data-orbiting={orbiting || undefined} data-free={free || undefined} aria-labelledby="air-name">
    <div className="air-view" ref={stage} data-weather={sky.scene} data-motion={sky.motion ? 'on' : 'off'}
      data-season={sky.season.toLowerCase()} onFocus={followFocus}>
      <SkyBackdrop canvas={weather} />
      <Clouds layer="far" />
      <div className="air-slot" ref={slot}><img {...aboutPortrait} fetchPriority="high" decoding="async" /></div>
      {pinned && <canvas className="air-canvas" ref={canvas} aria-hidden="true" data-cursor={free ? 'Throw' : 'Drag'} />}
      <Clouds layer="near" />

      <div className="air-copy">
        <SkyMasthead label="About" scene={sky.scene} />
        <h1 id="air-name"><span>Abrar</span>{' '}<span>Akhunji</span></h1>
        <div className="air-intro">
          <p className="air-role">AI <span className="climb-serif">&amp;</span> full-stack engineer</p>
          <p>{aboutCopy.intro}</p>
        </div>
        <div className="air-actions">
          <a className="air-button air-button-solid" href={RESUME}>View résumé <ArrowUpRight size={17} aria-hidden="true" /></a>
          <Link className="air-button" to="/contact/">Get in touch</Link>
        </div>
      </div>

      {pinned && <div className="air-controls" role="group" aria-label="Orbiting projects, awards and photos">
        <div className="air-caption">
          <button type="button" onClick={() => scene.current?.stepBy(-1)} aria-label="Previous card"><ArrowLeft size={20} aria-hidden="true" /></button>
          <Caption key={cards[front].key} card={cards[front]} />
          <button type="button" onClick={() => scene.current?.stepBy(1)} aria-label="Next card"><ArrowRight size={20} aria-hidden="true" /></button>
        </div>
        <div className="air-gravity">
          <p>{free ? 'Grab a card and throw it.' : 'Drag to turn the orbit.'}</p>
          <button type="button" role="switch" aria-checked={free} onClick={() => setFree(!free)}>
            Zero gravity <i aria-hidden="true" />
          </button>
        </div>
      </div>}
    </div>
  </section>;
}
