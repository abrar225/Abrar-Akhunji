import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Film,
  Zap,
  AudioLines,
  Volume2,
  VolumeX,
  FileText,
  Scan,
  X,
  Square,
} from 'lucide-react';
import { StudioClock, StudioSheet, StudioObjects, StudioCount } from '../components/desk-os/StudioObjects';
import useStudioSound from '../components/desk-os/useStudioSound';
import SEO from '../components/SEO';
import MonitorOS from '../components/desk-os/MonitorOS';
import { fitScreen } from '../components/desk-os/screen';
import '../components/desk-os/monitor-os.css';
import '../components/desk-os/studio.css';

const preference = 'abrar.studio.mode';
const assets = '/assets/desk-room/';
function savedMode() {
  try {
    const value = localStorage.getItem(preference);
    if (['instant', 'cinematic'].includes(value)) return value;
  } catch {
    /* Session-only when storage is restricted. */
  }
  return null;
}

export default function Setup({ sky }) {
  const navigate = useNavigate();
  const portfolio = useLocation().state?.fromDesk ? '/#about-me' : '/';
  const [params] = useSearchParams();
  const [mode, setMode] = useState(savedMode);
  const [phase, setPhase] = useState(() => (params.get('os') === '1' ? 'desktop' : mode ? 'room' : 'choice'));
  const [data, setData] = useState(null);
  const os = useRef(null);
  const audio = useStudioSound();
  const [lit, setLit] = useState(true);
  const [sheet, setSheet] = useState(null);
  const [highlight, setHighlight] = useState(false);
  const [found, setFound] = useState([]);
  const [pending, setPending] = useState(false);
  const company = params.get('for')?.slice(0, 40);
  const recommended = sky?.motion === false ? 'instant' : 'cinematic';
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const monitor = useRef(null);
  const take = useRef(null);
  const screen = useRef(null),
    film = useRef(null),
    canvas = useRef(null),
    draw = useRef(null);
  const cinematic = mode === 'cinematic';
  const desktop = phase === 'desktop',
    room = phase === 'room',
    choice = phase === 'choice';
  const moving = phase === 'moving';
  const returning = phase === 'returning';
  const withdraw = phase === 'withdraw';
  const reverse = returning || withdraw;
  const playing = moving || returning;
  const inStudio = room || choice;
  const waking = phase === 'wake';
  const near = withdraw || phase === 'zoom';
  const loading = cinematic && !ready && !failed;
  const align = useCallback((points) => {
    const node = screen.current;
    if (!node) return;
    fitScreen(node, points);
    if (monitor.current) monitor.current.style.transform = node.style.transform;
  }, []);
  function choose(value) {
    try {
      localStorage.setItem(preference, value);
    } catch {
      /* Optional storage */
    }
    if (!desktop) {
      setReady(false);
      setFailed(false);
    }
    setMode(value);
    if (!desktop) setPhase('room');
  }
  useEffect(() => {
    if (desktop || data || failed) return;
    const ctrl = new AbortController();
    fetch(assets + 'room.json', { signal: ctrl.signal })
      .then((r) => r.json())
      .then((json) => {
        if (json.frames?.length !== 48) throw Error('Missing camera poses');
        setData(json);
      })
      .catch(() => {
        if (!ctrl.signal.aborted) setFailed(true);
      });
    return () => ctrl.abort();
  }, [desktop, data, failed]);

  useLayoutEffect(() => {
    if (!data || desktop) return;
    const resize = () => {
      const frame = Math.min(47, Math.round((film.current?.currentTime || 0) * 24));
      const index = playing ? (returning ? 47 - frame : frame) : near ? 47 : 0;
      align(data.frames[index].screen);
      if (!playing) draw.current?.(near);
      // The final camera leaves 2.65% bezel on either side. Scale uniformly
      // until both viewport edges lie inside the screen, even after rotation.
      const node = screen.current;
      const [tl, tr, , bl] = data.frames.at(-1).screen;
      const scene = node.parentElement;
      const width = (tr[0] - tl[0]) * scene.offsetWidth;
      const height = (bl[1] - tl[1]) * scene.offsetHeight;
      const zoom = Math.max(innerWidth / width, innerHeight / height) * 1.005;
      scene.style.setProperty('--zoom', zoom);
      node.style.setProperty('--pixel-scale', 1 / ((tr[0] - tl[0]) * zoom));
    };
    resize();
    window.addEventListener('resize', resize);
    return () => window.removeEventListener('resize', resize);
  }, [data, desktop, phase, playing, returning, near, align, lit]);

  useEffect(() => {
    if (!data || !cinematic || choice || desktop || failed) return;
    const ctrl = new AbortController();
    const surface = canvas.current;
    const fail = () => {
      if (!ctrl.signal.aborted) setFailed(true);
    };
    surface.addEventListener('webglcontextlost', fail, { signal: ctrl.signal });
    import('../components/desk-os/projection')
      .then(({ projectRoom }) => projectRoom(surface, data, ctrl.signal, align))
      .then((render) => {
        if (!render || ctrl.signal.aborted) return;
        draw.current = render;
        setReady(true);
        if (film.current?.paused) render(!!surface.closest('[data-phase="withdraw"]'));
      })
      .catch(fail);
    return () => {
      ctrl.abort();
      draw.current = null;
      surface.style.visibility = 'hidden';
    };
  }, [data, cinematic, choice, desktop, failed, align]);

  useEffect(() => {
    if (!playing) return;
    const video = film.current;
    // A native video layer may be composited one frame ahead of the DOM.
    // Paint this decoded frame and its screen transform in the same update.
    const frameCanvas = take.current;
    const ctx = frameCanvas.getContext('2d');
    let tick,
      alive = true;
    const skip = () => {
      if (alive) setPhase(returning ? 'room' : 'desktop');
    };
    const timeout = setTimeout(skip, 6000);
    function sync(_, metadata) {
      if (!alive) return;
      if (video.readyState >= 2) {
        if (frameCanvas.width !== video.videoWidth) {
          frameCanvas.width = video.videoWidth;
          frameCanvas.height = video.videoHeight;
        }
        const index = metadata ? Math.round(metadata.mediaTime * 24) : Math.floor(video.currentTime * 24);
        const frame = Math.min(47, index);
        ctx.drawImage(video, 0, 0);
        if (!returning) screen.current.style.setProperty('--boot-progress', (frame + 1) / 48);
        align(data.frames[returning ? 47 - frame : frame].screen);
      }
      tick = video.requestVideoFrameCallback?.(sync) ?? requestAnimationFrame(sync);
    }
    if (video.error || !ctx) skip();
    else {
      video.currentTime = 0;
      video.play().catch(skip);
      sync();
    }
    return () => {
      alive = false;
      video.pause();
      frameCanvas.parentElement?.style.removeProperty('--boot-progress');
      if (video.cancelVideoFrameCallback) video.cancelVideoFrameCallback(tick);
      else cancelAnimationFrame(tick);
      clearTimeout(timeout);
    };
  }, [playing, returning, data, align]);
  useEffect(() => {
    if (!near) return;
    const id = setTimeout(() => setPhase(withdraw ? 'returning' : 'desktop'), withdraw ? 410 : 480);
    return () => clearTimeout(id);
  }, [near, withdraw]);
  useEffect(() => {
    if (!waking) return;
    const id = setTimeout(() => setPhase('moving'), 330);
    return () => clearTimeout(id);
  }, [waking]);
  useEffect(() => {
    document
      .querySelector(
        desktop
          ? '.gg-menubar button'
          : room
            ? '.studio-enter'
            : choice
              ? '.studio-options button'
              : '.studio-skip',
      )
      ?.focus({ preventScroll: true });
  }, [phase, desktop, room, choice]);
  useEffect(() => {
    if (!loading || !room) return;
    const id = setTimeout(() => setFailed(true), 5200);
    return () => clearTimeout(id);
  }, [loading, room]);
  useEffect(() => {
    if (!pending || !room || loading) return;
    setPending(false);
    setPhase(ready && !failed ? (lit ? 'moving' : 'wake') : 'desktop');
  }, [pending, room, loading, ready, failed, lit]);
  function enter(item) {
    audio.quiet();
    setSheet(null);
    if (item?.app) os.current?.openApp(item.app, item.args);
    const preference = mode || recommended;
    if (choice) choose(preference);
    const animate = preference === 'cinematic' && (choice || (!failed && ready && data));
    if (animate) audio.play('boot');
    else if (!item) audio.play('open');
    draw.current?.();
    if (choice && animate) setPending(true);
    else {
      setPending(false);
      setPhase(animate ? (lit ? 'moving' : 'wake') : 'desktop');
    }
  }
  function exitRoom() {
    audio.quiet();
    setReady(false);
    const animate = cinematic && data && !failed;
    audio.play(animate ? 'return' : 'close');
    setPhase(animate ? 'withdraw' : mode ? 'room' : 'choice');
  }
  function onObject(item) {
    setFound((list) => (list.includes(item.id) ? list : [...list, item.id]));
    setSheet(null);
    if (item.id === 'lamp') setLit((value) => !value);
    else if (item.id === 'paper') setSheet('profile');
    else enter(item);
  }
  function skip() {
    setPhase(reverse ? 'room' : 'desktop');
  }
  const freeze = !lit || !room || !!sheet;
  return (
    <main
      className="gg-page"
      data-phase={phase}
      data-motion={cinematic ? 'cinematic' : 'instant'}
      data-lit={lit}
      aria-label="My Setup"
      {...audio.events}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && !desktop && !inStudio) skip();
      }}
    >
      <SEO
        title="My Setup — Golden Gate | Abrar Akhunji"
        path="/setup/"
        description="Step inside Abrar’s studio, explore projects and listen to Strick9."
      />
      <h1 className="sr-only">My Setup</h1>
      {inStudio && (
        <>
          <div className="studio-tools">
            <Link to={portfolio} aria-label="Back to portfolio">
              <ArrowLeft size={16} />
              <span>Portfolio</span>
            </Link>
            <div className="studio-tools-right">
              <button
                onClick={() => setSheet('profile')}
                aria-label="Résumé and selected work"
                data-cue="pop"
              >
                <FileText size={16} />
                <span>Résumé &amp; work</span>
              </button>
              <button
                onClick={audio.speak}
                data-cue="none"
                aria-label={audio.caption ? 'Stop welcome' : 'Hear welcome'}
                title="Spoken welcome"
                aria-pressed={!!audio.caption}
              >
                {audio.caption ? <Square size={14} fill="currentColor" /> : <AudioLines size={17} />}
                <span>{audio.caption ? 'Stop' : 'Welcome'}</span>
              </button>
              <button
                onClick={audio.toggle}
                aria-label={audio.volume ? 'Mute interface' : 'Unmute interface'}
                title="Interface sounds"
                data-cue="none"
              >
                {audio.volume ? <Volume2 size={17} /> : <VolumeX size={17} />}
              </button>
            </div>
          </div>
          {choice && (
            <section className="studio-choice">
              <div className="studio-options">
                {['cinematic', 'instant'].map((value, i) => (
                  <button key={value} onClick={() => choose(value)} data-cue="toggle">
                    {i ? <Zap /> : <Film />}
                    <strong>{i ? 'Instant' : 'Cinematic'}</strong>
                    {(mode || recommended) === value && <small>{mode ? 'Last used' : 'Recommended'}</small>}
                    <span>{i ? 'Enter without motion' : 'Glide into the monitor'}</span>
                    <ArrowRight size={16} />
                  </button>
                ))}
              </div>
            </section>
          )}
        </>
      )}
      <div
        className="studio-scene"
        onPointerMove={(e) => {
          if (!freeze && e.pointerType === 'mouse')
            draw.current?.(
              false,
              (e.clientX / innerWidth - 0.5) * 0.037,
              (0.5 - e.clientY / innerHeight) * 0.023,
            );
        }}
        onPointerLeave={() => {
          if (!freeze) draw.current?.(false, 0, 0);
        }}
      >
        {!desktop && (
          <>
            <img
              className="studio-photo"
              src={assets + (near ? 'projB' : 'projA') + '.webp'}
              alt="A Mac mini, stereo, camera and Strick9 record in Abrar’s studio at dusk"
              onError={() => setFailed(true)}
            />
            <canvas className="studio-projection" ref={canvas} aria-hidden="true" />
            <img className="studio-unlit" alt="" src={assets + 'unlit.webp'} fetchPriority="low" />
            {cinematic && !choice && (
              <video
                key={reverse ? 'back' : 'forward'}
                ref={film}
                muted
                playsInline
                poster={assets + (reverse ? 'projB' : 'projA') + '.webp'}
                preload={reverse ? 'auto' : 'metadata'}
                src={assets + (reverse ? 'pull-back' : 'push-in') + '.mp4'}
                onEnded={() => setPhase(reverse ? 'room' : 'zoom')}
                onError={() => {
                  if (playing) skip();
                }}
              />
            )}
            {playing && <canvas className="studio-take" ref={take} aria-hidden="true" />}
            {inStudio && (
              <div className="studio-motes" aria-hidden="true">
                {Array.from({ length: 22 }, (_, i) => (
                  <i
                    key={i}
                    style={{
                      left: ((i * 13.3) % 91) + 5 + '%',
                      top: ((i * 11.3) % 42) + 28 + '%',
                      animationDelay: -i * 2.31 + 's',
                      animationDuration: 11 + (i % 9) + 's',
                    }}
                  />
                ))}
              </div>
            )}
          </>
        )}
        <div className="studio-screen" ref={screen} inert={!desktop}>
          <MonitorOS
            ref={os}
            audio={audio}
            sky={sky}
            visible={desktop}
            mode={mode || recommended}
            onMode={choose}
            company={company}
            onExitToRoom={exitRoom}
            onBackToPortfolio={() => navigate(portfolio)}
          />
          {!desktop && <StudioClock moving={moving} company={company} />}
        </div>
        {inStudio && (
          <>
            <button
              ref={monitor}
              disabled={room && loading}
              className="studio-monitor"
              aria-label="Enter Golden Gate"
              data-cue="none"
              onClick={() => enter()}
            />
            <StudioObjects lit={lit} found={found} onObject={onObject} highlight={highlight} />
          </>
        )}
      </div>
      {room && (
        <footer className="studio-foot">
          <button
            onClick={() => setSheet('explore')}
            onFocus={(ev) => setHighlight(ev.target.matches(':focus-visible'))}
            onBlur={() => setHighlight(false)}
            onMouseEnter={() => setHighlight(true)}
            onMouseLeave={() => setHighlight(false)}
            aria-label="Explore objects"
            data-cue="pop"
            className="studio-explore"
          >
            <Scan size={17} />
            <span>Explore</span> <StudioCount found={found} />
          </button>
          <button className="studio-enter" data-cue="none" onClick={() => enter()} title={loading ? 'Open the desktop immediately' : undefined}>
            {loading ? 'Skip loading' : 'Open Golden Gate'} <ArrowRight size={16} />
          </button>
          <button
            className="studio-mode"
            aria-label="Change experience"
            onClick={() => {
              setHighlight(false);
              setPending(false);
              setPhase('choice');
            }}
          >
            {cinematic ? <Film size={16} /> : <Zap size={16} />}
            <span>{cinematic ? 'Cinematic' : 'Instant'}</span>
          </button>
        </footer>
      )}
      {!desktop && !inStudio && (
        <button className="studio-skip" onClick={skip}>
          {reverse ? 'Skip return' : 'Skip intro'}
        </button>
      )}
      {audio.caption && (
        <div className="studio-caption" role="status">
          <span aria-hidden="true" className="studio-voice"><AudioLines size={20} /></span>
          {audio.caption}
          <button aria-label="Dismiss greeting" onClick={audio.quiet}>
            <X size={16} />
          </button>
        </div>
      )}
      {sheet && (
        <StudioSheet
          key={sheet}
          profile={sheet === 'profile'}
          found={found}
          onObject={onObject}
          lit={lit}
          close={() => {
            setHighlight(false);
            setSheet(null);
          }}
        />
      )}
    </main>
  );
}
