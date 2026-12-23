import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import { contributionLabel } from '../lib/github/calendar';
import { BLOG_NAME } from '../lib/content/urls.js';
import { projectPath } from '../lib/projects';
import { aboutChapters, aboutCopy, aboutDate, studyAxis, studyBar, tidyCase } from './aboutContent';
import { gsap } from './scroll';

function Chapter({ id, children }) {
  const { title, line } = aboutChapters[id];
  return <>
    <div id={id} className="air-anchor" />
    <section className={`air-chapter air-${id}`} aria-labelledby={`air-${id}-title`} data-chapter={id}>
      <div className="air-sheet">
        <div className="air-wrap">
          <header className="air-chapter-head">
            <h2 id={`air-${id}-title`}>{title}</h2>
            <p>{line}</p>
          </header>
          {children}
        </div>
      </div>
    </section>
  </>;
}

function Certificate({ item }) {
  return <a className="air-link" href={item.driveLink} target="_blank" rel="noreferrer" aria-label={`View certificate: ${item.title}`}>
    View certificate <ArrowUpRight size={16} aria-hidden="true" />
  </a>;
}

function Study({ items, papers }) {
  return <Chapter id="study">
    <div className="air-years">
      <ol className="air-axis" aria-hidden="true">{studyAxis.map(year => <li key={year}>{year}</li>)}</ol>
      <ol className="air-spans">{items.map(item => <li key={item.id} style={studyBar(item.span)} data-open={item.span[1] ? undefined : ''}>
        <i aria-hidden="true" />
        <div><p className="air-meta">{tidyCase(item.date)}</p><h3>{item.title}</h3><p>{item.detail}</p></div>
      </li>)}</ol>
    </div>
    <div className="air-papers" id="papers">
      <h3>Awards <span className="climb-serif">&amp;</span> certificates</h3>
      <ul>{papers.map(paper => <li key={paper.title} className="air-paper" data-label={paper.label}>
        <p className="air-paper-label">{paper.label}</p>
        <h4>{paper.title}</h4><p>{paper.desc}</p>
        {paper.driveLink && <Certificate item={paper} />}
      </li>)}</ul>
    </div>
  </Chapter>;
}

function Internships({ items }) {
  return <Chapter id="experience">
    <ol className="air-jobs">{items.map(item => <li key={item.id}>
      <p className="air-meta">{tidyCase(item.date)}</p>
      <h3>{item.title}</h3>
      <div><p>{item.detail}</p>{item.certificate?.driveLink && <Certificate item={item.certificate} />}</div>
    </li>)}</ol>
  </Chapter>;
}

function Builds({ projects, skills, motion }) {
  const list = useRef(null);
  const preview = useRef(null);

  useEffect(() => {
    if (!motion || !matchMedia('(hover: hover) and (pointer: fine) and (min-width: 1000px)').matches) return;
    const area = list.current;
    const card = preview.current;
    const pictures = [...card.children];
    const options = { duration: .55, ease: 'power3.out' };
    const x = gsap.quickTo(card, 'x', options);
    const y = gsap.quickTo(card, 'y', options);
    const tilt = gsap.quickTo(card, 'rotation', options);
    let lastX = 0;

    function move(event) {
      const row = event.target.closest('[data-build]');
      if (!row || event.pointerType !== 'mouse') return hide();
      const bounds = area.getBoundingClientRect();
      const left = Math.min(event.clientX - bounds.left + 36, bounds.width - card.offsetWidth);
      const top = event.clientY - bounds.top - card.offsetHeight / 2;
      if (card.dataset.shown !== 'true') {
        gsap.set(card, { x: left, y: top });
        x(left, left);
        y(top, top);
        lastX = event.clientX;
      }
      x(left);
      y(top);
      tilt(Math.max(-9, Math.min(9, (event.clientX - lastX) * .8)));
      lastX = event.clientX;
      card.dataset.shown = 'true';
      const index = Number(row.dataset.build);
      pictures.forEach((picture, position) => {
        if (position === index && !picture.src) picture.src = picture.dataset.src;
        picture.toggleAttribute('data-on', position === index);
      });
    }
    function hide() { card.dataset.shown = 'false'; }
    area.addEventListener('pointermove', move, { passive: true });
    area.addEventListener('pointerleave', hide);
    return () => {
      area.removeEventListener('pointermove', move);
      area.removeEventListener('pointerleave', hide);
      gsap.killTweensOf(card);
      hide();
    };
  }, [motion]);

  return <Chapter id="builds">
    <div className="air-builds-list" ref={list} data-own-preview="">
      <ul>{projects.map((project, index) => <li key={project.slug}>
        <Link to={projectPath(project.slug)} data-build={index}>
          <img src={project.image} alt="" width="120" height="82" loading="lazy" decoding="async" />
          <strong>{project.title}</strong>
          <span className="air-meta">{tidyCase(project.category)} · {project.year}</span>
          <ArrowUpRight size={22} aria-hidden="true" />
        </Link>
      </li>)}</ul>
      <div className="air-preview" ref={preview} aria-hidden="true">
        {projects.map(project => <img key={project.slug} data-src={project.image} alt="" width="420" height="286" decoding="async" />)}
      </div>
    </div>
    <div className="air-tools">
      <h3>Tools <span className="climb-serif">&amp;</span> skills</h3>
      <dl>{skills.map(({ t, d }) => <div key={t}><dt>{t}</dt><dd>{d}</dd></div>)}</dl>
    </div>
  </Chapter>;
}

function Calendar({ activity }) {
  return <section className="air-activity" aria-label="GitHub contributions">
    <div className="air-row-title">
      <div>
        <h3>{activity.total.toLocaleString('en')} contributions</h3>
        {activity.firstDate && <p className="air-meta">GitHub · {aboutDate(activity.firstDate)} to {aboutDate(activity.lastDate)}<span className="air-recent"> · last 26 weeks shown</span></p>}
      </div>
      <a className="air-link" href={activity.profileUrl}>GitHub profile <ArrowUpRight size={16} aria-hidden="true" /></a>
    </div>
    <div className="air-calendar" role="img" aria-label="GitHub contribution calendar">
      {activity.weeks.map((week, index) => <div key={week[0].date} data-older={index < activity.weeks.length - 26 ? '' : undefined}>
        {week.map(day => <span key={day.date} data-level={day.level ?? ''} title={contributionLabel(day)} />)}
      </div>)}
    </div>
  </section>;
}

function Now({ activity, notes }) {
  const [lead, ...rest] = aboutCopy.work;
  return <Chapter id="now">
    <div className="air-statement">
      <p>{lead.split(' ').map((word, index) => <span key={index}>{word} </span>)}</p>
      {rest.map(text => <p key={text}>{text}</p>)}
    </div>
    <Calendar activity={activity} />
    <section className="air-notes">
      <div className="air-row-title"><h3>{BLOG_NAME}</h3><Link className="air-link" to="/blog/">All posts <ArrowUpRight size={16} aria-hidden="true" /></Link></div>
      <ul>{notes.map(note => <li key={note.href}><Link to={note.href}>
        <time className="air-meta" dateTime={note.date}>{aboutDate(note.date)}</time><strong>{note.title}</strong>
      </Link></li>)}</ul>
    </section>
  </Chapter>;
}

export default function AboutChapters({ content, motion }) {
  return <div className="air-chapters">
    <Study items={content.study} papers={content.papers} />
    <Internships items={content.internships} />
    <Builds projects={content.projects} skills={content.skills} motion={motion} />
    <Now activity={content.activity} notes={content.notes} />
  </div>;
}
