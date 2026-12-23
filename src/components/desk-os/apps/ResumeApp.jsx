import { useState } from 'react';
import { ArrowUpRight } from 'lucide-react';
import portfolio from '../../../data/portfolio.json';
import { RESUME } from '../../../patchbay/chromeContent';
import { tidyCase } from '../../../patchbay/aboutContent';

const sections = [
  { id: 'experience', label: 'Experience', items: portfolio.experience.map(({ role, date, desc }) => ({ title: role, date, detail: desc })) },
  { id: 'education', label: 'Education', items: portfolio.education.map(({ degree, date, school }) => ({ title: degree, date, detail: school })) },
  { id: 'certifications', label: 'Certificates', items: portfolio.certifications.map(({ title, desc, driveLink }) => ({ title, detail: desc, link: driveLink })) },
  { id: 'skills', label: 'Skills', items: portfolio.skills.map(({ t, d }) => ({ title: t, detail: d })) },
];
const yearOf = (date) => date.match(/\d{4}/)?.[0];

export default function ResumeApp({ args }) {
  const [chosen, setChosen] = useState(args?.section);
  const section = sections.find(({ id }) => id === chosen) ?? sections[0];

  return (
    <div className="gg-split gg-passport">
      <aside className="gg-sidebar" aria-label="Résumé sections">
        <img className="gg-passport-photo" src="/assets/v5/about/abrar-portrait-small.webp" alt="Illustrated portrait of Abrar Akhunji" width="540" height="960" />
        <p className="gg-passport-name">Abrar Akhunji<span>AI/ML and full-stack engineer</span></p>
        {sections.map(({ id, label }) => (
          <button key={id} type="button" className="gg-side-item" data-active={section.id === id} onClick={() => setChosen(id)}>{label}</button>
        ))}
        <a className="gg-btn gg-btn-primary" href={RESUME} target="_blank" rel="noreferrer">View résumé <ArrowUpRight size={15} aria-hidden="true" /></a>
      </aside>
      <div className="gg-pane" key={section.id}>
        <h2>{section.label}</h2>
        <ol className="gg-visas">{section.items.map(({ title, date, detail, link }, index) => (
          <li key={title} style={{ '--turn': `${[-11, 7, -5, 13][index % 4]}deg` }}>
            {date && <i aria-hidden="true">{yearOf(date)}</i>}
            <h3>{title}</h3>
            {date && <p className="gg-meta">{tidyCase(date)}</p>}
            <p>{detail}</p>
            {link && <a href={link} target="_blank" rel="noreferrer">View certificate<span className="sr-only">: {title}</span></a>}
          </li>
        ))}</ol>
      </div>
    </div>
  );
}
