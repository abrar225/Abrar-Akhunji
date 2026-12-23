import { lazy, Suspense, useCallback, useEffect, useImperativeHandle, useMemo, useReducer, useRef, useState } from 'react';
import { ArrowLeft, Bell, LayoutGrid, Monitor, Search, SlidersHorizontal, X } from 'lucide-react';
import portfolio from '../../data/portfolio.json';
import { getAllBlogs } from '../../lib/blogUtils';
import { createInitialWindowState, DEFAULT_APPS, isCompact, overviewTiles, windowReducer, zoneRect } from './WindowManager';
import { isDeepSky, isNight, partOfDay } from './gateShader';
import { settle } from './windowMotion';
import GateWallpaper from './GateWallpaper';
import OSWindow from './OSWindow';
import Dock from './Dock';
import ProjectsApp from './apps/ProjectsApp';
import ResumeApp from './apps/ResumeApp';
import WeatherNotesApp from './apps/WeatherNotesApp';
import TerminalApp from './apps/TerminalApp';
import SettingsApp from './apps/SettingsApp';
import GamesApp from './apps/GamesApp';
import Spotlight from './apps/Spotlight';
import MusicApp from './apps/MusicApp';
import MailApp from './apps/MailApp';
import SafariApp from './apps/SafariApp';
import PhotosApp from './apps/PhotosApp';

const GameShell = lazy(() => import('../../games/GameShell'));
const abouts = Object.fromEntries(DEFAULT_APPS.map(({ id, about }) => [id, about]));
const ahmedabad = new Intl.DateTimeFormat('en-GB', { weekday: 'long', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'Asia/Kolkata' });
const arrows = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'full' };

function useClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 15_000);
    return () => window.clearInterval(id);
  }, []);
  const parts = Object.fromEntries(ahmedabad.formatToParts(now).map(({ type, value }) => [type, value]));
  return { day: parts.weekday, time: `${parts.hour}:${parts.minute}`, hour: Number(parts.hour) + Number(parts.minute) / 60 };
}

const timeLabel = (hour) => `${String(Math.floor(hour) % 24).padStart(2, '0')}:${String(Math.round((hour % 1) * 60) % 60).padStart(2, '0')}`;
const size = () => ({ width: window.innerWidth, height: window.innerHeight });

function Overview({ windows, tiles, onPick, onClose }) {
  const first = useRef(null);
  const open = windows.filter((win) => tiles[win.id]);
  useEffect(() => { first.current?.focus({ preventScroll: true }); }, []);
  return (
    <div className="gg-overview" role="dialog" aria-label="Open windows" onClick={(event) => { if (event.target === event.currentTarget) onPick(null); }}>
      {!open.length && <p>Nothing is open. Pick a place from the bridge below.</p>}
      {open.map((win, index) => {
        const { x, y, width, height } = tiles[win.id];
        return (
          <div key={win.id} className="gg-overview-tile" style={{ left: x, top: y, width, height }}>
            <button type="button" ref={index ? undefined : first} data-cue="open" aria-label={`Show ${win.title}`} onClick={() => onPick(win.id)} />
            <strong aria-hidden="true">{win.title}</strong>
            <button type="button" className="gg-overview-close" data-cue="close" aria-label={`Close ${win.title}`} onClick={() => onClose(win.id)}><X size={16} aria-hidden="true" /></button>
          </div>
        );
      })}
    </div>
  );
}

export default function MonitorOS({ sky, company, visible, mode, onMode, ref, onExitToRoom, onBackToPortfolio, audio }) {
  const [state, dispatch] = useReducer(windowReducer, undefined, () => createInitialWindowState(size()));
  const [glass, setGlass] = useState(0.84);
  const [mist, setMist] = useState(() => (sky?.scene?.startsWith('rainy') ? 0.85 : 0.4));
  const [chosenHour, setChosenHour] = useState(null);
  const [searching, setSearching] = useState(false);
  const [overview, setOverview] = useState(false);
  const [panel, setPanel] = useState(null);
  const [zone, setZone] = useState(null);
  const [game, setGame] = useState(null);
  const [alerts, setAlerts] = useState(['Welcome to Golden Gate']);
  const dock = useRef(null);
  const swipe = useRef(null);
  const clock = useClock();
  const hour = chosenHour ?? clock.hour;
  const calm = sky?.motion === false;
  // The bay rests while a game has the whole screen.
  const moving = visible && !calm && !game;
  const compact = isCompact(state.viewport);
  const notify = useCallback((message) => setAlerts((list) => [message, ...list].slice(0, 12)), []);

  const posts = useMemo(() => getAllBlogs(), []);
  const searchData = useMemo(() => ({
    apps: DEFAULT_APPS, projects: portfolio.projects, posts, certifications: portfolio.certifications, skills: portfolio.skills,
  }), [posts]);
  const tiles = useMemo(() => (overview ? overviewTiles(state.windows, state.viewport) : {}), [overview, state.windows, state.viewport]);

  useEffect(() => {
    const sync = () => dispatch({ type: 'viewport', viewport: size() });
    window.addEventListener('resize', sync);
    return () => window.removeEventListener('resize', sync);
  }, []);

  const openApp = useCallback((appId, args) => {
    setPanel(null);
    setOverview(false);
    dispatch({ type: 'open', appId, args });
    dock.current?.hop(appId);
    const app = DEFAULT_APPS.find(({ id }) => id === appId);
    if (app) notify(`${app.title} opened`);
  }, [notify]);
  useImperativeHandle(ref, () => ({ openApp }), [openApp]);

  function show(next) {
    setPanel(next === panel ? null : next);
    setOverview(false);
  }
  function toggleOverview() {
    setPanel(null);
    setSearching(false);
    setOverview((open) => !open);
  }

  useEffect(() => {
    function onKey(event) {
      if (!visible || game) return;
      if (event.key === 'Escape') {
        setPanel(null);
        setSearching(false);
        setOverview(false);
      } else if ((event.metaKey || event.ctrlKey) && !event.altKey && (event.code === 'KeyK' || event.code === 'Space')) {
        event.preventDefault();
        setPanel(null);
        setOverview(false);
        setSearching((open) => !open);
      } else if (event.ctrlKey && event.altKey && event.code === 'KeyO') {
        event.preventDefault();
        setPanel(null);
        setOverview((open) => !open);
      } else if (event.ctrlKey && event.altKey && state.activeId && arrows[event.key]) {
        event.preventDefault();
        dispatch({ type: 'snap', id: state.activeId, zone: arrows[event.key] });
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [visible, game, state.activeId]);

  function content(win) {
    switch (win.appId) {
      case 'projects': return <ProjectsApp key={win.revision} args={win.args} />;
      case 'safari': return <SafariApp />;
      case 'mail': return <MailApp />;
      case 'photos': return <PhotosApp />;
      case 'music': return <MusicApp key={win.revision} libraryId={win.args?.library} visible={visible && !win.minimized} />;
      case 'resume': return <ResumeApp key={win.revision} args={win.args} />;
      case 'weather': return <WeatherNotesApp key={win.revision} args={win.args} />;
      case 'terminal': return <TerminalApp onOpenApp={openApp} onSetGlass={setGlass} onSetMist={setMist} onSetHour={setChosenHour} onExitToRoom={onExitToRoom} />;
      case 'games': return <GamesApp onPlay={setGame} />;
      default: return <SettingsApp {...{ mode, onMode, glass, mist, hour }} following={chosenHour === null} onGlass={setGlass} onMist={setMist} onHour={setChosenHour} />;
    }
  }

  const covered = searching || overview;
  return (
    <>
    <div
      className="gg-os"
      inert={Boolean(game)}
      data-tone={isNight(hour) ? 'night' : 'day'}
      data-moving={moving}
      data-overview={overview || undefined}
      style={{ '--glass': glass, '--spring': settle().easing, '--spring-time': `${settle().duration}ms` }}
      onPointerDown={(event) => { if (!event.target.closest('.gg-menubar, .gg-popover')) setPanel(null); }}
      onTouchStart={(event) => {
        const { clientY } = event.touches[0];
        swipe.current = clientY > window.innerHeight - 78 ? clientY : null;
      }}
      onTouchEnd={(event) => {
        if (swipe.current !== null && swipe.current - event.changedTouches[0].clientY > 55) toggleOverview();
        swipe.current = null;
      }}
    >
      <GateWallpaper hour={hour} mist={mist} moving={moving} />

      <header className="gg-menubar" inert={searching}>
        <div className="gg-bar">
          <button type="button" onClick={onBackToPortfolio}><ArrowLeft size={16} aria-hidden="true" /> Portfolio</button>
        </div>
        <div className="gg-bar">
          <button type="button" data-cue="none" aria-label="Back to room" onClick={() => { setPanel(null); setOverview(false); onExitToRoom(); }}>
            <Monitor size={17} aria-hidden="true" /><span>Studio</span>
          </button>
          <button type="button" data-cue="pop" aria-label="Overview" aria-pressed={overview} onClick={toggleOverview}><LayoutGrid size={17} aria-hidden="true" /></button>
          <button type="button" data-cue="pop" aria-label="Search" onClick={() => { setPanel(null); setOverview(false); setSearching(true); }}><Search size={17} aria-hidden="true" /></button>
          <button type="button" data-cue="pop" aria-label="Controls" aria-expanded={panel === 'Controls'} onClick={() => show('Controls')}><SlidersHorizontal size={17} aria-hidden="true" /></button>
          <button type="button" data-cue="pop" aria-label="Notices" aria-expanded={panel === 'Notices'} onClick={() => show('Notices')}><Bell size={17} aria-hidden="true" /></button>
        </div>
      </header>

      <div className="gg-skyline" data-deep={isDeepSky(hour) || undefined}>
        <time>{clock.time}</time>
        <p>{clock.day} in Ahmedabad</p>
        {company && <aside className="gg-tag-note" aria-label="Greeting note"><strong>Hi {company}</strong> Thanks for stepping in. My projects are in the Shipyard, and my résumé is in the Passport.</aside>}
      </div>

      {panel && (
        <aside className="gg-popover" aria-label={panel}>
          <header><h3>{panel}</h3><button type="button" aria-label="Dismiss" onClick={() => setPanel(null)}><X size={17} aria-hidden="true" /></button></header>
          {panel === 'Controls' ? (
            <>
              <label>Time of day<small>{chosenHour === null ? 'Live' : timeLabel(hour)}, {partOfDay(hour).toLowerCase()}</small>
                <input type="range" min="0" max="23.75" step=".25" value={hour} onChange={(event) => setChosenHour(Number(event.target.value))} /></label>
              {chosenHour !== null && <button type="button" onClick={() => setChosenHour(null)}>Follow Ahmedabad time</button>}
              <label>Fog<input type="range" min="0" max="1" step=".05" value={mist} onChange={(event) => setMist(Number(event.target.value))} /></label>
              <label>Interface sounds
                <input type="range" min="0" max="1" step=".05" value={audio.volume} onChange={(event) => audio.change(Number(event.target.value))} onPointerUp={() => audio.play('pop')} /></label>
              <div className="gg-popover-row">
                <button type="button" onClick={audio.toggle} data-cue="none">{audio.volume ? 'Mute interface' : 'Unmute interface'}</button>
                <button type="button" onClick={audio.speak} data-cue="none">{audio.caption ? 'Stop welcome' : 'Hear welcome'}</button>
              </div>
              <label className="gg-check">Instant entry
                <input type="checkbox" checked={mode === 'instant'} onChange={() => onMode(mode === 'instant' ? 'cinematic' : 'instant')} /></label>
              <button type="button" onClick={() => openApp('settings')}>All settings</button>
            </>
          ) : (
            <>
              {alerts.map((alert, index) => <p key={index}>{alert}</p>)}
              {alerts.length ? <button type="button" onClick={() => setAlerts([])}>Clear notices</button> : <p>No notices.</p>}
            </>
          )}
        </aside>
      )}

      <div className="gg-windows" role="region" aria-label="Open application windows" inert={searching}>
        {zone && <div className="gg-zone" style={(({ x, y, width, height }) => ({ left: x, top: y, width, height }))(zoneRect(zone, state.viewport))} />}
        {state.windows.map((win) => (
          <OSWindow key={win.id} win={win} viewport={state.viewport} active={win.id === state.activeId} visible={visible} moving={moving}
            tile={tiles[win.id]} overview={overview} about={abouts[win.appId]} dispatch={dispatch} onZone={setZone}>
            {content(win)}
          </OSWindow>
        ))}
      </div>
      {overview && <Overview windows={state.windows} tiles={tiles} onClose={(id) => dispatch({ type: 'close', id })}
        onPick={(id) => { setOverview(false); if (id) dispatch({ type: 'focus', id }); }} />}

      <Dock ref={dock} windows={state.windows} activeId={covered ? null : state.activeId} moving={moving && !compact} inert={searching} onOpen={openApp} />

      <Spotlight open={searching} onClose={() => setSearching(false)} onSelect={(item) => openApp(item.appId, item.args)} data={searchData} />
    </div>
    {game && <Suspense fallback={null}><GameShell key={game} id={game} volume={audio.volume} calm={calm} onLeave={() => setGame(null)} /></Suspense>}
    </>
  );
}
