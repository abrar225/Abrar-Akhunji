import { useMemo, useState } from 'react';
import { ArrowUpRight } from 'lucide-react';
import { projects, projectPath } from '../../../lib/projects';
import { caseContent, caseFacts } from '../../../patchbay/caseContent';

const filters = [
  ['All', /./],
  ['AI', /AI|VISION/],
  ['Tools', /DEVTOOL|DEVELOPER|NATIVE|LOCAL|DESKTOP/],
  ['Web & mobile', /FULL STACK|ANDROID/],
];
const status = { preview: 'In preview', released: 'Released', archived: 'Archived' };

export default function ProjectsApp({ args }) {
  const [filter, setFilter] = useState('All');
  const [chosen, setChosen] = useState(args?.slug || projects[0].slug);
  const visible = useMemo(() => {
    const [, pattern] = filters.find(([name]) => name === filter);
    return projects.filter(({ category }) => pattern.test(category));
  }, [filter]);
  const project = visible.find(({ slug }) => slug === chosen) ?? visible[0];
  const { steps, decisions, features } = caseContent(project);
  const [[, type], , [, year]] = caseFacts(project);

  return (
    <div className="gg-split">
      <aside className="gg-sidebar" aria-label="Projects">
        <div className="gg-filters" role="group" aria-label="Filter projects">
          {filters.map(([name]) => <button key={name} type="button" aria-pressed={filter === name} onClick={() => setFilter(name)}>{name}</button>)}
        </div>
        <div className="gg-side-list">
          {visible.map(({ slug, title, image }) => (
            <button key={slug} type="button" className="gg-side-item" data-active={slug === project.slug} onClick={() => setChosen(slug)}>
              <img src={image} alt="" width="46" height="34" loading="lazy" /><span>{title}</span>
            </button>
          ))}
        </div>
      </aside>

      <article className="gg-pane gg-project" key={project.slug}>
        <img className="gg-cover" src={project.image} alt={project.imageAlt} />
        <h2>{project.title}</h2>
        <p className="gg-lead">{project.summary}</p>
        <p className="gg-meta">{type}, {year}. {status[project.status] ?? 'In development'}.</p>
        <div className="gg-actions">
          {project.demo && <a className="gg-btn gg-btn-primary" href={project.demo} target="_blank" rel="noreferrer">Open it <ArrowUpRight size={15} aria-hidden="true" /></a>}
          <a className="gg-btn" target="_blank" rel="noreferrer" href={projectPath(project.slug)}>Case study</a>
          {project.github && <a className="gg-btn" href={project.github} target="_blank" rel="noreferrer">GitHub</a>}
        </div>
        <p>{project.description}</p>
        <h3>How it works</h3>
        <ol className="gg-steps">{steps.map(({ title, detail }) => <li key={title}><strong>{title}</strong>{detail && <span>{detail}</span>}</li>)}</ol>
        {decisions.length > 0 && <><h3>Decisions</h3><dl className="gg-facts">{decisions.map(({ title, detail }) => <div key={title}><dt>{title}</dt><dd>{detail}</dd></div>)}</dl></>}
        {features.length > 0 && <><h3>Features</h3><ul className="gg-bullets">{features.map((feature) => <li key={feature}>{feature}</li>)}</ul></>}
        <h3>Built with</h3>
        <p>{project.tech.join(', ')}</p>
      </article>
    </div>
  );
}
