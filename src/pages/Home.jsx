import { useRef } from 'react';
import { useLocation } from 'react-router-dom';
import SEO from '../components/SEO';
import { featuredProjects } from '../lib/projects';
import HomeSections from '../patchbay/HomeSections';
import SkyHero from '../patchbay/SkyHero';
import { defaultSkyProject } from '../patchbay/skyContent';
import { useHomeMotion } from '../patchbay/useHomeMotion';
import '../patchbay/sky-home.css';

export default function Home({ sky }) {
  const location = useLocation();
  const requested = new URLSearchParams(location.search).get('project');
  const selected = featuredProjects.find(project => project.slug === requested)?.slug ?? defaultSkyProject;
  const home = useRef(null);
  useHomeMotion(home, sky.motion);

  return <main id="main-content" className="patch-home" ref={home}>
    <SEO title="Abrar Akhunji — AI & Full-Stack Engineer in Ahmedabad" description="AI and full-stack engineer in Ahmedabad. Explore local AI tools, developer software, and native products by Abrar Akhunji." path="/" image="/assets/v5/og-home.jpg" />
    <SkyHero selected={selected} skipIntro={Boolean(location.hash && location.hash !== '#home')} sky={sky} />
    <HomeSections motion={sky.motion} />
  </main>;
}
