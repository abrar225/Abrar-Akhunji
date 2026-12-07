import { useEffect } from 'react';

export function useHomeMotion(home, enabled) {
  useEffect(() => {
    if (!enabled) return;
    const root = home.current;
    const reveal = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.dataset.arrived = '';
        reveal.unobserve(entry.target);
      }
    }, { threshold: .12 });

    root.querySelectorAll('[data-home-reveal]:not([data-arrived])').forEach(item => reveal.observe(item));

    return () => reveal.disconnect();
  }, [home, enabled]);
}
