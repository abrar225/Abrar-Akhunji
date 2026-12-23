import { useCallback, useEffect, useRef, useState } from 'react';
import { Maximize2, Minimize2, Pause, X } from 'lucide-react';
import { games } from './catalog';
import { createAudio } from './kit/audio';
import { createInput } from './kit/input';
import { readSave, writeSave } from './kit/save';
import './games.css';

function Stick({ input }) {
  const knob = useRef(null);
  function move(event) {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
    const box = event.currentTarget.getBoundingClientRect();
    const reach = box.width / 2;
    let x = (event.clientX - box.left - reach) / reach;
    let y = (event.clientY - box.top - reach) / reach;
    const size = Math.hypot(x, y);
    if (size > 1) { x /= size; y /= size; }
    Object.assign(input.stick, { x, y });
    knob.current.style.transform = `translate(${x * reach * 0.6}px, ${y * reach * 0.6}px)`;
  }
  function end() {
    Object.assign(input.stick, { x: 0, y: 0 });
    knob.current.style.transform = '';
  }
  return <div className="play-stick" onPointerDown={(event) => { event.currentTarget.setPointerCapture(event.pointerId); move(event); }}
    onPointerMove={move} onPointerUp={end} onPointerCancel={end}><i ref={knob} /></div>;
}

function Touch({ layout, input }) {
  const button = ([action, label]) => <button key={action} type="button" data-action={action}
    onPointerDown={(event) => { event.preventDefault(); event.currentTarget.setPointerCapture(event.pointerId); input.set(action, 'touch', true); }}
    onPointerUp={() => input.set(action, 'touch', false)} onPointerCancel={() => input.set(action, 'touch', false)}
    onContextMenu={(event) => event.preventDefault()}>{label}</button>;
  return <div className="play-touch" aria-hidden="true">
    <div>{layout.stick ? <Stick input={input} /> : layout.left?.map(button)}</div>
    <div>{layout.right.map(button)}</div>
  </div>;
}

/** The room every game runs in: loading, menus, pause, touch controls and saved progress. */
export default function GameShell({ id, volume, calm, onLeave }) {
  const entry = games.find((game) => game.id === id);
  const root = useRef(null);
  const canvas = useRef(null);
  const run = useRef(null);
  const lead = useRef(null);
  const [game, setGame] = useState(null);
  const [input, setInput] = useState(null);
  const [stage, setStage] = useState('loading');
  const [hud, setHud] = useState(null);
  const [result, setResult] = useState(null);
  const [save, setSave] = useState({});
  const [full, setFull] = useState(false);
  const audio = useRef(null);
  const level = useRef(volume);

  const pause = useCallback(() => {
    setStage((current) => {
      if (current !== 'playing') return current;
      run.current.pause();
      audio.current.hush(true);
      return 'paused';
    });
  }, []);

  useEffect(() => {
    let gone = false;
    let controls;
    let session;
    const sound = createAudio(level.current);
    audio.current = sound;
    entry.load().then(async ({ default: loaded }) => {
      if (gone) return;
      controls = createInput(loaded.keys);
      let stored = readSave(id, loaded.blank);
      session = await loaded.mount({
        canvas: canvas.current, input: controls, audio: sound, calm,
        read: () => stored,
        write(change) {
          stored = { ...stored, ...change };
          writeSave(id, stored);
          if (!gone) setSave(stored);
        },
        onPause: pause,
        onHud: (value) => { if (!gone) setHud(value); },
        onOver(value) {
          if (gone) return;
          controls.enable(false);
          setResult(value);
          setStage('over');
        },
      });
      if (gone) return session.dispose();
      run.current = session;
      canvas.current.session = session;
      setSave(stored);
      setInput(controls);
      setGame({ ...loaded, session });
      setStage('menu');
    }).catch((error) => {
      console.error('[game]', error);
      if (!gone) setStage('failed');
    });
    return () => {
      gone = true;
      run.current = null;
      session?.dispose();
      controls?.dispose();
      sound.dispose();
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    };
  }, [id, entry, calm, pause]);

  useEffect(() => {
    level.current = volume;
    audio.current?.volume(volume);
  }, [volume]);

  function play(option) {
    setResult(null);
    setHud(null);
    audio.current.hush(false);
    input.enable(true);
    setStage('playing');
    canvas.current.focus({ preventScroll: true });
    run.current.play(option);
  }
  function resume() {
    audio.current.hush(false);
    input.enable(true);
    setStage('playing');
    canvas.current.focus({ preventScroll: true });
    run.current.resume();
  }
  function menu() {
    input.enable(false);
    run.current.stop();
    audio.current.hush(false);
    setStage('menu');
  }
  function toggleFull() {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void root.current.requestFullscreen?.().catch(() => {});
  }

  useEffect(() => {
    if (stage !== 'playing') lead.current?.focus({ preventScroll: true });
    if (stage !== 'playing') return;
    const hidden = () => { if (document.hidden) pause(); };
    window.addEventListener('blur', pause);
    document.addEventListener('visibilitychange', hidden);
    return () => {
      window.removeEventListener('blur', pause);
      document.removeEventListener('visibilitychange', hidden);
    };
  }, [stage, pause]);

  useEffect(() => {
    const change = () => setFull(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', change);
    return () => document.removeEventListener('fullscreenchange', change);
  }, []);

  function onKeyDown(event) {
    event.stopPropagation();
    if (event.code === 'Escape' || (event.code === 'KeyP' && stage === 'playing')) {
      event.preventDefault();
      if (stage === 'playing') pause();
      else if (stage === 'paused') resume();
      else onLeave();
    }
    if (event.key === 'Tab') {
      const stops = [...root.current.querySelectorAll('button, a[href], [tabindex="0"]')].filter((node) => node.offsetParent && !node.closest('[aria-hidden]'));
      const edge = event.shiftKey ? stops[0] : stops.at(-1);
      if (document.activeElement === edge || !root.current.contains(document.activeElement)) {
        event.preventDefault();
        (event.shiftKey ? stops.at(-1) : stops[0])?.focus();
      }
    }
  }

  const playing = stage === 'playing';
  return (
    <div className="play" ref={root} role="dialog" aria-modal="true" aria-label={entry.title} data-game={id} data-stage={stage} onKeyDown={onKeyDown}>
      <canvas ref={canvas} tabIndex={-1} aria-label={`${entry.title}, ${entry.kind}`} />
      {game && (playing || stage === 'paused') && hud && <game.Hud hud={hud} run={game.session} />}
      {playing && game.touch && <Touch layout={game.touch} input={input} />}
      <div className="play-corner">
        {playing && <button type="button" aria-label="Pause" onClick={pause}><Pause size={19} aria-hidden="true" /></button>}
        <button type="button" aria-label={full ? 'Leave full screen' : 'Full screen'} onClick={toggleFull}>{full ? <Minimize2 size={18} aria-hidden="true" /> : <Maximize2 size={18} aria-hidden="true" />}</button>
        {!playing && <button type="button" aria-label={`Close ${entry.title}`} onClick={onLeave}><X size={20} aria-hidden="true" /></button>}
      </div>
      {!playing && (
        <div className="play-sheet">
          <div className="play-card" key={stage}>
            {stage === 'loading' && <p role="status">Loading {entry.title}…</p>}
            {stage === 'failed' && <><h2>{entry.title} couldn’t start</h2><p>It needs WebGL, which this browser or device isn’t offering.</p><button ref={lead} type="button" className="play-main" onClick={onLeave}>Back to Boardwalk</button></>}
            {stage === 'menu' && (
              <>
                <h2>{entry.title}</h2>
                <p>{entry.line}</p>
                <game.Menu save={save} play={play} lead={lead} />
                <dl className="play-keys">{game.controls.map(([label, keys]) => <div key={label}><dt>{label}</dt><dd>{keys}</dd></div>)}</dl>
              </>
            )}
            {stage === 'paused' && (
              <>
                <h2>Paused</h2>
                <div className="play-row">
                  <button ref={lead} type="button" className="play-main" onClick={resume}>Keep playing</button>
                  <button type="button" onClick={menu}>Quit to menu</button>
                </div>
                <dl className="play-keys">{game.controls.map(([label, keys]) => <div key={label}><dt>{label}</dt><dd>{keys}</dd></div>)}</dl>
              </>
            )}
            {stage === 'over' && <game.Over result={result} save={save} play={play} menu={menu} lead={lead} />}
          </div>
        </div>
      )}
    </div>
  );
}
