import { lazy, StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import './patchbay/base.css'
import './patchbay/system.css'
import './patchbay/interior.css'
import './patchbay/blog.css'
import './patchbay/about.css'
import './patchbay/hire.css'
import './patchbay/hire-process.css'
import './patchbay/contact.css'
import './patchbay/motion.css'
import './patchbay/work.css'
import App from './App.jsx'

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
  const path = location.pathname.slice(import.meta.env.BASE_URL.length).replace(/\/$/, '');
  const article = /^blog\/([^/]+)$/.exec(path);
  if (article) {
    const [{default: Page}, post] = await Promise.all([
      import('./pages/BlogPost'),
      import('./lib/blogUtils').then(({loadBlog}) => loadBlog(article[1])).catch(()=>null),
    ]);
    mount({path:'/blog/:slug', Page, post});
  } else if (path === 'blog' || path === 'contact') {
    const { default: Page } = path === 'blog' ? await import('./pages/BlogList') : await import('./pages/Contact');
    mount({path:'/'+path, Page});
  } else {
    mount();
  }
}
boot().catch(()=>{
  if (!root.querySelector('.crew-main,.reading-desk,.editorial-reader')) mount();
});
