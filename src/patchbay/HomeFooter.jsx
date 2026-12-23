import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import versions from '../../versions/manifest.json';
import { EMAIL, RESUME } from '../lib/projects';
import { footerAvailability, footerGroups, footerName, footerNameParts, footerScene, footerTitle } from './homeFooterContent';
import './sky-footer.css';

const groups = footerGroups(RESUME, versions);

function FooterLandscape({ motion }) {
  const landscape = useRef(null);

  useEffect(() => {
    if (!motion) return;
    const stage = landscape.current;
    let visible = false;
    let frame = 0;
    let pointer = 0;

    function update() {
      frame = 0;
      const { top, height } = stage.getBoundingClientRect();
      const progress = Math.max(0, Math.min(1, (innerHeight - top) / height));
      stage.style.setProperty('--horizon-progress', progress.toFixed(3));
      stage.style.setProperty('--horizon-pointer', pointer.toFixed(3));
    }

    function queue() {
      if (visible && !document.hidden && !frame) frame = requestAnimationFrame(update);
    }

    function move(event) {
      if (event.pointerType !== 'mouse') return;
      const { width, left } = stage.getBoundingClientRect();
      pointer = (event.clientX - left) / width * 2 - 1;
      queue();
    }

    function resetPointer() {
      pointer = 0;
      queue();
    }

    const view = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible) queue();
      else {
        cancelAnimationFrame(frame);
        frame = 0;
      }
    });

    view.observe(stage);
    window.addEventListener('scroll', queue, { passive: true });
    window.addEventListener('resize', queue, { passive: true });
    document.addEventListener('visibilitychange', queue);
    stage.addEventListener('pointermove', move, { passive: true });
    stage.addEventListener('pointerleave', resetPointer);

    return () => {
      view.disconnect();
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', queue);
      window.removeEventListener('resize', queue);
      document.removeEventListener('visibilitychange', queue);
      stage.removeEventListener('pointermove', move);
      stage.removeEventListener('pointerleave', resetPointer);
      stage.style.removeProperty('--horizon-progress');
      stage.style.removeProperty('--horizon-pointer');
    };
  }, [motion]);

  return <div className="footer-landscape" ref={landscape} aria-hidden="true">
    <div className="footer-celestial" />
    {footerScene.clouds.map(image => <img className="footer-cloud" key={image.src} {...image} alt="" loading="lazy" decoding="async" />)}
    <p className="footer-wordmark"><span>{footerNameParts[0]}</span>{' '}<span>{footerNameParts[1]}</span></p>
    <picture className="footer-meadow">
      <source media="(max-width: 860px)" srcSet={footerScene.smallMeadow} />
      <img {...footerScene.meadow} alt="" loading="lazy" decoding="async" />
    </picture>
    <div className="footer-rider"><img {...footerScene.rider} alt="" loading="lazy" decoding="async" /></div>
  </div>;
}

export default function HomeFooter({ motion, mark }) {
  return <footer className="patch-footer patch-home-footer" id="playground">
    <div className="patch-wide footer-directory">
      <div className="footer-contact" id="contact">
        <Link className="footer-brand" to="/" aria-label={`${footerName}, home`}>{mark}<span>{footerName}</span></Link>
        <h2>{footerTitle}</h2>
        <p>{footerAvailability}</p>
        <div className="footer-contact-actions">
          <Link className="footer-contact-cta" to="/contact/">Contact Abrar <ArrowUpRight size={16} aria-hidden="true" /></Link>
          <a className="footer-email" href={`mailto:${EMAIL}`}>{EMAIL}</a>
        </div>
      </div>
      {groups.map(({ heading, links }) => <nav key={heading} className="footer-link-group" aria-label={heading}>
        <h3>{heading}</h3>
        <ul>{links.map(([label, url]) => <li key={url}>
          {url.startsWith('/') && !url.startsWith('/versions/') ? <Link id={url === '/hire/' ? 'services' : undefined} to={url}>{label}</Link> : <a href={url}>{label}</a>}
        </li>)}</ul>
      </nav>)}
    </div>
    <FooterLandscape motion={motion} />
  </footer>;
}
