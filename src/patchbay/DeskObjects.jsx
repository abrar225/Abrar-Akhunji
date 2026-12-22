import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Link } from 'react-router-dom';
import { ArrowUpRight, ArrowDownRight, LayoutGrid, Shuffle, Star, GraduationCap, MapPin } from 'lucide-react';
import { homeAboutGreeting, homeAboutName, homeAboutRole, homeAboutLocation, homePortrait } from './homeContent';
import './desk-objects.css';

const ObjectLink = motion.create(Link);

function Photo() {
  return <span className="desk-photo about-portrait">
    <span className="about-portrait-frame" data-home-reveal="">
      <img {...homePortrait} loading="lazy" decoding="async" draggable="false" />
      <span>Abrar A.</span>
    </span>
  </span>;
}

function Notebook() {
  return <span className="desk-book">
    <span className="desk-coil" />
    <GraduationCap strokeWidth={1.45} />
    <span>IT notes</span>
    <i>2020 — now</i>
    <span className="desk-pencil"/>
  </span>;
}

function Mini() {
  return <span className="desk-mini">
    <span className="mini-lid">
      <svg viewBox="0 0 100 112" fill="currentColor">
        <path d="M50 27C49 14 58 3 72 1c1 12-10 26-22 26Zm0 7C34 30 29 24 16 32-6 46 4 83 18 101c12 16 18 3 32 3 14 0 20 12 31-2 7-8 12-19 14-25-23-8-25-33-6-43-13-15-29-4-39 0Z"/>
      </svg>
    </span>
    <span className="mini-ports"><i/><i/><i/><i/></span>
  </span>;
}

function Folder({ snapshots, count }) {
  return <span className="desk-folder">
    {snapshots.map(({ src }) => <img key={src} src={src} alt="" loading="lazy" draggable="false" />)}
    <span className="folder-flap"><b>{count}</b><i>projects</i></span>
  </span>;
}

function Medal() {
  return <span className="desk-prize">
    <i/><i/>
    <span className="desk-rosette"><span><Star strokeWidth={1.1} fill="currentColor" /></span></span>
  </span>;
}

function Diploma() {
  return <span className="desk-diploma">
    <span className="diploma-paper">
      <span>Certificate</span><b>Abrar Akhunji</b><i/><i/><i/>
      <span className="diploma-seal">✦</span>
    </span>
    <span className="desk-clip"/>
  </span>;
}

function Disc() {
  return <span className="desk-disc"><span>git log</span><i/></span>;
}

const objects = [
  ['experience', 'Experience', Photo],
  ['education', 'Education', Notebook],
  ['achievements', 'Achievements', Medal],
  ['projects', 'Projects', Folder],
  ['tools', 'My setup', Mini],
  ['activity', 'GitHub log', Disc],
  ['certificates', 'Certificates', Diploma],
];

export default function DeskObjects({ snapshots, count, animated, search }) {
  const [tidy, setTidy] = useState(false);
  const stage = useRef(null);
  useEffect(() => {
    if (!animated) return;
    const desk = stage.current;
    let frame, x, y;
    function move() {
      frame = 0;
      const rect = desk.getBoundingClientRect();
      desk.style.setProperty('--lean-x', (x - rect.left) / rect.width - .5);
      desk.style.setProperty('--lean-y', (y - rect.top) / rect.height - .5);
    }
    function track(event) {
      if (event.pointerType !== 'mouse') return;
      x = event.clientX;
      y = event.clientY;
      if (!frame) frame = requestAnimationFrame(move);
    }
    function reset() {
      cancelAnimationFrame(frame);
      frame = 0;
      desk.style.removeProperty('--lean-x');
      desk.style.removeProperty('--lean-y');
    }
    desk.addEventListener('pointermove', track, { passive: true });
    desk.addEventListener('pointerleave', reset);
    return () => {
      reset();
      desk.removeEventListener('pointermove', track);
      desk.removeEventListener('pointerleave', reset);
    };
  }, [animated]);

  return <div ref={stage} className="desk-stage" data-layout={tidy ? 'tidy' : 'scatter'}>
    <div className="desk-table">
      <motion.header className="desk-intro" layout={animated ? 'position' : false}
        layoutDependency={tidy} transition={{duration:.78,ease:[.67,.02,.19,1]}}>
        <h2 id="home-about-title"><span>{homeAboutGreeting}</span>{' '}{homeAboutName}</h2>
        <p>{homeAboutRole}</p>
        <p><MapPin size={15} aria-hidden="true" />{homeAboutLocation}</p>
        <div className="desk-modes" role="group" aria-label="Desk layout">
          <button type="button" aria-pressed={!tidy} onClick={()=>setTidy(false)}><Shuffle/>Scatter</button>
          <button type="button" aria-pressed={tidy} onClick={()=>setTidy(true)}><LayoutGrid/>Tidy</button>
          <Link to="/about/">About<ArrowUpRight/></Link>
        </div>
      </motion.header>
      {objects.map(([id, label, Art], i) =>
        <ObjectLink to={id === 'projects' ? '/work/' : id === 'tools' ? '/setup/' : { search, hash: '#' + id }} state={id === 'projects' ? null : id === 'tools' ? { fromDesk: true } : { desk: true }} aria-label={label} className="desk-object" data-object={id} key={id}
          layout={animated} layoutDependency={tidy}
          transition={{ layout: { duration: .85, ease: [.67,.02,.19,1], delay: Math.abs(3-i)*.04 } }}
          style={{ '--sequence': i, '--depth': i%2 ? 12 : -9 }}>
          <span className="desk-turn">
            <span className="desk-art" data-home-reveal="" aria-hidden={id === 'experience' ? undefined : true}>
              <Art snapshots={snapshots} count={count}/>
            </span>
          </span>
          <span className="desk-caption">{label}<ArrowDownRight size={14} aria-hidden="true"/></span>
        </ObjectLink>)}
      <svg className="desk-trail" aria-hidden="true" viewBox="0 0 240 100" fill="none" stroke="currentColor" strokeWidth="1.7">
        <path strokeDasharray="5 5" d="M5 67C60 110 153 47 116 30S74 108 192 38"/>
        <path fill="currentColor" d="m174 25 57-19-28 49-7-20-22-10Z"/>
        <path d="m196 35 34-28" stroke="var(--home-paper)"/>
      </svg>
    </div>
  </div>;
}
