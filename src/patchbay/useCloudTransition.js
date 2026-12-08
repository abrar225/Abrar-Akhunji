import { useCallback, useEffect, useLayoutEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { normalizePath } from '../lib/content/urls';
import './cloud-transition.css';

const COVER_MS = 285;
const REVEAL_MS = 315;
const WARMUP_MS = 240;
const LIMIT_MS = 1850;

let shaderModule;
function getShader() {
  shaderModule ??= import('./cloudWipe').catch(() => null);
  return shaderModule;
}

function plainClick(event) {
  return !event.defaultPrevented && event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
}

function linkDestination(event) {
  const anchor = event.target.closest?.('a[href]');
  if (!anchor || anchor.closest('.version-switcher') || anchor.hasAttribute('download')
    || (anchor.target && anchor.target.toLowerCase() !== '_self')) return null;
  return anchor.href;
}

export function useCloudTransition({ sky, canvas, preloadRoute }) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const active = useRef(null);
  const graphics = useRef(null);
  const unavailable = useRef(false);

  const stop = useCallback((commitPending = false) => {
    const transition = active.current;
    if (!transition) return;
    active.current = null;
    clearTimeout(transition.warmup);
    clearTimeout(transition.hold);
    clearTimeout(transition.deadline);
    cancelAnimationFrame(transition.frame);
    transition.canvas.hidden = true;
    delete transition.canvas.dataset.phase;
    if (commitPending && !transition.committed) transition.navigate();
  }, []);

  useLayoutEffect(() => {
    if (!sky.motion) stop(true);
  }, [sky.motion, stop]);

  useEffect(() => {
    const surface = canvas.current;
    const onPop = () => stop();
    const whenHidden = () => { if (document.hidden) stop(true); };
    const contextLost = () => {
      unavailable.current = true;
      stop(true);
      graphics.current?.dispose();
      graphics.current = null;
    };
    window.addEventListener('popstate', onPop);
    document.addEventListener('visibilitychange', whenHidden);
    surface.addEventListener('webglcontextlost', contextLost);
    return () => {
      window.removeEventListener('popstate', onPop);
      document.removeEventListener('visibilitychange', whenHidden);
      surface.removeEventListener('webglcontextlost', contextLost);
      stop();
      graphics.current?.dispose();
      graphics.current = null;
    };
  }, [canvas, stop]);

  const destination = useCallback(href => {
    if (!href) return null;
    const url = new URL(href, window.location.href);
    if (url.origin !== window.location.origin || url.hash || normalizePath(url.pathname) === normalizePath(pathname)) return null;
    const preload = preloadRoute(url.pathname);
    return preload ? { href: `${url.pathname}${url.search}`, preload } : null;
  }, [pathname, preloadRoute]);

  const warm = useCallback(event => {
    const next = destination(linkDestination(event));
    if (!next) return;
    next.preload();
    if (sky.motion && !unavailable.current) void getShader();
  }, [destination, sky.motion]);

  const start = useCallback(next => {
    stop();
    const surface = canvas.current;
    const commit = () => navigate(next.href);
    if (!sky.motion || unavailable.current || document.hidden || !surface) {
      commit();
      return;
    }

    next.preload();
    const transition = { canvas: surface, navigate: commit, origin: pathname, committed: false, frame: 0 };
    active.current = transition;
    const startTime = performance.now();
    transition.deadline = setTimeout(() => stop(true), LIMIT_MS);
    transition.warmup = setTimeout(() => stop(true), WARMUP_MS);

    function animate(from, to, duration, onFinish) {
      const startAt = performance.now();
      function tick(now) {
        if (active.current !== transition) return;
        const elapsed = Math.min(1, (now - startAt) / duration);
        const eased = elapsed * elapsed * (3 - 2 * elapsed);
        try { graphics.current.paint(from + (to - from) * eased); }
        catch { stop(true); return; }
        if (elapsed < 1) transition.frame = requestAnimationFrame(tick);
        else onFinish();
      }
      transition.frame = requestAnimationFrame(tick);
    }

    transition.reveal = () => {
      if (active.current !== transition || surface.dataset.phase !== 'hold') return;
      clearTimeout(transition.hold);
      surface.dataset.phase = 'reveal';
      animate(.5, 1, REVEAL_MS, () => stop());
    };

    void getShader().then(module => {
      if (active.current !== transition) return;
      clearTimeout(transition.warmup);
      try {
        graphics.current ??= module?.createCloudWipe(surface);
        if (!graphics.current) {
          unavailable.current = true;
          stop(true);
          return;
        }
        graphics.current.prepare(surface.parentElement, surface.parentElement.dataset.skyScene);
        graphics.current.paint(0);
        surface.hidden = false;
        surface.dataset.phase = 'cover';
        animate(0, .5, COVER_MS, () => {
          surface.dataset.phase = 'hold';
          transition.committed = true;
          const remaining = Math.max(0, LIMIT_MS - REVEAL_MS - (performance.now() - startTime));
          transition.hold = setTimeout(transition.reveal, remaining);
          transition.navigate();
        });
      } catch {
        unavailable.current = true;
        stop(true);
      }
    });
  }, [canvas, navigate, pathname, sky.motion, stop]);

  const click = useCallback(event => {
    if (!plainClick(event) || !sky.motion || unavailable.current) return;
    const next = destination(linkDestination(event));
    if (!next) return;
    event.preventDefault();
    start(next);
  }, [destination, sky.motion, start]);

  const open = useCallback(href => {
    const next = destination(href);
    if (next) start(next);
    else navigate(href);
  }, [destination, navigate, start]);

  const committed = useCallback((path, failed) => {
    const transition = active.current;
    if (!transition?.committed || path === transition.origin) return;
    if (failed) stop();
    else transition.reveal();
  }, [stop]);

  return { warm, click, open, committed };
}
