import { lazy, StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import './patchbay/base.css'
import './patchbay/system.css'
import './patchbay/interior.css'
import './patchbay/blog.css'
import './patchbay/about.css'
import './patchbay/motion.css'
import './patchbay/work.css'
import App from './App.jsx'

import { BrowserRouter } from 'react-router-dom';
import { HelmetProvider } from 'react-helmet-async';

const Agentation = import.meta.env.DEV
  ? lazy(() => import('agentation').then(({ Agentation }) => ({ default: Agentation })))
  : null;

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <HelmetProvider>
      <BrowserRouter basename={import.meta.env.BASE_URL}>
        <App />
        {Agentation && <Suspense fallback={null}><Agentation /></Suspense>}
      </BrowserRouter>
    </HelmetProvider>
  </StrictMode>,
)
