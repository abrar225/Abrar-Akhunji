import { useRef, useLayoutEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowUpRight, X } from 'lucide-react';
import portfolio from '../data/portfolio.json';
import activity from '../data/github-contributions.json';
import DeskObjects from './DeskObjects';
import { deskRecords, homeSnapshots } from './homeContent';
import './sky-about.css';
import './desk-dialog.css';

const snapshots = homeSnapshots(portfolio.projects);
const records = deskRecords(portfolio, activity);
const recent = records.find(group => group.id === 'projects').items.slice(0, 4);

function Entries({items}) {
  return <ul className="desk-entries">{items.map(({ title, date, desc, driveLink, href }, index) => {
    const body = <>
      {date && <span className="desk-date">{date}</span>}
      <strong>{title}</strong><p>{desc}</p>
      {(driveLink || href) && <ArrowUpRight size={18} aria-hidden="true"/>}
    </>;
    return <li key={title} style={{'--row': index}}>
      {href ? <Link to={href}>{body}</Link> : driveLink ?
        <a href={driveLink} target="_blank" rel="noreferrer">{body}</a> : <div>{body}</div>}
    </li>;
  })}</ul>;
}

function Panel({group, animated, close}) {
  const dialog = useRef(null);
  const { id, title, items, bars, url } = group;
  const closing = useRef(false);
  const outside = useRef(false);
  function dismiss() {
    const el = dialog.current;
    if (closing.current) return;
    closing.current = true;
    if (!animated || !el.animate) return close();
    const exit = el.animate([
      { opacity: 0, transform: 'translateY(12px) scale(.97)' },
    ], { duration: 150, easing: 'ease-in', fill: 'forwards' });
    exit.onfinish = () => { if (el.open) close(); };
  }
  useLayoutEffect(() => {
    const el = dialog.current;
    el.showModal();
    const trigger = document.querySelector('.desk-object[data-object="' + id + '"]');
    return () => {
      el.close();
      trigger?.focus({ preventScroll: true });
    };
  }, [id]);
  return <dialog className="desk-pop" data-panel={id} ref={dialog} aria-labelledby="desk-title" data-lenis-prevent=""
    onCancel={e=>{ e.preventDefault(); dismiss(); }}
    onPointerDown={e=>{ outside.current=e.target===dialog.current; }}
    onClick={e=>{ if(outside.current && e.target===dialog.current) dismiss(); }}>
    <div className="desk-paper">
      <header><h3 id="desk-title">{title}</h3>
        <button type="button" onClick={dismiss} aria-label="Close panel" autoFocus><X size={20}/></button>
      </header>
      <div className="desk-scroll" tabIndex={0}>
        {bars && <div className="desk-weeks" data-arrived="" aria-hidden="true">
          {bars.map((size, i) => <i key={i} style={{height:size+'%', '--week': i}}/>)}
        </div>}
        <Entries items={items}/>
        {url && <><a className="home-text-link" href={url} target="_blank" rel="noreferrer">GitHub activity <ArrowUpRight size={16}/></a>
          <h4>Recent projects</h4><Entries items={recent}/></>}
      </div>
    </div>
  </dialog>;
}

export default function HomeAbout({ animated }) {
  const {search, hash, state} = useLocation();
  const navigate = useNavigate();
  const group = records.find(item => item.id !== 'projects' && item.id !== 'tools' && hash === '#' + item.id);
  function close() {
    if (state?.desk) navigate(-1);
    else navigate({ search, hash:'#about-me' }, {replace:true});
  }
  return <section id="about-me" className="home-chapter home-about" aria-labelledby="home-about-title" tabIndex={-1}>
    <div className="about-sky" aria-hidden="true" />
    <DeskObjects search={search} snapshots={snapshots} count={portfolio.projects.length} animated={animated} />
    {group && <Panel key={group.id} group={group} animated={animated} close={close}/>}
  </section>;
}
