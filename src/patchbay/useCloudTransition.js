import { useCallback, useLayoutEffect, useRef } from 'react';
import { useLocation, useNavigate, useNavigationType } from 'react-router-dom';
import { normalizePath } from '../lib/content/urls';
import { createCloudWipe, depart } from './cloudWipe';
import './cloud-transition.css';

function link(event) {
  const anchor = event.target.closest?.('a[href]');
  if (!anchor || anchor.hasAttribute('download') || (anchor.target && anchor.target.toLowerCase() !== '_self')) return;
  return anchor;
}

export function useCloudTransition({ sky, canvas, preloadRoute }) {
  const { pathname, search } = useLocation();
  const navigationType = useNavigationType();
  const navigate = useNavigate();
  const wipe = useRef(null);
  const previous = useRef(pathname);

  useLayoutEffect(() => {
    const surface = canvas.current;
    const effect = createCloudWipe(surface, () => surface.parentElement.dataset.skyMotion === 'on');
    wipe.current = effect;
    return () => { effect.dispose(); wipe.current = null; };
  }, [canvas]);

  useLayoutEffect(() => {
    if (!sky.motion) wipe.current.stop(true);
    if (previous.current !== pathname && navigationType === 'POP') wipe.current.enter();
    previous.current = pathname;
  }, [pathname, navigationType, sky.motion]);

  const destination = useCallback(href => {
    if (!href) return;
    const url = new URL(href, window.location.href);
    if (url.origin !== window.location.origin || normalizePath(url.pathname) === normalizePath(pathname)) return;
    const preload = preloadRoute(url.pathname);
    if (!preload) return;
    const fromIndex = normalizePath(pathname) === '/blog/' && url.pathname.startsWith('/blog/');
    return {
      href: url.pathname + url.search + url.hash,
      state: fromIndex ? { archive: '/blog/' + search } : null,
      preload,
    };
  }, [pathname, search, preloadRoute]);

  const warm = useCallback(event => {
    destination(link(event)?.href)?.preload();
  }, [destination]);

  const start = useCallback(next => {
    next.preload();
    wipe.current.cover(() => navigate(next.href, { state: next.state }));
  }, [navigate]);

  const click = useCallback(event => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey ||
        event.shiftKey || event.altKey || !sky.motion) return;
    const anchor = link(event);
    if (!anchor || anchor.closest('[data-pan-click]')) return;
    if (anchor.origin === window.location.origin && anchor.pathname.startsWith('/versions/') && anchor.closest('.patch-drawer-versions, .patch-footer')) {
      event.preventDefault();
      const href = anchor.href;
      wipe.current.cover(() => depart(href));
      return;
    }
    const next = destination(anchor.href);
    if (!next) return;
    // Let the setup links retain React Router state and handle their own transition.
    if (normalizePath(anchor.pathname) === '/setup/' || normalizePath(pathname) === '/setup/') return;
    event.preventDefault();
    if (anchor.hasAttribute('data-reader-back')) wipe.current.cover(() => navigate(-1));
    else start(next);
  }, [destination, navigate, pathname, sky.motion, start]);

  const open = useCallback(href => {
    const next = destination(href);
    if (next) start(next);
    else navigate(href);
  }, [destination, navigate, start]);

  const committed = useCallback((path, failed) => {
    if (failed) wipe.current?.stop();
    else wipe.current?.reveal();
  }, []);

  return { warm, click, open, committed };
}
