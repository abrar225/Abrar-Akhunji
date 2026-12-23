import { useRef } from 'react';
import SEO from '../components/SEO';
import { PERSON_ID, absoluteUrl, aboutPath } from '../lib/content/urls.js';
import { getAllBlogs } from '../lib/blogUtils';
import portfolio from '../data/portfolio.json';
import contributions from '../data/github-contributions.json';
import AboutStage from '../patchbay/AboutStage';
import AboutChapters from '../patchbay/AboutChapters';
import { aboutDock, getAboutContent } from '../patchbay/aboutContent';
import { ChapterDock } from '../patchbay/InnerSky';
import { useAboutChapters, useAboutReveals } from '../patchbay/useAboutMotion';

const content = getAboutContent(portfolio, contributions, getAllBlogs());

export default function About({ sky, openWithCloud }) {
  const canonical = absoluteUrl(aboutPath());
  const page = useRef(null);
  const { active, hidden } = useAboutChapters(page, sky.motion);
  useAboutReveals(page, sky.motion);

  const schemas = [{
    '@context': 'https://schema.org',
    '@type': 'AboutPage',
    '@id': `${canonical}#about`,
    name: 'About Abrar Akhunji — AI/ML & Full-Stack Engineer',
    url: canonical,
    description: 'Background, engineering philosophy, education and technical journey of Abrar Akhunji, an AI and full-stack engineer in Ahmedabad, India.',
    mainEntity: { '@id': PERSON_ID },
  }, {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://abrarakhunji.com/' },
      { '@type': 'ListItem', position: 2, name: 'About', item: canonical },
    ],
  }];

  return <>
    <SEO
      title="About Abrar Akhunji | AI & Full-Stack Engineer"
      description="Learn about Abrar Akhunji, an AI/ML and full-stack software engineer based in Ahmedabad, India. Background, education, philosophy and technical expertise."
      path={aboutPath()}
      schema={schemas}
      keywords={['About Abrar Akhunji', 'AI engineer Ahmedabad', 'ML developer India', 'software engineer biography']}
    />
    <main className="air-page" ref={page} data-stacked={sky.motion || undefined}>
      <AboutStage sky={sky} cards={content.orbit} openWithCloud={openWithCloud} />
      <AboutChapters content={content} motion={sky.motion} />
      <ChapterDock label="About page sections" chapters={aboutDock} active={active} hidden={hidden} />
    </main>
  </>;
}
