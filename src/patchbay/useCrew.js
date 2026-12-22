import { useLayoutEffect, useRef, useState } from 'react';
import { contactPlayedKey } from './contactContent';
import { createCrewEngine } from './crewEngine';

let playedInDocument = false;

function mayStart(motion, location, navigation) {
  if (!motion || location.hash || document.hidden || playedInDocument) return false;
  if (navigation === 'POP' && (location.key !== 'default' || performance.getEntriesByType('navigation')[0]?.type === 'back_forward')) return false;
  if (document.documentElement.dataset.crew === 'settled') return false;
  try { return sessionStorage.getItem(contactPlayedKey) !== '1'; }
  catch { return false; }
}

export function useCrew({ root, layer, sky, location, navigation, onDraftDone }) {
  const [boot] = useState(() => mayStart(sky.motion, location, navigation));
  const [mode, setMode] = useState(boot ? 'following' : 'done');
  const [logs, setLogs] = useState([]);
  const [locallyPaused, setLocallyPaused] = useState(false);
  const engine = useRef(null);
  const runStarted = useRef(false);
  const autoplay = useRef(new URLSearchParams(location.search).has('play'));
  const isBuilding = mode !== 'done';

  useLayoutEffect(() => {
    const firstRun = boot && !runStarted.current && document.documentElement.dataset.crew !== 'settled';
    delete document.documentElement.dataset.crew;
    if (!sky.motion) return;
    let startFrame = 0;
    const controller = createCrewEngine({ root: root.current, layer: layer.current,
      onMode: setMode,
      onDone: () => {
        cancelAnimationFrame(startFrame);
        runStarted.current = true;
      },
      onLog: line => setLogs(items => [...items.slice(-199), line]),
      onDraftDone,
    });
    engine.current = controller;
    // StrictMode probes this effect before its durable mount.
    startFrame = requestAnimationFrame(() => {
      if (firstRun && !document.hidden) {
        runStarted.current = true;
        playedInDocument = true;
        try { sessionStorage.setItem(contactPlayedKey, '1'); } catch { /* A denied write only affects revisits. */ }
        controller.start({ play: autoplay.current });
      } else if (boot && !runStarted.current) {
        controller.finish();
      }
    });
    return () => {
      cancelAnimationFrame(startFrame);
      controller.dispose();
      engine.current = null;
    };
  }, [boot, layer, onDraftDone, root, sky.motion]);

  function skip() { engine.current?.finish({ fade: true }); }
  function rebuild() {
    setLogs([]);
    engine.current?.start({ rebuild: true, play: autoplay.current });
  }
  function changeMotion() {
    if (sky.motion) {
      engine.current?.finish();
      setLogs([]);
      setLocallyPaused(true);
    } else setLocallyPaused(false);
    sky.changePreference('paused', sky.motion);
  }

  return { boot, engine, isBuilding, logs, locallyPaused, mode, skip, rebuild, changeMotion };
}
