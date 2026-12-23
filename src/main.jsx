import { lazy, StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import './patchbay/base.css'
import './patchbay/system.css'
import './patchbay/interior.css'
import './patchbay/case-study.css'
import './patchbay/blog.css'
import './patchbay/about.css'
import './patchbay/hire.css'
import './patchbay/contact.css'
import './patchbay/motion.css'
import './patchbay/work.css'
import App from './App.jsx'
import { matchPage, pageLoaders } from './routes'

import { BrowserRouter } from 'react-router-dom';
import { HelmetProvider } from 'react-helmet-async';

const Agentation = import.meta.env.DEV
  ? lazy(() => import('agentation').then(({ Agentation }) => ({ default: Agentation })))
  : null;

const root = document.getElementById('root');

function mount(initialRoute) {
  createRoot(root).render(
    <StrictMode>
      <HelmetProvider>
        <BrowserRouter basename={import.meta.env.BASE_URL}>
          <App initialRoute={initialRoute} />
          {Agentation && <Suspense fallback={null}><Agentation /></Suspense>}
        </BrowserRouter>
      </HelmetProvider>
    </StrictMode>,
  );
}

// Leave pre-rendered pages on screen until their route is ready for the first paint.
async function boot() {
  const pathname = location.pathname.slice(import.meta.env.BASE_URL.length - 1);
  const route = matchPage(pathname);
  if (!route) return mount();
  const [{ default: Page }, post] = await Promise.all([
    pageLoaders[route.path](),
    route.path === '/blog/:slug'
      ? import('./lib/blogUtils').then(({ loadBlog }) => loadBlog(route.params.slug)).catch(() => null)
      : undefined,
  ]);
  mount({ path: route.path, Page, post });
}
boot().catch(()=>{
  if (!root.querySelector('.post-page,.reading-desk,.editorial-reader')) mount();
});
