import { useEffect, useLayoutEffect, useState } from 'react';
import { gsap, ScrollTrigger } from './scroll';

export function useCaseChapter(page, ids) {
  const [active, setActive] = useState(ids[0]);
  const [started, setStarted] = useState(false);
  const [atEnd, setAtEnd] = useState(false);
  const key = ids.join();

  useEffect(() => {
    const sections = key.split(',').map(id => page.current.querySelector(`#${id}`));
    const chapters = new IntersectionObserver(entries => {
      for (const { isIntersecting, target } of entries) if (isIntersecting) setActive(target.id);
    }, { rootMargin: '-45% 0px -54%' });
    sections.forEach(section => chapters.observe(section));
    const start = new IntersectionObserver(([entry]) =>
      setStarted(entry.isIntersecting || entry.boundingClientRect.top < 0), { rootMargin: '0px 0px -30%' });
    start.observe(sections[0]);
    const end = new IntersectionObserver(([entry]) =>
      setAtEnd(entry.isIntersecting || entry.boundingClientRect.top < 0));
    end.observe(page.current.querySelector('.case-next'));
    return () => { chapters.disconnect(); start.disconnect(); end.disconnect(); };
  }, [page, key]);

  return { active, dockHidden: !started || atEnd };
}

export function useCaseMotion(page, enabled, stepCount) {
  const [step, setStep] = useState(0);

  useLayoutEffect(() => {
    if (!enabled) return;
    const root = page.current;
    const context = gsap.context(() => {
      gsap.from('.case-title', { yPercent: 105, duration: .9, ease: 'expo.out' });
      gsap.from('.case-hero [data-rise]', { y: 26, autoAlpha: 0, duration: .7, ease: 'power3.out', stagger: .07, delay: .12 });
      gsap.to('.case-hero .case-cloud', {
        yPercent: index => [-55, -28][index], ease: 'none',
        scrollTrigger: { trigger: '.case-hero', start: 'top top', end: 'bottom top', scrub: true },
      });
      gsap.fromTo('.case-screen', { rotateX: 17, scale: .9 }, {
        rotateX: 0, scale: 1, ease: 'none',
        scrollTrigger: { trigger: '.case-media', start: 'top 92%', end: 'top 22%', scrub: .5 },
      });
      gsap.fromTo('.case-statement span', { opacity: .22 }, {
        opacity: 1, ease: 'none', stagger: .08,
        scrollTrigger: { trigger: '.case-statement', start: 'top 82%', end: 'bottom 48%', scrub: .4 },
      });
      for (const item of gsap.utils.toArray('[data-case-reveal]')) {
        gsap.from(item, { y: 44, autoAlpha: 0, duration: .75, ease: 'power3.out', scrollTrigger: { trigger: item, start: 'top 88%' } });
      }
      ScrollTrigger.create({
        trigger: '.case-architecture',
        start: () => root.querySelector('.case-stage').offsetHeight < root.querySelector('.case-architecture').offsetHeight ? 'top top' : 'top 62%',
        end: () => root.querySelector('.case-stage').offsetHeight < root.querySelector('.case-architecture').offsetHeight ? 'bottom bottom' : 'bottom 58%',
        invalidateOnRefresh: true,
        onUpdate: ({ progress }) => setStep(Math.min(stepCount - 1, Math.floor(progress * stepCount))),
      });
    }, root);
    return () => context.revert();
  }, [page, enabled, stepCount]);

  return enabled ? step : stepCount - 1;
}
