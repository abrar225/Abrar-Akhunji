import { useImperativeHandle, useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import {
  ArrowLeft,
  FileText,
  Folder,
  Gamepad2,
  Maximize2,
  Minus,
  NotebookPen,
  Search,
  SlidersHorizontal,
  Music,
  Mail,
  Compass,
  Images,
  Bell,
  PanelsTopLeft,
  Monitor,
  Terminal,
  X,
} from 'lucide-react';
import portfolio from '../../data/portfolio.json';
import { getAllBlogs } from '../../lib/blogUtils';
import { createInitialWindowState, DEFAULT_APPS, windowReducer } from './WindowManager';
import { FrostSnowLayer } from './FrostTransition';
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

const APP_ICONS = {
  music: Music,
  compass: Compass,
  photos: Images,
  mail: Mail,
  folder: Folder,
  file: FileText,
  radio: NotebookPen,
  terminal: Terminal,
  gamepad: Gamepad2,
  sliders: SlidersHorizontal,
};

// Keep the monochrome menu icons small. The larger desktop and Dock tiles
// have their own artwork, with the same proportions in both locations.
function AppTile({ app }) {
  const Icon = APP_ICONS[app.icon];
  let artwork;
  switch (app.id) {
    case 'projects':
      artwork = (
        <>
          <path fill="#a1edff" d="M5 13q0-3 3-3h9l4 4h15q3 0 3 3v15H5z" />
          <rect x="8" y="16" width="28" height="14" rx="2" fill="white" />
          <path d="M4 21q0-2 2-2h32q2 0 2 2l-1 11q0 3-3 3H8q-3 0-3-3Z" fill="#5bceff" stroke="#bceaff" />
        </>
      );
      break;
    case 'safari':
      artwork = (
        <>
          <circle
            cx="22"
            cy="22"
            r="15"
            stroke="white"
            strokeWidth="2.8"
            strokeDasharray="1 2.927"
            fill="none"
          />
          <path d="M33 10 19 19 25 25Z" fill="#ff3c35" />
          <path d="M11 34 19 19 25 25Z" fill="#fff" />
          <circle cx="22" cy="22" r="1.5" fill="#fff" />
        </>
      );
      break;
    case 'photos':
      artwork = ['#ffb000', '#fb5930', '#ec3373', '#8847d6', '#1989dc', '#00bba2', '#6dc738', '#f5df00'].map(
        (color, i) => (
          <rect
            key={color}
            x="17"
            y="4"
            width="10"
            height="17"
            rx="5"
            transform={'rotate(' + i * 45 + ' 22 22)'}
            fill={color}
            opacity=".82"
          />
        ),
      );
      break;
    case 'mail':
      artwork = (
        <>
          <rect x="6" y="11" width="32" height="23" rx="4" fill="#fff" />
          <path
            d="m7 13 13 11q2 1.5 4 0l13-11M7 33l11-10m8 0 11 10"
            fill="none"
            stroke="#3198f5"
            strokeWidth="1.55"
          />
        </>
      );
      break;
    case 'weather':
      artwork = <path d="M7 15h30M7 22h30M7 29h30M7 36h30" stroke="#bdc9d6" strokeWidth="1.2" />;
      break;
  }
  return (
    <span className="gg-app-glyph" data-app={app.id} aria-hidden="true">
      {artwork ? (
        <svg viewBox="0 0 44 44" width="100%" height="100%">
          {artwork}
        </svg>
      ) : (
        <Icon size={25} strokeWidth={2.25} />
      )}
    </span>
  );
}

function wallpaperFromSky(scene) {
  if (scene === 'sunlight') return 'dusk';
  if (scene === 'moonlight' || scene === 'rainy-night') return 'midnight';
  return 'frost';
}

function useClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(id);
  }, []);
  return new Intl.DateTimeFormat('en-GB', {
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone: 'Asia/Kolkata',
  }).format(now);
}

function OSWindow({
  win,
  active,
  visible,
  paused,
  mode,
  onMode,
  dispatch,
  onOpenApp,
  onSetGlass,
  onToggleSnow,
  onExitToRoom,
  glassOpacity,
  wallpaper,
  onChangeWallpaper,
  snowEnabled,
  onActivity,
}) {
  const dragRef = useRef(null);
  const Icon = APP_ICONS[win.icon] || Folder;

  function onTitlePointerDown(e) {
    if (
      matchMedia('(max-width:720px),(max-height:540px)').matches ||
      win.maximized ||
      e.button !== 0 ||
      e.target.closest('button')
    )
      return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dispatch({ type: 'focus', id: win.id });
    dragRef.current = {
      pointerId: e.pointerId,
      mode: 'move',
      startX: e.clientX,
      startY: e.clientY,
      originX: win.x,
      originY: win.y,
    };
  }

  function onResizePointerDown(e) {
    if (matchMedia('(max-width:720px),(max-height:540px)').matches || win.maximized || e.button !== 0) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    dispatch({ type: 'focus', id: win.id });
    dragRef.current = {
      pointerId: e.pointerId,
      mode: 'resize',
      startX: e.clientX,
      startY: e.clientY,
      originW: win.width,
      originH: win.height,
    };
  }

  function onPointerMove(e) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    if (drag.mode === 'move') {
      dispatch({ type: 'move', id: win.id, x: drag.originX + dx, y: drag.originY + dy });
    } else {
      dispatch({ type: 'resize', id: win.id, width: drag.originW + dx, height: drag.originH + dy });
    }
  }

  function onPointerUp(e) {
    if (dragRef.current?.pointerId === e.pointerId) dragRef.current = null;
  }

  const section = useRef(null);
  useEffect(() => {
    if (active && visible && !section.current?.contains(document.activeElement))
      section.current?.focus({ preventScroll: true });
  }, [active, visible]);

  const style = win.maximized
    ? { zIndex: win.z }
    : {
        left: `${win.x}px`,
        top: `${win.y}px`,
        width: `${win.width}px`,
        height: `${win.height}px`,
        zIndex: win.z,
      };

  return (
    <section
      className="gg-window"
      tabIndex={-1}
      ref={section}
      hidden={win.minimized}
      onFocus={() => {
        if (!active) dispatch({ type: 'focus', id: win.id });
      }}
      style={style}
      data-active={active}
      data-maximized={win.maximized}
      aria-label={win.title}
      onPointerDown={() => {
        if (!active) dispatch({ type: 'focus', id: win.id });
      }}
    >
      <header
        className="gg-titlebar"
        onPointerDown={onTitlePointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onDoubleClick={() => dispatch({ type: 'toggleMaximize', id: win.id })}
      >
        <div className="gg-lights" role="group" aria-label="Window controls">
          <button
            type="button"
            className="gg-dot gg-dot-close"
            aria-label={`Close ${win.title}`}
            onClick={() => dispatch({ type: 'close', id: win.id })}
          >
            <X size={9} strokeWidth={3} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="gg-dot gg-dot-min"
            aria-label={`Minimize ${win.title}`}
            onClick={() => dispatch({ type: 'minimize', id: win.id })}
          >
            <Minus size={9} strokeWidth={3} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="gg-dot gg-dot-max"
            aria-label={win.maximized ? `Restore ${win.title}` : `Maximize ${win.title}`}
            onClick={() => dispatch({ type: 'toggleMaximize', id: win.id })}
          >
            <Maximize2 size={8} strokeWidth={2.5} aria-hidden="true" />
          </button>
        </div>
        <div className="gg-title">
          <Icon size={13} aria-hidden="true" />
          <span>{win.title}</span>
        </div>
        <div className="gg-titlebar-spacer" aria-hidden="true" />
      </header>

      <div className="gg-window-body">
        {win.appId === 'photos' && <PhotosApp />}
        {win.appId === 'mail' && <MailApp />}
        {win.appId === 'safari' && <SafariApp />}
        {win.appId === 'music' && (
          <MusicApp key={win.revision} libraryId={win.args?.library} visible={visible && !win.minimized} />
        )}
        {win.appId === 'projects' && <ProjectsApp key={win.revision} args={win.args} />}
        {win.appId === 'resume' && <ResumeApp key={win.revision} args={win.args} />}
        {win.appId === 'weather' && <WeatherNotesApp key={win.revision} args={win.args} />}
        {win.appId === 'terminal' && (
          <TerminalApp
            onOpenApp={onOpenApp}
            onSetGlass={onSetGlass}
            onToggleSnow={onToggleSnow}
            onExitToRoom={onExitToRoom}
          />
        )}
        {win.appId === 'games' && <GamesApp active={visible && active && !paused} onActivity={onActivity} />}
        {win.appId === 'settings' && (
          <SettingsApp
            mode={mode}
            onMode={onMode}
            glassOpacity={glassOpacity}
            onChangeGlass={onSetGlass}
            wallpaper={wallpaper}
            onChangeWallpaper={onChangeWallpaper}
            snowEnabled={snowEnabled}
            onToggleSnow={onToggleSnow}
          />
        )}
      </div>

      {!win.maximized && (
        <div
          className="gg-resize-handle"
          role="presentation"
          onPointerDown={onResizePointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
        />
      )}
    </section>
  );
}

export default function MonitorOS({
  sky,
  company,
  visible,
  mode,
  onMode,
  ref,
  onExitToRoom,
  onBackToPortfolio,
  audio,
}) {
  const hostRef = useRef(null);
  const [state, dispatch] = useReducer(windowReducer, undefined, () =>
    createInitialWindowState({ width: window.innerWidth, height: window.innerHeight }),
  );
  const [glassOpacity, setGlassOpacity] = useState(0.64);
  const [wallpaper, setWallpaper] = useState(() => wallpaperFromSky(sky?.scene));
  const canAnimate = mode !== 'instant' && sky?.motion !== false;
  const [snowEnabled, setSnowEnabled] = useState(false);
  const [spotlightOpen, setSpotlightOpen] = useState(false);
  const [panel, setPanel] = useState(null);
  const [alerts, setAlerts] = useState(['Welcome to Golden Gate']);
  const startTouch = useRef(null);
  const notify = useCallback((message) => setAlerts((list) => [message, ...list].slice(0, 12)), []);
  const play = audio.play;
  const gameEvent = useCallback(
    (message, cue) => {
      if (cue) play(cue);
      notify(message);
    },
    [notify, play],
  );
  function toggle(name) {
    setPanel((current) => (current === name ? null : name));
  }
  const clock = useClock();

  const posts = useMemo(() => getAllBlogs(), []);
  const spotlightData = useMemo(
    () => ({
      apps: DEFAULT_APPS,
      projects: portfolio.projects,
      posts,
      certifications: portfolio.certifications,
      skills: portfolio.skills,
    }),
    [posts],
  );

  useEffect(() => {
    const syncViewport = () => {
      dispatch({ type: 'viewport', viewport: { width: window.innerWidth, height: window.innerHeight } });
    };
    window.addEventListener('resize', syncViewport);
    return () => window.removeEventListener('resize', syncViewport);
  }, []);

  useEffect(() => {
    const onKey = (e) => {
      if (!visible) return;
      if (e.key === 'Escape') {
        setPanel(null);
        setSpotlightOpen(false);
      }
      if ((e.metaKey || e.ctrlKey) && e.code === 'Space') {
        e.preventDefault();
        setPanel(null);
        setSpotlightOpen((open) => !open);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [visible]);

  const openApp = useCallback(
    (appId, args) => {
      setPanel(null);
      dispatch({ type: 'open', appId, args });
      const app = DEFAULT_APPS.find((a) => a.id === appId);
      if (app) notify(app.title + ' opened');
    },
    [notify],
  );
  useImperativeHandle(ref, () => ({ openApp }), [openApp]);

  const activeWindow = state.windows.find((w) => w.id === state.activeId);

  return (
    <div
      ref={hostRef}
      onPointerDown={(e) => {
        if (!e.target.closest('.gg-menubar, .gg-popover')) setPanel(null);
      }}
      onTouchStart={(e) => {
        const t = e.touches[0];
        startTouch.current = t.clientY > window.innerHeight - 72 ? t.clientY : null;
      }}
      onTouchEnd={(e) => {
        if (startTouch.current - e.changedTouches[0].clientY > 55) toggle('Apps');
        startTouch.current = null;
      }}
      className="gg-os"
      data-wallpaper={wallpaper}
      style={{ '--gg-glass-opacity': String(glassOpacity) }}
    >
      <div className="gg-wallpaper" aria-hidden="true" onDoubleClick={() => openApp('music')} />
      {visible && snowEnabled && canAnimate && <FrostSnowLayer active density={36} intensity={0.48} />}

      <header className="gg-menubar" inert={spotlightOpen}>
        <div className="gg-menu-left">
          <button type="button" className="gg-menu-pill" onClick={onBackToPortfolio}>
            <ArrowLeft size={13} aria-hidden="true" /> Portfolio
          </button>
          <span className="gg-menu-brand">Golden Gate</span>
          <span className="gg-menu-active">{activeWindow?.title || 'Desktop'}</span>
        </div>

        <div className="gg-menu-right">
          <button
            className="gg-menu-btn"
            onClick={() => {
              setPanel(null);
              onExitToRoom();
            }}
            data-cue="none"
            aria-label="Back to room"
          >
            <Monitor size={16} /> <span className="gg-hide-sm">Studio</span>
          </button>
          <button className="gg-menu-btn" onClick={() => toggle('Apps')} aria-label="App switcher">
            <PanelsTopLeft size={16} />
          </button>
          <button
            className="gg-menu-btn"
            onClick={() => {
              setPanel(null);
              setSpotlightOpen(true);
            }}
            aria-label="Spotlight"
          >
            <Search size={16} />
          </button>
          <button
            className="gg-menu-btn"
            onClick={() => toggle('Control Center')}
            aria-label="Control Center"
          >
            <SlidersHorizontal size={16} />
          </button>
          <button
            className="gg-menu-btn"
            onClick={() => toggle('Notification Center')}
            aria-label="Notification Center"
          >
            <Bell size={15} />
          </button>
          <time className="gg-clock gg-hide-sm">{clock} IST</time>
        </div>
      </header>
      {panel && (
        <aside className="gg-popover" aria-label={panel}>
          <h3>
            {panel}
            <button aria-label="Dismiss" onClick={() => setPanel(null)}>
              <X size={17} />
            </button>
          </h3>
          {panel === 'Control Center' && (
            <>
              <label>
                Interface sounds
                <input
                  type="range"
                  min="0"
                  max="1"
                  step=".05"
                  value={audio.volume}
                  onChange={(e) => audio.change(Number(e.target.value))}
                  onPointerUp={() => audio.play('pop')}
                />
              </label>
              <button onClick={audio.toggle} data-cue="none">
                {audio.volume ? 'Mute interface' : 'Unmute interface'}
              </button>
              <button onClick={audio.speak} data-cue="none">
                {audio.caption ? 'Stop welcome' : 'Hear welcome'}
              </button>
              <label>
                Glass opacity
                <input
                  type="range"
                  min=".38"
                  max=".88"
                  step=".02"
                  value={glassOpacity}
                  onChange={(e) => setGlassOpacity(Number(e.target.value))}
                />
              </label>
              <label>
                Wallpaper
                <select value={wallpaper} onChange={(e) => setWallpaper(e.target.value)}>
                  {['frost', 'midnight', 'daylight', 'dusk'].map((w) => (
                    <option key={w}>{w}</option>
                  ))}
                </select>
              </label>
              <label>
                Instant entry
                <input
                  type="checkbox"
                  checked={mode === 'instant'}
                  onChange={() => onMode(mode === 'instant' ? 'cinematic' : 'instant')}
                />
              </label>
              <button onClick={() => openApp('settings')}>System Settings</button>
            </>
          )}
          {panel === 'Notification Center' && (
            <>
              {alerts.map((a, i) => (
                <p key={i}>{a}</p>
              ))}
              {alerts.length ? (
                <button onClick={() => setAlerts([])}>Clear notifications</button>
              ) : (
                <p>No notifications</p>
              )}
            </>
          )}
          {panel === 'Apps' &&
            DEFAULT_APPS.map(({ id, title }) => (
              <button key={id} onClick={() => openApp(id)}>
                {title}
                <small>
                  {state.activeId === id ? 'Active' : state.windows.some((w) => w.appId === id) ? 'Open' : ''}
                </small>
              </button>
            ))}
        </aside>
      )}

      {company && (
        <aside className="gg-sticky-note" aria-label="Greeting note">
          <strong>Hi {company} 👋</strong>
          <p>Thanks for stepping into my workspace. Press ⌘Space to jump straight to projects or résumé.</p>
        </aside>
      )}

      <div inert={spotlightOpen} className="gg-desktop-icons" aria-label="Desktop shortcuts">
        {DEFAULT_APPS.slice(0, 4).map((app) => {
          return (
            <button key={app.id} type="button" className="gg-desktop-icon" onClick={() => openApp(app.id)}>
              <AppTile app={app} />
              <span>{app.title}</span>
            </button>
          );
        })}
      </div>

      <div inert={spotlightOpen} className="gg-windows" role="region" aria-label="Open application windows">
        {state.windows.map((win) => (
          <OSWindow
            key={win.id}
            win={win}
            mode={mode}
            onMode={onMode}
            visible={visible}
            paused={Boolean(spotlightOpen || panel)}
            active={win.id === state.activeId}
            dispatch={dispatch}
            onOpenApp={openApp}
            onSetGlass={setGlassOpacity}
            onToggleSnow={canAnimate ? () => setSnowEnabled((v) => !v) : undefined}
            onExitToRoom={onExitToRoom}
            glassOpacity={glassOpacity}
            wallpaper={wallpaper}
            onChangeWallpaper={setWallpaper}
            snowEnabled={snowEnabled}
            onActivity={gameEvent}
          />
        ))}
      </div>

      <nav inert={spotlightOpen} className="gg-dock" aria-label="Application dock">
        {DEFAULT_APPS.map((app) => {
          const isOpen = state.windows.some((w) => w.appId === app.id);
          return (
            <button
              key={app.id}
              type="button"
              className="gg-dock-item"
              data-open={isOpen}
              onClick={() => openApp(app.id)}
              aria-label={`Open ${app.title}`}
              title={app.title}
            >
              <AppTile app={app} />
              <i className="gg-dock-dot" aria-hidden="true" />
            </button>
          );
        })}
      </nav>

      <Spotlight
        open={spotlightOpen}
        onClose={() => setSpotlightOpen(false)}
        onSelect={(item) => openApp(item.appId, item.args)}
        data={spotlightData}
      />
    </div>
  );
}
