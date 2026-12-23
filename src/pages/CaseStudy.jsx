import { useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowUpRight, Maximize, X } from 'lucide-react';
import SEO from '../components/SEO';
import NotFound from './NotFound';
import { findProject, projects, projectPath } from '../lib/projects';
import { caseChapters, caseContent, caseFacts, demoLabel } from '../patchbay/caseContent';
import { ChapterDock } from '../patchbay/InnerSky';
import { cloudPath } from '../patchbay/skyContent';
import { useCaseChapter, useCaseMotion } from '../patchbay/useCaseMotion';

function CaseMedia({ project }) {
  const dialog = useRef(null);
  const viewport = useRef(null);
  const [detail, setDetail] = useState(false);

  function switchView() {
    setDetail(!detail);
    viewport.current.scrollTo(0, 0);
  }

  return <figure className="case-media patch-wide">
    <div className="case-screen">
      <div className="case-screen-bar" aria-hidden="true"><i /><i /><i /><span>{project.title}</span></div>
      <img src={project.image} alt={project.imageAlt} width="1200" height="750" fetchPriority="high" />
    </div>
    <figcaption>
      <span>{project.title} · product interface</span>
      <button type="button" className="case-button" onClick={() => dialog.current.showModal()} aria-haspopup="dialog">
        <Maximize size={16} aria-hidden="true" /> Look closer
      </button>
    </figcaption>
    <dialog className="case-dialog" ref={dialog} aria-label={`${project.title} interface`} onClose={() => setDetail(false)}>
      <header>
        <button type="button" className="case-button" onClick={switchView} aria-pressed={detail}>Actual size</button>
        <form method="dialog"><button className="case-button" aria-label="Close image" autoFocus><X size={18} aria-hidden="true" /></button></form>
      </header>
      {detail && <p>Swipe or use arrow keys to pan.</p>}
      <div tabIndex={0} role="region" aria-label="Product interface image" ref={viewport} data-detail={detail}>
        <img src={project.image} alt={project.imageAlt} width="1200" height="750" loading="lazy" />
      </div>
    </dialog>
  </figure>;
}

function CasePage({ project, motion }) {
  const page = useRef(null);
  const content = caseContent(project);
  const { steps, decisions, features } = content;
  const chapters = caseChapters(content);
  const { active, dockHidden } = useCaseChapter(page, chapters.map(([id]) => id));
  const step = useCaseMotion(page, motion, steps.length);
  const next = projects[(projects.indexOf(project) + 1) % projects.length];
  const url = `https://abrarakhunji.com${projectPath(project.slug)}`;
  const schema = [{
    '@context': 'https://schema.org', '@type': 'CreativeWork', name: project.title,
    description: project.summary, url, creator: { '@id': 'https://abrarakhunji.com/#person' },
  }, {
    '@context': 'https://schema.org', '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://abrarakhunji.com/' },
      { '@type': 'ListItem', position: 2, name: 'Work', item: 'https://abrarakhunji.com/work/' },
      { '@type': 'ListItem', position: 3, name: project.title, item: url },
    ],
  }];

  return <main className="patch-case" ref={page} data-motion={motion ? 'on' : 'off'}>
    <SEO title={`${project.title} — The build | Abrar Akhunji`} description={project.summary} path={projectPath(project.slug)}
      image={`/assets/build-room/og-${project.slug}.jpg`} schema={schema} />

    <header className="case-hero">
      <img className="case-cloud case-cloud-tower" src={cloudPath('tower')} width="860" height="579" alt="" decoding="async" />
      <img className="case-cloud case-cloud-bank" src={cloudPath('bank')} width="1000" height="333" alt="" decoding="async" />
      <div className="patch-wide case-hero-inner">
        <Link className="case-back" to="/work/" data-rise=""><ArrowLeft size={16} aria-hidden="true" /> All work</Link>
        <div className="case-title-mask"><h1 className="case-title">{project.title}</h1></div>
        <p className="case-deck" data-rise="">{project.summary}</p>
        <div className="case-actions" data-rise="">
          {project.demo && <a className="case-button case-button-primary" href={project.demo}>{demoLabel(project)} <ArrowUpRight size={17} aria-hidden="true" /></a>}
          {project.github && <a className="case-button" href={project.github}>Source on GitHub <ArrowUpRight size={17} aria-hidden="true" /></a>}
          {project.release && <a className="case-button" href={project.release}>Release packages <ArrowUpRight size={17} aria-hidden="true" /></a>}
        </div>
        <dl className="case-facts" data-rise="">
          {caseFacts(project).map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
        </dl>
      </div>
    </header>

    <CaseMedia project={project} />

    <div className="patch-case-body">
      <section id="problem" className="patch-wide case-section">
        <h2>The problem</h2>
        <p className="case-statement">{project.problem.split(' ').map((word, index) => <span key={index}>{word} </span>)}</p>
      </section>
      <section id="contribution" className="patch-wide case-section">
        <h2>My contribution</h2>
        <div data-case-reveal="">
          <p className="case-lead">{project.contribution}</p>
          <ul className="case-tech" aria-label="Built with">{project.tech.map(tech => <li key={tech}>{tech}</li>)}</ul>
        </div>
      </section>

      <section id="architecture" className="case-architecture" style={{ '--case-steps': steps.length }}>
        <div className="case-stage">
          <div className="patch-wide">
            <h2>How it works</h2>
            <ol className="case-flow" style={{ '--case-step': step }}>
              {steps.map(({ title, detail }, index) => <li key={title} data-reached={index <= step} data-current={motion && index === step}>
                <i aria-hidden="true" /><h3>{title}</h3>{detail && <p>{detail}</p>}
              </li>)}
            </ol>
          </div>
        </div>
      </section>

      {project.media && <section className="patch-wide case-section">
        <h2>See it work</h2>
        <div data-case-reveal="">
          <video controls preload="none" poster={project.image} aria-label={`${project.title} interface tour`}>
            <source src={project.media.webm} type="video/webm" /><source src={project.media.mp4} type="video/mp4" />
            <track kind="captions" src={project.media.captions} srcLang="en" label="English" default />
          </video>
          <p>Interface tour assembled from actual screenshots.</p>
        </div>
      </section>}

      <section id="decisions" className="patch-wide case-section">
        <h2>{decisions.length ? 'Decisions' : 'What it does'}</h2>
        {decisions.length
          ? <div className="case-decisions">{decisions.map(({ title, detail }) => <article key={title} data-case-reveal=""><h3>{title}</h3><p>{detail}</p></article>)}</div>
          : <ul className="case-features">{features.map(feature => <li key={feature} data-case-reveal="">{feature}</li>)}</ul>}
      </section>

      <section id="delivery" className="patch-wide case-section">
        <h2>Proof</h2>
        <ul className="case-proof">
          {project.evidence.map(({ label, url: href, detail }) => <li key={label} data-case-reveal="">
            <h3>{href ? <a href={href} target="_blank" rel="noreferrer">{label} <ArrowUpRight size={20} aria-hidden="true" /></a> : label}</h3><p>{detail}</p>
          </li>)}
        </ul>
      </section>
      <section id="limitations" className="patch-wide case-section">
        <h2>Limits</h2>
        <ul className="case-limits" data-case-reveal="">{project.limitations.map(item => <li key={item}>{item}</li>)}</ul>
      </section>
    </div>

    <Link className="case-next" to={projectPath(next.slug)}>
      <span className="patch-wide case-next-inner">
        <span className="case-next-copy"><small>Next project</small><strong>{next.title}</strong><span>{next.summary}</span></span>
        <img src={next.image} alt="" width="640" height="400" loading="lazy" decoding="async" />
      </span>
    </Link>

    <ChapterDock label="Case study sections" chapters={chapters} active={active} hidden={dockHidden} />
  </main>;
}

export default function CaseStudy({ sky }) {
  const { slug } = useParams();
  const project = findProject(slug);
  if (!project) return <NotFound />;
  return <CasePage key={slug} project={project} motion={sky.motion} />;
}
