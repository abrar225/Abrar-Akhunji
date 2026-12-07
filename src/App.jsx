import { lazy, Suspense, useRef } from 'react';
import { Route, Routes, useLocation, useNavigationType } from 'react-router-dom';
import { motion } from 'framer-motion';
import ErrorBoundary from './components/ErrorBoundary';
import Home from './pages/Home';
import NotFound from './pages/NotFound';
import { PatchFooter, PatchHeader, PatchStatus } from './patchbay/Chrome';
import { useRouteArrival } from './patchbay/useRouteArrival';
import { useSkyExperience } from './patchbay/useSkyExperience';
import './patchbay/sky-palette.css';
const PortfolioMotion = lazy(() => import('./patchbay/PortfolioMotion'));

const pages = [
  ['/', Home],
  ['/about', lazy(() => import('./pages/About'))],
  ['/contact', lazy(() => import('./pages/Contact'))],
  ['/terms', lazy(() => import('./pages/Terms'))],
  ['/privacy', lazy(() => import('./pages/Privacy'))],
  ['/blog', lazy(() => import('./pages/BlogList'))],
  ['/blog/:slug', lazy(() => import('./pages/BlogPost'))],
  ['/hire', lazy(() => import('./pages/Hire'))],
  ['/work', lazy(() => import('./pages/Work'))],
  ['/work/:slug', lazy(() => import('./pages/CaseStudy'))],
  ['*', NotFound],
];

export default function App() {
  const location = useLocation();
  const type = useNavigationType();
  const sky = useSkyExperience();
  const reduce = sky.reduced;
  const content = useRef(null);
  const page = location.pathname.replace(/\/$/, '') || '/';
  useRouteArrival(location, type, content);

  return (
    <div className="patch-shell" data-portfolio-version="v5" data-sky-scene={sky.scene}
      data-sky-motion={sky.motion ? 'on' : 'off'}>
      <a className="patch-skip" href="#route-content">Skip to content</a>
      <PatchHeader />
      <div id="route-content" className="patch-route" tabIndex={-1} ref={content}>
        <ErrorBoundary key={page} fallback={(props) => <PatchStatus {...props} />}>
          <Suspense fallback={<PatchStatus />}>
            <motion.div key={page}
              initial={reduce ? false : { opacity: .82 }}
              animate={{ opacity: 1 }}
              transition={{ duration: reduce ? 0 : .24, ease: [.2,.75,.25,1] }}>
              <Routes>
                {pages.map(([path, Page]) => (
                  <Route key={path} path={path} element={path === '/' ? <Home sky={sky} /> : <Page />} />
                ))}
              </Routes>
            </motion.div>
          </Suspense>
        </ErrorBoundary>
      </div>
      <PatchFooter motion={sky.motion} />
      <Suspense fallback={null}><PortfolioMotion /></Suspense>
    </div>
  );
}
