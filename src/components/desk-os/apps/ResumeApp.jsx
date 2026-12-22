import { useState } from 'react';
import { ArrowUpRight, Award, Briefcase, Cpu, GraduationCap } from 'lucide-react';
import portfolio from '../../../data/portfolio.json';
import { EMAIL, RESUME } from '../../../patchbay/chromeContent';

const SECTIONS = [
  { id: 'experience', label: 'Experience', icon: Briefcase, tint: 'blue' },
  { id: 'education', label: 'Education', icon: GraduationCap, tint: 'violet' },
  { id: 'certifications', label: 'Certs & Awards', icon: Award, tint: 'amber' },
  { id: 'skills', label: 'Skills', icon: Cpu, tint: 'cyan' },
];

export default function ResumeApp({ args }) {
  const [section, setSection] = useState(
    SECTIONS.some((s) => s.id === args?.section) ? args.section : 'experience',
  );

  return (
    <div className="gg-split">
      <aside className="gg-sidebar" aria-label="Resume sections">
        <p className="gg-side-label">Abrar Akhunji</p>
        {SECTIONS.map(({ id, label, icon: Icon, tint }) => (
          <button
            key={id}
            type="button"
            className="gg-side-item"
            data-active={section === id}
            onClick={() => setSection(id)}
          >
            <span className="gg-side-badge" data-tint={tint}>
              <Icon size={13} />
            </span>
            <span>{label}</span>
          </button>
        ))}
        <div className="gg-sidebar-footer">
          <a className="gg-btn gg-btn-primary gg-btn-block" href={RESUME} target="_blank" rel="noreferrer">
            View résumé <ArrowUpRight size={14} />
          </a>
          <a className="gg-btn gg-btn-block" href={`mailto:${EMAIL}`}>
            Email Abrar
          </a>
        </div>
      </aside>

      <div className="gg-pane">
        <header className="gg-pane-head">
          <div>
            <h2>{SECTIONS.find((s) => s.id === section)?.label}</h2>
            <p className="gg-meta">AI/ML &amp; Full-Stack Engineer · Ahmedabad, India</p>
          </div>
          <a href={RESUME} className="gg-btn gg-mobile-resume" target="_blank" rel="noreferrer">
            Résumé <ArrowUpRight size={14} />
          </a>
        </header>

        {section === 'experience' && (
          <div className="gg-stack">
            {portfolio.experience.map((item) => (
              <article key={item.role} className="gg-card">
                <p className="gg-meta">{item.date}</p>
                <h3>{item.role}</h3>
                <p>{item.desc}</p>
              </article>
            ))}
          </div>
        )}

        {section === 'education' && (
          <div className="gg-stack">
            {portfolio.education.map((item) => (
              <article key={item.degree} className="gg-card">
                <p className="gg-meta">{item.date}</p>
                <h3>{item.degree}</h3>
                <p>{item.school}</p>
              </article>
            ))}
          </div>
        )}

        {section === 'certifications' && (
          <div className="gg-stack">
            {portfolio.certifications.map((item) => (
              <article key={item.title} className="gg-card">
                <div className="gg-card-row">
                  <div>
                    <h3>{item.title}</h3>
                    <p>{item.desc}</p>
                  </div>
                  {item.driveLink && (
                    <a className="gg-btn" href={item.driveLink} target="_blank" rel="noreferrer">
                      Certificate <ArrowUpRight size={14} />
                    </a>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}

        {section === 'skills' && (
          <div className="gg-layer-grid">
            {portfolio.skills.map((item) => (
              <article key={item.t} className="gg-card">
                <h3>{item.t}</h3>
                <p>{item.d}</p>
              </article>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
