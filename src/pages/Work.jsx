import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUpRight, ChevronDown, Pause, Play, SlidersHorizontal } from 'lucide-react';
import SEO from '../components/SEO';
import { projects, projectPath } from '../lib/projects';
import SkyBackdrop from '../patchbay/SkyBackdrop';

const categories = ['All', 'Featured', ...new Set(projects.map(project => project.category))];
const workSelections = new Map();
let rotationPlaying = true;

function rememberSelection(key, index) {
  workSelections.set(key, index);
  if (workSelections.size > 32) workSelections.delete(workSelections.keys().next().value);
}

function filterLabel(category) {
  if (category === 'All') return 'All projects';
  return category.split(' ').map(word => (
    word === 'AI' || word === 'AI/ML' ? word : word[0] + word.slice(1).toLowerCase()
  )).join(' ');
}

export default function Work({ sky, openWithCloud }) {
  const [params, setParams] = useSearchParams();
  const { key } = useLocation();
  const viewport = useRef(null);
  const canvas = useRef(null);
  const spiral = useRef(null);
  const [ready, setReady] = useState(null);
  const [selection, setSelection] = useState(() => workSelections.get(key) ?? 0);
  const [playing, setPlaying] = useState(() => rotationPlaying);
  const selectedIndex = useRef(selection);
  const routeKey = useRef(key);
  const filter = categories.find(category => category === params.get('category')) || 'All';
  const visible = useMemo(() => projects.filter(project => filter === 'All'
    || (filter === 'Featured' ? project.featured : project.category === filter)), [filter]);
  const showSpiral = sky.motion && ready === visible;
  const activeIndex = Math.min(selection, visible.length - 1);
  const selected = visible[activeIndex];

  useEffect(() => {
    routeKey.current = key;
  }, [key]);

  useEffect(() => {
    if (!sky.motion || visible.length < 2) return;
    let cancelled = false;
    import('../patchbay/workSpiral').then(({ mountWorkSpiral }) => {
      if (cancelled) return;
      spiral.current = mountWorkSpiral({
        canvas: canvas.current,
        viewport: viewport.current,
        projects: visible,
        initialIndex: Math.min(selectedIndex.current, visible.length - 1),
        autoRotate: rotationPlaying,
        onSelect: index => {
          selectedIndex.current = index;
          rememberSelection(routeKey.current, index);
          setSelection(index);
        },
        onOpen: index => {
          rememberSelection(routeKey.current, index);
          openWithCloud(projectPath(visible[index].slug));
        },
        onPlayingChange: value => {
          rotationPlaying = value;
          setPlaying(value);
        },
        onLost: () => setReady(null),
      });
      setReady(spiral.current ? visible : null);
    }).catch(() => {
      if (!cancelled) setReady(null);
    });
    return () => {
      cancelled = true;
      spiral.current?.dispose();
      spiral.current = null;
    };
  }, [openWithCloud, sky.motion, visible]);

  useEffect(() => {
    spiral.current?.updateTheme();
  }, [sky.scene]);

  function selectStill(index) {
    selectedIndex.current = index;
    rememberSelection(key, index);
    setSelection(index);
  }

  function selectProject(index) {
    if (showSpiral) spiral.current?.goTo(index);
    else selectStill(index);
  }

  function stepProject(direction) {
    if (showSpiral) spiral.current?.stepBy(direction);
    else selectStill((activeIndex + direction + visible.length) % visible.length);
  }

  function changeFilter(event) {
    const next = new URLSearchParams(params);
    const category = event.currentTarget.value;
    if (category === 'All') next.delete('category');
    else next.set('category', category);
    selectStill(0);
    setParams(next, { replace: true, preventScrollReset: true });
  }

  function handleGalleryKeys(event) {
    if (event.target.tagName === 'SELECT') return;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      stepProject(event.key === 'ArrowLeft' ? -1 : 1);
    } else if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault();
      selectProject(event.key === 'Home' ? 0 : visible.length - 1);
    }
  }

  return <main className="patch-work-page" data-view={showSpiral ? 'spiral' : 'still'}>
    <SEO title="Selected work — Abrar Akhunji" description="Explore local AI projects, developer tools, native apps, and web systems by Abrar Akhunji." path="/work/" />
    <div className="work-viewport" ref={viewport} data-lenis-prevent>
      <section className="work-stage" aria-labelledby="work-title" data-weather={sky.scene} data-season={sky.season.toLowerCase()}
        data-motion={sky.motion ? 'on' : 'off'} data-sky-active={sky.motion ? 'true' : 'false'}>
        <SkyBackdrop />
        <header className="work-lead">
          <h1 id="work-title">Work</h1>
          <p>Local AI, developer tools, native software, and the web.</p>
        </header>
        <div className="work-toolbar">
          <p className="sr-only" role="status">{visible.length} {visible.length === 1 ? 'project' : 'projects'}</p>
          <div className="work-filter">
            <SlidersHorizontal size={16} aria-hidden="true" />
            <select aria-label="Filter projects" value={filter} onChange={changeFilter}>
              {categories.map(category => <option value={category} key={category}>{filterLabel(category)}</option>)}
            </select>
            <ChevronDown size={16} aria-hidden="true" />
          </div>
          <a href="#playground" className="work-footer-link">Site links <ArrowDown size={14} aria-hidden="true" /></a>
        </div>
        <canvas ref={canvas} className="work-spiral" aria-hidden="true" data-cursor="Drag" />
        {!showSpiral && <div className="work-still-art">
          <img key={selected.slug} src={selected.image} alt={selected.imageAlt} width="900" height="600" decoding="async" />
        </div>}
        <div className="work-spotlight">
          <div className="work-project-copy" key={selected.slug}>
            <p className="work-card-meta">{filterLabel(selected.category)} <span>·</span> {selected.status}</p>
            <h2>{selected.title}</h2>
            <p className="work-card-summary">{selected.summary}</p>
          </div>
          <Link className="work-spotlight-link" to={projectPath(selected.slug)} onClick={() => rememberSelection(key, activeIndex)}>
            View case study <ArrowUpRight size={17} aria-hidden="true" />
          </Link>
        </div>
        {showSpiral && <span className="work-scroll-hint" aria-hidden="true"><ArrowDown size={15} /> Scroll or drag to rotate</span>}
        {visible.length > 1 && <div className="work-dock">
          <div className="work-stage-navigation" role="group" aria-label="Project navigation" onKeyDown={handleGalleryKeys}>
            <button type="button" aria-label="Previous project" onClick={() => stepProject(-1)}><ArrowLeft size={19} aria-hidden="true" /></button>
            <div className="work-position">
              <span aria-hidden="true">{activeIndex + 1} / {visible.length}<ChevronDown size={13} /></span>
              <select aria-label="Choose project" value={activeIndex} onChange={event => selectProject(Number(event.target.value))}>
                {visible.map((project, index) => <option key={project.slug} value={index}>{project.title}</option>)}
              </select>
            </div>
            <button type="button" aria-label="Next project" onClick={() => stepProject(1)}><ArrowRight size={19} aria-hidden="true" /></button>
            {showSpiral && <button type="button" aria-label={playing ? 'Pause rotation' : 'Play rotation'} onClick={() => spiral.current?.togglePreview()}>
              {playing ? <Pause size={16} aria-hidden="true" /> : <Play size={16} aria-hidden="true" />}
            </button>}
          </div>
        </div>}
      </section>
    </div>
  </main>;
}
