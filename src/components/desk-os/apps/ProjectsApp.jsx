import { useMemo, useState } from 'react';
import { ArrowUpRight, Folder, Globe, Layers, Sparkles } from 'lucide-react';
import { projects, projectPath } from '../../../lib/projects';

const FILTERS = ['All', 'Featured', 'AI & Tools', 'Full Stack', 'Vision'];

function matchesFilter(project, filter) {
  if (filter === 'All') return true;
  if (filter === 'Featured') return project.featured;
  if (filter === 'AI & Tools') return /AI|DEVELOPER|NATIVE|LOCAL/i.test(project.category);
  if (filter === 'Full Stack') return /FULL STACK|ANDROID/i.test(project.category);
  if (filter === 'Vision') return /VISION|HEALTHCARE/i.test(project.category);
  return true;
}

export default function ProjectsApp({ args }) {
  const [filter, setFilter] = useState('All');
  const [selectedSlug, setSelectedSlug] = useState(args?.slug || 'knackhound');

  const visible = useMemo(() => projects.filter((project) => matchesFilter(project, filter)), [filter]);

  const activeSlug = visible.some((p) => p.slug === selectedSlug) ? selectedSlug : visible[0]?.slug;
  const project = projects.find((p) => p.slug === activeSlug) || projects[0];

  return (
    <div className="gg-split">
      <aside className="gg-sidebar" aria-label="Project categories">
        <p className="gg-side-label">Library</p>
        {FILTERS.map((name) => (
          <button
            key={name}
            type="button"
            className="gg-side-item"
            data-active={filter === name}
            onClick={() => setFilter(name)}
          >
            <span
              className="gg-side-badge"
              data-tint={name === 'Featured' ? 'amber' : name === 'AI & Tools' ? 'orange' : 'blue'}
            >
              {name === 'Featured' ? <Sparkles size={13} /> : <Folder size={13} />}
            </span>
            <span>{name}</span>
          </button>
        ))}
        <p className="gg-side-label">Builds ({visible.length})</p>
        <div className="gg-side-list">
          {visible.map((item) => (
            <button
              key={item.slug}
              type="button"
              className="gg-side-item"
              data-active={item.slug === project.slug}
              onClick={() => setSelectedSlug(item.slug)}
            >
              <span className="gg-side-dot" data-status={item.status} />
              <span className="gg-truncate">{item.title}</span>
            </button>
          ))}
        </div>
      </aside>

      <div className="gg-pane gg-projects-pane">
        <div className="gg-project-hero">
          <img src={project.image} alt={project.imageAlt} />
          <div className="gg-project-head">
            <div>
              <p className="gg-meta">
                {project.category} · {project.year} · {project.status}
              </p>
              <h2>{project.title}</h2>
              <p className="gg-lead">{project.summary}</p>
            </div>
            <div className="gg-actions">
              {project.demo && (
                <a className="gg-btn gg-btn-primary" href={project.demo} target="_blank" rel="noreferrer">
                  <Globe size={14} /> Open live
                </a>
              )}
              <a className="gg-btn" target="_blank" rel="noreferrer" href={projectPath(project.slug)}>
                Case study <ArrowUpRight size={14} />
              </a>
              {project.github && (
                <a className="gg-btn" href={project.github} target="_blank" rel="noreferrer">
                  GitHub <ArrowUpRight size={14} />
                </a>
              )}
            </div>
          </div>
        </div>

        <p className="gg-body-text">{project.description}</p>

        <div className="gg-tags">
          {project.tech.map((item) => (
            <span key={item} className="gg-tag">
              {item}
            </span>
          ))}
        </div>

        <section className="gg-section">
          <h3>
            <Layers size={14} /> Architecture layers
          </h3>
          <div className="gg-layer-grid">
            {project.layers.map((layer, index) => (
              <div key={layer.title} className="gg-card">
                <span className="gg-meta">0{index + 1}</span>
                <strong>{layer.title}</strong>
                <p>{layer.detail}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="gg-section">
          <h3>Key decisions</h3>
          <ul className="gg-bullet-list">
            {project.decisions.map((item) => (
              <li key={item.title}>
                <strong>{item.title}:</strong> {item.detail}
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
