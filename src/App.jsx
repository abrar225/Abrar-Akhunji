import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useRef } from 'react';
import { matchPath, matchRoutes, Route, Routes, useLocation, useNavigationType } from 'react-router-dom';
import ErrorBoundary from './components/ErrorBoundary';
import Home from './pages/Home';
import NotFound from './pages/NotFound';
import { PatchFooter, PatchHeader, PatchStatus } from './patchbay/Chrome';
import { useRouteArrival } from './patchbay/useRouteArrival';
import { useSkyExperience } from './patchbay/useSkyExperience';
import { useCloudTransition } from './patchbay/useCloudTransition';
import './patchbay/sky-palette.css';
const PortfolioMotion = lazy(() => import('./patchbay/PortfolioMotion'));

function lazyPage(path, load) {
  let promise;
  const preload = () => (promise ??= load());
  return { path, Page: lazy(preload), preload };
}

const pages = [
  { path: '/', Page: Home },
  lazyPage('/about', () => import('./pages/About')),
  lazyPage('/contact', () => import('./pages/Contact')),
  lazyPage('/setup', () => import('./pages/Setup')),
  lazyPage('/terms', () => import('./pages/Terms')),
  lazyPage('/privacy', () => import('./pages/Privacy')),
  lazyPage('/blog', () => import('./pages/BlogList')),
  lazyPage('/blog/:slug', () => import('./pages/BlogPost')),
  lazyPage('/hire', () => import('./pages/Hire')),
  lazyPage('/work', () => import('./pages/Work')),
  lazyPage('/work/:slug', () => import('./pages/CaseStudy')),
  { path: '/404.html', Page: NotFound },
  { path: '*', Page: NotFound },
];

function preloadRoute(pathname) {
  const match = matchRoutes(pages, pathname, import.meta.env.BASE_URL)?.[0];
  if (!match || match.route.path === '*') return null;
  return () => {
    void match.route.preload?.().catch(() => {});
    if (match.route.path === '/blog/:slug') {
      void import('./lib/blogUtils').then(({ preloadBlog }) => preloadBlog(match.params.slug)).catch(() => {});
    }
  };
}

function RouteReady({ children, pathname, committed, failed = false }) {
  useLayoutEffect(() => { committed?.(pathname, failed); }, [pathname, committed, failed]);
  return <div>{children}</div>;
}

export default function App({ initialRoute }) {
  const location = useLocation();
  const type = useNavigationType();
  const sky = useSkyExperience();
  const content = useRef(null);
  const cloudCanvas = useRef(null);
  const page = location.pathname.replace(/\/$/, '') || '/';
  const immersive = page === '/setup';
  const cloud = useCloudTransition({ sky, canvas: cloudCanvas, preloadRoute });
  const { committed } = cloud;
  const waitsForArticle = Boolean(matchPath('/blog/:slug', location.pathname));
  const articleReady = useCallback(failed => committed(location.pathname, failed), [committed, location.pathname]);
  useRouteArrival(location, type, content);

  useEffect(() => {
    const themeColor = document.querySelector('meta[name="theme-color"]');
    if (themeColor) themeColor.content = immersive ? '#0a1426' : getComputedStyle(content.current).getPropertyValue('--home-paper').trim();
  }, [sky.scene, immersive]);

  return (
    <div className="patch-shell" data-portfolio-version="v5" data-immersive={immersive ? 'setup' : undefined} data-sky-scene={sky.scene} data-sky-mode={sky.mode}
      data-sky-season={sky.season.toLowerCase()}
      data-sky-motion={sky.motion ? 'on' : 'off'} onClickCapture={cloud.click} onFocusCapture={cloud.warm}
      onPointerOver={event => { if (event.pointerType === 'mouse') cloud.warm(event); }}
      onPointerDown={event => { if (event.pointerType !== 'mouse') cloud.warm(event); }}>
      {!immersive && <a className="patch-skip" href="#route-content">Skip to content</a>}
      {!immersive && <PatchHeader />}
      <div id="route-content" className="patch-route" tabIndex={-1} ref={content}>
        <ErrorBoundary key={page} fallback={props => (
          <RouteReady pathname={location.pathname} committed={committed} failed><PatchStatus {...props} /></RouteReady>
        )}>
          <Suspense fallback={<PatchStatus />}>
            <RouteReady pathname={location.pathname} committed={waitsForArticle ? undefined : committed}>
              <Routes>
                {pages.map(({ path, Page }) => {
                  const RoutePage = path === initialRoute?.path ? initialRoute.Page : Page;
                  return <Route key={path} path={path} element={<RoutePage key={path === '/blog/:slug' ? page : path} initialPost={initialRoute?.post} sky={sky} openWithCloud={cloud.open} onRouteReady={articleReady} />} />;
                })}
              </Routes>
            </RouteReady>
          </Suspense>
        </ErrorBoundary>
      </div>
      {!immersive && <PatchFooter motion={sky.motion} />}
      <canvas className="cloud-transition" ref={cloudCanvas} hidden aria-hidden="true" />
      {sky.motion && !immersive && <Suspense fallback={null}><PortfolioMotion /></Suspense>}
    </div>
  );
}
