import { useEffect, useLayoutEffect, useState } from 'react';
import { gsap, ScrollTrigger } from './scroll';

const clamp = value => Math.min(1, Math.max(0, value));

/** Stacks the chapters and reports the current one for the dock. */
export function useAboutChapters(page, motion) {
  const [state, setState] = useState({ active: 'take-off', hidden: true });

  useLayoutEffect(() => {
    const root = page.current;
    const anchors = [...root.querySelectorAll('.air-anchor')];
    const chapters = [...root.querySelectorAll('.air-chapter')];
    const footer = document.getElementById('playground');
    let frame = 0;

    function update() {
      frame = 0;
      const screen = innerHeight;
      const tops = anchors.map(anchor => anchor.getBoundingClientRect().top);
      if (motion) chapters.forEach((chapter, index) => {
        const next = tops[index + 1];
        chapter.style.setProperty('--cover', next === undefined ? 0 : clamp(1 - next / screen).toFixed(4));
      });
      const current = tops.findLastIndex(top => top <= screen * .45);
      const active = anchors[current]?.id ?? 'take-off';
      const hidden = tops[0] > screen * .3 || Boolean(footer && footer.getBoundingClientRect().top < screen - 6);
      setState(previous => previous.active === active && previous.hidden === hidden ? previous : { active, hidden });
    }

    function queue() {
      if (!frame) frame = requestAnimationFrame(update);
    }

    // A chapter taller than the screen scrolls to its end before it holds still.
    function measure() {
      for (const chapter of chapters) chapter.style.setProperty('--hold', `${Math.min(0, innerHeight - chapter.offsetHeight)}px`);
      queue();
    }

    // Focus inside a covered chapter would otherwise stay behind the one above it.
    function revealFocus(event) {
      const index = chapters.findIndex(chapter => chapter.contains(event.target));
      const next = anchors[index + 1];
      if (index < 0 || !next || !event.target.matches(':focus-visible')) return;
      const target = event.target.getBoundingClientRect();
      if (target.bottom < next.getBoundingClientRect().top - 8) return;
      const inside = target.top - chapters[index].getBoundingClientRect().top;
      window.scrollTo({ top: scrollY + anchors[index].getBoundingClientRect().top + inside - innerHeight * .4, behavior: 'instant' });
    }

    const size = new ResizeObserver(measure);
    if (motion) {
      chapters.forEach(chapter => size.observe(chapter));
      root.addEventListener('focusin', revealFocus);
      measure();
    }
    window.addEventListener('scroll', queue, { passive: true });
    window.addEventListener('resize', measure);
    update();
    return () => {
      cancelAnimationFrame(frame);
      size.disconnect();
      root.removeEventListener('focusin', revealFocus);
      window.removeEventListener('scroll', queue);
      window.removeEventListener('resize', measure);
      for (const chapter of chapters) {
        chapter.style.removeProperty('--hold');
        chapter.style.removeProperty('--cover');
      }
    };
  }, [page, motion]);

  return state;
}

export function useAboutReveals(page, motion) {
  useEffect(() => {
    if (!motion) return;
    const root = page.current;
    const context = gsap.context(() => {
      const scrub = (trigger, start, end, amount = .4) => ({ trigger, start, end, scrub: amount });
      for (const head of gsap.utils.toArray('.air-chapter-head')) {
        gsap.from(head.querySelector('h2'), { yPercent: 42, scale: .72, transformOrigin: '0% 100%', ease: 'none', scrollTrigger: scrub(head, 'top 98%', 'top 28%') });
      }
      gsap.from('.air-spans i', { scaleX: 0, ease: 'none', stagger: .5, scrollTrigger: scrub('.air-years', 'top 82%', 'bottom 62%') });
      gsap.from('.air-paper', {
        y: index => 130 + index * 50, rotation: index => [-16, 11, 19][index % 3], ease: 'power2.out', stagger: .1,
        scrollTrigger: scrub('.air-papers', 'top 96%', 'top 42%', .6),
      });
      for (const [index, job] of gsap.utils.toArray('.air-jobs li').entries()) {
        gsap.from(job.querySelector('h3'), { xPercent: index % 2 ? 16 : -16, ease: 'none', scrollTrigger: scrub(job, 'top 100%', 'top 52%') });
        gsap.fromTo(job, { '--rule': 0 }, { '--rule': 1, ease: 'none', scrollTrigger: scrub(job, 'top 98%', 'top 58%') });
      }
      for (const row of gsap.utils.toArray('.air-builds-list li')) {
        gsap.from(row, { y: 46, rotationX: -55, transformOrigin: '50% 0%', ease: 'none', scrollTrigger: scrub(row, 'top 103%', 'top 82%') });
      }
      gsap.fromTo('.air-statement span', { opacity: .28 }, { opacity: 1, ease: 'none', stagger: .08, scrollTrigger: scrub('.air-statement', 'top 84%', 'top 34%') });
      gsap.from('.air-calendar > div', { scaleY: .12, transformOrigin: '50% 100%', ease: 'back.out(1.6)', stagger: .014, scrollTrigger: scrub('.air-calendar', 'top 96%', 'top 56%', .6) });
    }, root);
    const refresh = () => ScrollTrigger.refresh();
    document.fonts.ready.then(refresh);
    return () => context.revert();
  }, [page, motion]);
}
