import { matchPath } from 'react-router-dom';

export const pageLoaders = {
  '/about': () => import('./pages/About'),
  '/contact': () => import('./pages/Contact'),
  '/setup': () => import('./pages/Setup'),
  '/terms': () => import('./pages/Terms'),
  '/privacy': () => import('./pages/Privacy'),
  '/blog': () => import('./pages/BlogList'),
  '/blog/:slug': () => import('./pages/BlogPost'),
  '/hire': () => import('./pages/Hire'),
  '/work': () => import('./pages/Work'),
  '/work/:slug': () => import('./pages/CaseStudy'),
};

export function matchPage(pathname) {
  for (const path of Object.keys(pageLoaders)) {
    const match = matchPath(path, pathname);
    if (match) return { path, params: match.params };
  }
  return null;
}
