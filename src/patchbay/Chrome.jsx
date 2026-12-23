import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { ArrowRight, ArrowUpRight, Menu, X } from 'lucide-react';
import { EMAIL, RESUME } from '../lib/projects';
import versions from '../../versions/manifest.json';
import { brandIcon, primaryLinks, siteDirectory, versionLinks } from './chromeContent';
import HomeFooter from './HomeFooter';
import './navigation.css';

function Mark() {
  return <img className="patch-mark" src={brandIcon} alt="" width="28" height="28" />;
}

export function PatchHeader() {
  const menu = useRef(null);
  const trigger = useRef(null);
  const closeButton = useRef(null);
  const progress = useRef(null);
  const pressedOutside = useRef(false);
  const [expanded, setExpanded] = useState(false);
  const location = useLocation();

  useLayoutEffect(() => {
    if (menu.current?.open) menu.current.close();
  }, [location.pathname]);

  useEffect(() => {
    const bar = progress.current;
    if (!bar || globalThis.CSS?.supports?.('animation-timeline', 'scroll()')) return;
    let frame = 0;
    const paint = () => {
      frame = 0;
      const total = document.documentElement.scrollHeight - window.innerHeight;
      const ratio = total > 0 ? Math.min(1, Math.max(0, window.scrollY / total)) : 0;
      bar.style.transform = `scaleX(${ratio})`;
    };
    const queue = () => { if (!frame) frame = requestAnimationFrame(paint); };
    paint();
    window.addEventListener('scroll', queue, { passive: true });
    window.addEventListener('resize', queue, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', queue);
      window.removeEventListener('resize', queue);
    };
  }, [location.pathname]);

  function closeMenu() {
    menu.current.close();
    setExpanded(false);
  }

  return (
    <header className="patch-header">
      <div className="patch-header-inner">
        <Link to="/" className="patch-brand" aria-label="Abrar Akhunji, home"><Mark /></Link>
        <nav className="patch-primary" aria-label="Primary">
          {primaryLinks.map(([name, url]) => <NavLink to={url} key={url}>{name}</NavLink>)}
        </nav>
        <div className="patch-header-actions patch-nav-controls">
          <button type="button" className="patch-menu-button" ref={trigger} aria-label="Open menu" aria-haspopup="dialog" aria-controls="patch-menu" aria-expanded={expanded} onClick={() => {
            trigger.current.focus({ preventScroll: true });
            pressedOutside.current = false;
            menu.current.showModal();
            closeButton.current.focus({ preventScroll: true });
            setExpanded(true);
          }}>
            <Menu size={17} aria-hidden="true" /><span>Menu</span>
          </button>
        </div>
        <span aria-hidden="true" className="patch-scroll-progress" ref={progress} />
      </div>
      <dialog className="patch-menu" id="patch-menu" ref={menu} aria-label="Portfolio menu"
        onCancel={event => { event.preventDefault(); closeMenu(); }}
        onClose={event => {
          if (event.currentTarget.open) return;
          setExpanded(false);
          if (document.activeElement === document.body) trigger.current?.focus({ preventScroll: true });
        }}
        onPointerDown={event => { pressedOutside.current = event.target === event.currentTarget; }}
        onClick={event => {
          if (pressedOutside.current && event.target === event.currentTarget) closeMenu();
          pressedOutside.current = false;
        }}>
        <div className="patch-drawer">
          <div className="patch-drawer-layer patch-drawer-layer-lilac" aria-hidden="true" />
          <div className="patch-drawer-layer patch-drawer-layer-pink" aria-hidden="true" />
          <div className="patch-drawer-glass" onClick={event => {
            if (event.target.closest('a[href]') && event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) closeMenu();
          }}>
            <div className="patch-menu-head">
              <Link to="/" className="patch-brand" aria-label="Abrar Akhunji, home"><Mark /><span>abrar.</span></Link>
              <div className="patch-nav-controls">
                <button type="button" className="patch-menu-button patch-close" ref={closeButton} onClick={closeMenu} aria-label="Close menu">
                  <X size={17} aria-hidden="true" /><span>Close</span>
                </button>
              </div>
            </div>
            <div className="patch-drawer-content">
              <nav className="patch-drawer-nav" aria-label="Site directory">
                <NavLink to="/" end>Home <ArrowRight size={21} aria-hidden="true" /></NavLink>
                {siteDirectory.map(([name, url]) => <NavLink to={url} key={url}>{name} <ArrowRight size={21} aria-hidden="true" /></NavLink>)}
              </nav>
              <nav className="patch-drawer-elsewhere" aria-label="Links and profiles">
                <a href={RESUME}>Résumé <ArrowUpRight size={16} aria-hidden="true" /></a>
                <a href="https://github.com/abrar225">GitHub <ArrowUpRight size={16} aria-hidden="true" /></a>
                <a href="https://www.linkedin.com/in/abrar-akhunji/">LinkedIn <ArrowUpRight size={16} aria-hidden="true" /></a>
                <a className="patch-drawer-email" href={`mailto:${EMAIL}`}>{EMAIL} <ArrowUpRight size={16} aria-hidden="true" /></a>
              </nav>
              <nav className="patch-drawer-versions" aria-label="Portfolio versions">
                <p>Site versions</p>
                <ul>{versionLinks(versions).map(({ label, url, current }) => <li key={url}>
                  <a href={url} aria-current={current ? 'true' : undefined}>{label}</a>
                </li>)}</ul>
              </nav>
            </div>
          </div>
        </div>
      </dialog>
    </header>
  );
}

export function PatchFooter({ motion }) {
  return <HomeFooter motion={motion} mark={<Mark />} />;
}

export function PatchStatus({ error, reset }) {
  return <div className="patch-wide patch-status" role={error ? 'alert' : 'status'}>
    <Mark />
    {error ? <><h1>This page couldn’t open.</h1><p>Refresh to reconnect, or return to the portfolio.</p><button onClick={reset}>Try again</button> <Link to="/">Home</Link></> : <p>Opening page…</p>}
  </div>;
}
