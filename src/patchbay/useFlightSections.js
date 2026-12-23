import { useEffect, useState } from 'react';
import { flightSections } from './flightContent';

export function useFlightSections(page, motion) {
  const [active, setActive] = useState(flightSections[0][0]);
  const [hidden, setHidden] = useState(true);

  useEffect(() => {
    const root = page.current;
    const footer = document.getElementById('playground');
    const takeoff = root.querySelector('#take-off');
    const dock = root.querySelector('.flight-dock');
    const sections = flightSections.map(([id]) => root.querySelector(`#${id}`));

    function updateDock() {
      const footerTop = footer?.getBoundingClientRect().top ?? Infinity;
      setHidden(sections[0].getBoundingClientRect().top > innerHeight * .7 || footerTop < innerHeight);
    }

    let trackSections;
    let trackStart;
    function observeDock() {
      trackSections?.disconnect();
      trackStart?.disconnect();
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
      trackStart = new IntersectionObserver(updateDock, { rootMargin: `0px 0px ${-height * .3}px 0px` });
      trackStart.observe(sections[0]);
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

    return () => {
      trackSections.disconnect();
      trackStart.disconnect();
      trackFooter.disconnect();
      window.removeEventListener('resize', observeDock);
      root.removeEventListener('focusin', revealFocus);
    };
  }, [page]);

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
