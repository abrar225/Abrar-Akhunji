import { useEffect, useState } from 'react';
import { flightSections } from './flightContent';

export function useFlightSections(page, motion) {
  const [active, setActive] = useState(flightSections[0][0]);
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    const root = page.current;
    const landing = root.querySelector('#landing');
    const footer = document.getElementById('playground');
    const takeoff = root.querySelector('#take-off');
    const dock = root.querySelector('.flight-dock');
    const sections = flightSections.map(([id]) => root.querySelector(`#${id}`));

    function updateDock() {
      const landingTop = landing.getBoundingClientRect().top;
      const footerTop = footer?.getBoundingClientRect().top ?? Infinity;
      setHidden(landingTop <= innerHeight * .6 || footerTop < innerHeight);
    }

    let trackSections;
    let trackLanding;
    function observeDock() {
      trackSections?.disconnect();
      trackLanding?.disconnect();
      const height = window.innerHeight;
      const inReadingBand = new Set();
      // Percentage root margins are relative to the width, even on the vertical axis.
      trackSections = new IntersectionObserver(entries => {
        for (const entry of entries) {
          if (entry.isIntersecting) inReadingBand.add(entry.target);
          else inReadingBand.delete(entry.target);
        }
        const current = sections.findLast(section => inReadingBand.has(section));
        if (current) setActive(current.id);
        else if (inReadingBand.has(takeoff)) setActive(sections[0].id);
      }, { rootMargin: `${-height * .29}px 0px ${-height * .69}px 0px` });
      trackSections.observe(takeoff);
      sections.forEach(section => trackSections.observe(section));
      trackLanding = new IntersectionObserver(updateDock, { rootMargin: `0px 0px ${-height * .4}px 0px` });
      trackLanding.observe(landing);
      updateDock();
    }
    const trackFooter = new IntersectionObserver(updateDock);
    if (footer) trackFooter.observe(footer);
    observeDock();
    window.addEventListener('resize', observeDock, { passive: true });

    function revealFocus(event) {
      if (dock.hidden || dock.contains(event.target)) return;
      const bar = dock.getBoundingClientRect();
      const target = event.target.getBoundingClientRect();
      if (bar.height && target.bottom > bar.top && target.top < bar.bottom &&
        target.left < bar.right && target.right > bar.left) {
        window.scrollBy({ top: target.bottom - bar.top + 12, behavior: 'instant' });
      }
    }
    root.addEventListener('focusin', revealFocus);

    let trackEffects;
    const effects = root.querySelectorAll('.flight-hero, .flight-ticket, .flight-pass, .flight-map, .flight-landing');
    if (motion) {
      trackEffects = new IntersectionObserver(entries => {
        for (const { target, isIntersecting } of entries) {
          target.toggleAttribute('data-flight-visible', isIntersecting);
          if (isIntersecting) target.setAttribute('data-flight-seen', '');
        }
      }, { threshold: .06 });
      effects.forEach(effect => trackEffects.observe(effect));
    }

    const trackVisibility = () => root.toggleAttribute('data-flight-hidden', document.hidden);
    document.addEventListener('visibilitychange', trackVisibility);
    trackVisibility();

    return () => {
      trackSections.disconnect();
      trackLanding.disconnect();
      trackFooter.disconnect();
      trackEffects?.disconnect();
      window.removeEventListener('resize', observeDock);
      root.removeEventListener('focusin', revealFocus);
      document.removeEventListener('visibilitychange', trackVisibility);
      for (const effect of effects) effect.removeAttribute('data-flight-visible');
    };
  }, [motion, page]);

  function navigate(event, id) {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
    const target = page.current.querySelector(`#${id}`);
    const heading = target.querySelector('h2');
    event.preventDefault();
    heading.focus({ preventScroll: true });
    target.scrollIntoView({ behavior: motion ? 'smooth' : 'instant', block: 'start' });
    setActive(id);
  }

  return { active, hidden, navigate };
}
