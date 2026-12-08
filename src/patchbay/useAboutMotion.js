import { useCallback, useEffect, useRef, useState } from 'react';

const ids = ['take-off', 'experience', 'papers', 'now'];
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const pageTop = element => element.getBoundingClientRect().top + window.scrollY;

export function useAboutMotion(page, motion) {
  const positions = useRef([]);
  const [deck, setDeck] = useState({ section: 'take-off', year: 2020, atFooter: false });

  const visitYear = useCallback(year => {
    const marks = positions.current;
    const right = marks.findIndex(mark => mark.year > year);
    if (right < 1) return;
    const start = marks[right - 1];
    const end = marks[right];
    const fraction = (year - start.year) / (end.year - start.year);
    window.scrollTo({ top: start.top + (end.top - start.top) * fraction, behavior: motion ? 'smooth' : 'instant' });
  }, [motion]);

  useEffect(() => {
    const root = page.current;
    const sections = ids.map(id => root.querySelector(`#${id}`));
    const [hero, experience, , now] = sections;
    const cards = [...root.querySelectorAll('.climb-milestone')];
    const clouds = root.querySelector('.climb-break');
    const footer = document.getElementById('playground');
    let sectionTops, experienceBottom, cloudTop, cloudHeight, footerTop;
    let frame = 0;
    let previousScroll = window.scrollY;
    let lastTick = 0;
    let lastDeltaAt = 0;
    let lean = 0;

    function measure() {
      sectionTops = sections.map(pageTop);
      experienceBottom = sectionTops[1] + experience.offsetHeight;
      cloudTop = pageTop(clouds);
      cloudHeight = clouds.offsetHeight;
      footerTop = footer ? pageTop(footer) : Infinity;
      positions.current = cards.map(card => ({
        year: Number(card.dataset.year),
        top: pageTop(card) - Math.min(innerHeight * .33, 240),
      }));
      queue();
    }

    function update(time) {
      frame = 0;
      if (document.hidden) return;
      const scroll = window.scrollY;
      const readingLine = scroll + innerHeight * .38;
      const section = ids[sectionTops.findLastIndex(top => top <= readingLine)] ?? ids[0];
      const marks = positions.current;
      const passed = marks.findLastIndex(mark => mark.top <= scroll + 1);
      const final = marks.at(-1);
      const year = final && passed === marks.length - 1 && scroll > experienceBottom - innerHeight * .85
        ? 'Now' : marks[Math.max(0, passed)]?.year ?? 2020;
      const atFooter = footerTop < scroll + innerHeight - 6;
      setDeck(previous => previous.section === section && previous.year === year && previous.atFooter === atFooter
        ? previous : { section, year, atFooter });

      if (section === 'experience' && final) {
        const start = marks[0].top;
        const end = Math.max(final.top + 1, experienceBottom - innerHeight * .8);
        const before = marks[Math.max(0, passed)];
        const after = marks[passed + 1];
        const realYear = !after ? final.year + clamp((scroll - final.top) / (end - final.top), 0, 1)
          : passed < 0 ? before.year
            : before.year + (after.year - before.year) * clamp((scroll - before.top) / (after.top - before.top), 0, 1);
        experience.style.setProperty('--climb-year-position', `${100 - (realYear - 2020) / 7 * 100}%`);
        if (motion) experience.style.setProperty('--climb-ascent', clamp((scroll - start) * .1, -65, 250).toFixed(1) + 'px');
      }

      if (motion && scroll + innerHeight >= cloudTop && scroll <= cloudTop + cloudHeight) {
        const part = clamp((scroll + innerHeight * .62 - cloudTop) / (cloudHeight + innerHeight * .62), 0, 1);
        clouds.style.setProperty('--climb-part', part.toFixed(3));
      }

      if (motion && section === 'experience') {
        const delta = scroll - previousScroll;
        const elapsed = Math.max(16, Math.min(50, time - lastTick));
        const target = clamp(delta / elapsed * 3, -6, 6);
        if (delta) lastDeltaAt = time;
        lean += (target - lean) * (1 - Math.exp(-elapsed / 110));
        experience.style.setProperty('--climb-wobble', lean.toFixed(2) + 'deg');
        if (Math.abs(lean) > .03 && time - lastDeltaAt < 600) queue();
      } else if (lean) {
        lean = 0;
        experience.style.removeProperty('--climb-wobble');
      }
      previousScroll = scroll;
      lastTick = time;
    }

    function queue() {
      if (!frame && !document.hidden) frame = requestAnimationFrame(update);
    }

    function onVisibility() {
      cancelAnimationFrame(frame);
      frame = 0;
      previousScroll = window.scrollY;
      root.toggleAttribute('data-tab-hidden', document.hidden);
      queue();
    }

    let observer;
    if (motion) {
      observer = new IntersectionObserver(entries => {
        for (const entry of entries) {
          const target = entry.target;
          target.toggleAttribute('data-in-view', entry.isIntersecting);
          if (target !== hero && entry.isIntersecting) {
            target.setAttribute('data-seen', '');
            observer.unobserve(target);
          }
        }
      }, { threshold: .18 });
      for (const element of [hero, ...cards, now.querySelector('.climb-skills'), now.querySelector('.climb-activity')]) observer.observe(element);
    }

    const resize = new ResizeObserver(measure);
    for (const element of [...sections, root]) resize.observe(element);
    window.addEventListener('scroll', queue, { passive: true });
    window.addEventListener('resize', measure);
    document.addEventListener('visibilitychange', onVisibility);
    measure();

    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      observer?.disconnect();
      window.removeEventListener('scroll', queue);
      window.removeEventListener('resize', measure);
      document.removeEventListener('visibilitychange', onVisibility);
      experience.style.removeProperty('--climb-ascent');
      experience.style.removeProperty('--climb-wobble');
      clouds.style.removeProperty('--climb-part');
      root.removeAttribute('data-tab-hidden');
      for (const item of [hero, ...cards, ...now.querySelectorAll('[data-seen]')]) {
        item.removeAttribute('data-in-view');
        item.removeAttribute('data-seen');
      }
    };
  }, [page, motion]);

  return { ...deck, visitYear };
}
