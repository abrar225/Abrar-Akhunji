import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Pause, Play } from 'lucide-react';
import { crewSwatch } from './crewPieces';
import styles from './Contact.module.css';

const compactLog = '(max-width: 700px)';
const isCompact = () => matchMedia(compactLog).matches;

function listenForCompact(change) {
  const media = matchMedia(compactLog);
  media.addEventListener('change', change);
  return () => media.removeEventListener('change', change);
}

export function CrewBlock({ as: Tag = 'div', order, name, code, kind = 'lines', agent, className, boot, children }) {
  return <Tag className={className} data-block="" data-order={order} data-name={name} data-code={code}
    data-kind={kind} data-agent={agent} data-state={boot ? 'empty' : undefined}>
    <div className="fill">{children}</div>
  </Tag>;
}

export function TypedText({ as: Tag, children, ...props }) {
  return <Tag data-crew-type="" {...props}><span data-crew-text="">{children}</span></Tag>;
}

function logTime(elapsed) {
  const seconds = Math.floor(elapsed / 1000);
  return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
}

export function CrewControls({ crew, sky }) {
  const hud = useRef(null);
  const rebuild = useRef(null);
  const compact = useSyncExternalStore(listenForCompact, isCompact, () => false);
  const [footerVisible, setFooterVisible] = useState(false);
  const [logEnding, setLogEnding] = useState(false);
  const [logShown, setLogShown] = useState(false);

  useEffect(() => {
    const footer = document.querySelector('.patch-footer');
    if (!footer) return;
    const observer = new IntersectionObserver(([entry]) => setFooterVisible(entry.isIntersecting));
    observer.observe(footer);
    return () => observer.disconnect();
  }, []);

  const lastLog = crew.logs.at(-1);
  useEffect(() => {
    if (!lastLog) return;
    // Start visible on each new line, then leave the last completed steps briefly on screen.
    const appear = setTimeout(() => { setLogShown(true); setLogEnding(false); }, 0);
    const ending = setTimeout(() => setLogEnding(true), 4000);
    const leave = setTimeout(() => setLogShown(false), 4500);
    return () => { clearTimeout(appear); clearTimeout(ending); clearTimeout(leave); };
  }, [lastLog]);

  useEffect(() => {
    function keepFocusedControlVisible(event) {
      const target = event.target;
      if (!target.matches('.crew-main :is(a, button)')) return;
      let lift = 0;
      const control = target.getBoundingClientRect();
      for (const overlay of hud.current?.querySelectorAll(':scope > :not([hidden])') ?? []) {
        const cover = overlay.getBoundingClientRect();
        if (control.bottom > cover.top && control.top < cover.bottom && control.left < cover.right && control.right > cover.left) {
          lift = Math.max(lift, control.bottom - cover.top + 10);
        }
      }
      if (lift > 0) window.scrollBy({ top: lift, behavior: 'instant' });
    }
    document.addEventListener('focusin', keepFocusedControlVisible);
    return () => document.removeEventListener('focusin', keepFocusedControlVisible);
  }, []);

  if (sky.reduced || (!sky.motion && !crew.locallyPaused)) return null;
  return <div ref={hud}>
    {sky.motion && crew.logs.length > 0 && <div className={`${styles.log} ${logEnding ? styles.logFading : ''}`}
      aria-hidden="true" hidden={!logShown || footerVisible}>
      {crew.logs.slice(compact ? -2 : -4).map(({ agent, text, elapsed }, index) => {
        const [color, ink] = crewSwatch(agent);
        return <p key={index}><time>{logTime(elapsed)}</time>
          <span className={agent ? styles.agentTag : undefined} style={{ '--crew-agent-color': color, '--crew-agent-text': ink }}>{agent}</span>
          <span>{text}</span></p>;
      })}
    </div>}
    <div className={styles.controls} role="group" aria-label="Crew controls" hidden={footerVisible}>
      {sky.motion && crew.isBuilding && <button className={styles.skip} type="button" onClick={() => { crew.skip(); rebuild.current.focus({ preventScroll: true }); }}>Skip</button>}
      {sky.motion && <button type="button" ref={rebuild} onClick={crew.rebuild}>Rebuild</button>}
      <button className={styles.motion} type="button" aria-label={sky.motion ? 'Pause motion' : 'Resume motion'}
        title={sky.motion ? 'Pause motion' : 'Resume motion'} onClick={crew.changeMotion}>
        {sky.motion ? <Pause size={17} aria-hidden="true" /> : <Play size={17} aria-hidden="true" />}
      </button>
    </div>
  </div>;
}
