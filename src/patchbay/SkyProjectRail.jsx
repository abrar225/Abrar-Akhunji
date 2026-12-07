import { useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight, ArrowUpRight } from 'lucide-react';
import { projectPath } from '../lib/projects';
import { skyCardPosition } from './skyContent';

export default function SkyProjectRail({ projects, selected, motion }) {
  const initial = projects.findIndex(project => project.slug === selected);
  const rail = useRef(null);
  const center = useRef(initial);
  const destination = useRef(null);
  const [active, setActive] = useState(initial);

  function moveTo(index, behavior) {
    const track = rail.current;
    const item = track.children[index];
    const left = item.offsetLeft + (item.offsetWidth - track.clientWidth) / 2;
    track.scrollTo({ left, behavior });
  }

  useLayoutEffect(() => {
    const track = rail.current;
    let frame = 0;

    function paint() {
      const middle = track.scrollLeft + track.clientWidth / 2;
      const slides = Array.from(track.children);
      const stride = slides[1].offsetLeft - slides[0].offsetLeft;
      const position = (middle - slides[0].offsetLeft - slides[0].offsetWidth / 2) / stride;
      const nearest = Math.max(0, Math.min(slides.length - 1, Math.round(position)));

      for (const [index, slide] of slides.entries()) {
        for (const [property, value] of Object.entries(skyCardPosition(index - position))) {
          slide.style.setProperty(property, value);
        }
      }
      center.current = nearest;
      if (destination.current === nearest) destination.current = null;
      setActive(nearest);
    }

    function onScroll() {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        paint();
      });
    }

    function recenter() {
      moveTo(center.current, 'instant');
      paint();
    }

    function releaseDestination() {
      destination.current = null;
    }

    center.current = initial;
    destination.current = null;
    recenter();
    const observer = new ResizeObserver(recenter);
    observer.observe(track);
    track.addEventListener('scroll', onScroll, { passive: true });
    track.addEventListener('pointerdown', releaseDestination, { passive: true });
    track.addEventListener('wheel', releaseDestination, { passive: true });
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      track.removeEventListener('scroll', onScroll);
      track.removeEventListener('pointerdown', releaseDestination);
      track.removeEventListener('wheel', releaseDestination);
    };
  }, [initial]);

  function step(direction) {
    const from = destination.current ?? center.current;
    const index = Math.max(0, Math.min(projects.length - 1, from + direction));
    if (index === from) return;
    destination.current = index;
    moveTo(index, motion ? 'smooth' : 'instant');
  }

  function handleKeys(event) {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const item = event.target.closest('li');
    const from = item ? Array.prototype.indexOf.call(rail.current.children, item) : center.current;
    const indexes = { ArrowLeft: from - 1, ArrowRight: from + 1, Home: 0, End: projects.length - 1 };
    const index = Math.max(0, Math.min(projects.length - 1, indexes[event.key]));
    destination.current = index;
    rail.current.children[index].querySelector('a').focus({ preventScroll: true });
    moveTo(index, motion ? 'smooth' : 'instant');
  }

  return <section className="sky-projects" aria-labelledby="sky-projects-title">
    <div className="sky-projects-head">
      <h2 id="sky-projects-title">Selected work</h2>
      <div className="sky-project-nav" aria-label="Browse projects" role="group">
        <button type="button" aria-label="Previous project" aria-controls="sky-project-list" aria-disabled={active === 0} onClick={() => step(-1)}><ArrowLeft size={17} aria-hidden="true" /></button>
        <button type="button" aria-label="Next project" aria-controls="sky-project-list" aria-disabled={active === projects.length - 1} onClick={() => step(1)}><ArrowRight size={17} aria-hidden="true" /></button>
      </div>
    </div>
    <ul className="sky-project-list" id="sky-project-list" ref={rail} tabIndex={0} aria-label="Project case studies"
      data-lenis-prevent-horizontal onKeyDown={handleKeys}>
      {projects.map((project, index) => <li key={project.slug} style={skyCardPosition(index - initial)}>
        <Link className="sky-project-card" to={projectPath(project.slug)} data-project={project.slug} aria-current={index === active ? 'true' : undefined}>
          <div className="sky-project-image">
            <img src={project.image} alt="" width="640" height="480" loading={Math.abs(index - initial) <= 2 ? 'eager' : 'lazy'}
              fetchPriority={project.slug === selected ? 'high' : undefined} decoding="async" draggable={false} />
          </div>
          <div className="sky-project-caption">
            <div><h3>{project.title}</h3><p>{project.status}</p></div>
            <ArrowUpRight size={18} aria-hidden="true" />
          </div>
        </Link>
      </li>)}
    </ul>
  </section>;
}
