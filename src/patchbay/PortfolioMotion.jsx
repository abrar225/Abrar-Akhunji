import { useEffect } from 'react';
import Lenis from 'lenis';
import { mountCursor } from './cursor';
import { gsap, ScrollTrigger } from './scroll';

export default function PortfolioMotion() {
  useEffect(() => {
    const media = gsap.matchMedia();
    media.add('(min-width: 751px) and (pointer: fine) and (hover: hover) and (prefers-reduced-motion: no-preference)', () => {
      const lenis = new Lenis({
        autoRaf: false,
        lerp: .16,
        prevent: node => Boolean(node.closest('dialog, [data-detail="true"]')),
      });
      const unsubscribe = lenis.on('scroll', ScrollTrigger.update);
      const tick = time => lenis.raf(time * 1000);
      gsap.ticker.add(tick);

      const removeCursor = mountCursor();
      return () => {
        unsubscribe();
        gsap.ticker.remove(tick);
        lenis.destroy();
        removeCursor();
      };
    });
    return () => media.revert();
  }, []);

  return null;
}
