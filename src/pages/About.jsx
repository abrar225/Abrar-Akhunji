import { useRef } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import SEO from '../components/SEO';
import { PERSON_ID, absoluteUrl, aboutPath, BLOG_NAME } from '../lib/content/urls.js';
import { getAllBlogs } from '../lib/blogUtils';
import { contributionLabel } from '../lib/github/calendar';
import { projectPath, RESUME } from '../lib/projects';
import portfolio from '../data/portfolio.json';
import contributions from '../data/github-contributions.json';
import AboutPapers from '../patchbay/AboutPapers';
import SkyBackdrop from '../patchbay/SkyBackdrop';
import { aboutCopy, aboutDate, aboutPortrait, getAboutContent } from '../patchbay/aboutContent';
import { cloudPath } from '../patchbay/skyContent';
import { skyLabels } from '../patchbay/skyWeather';
import { useSkyMotion } from '../patchbay/useSkyMotion';
import { useAboutMotion } from '../patchbay/useAboutMotion';

const content = getAboutContent(portfolio, contributions, getAllBlogs());
const sections = [['take-off', 'Take-off'], ['experience', 'Climb'], ['papers', 'Papers'], ['now', 'Now']];
const years = [2026, 2025, 2024, 2023, 2022, 2021, 2020];
const ascentClouds = ['bank', 'puff', 'bank', 'tower', 'bank'];
const assetSizes = { bank: [1000, 333], puff: [600, 403], tower: [860, 579] };

function Cloud({ kind, className, eager = false }) {
  const [width, height] = assetSizes[kind];
  return <img src={cloudPath(kind)} width={width} height={height} className={className} alt="" decoding="async" loading={eager ? 'eager' : 'lazy'} />;
}

function Resume({ primary = false }) {
  return <a className={primary ? 'climb-button climb-primary' : 'climb-button'} href={RESUME}>View résumé <ArrowUpRight size={17} aria-hidden="true" /></a>;
}

function Altimeter({ year, visitYear }) {
  return <nav className="climb-altimeter" aria-label="Climb years">
    <div className="climb-ticks">
      <i className="climb-altimeter-bracket" aria-hidden="true" />
      <i className="climb-altimeter-marker" aria-hidden="true" />
      <a href="#now">Now <span /></a>
      {years.map(value => {
        const milestone = content.timeline.find(item => item.year === value);
        const active = year === value ? 'location' : undefined;
        return milestone
          ? <a key={value} href={`#${milestone.id}`} aria-current={active}>{value}<span /></a>
          : <button key={value} type="button" onClick={() => visitYear(value)} aria-current={active}>{value}<span /></button>;
      })}
    </div>
    <p className="climb-year" aria-label={`Current year ${year}`}><span key={year}>{year}</span></p>
    <p className="climb-year-note">BE (IT) · since 2023</p>
  </nav>;
}

function ContributionCalendar({ activity }) {
  return <section className="climb-activity" aria-label="GitHub contributions">
    <div className="climb-section-title">
      <div><h3>{activity.total.toLocaleString('en')} contributions</h3>
        {activity.firstDate && <p className="climb-date">GitHub · {aboutDate(activity.firstDate)} to {aboutDate(activity.lastDate)}<span className="climb-calendar-recent"> · last 26 weeks shown</span></p>}
      </div>
      <a href={activity.profileUrl}>GitHub profile <ArrowUpRight size={16} aria-hidden="true" /></a>
    </div>
    <div className="climb-calendar" role="img" aria-label="GitHub contribution calendar">
      {activity.weeks.map((week, index) => <div className="climb-calendar-week" key={week[0].date} data-older={index < activity.weeks.length - 26 ? '' : undefined} style={{ '--week': index }}>
        {week.map(day => <span key={day.date} data-level={day.level ?? ''} title={contributionLabel(day)} />)}
      </div>)}
    </div>
  </section>;
}

export default function About({ sky }) {
  const canonical = absoluteUrl(aboutPath());
  const page = useRef(null);
  const takeoff = useRef(null);
  const heroCanvas = useRef(null);
  const ascentWeather = useRef(null);
  const ascentCanvas = useRef(null);
  const raining = sky.scene === 'rainy' || sky.scene === 'rainy-night';
  const deck = useAboutMotion(page, sky.motion);
  useSkyMotion(takeoff, heroCanvas, null, sky.motion, sky.scene);
  useSkyMotion(ascentWeather, ascentCanvas, null, sky.motion && raining, sky.scene);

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

  return (
    <>
      <SEO
        title="About Abrar Akhunji | AI & Full-Stack Engineer"
        description="Learn about Abrar Akhunji, an AI/ML and full-stack software engineer based in Ahmedabad, India. Background, education, philosophy and technical expertise."
        path={aboutPath()}
        schema={schemas}
        keywords={['About Abrar Akhunji', 'AI engineer Ahmedabad', 'ML developer India', 'software engineer biography']}
      />

      <main className="about-climb" ref={page}>
        <section id="take-off" className="climb-hero climb-grid" ref={takeoff} data-weather={sky.scene}
          data-motion={sky.motion ? 'on' : 'off'} data-season={sky.season.toLowerCase()}>
          <SkyBackdrop canvas={heroCanvas} />
          <div className="climb-wrap climb-hero-inner">
            <div className="climb-strip"><span>About</span><span>Ahmedabad, India</span><i aria-hidden="true" />
              <span>Sky: {skyLabels[sky.scene]}</span></div>
            <div className="climb-identity">
              <h1><span>Abrar</span>{' '}<span>Akhunji</span></h1>
              <p className="climb-role">AI <span className="climb-serif">&amp;</span> full-stack engineer</p>
              <p className="climb-intro">{aboutCopy.intro}</p>
              <div className="climb-actions"><Resume primary /><Link className="climb-button" to="/contact/">Get in touch</Link></div>
            </div>
            <div className="climb-portrait">
              <i className="climb-circle" aria-hidden="true" />
              <Cloud kind="tower" className="climb-shoulder" eager />
              <div className="climb-figure-layer"><img className="climb-figure" {...aboutPortrait} fetchPriority="high" decoding="async" /></div>
              <Cloud kind="puff" className="climb-feet" eager />
            </div>
            <a className="climb-hint climb-date" href="#experience">↑ Scroll to climb</a>
          </div>
        </section>

        <div className="climb-ascent">
          {raining && <div className="climb-ascent-atmosphere" aria-hidden="true">
            <div className="climb-ascent-weather" data-weather={sky.scene} ref={ascentWeather}>
              <div className="sky-rain-still" /><canvas className="sky-atmosphere" ref={ascentCanvas} />
            </div>
          </div>}
          <section id="experience" className="climb-experience">
            <div className="climb-scenery" aria-hidden="true">
              {ascentClouds.map((kind, index) => <Cloud key={index} kind={kind} className="climb-stage-cloud" />)}
            </div>
            <div className="climb-wrap">
              <div className="climb-heading"><p className="climb-label">The climb</p><h2>Study and work,<br />since 2020.</h2></div>
              <div className="climb-story">
                <div className="climb-sticky-figure" aria-hidden="true"><img {...aboutPortrait} alt="" loading="lazy" decoding="async" /></div>
                <ol className="climb-timeline">
                  {content.timeline.map(({ id, year, label, date, title, detail, certificate }) => <li key={id} id={id} data-year={year} className="climb-milestone">
                    <article className="climb-card">
                      <p className="climb-tab" data-type={label === 'Internship' ? 'internship' : 'education'}>{label}</p>
                      <p className="climb-date">{date}</p>
                      <h3>{title}</h3><p>{detail}</p>
                      {certificate && <div className="climb-stub">
                        {certificate.driveLink ? <a href={certificate.driveLink} target="_blank" rel="noreferrer">Certificate: {certificate.title}<ArrowUpRight size={17} aria-hidden="true" /></a> : <strong>Certificate: {certificate.title}</strong>}
                        <p className="climb-date">{certificate.desc}</p>
                      </div>}
                    </article>
                  </li>)}
                </ol>
                <Altimeter year={deck.year} visitYear={deck.visitYear} />
              </div>
            </div>
          </section>
          <AboutPapers papers={content.papers} motion={sky.motion} />
        </div>

        <div className="climb-break" aria-hidden="true">
          <Cloud kind="bank" /><Cloud kind="tower" /><Cloud kind="bank" />
        </div>

        <section id="now" className="climb-now">
          <div className="sky-stars" aria-hidden="true" />
          <div className="climb-wrap">
            <div className="climb-now-celestial" aria-hidden="true" />
            <div className="climb-now-title"><p className="climb-label">Above the clouds</p><h2>What I work on <span>(now)</span></h2></div>
            <div className="climb-now-copy">{aboutCopy.work.map(text => <p key={text}>{text}</p>)}</div>
            <section className="climb-projects">
              <div className="climb-section-title"><h3>Current projects</h3><Link to="/work/">All work <ArrowUpRight size={16} aria-hidden="true" /></Link></div>
              <div className="climb-project-grid">{content.projects.map(project => <Link className="climb-project" key={project.slug} to={projectPath(project.slug)}>
                <img src={project.image} alt={project.imageAlt || ''} width="1200" height="833" loading="lazy" decoding="async" />
                <div><strong>{project.title}</strong><p className="climb-date">{project.category} · {project.year}</p><ArrowUpRight size={19} aria-hidden="true" /></div>
              </Link>)}</div>
            </section>
            <section className="climb-skills">
              <h3>Tools <span className="climb-serif">&amp;</span> skills</h3>
              <dl>{content.skills.map(({ t, d }) => <div key={t}><dt className="climb-label">{t}</dt><dd>{d}</dd></div>)}</dl>
            </section>
            <ContributionCalendar activity={content.activity} />
            <section className="climb-writing">
              <div className="climb-section-title"><h3>{BLOG_NAME}</h3><Link to="/blog/">All posts <ArrowUpRight size={16} aria-hidden="true" /></Link></div>
              <ul>{content.notes.map(note => <li key={note.href}><time className="climb-date" dateTime={note.date}>{aboutDate(note.date)}</time><Link to={note.href}>{note.title}</Link></li>)}</ul>
            </section>
            <section className="climb-landing">
              <div><p className="climb-label">Landing</p><h2>Let’s talk.</h2></div>
              <div className="climb-actions"><Link className="climb-button climb-primary" to="/contact/">Get in touch</Link><Link className="climb-button" to="/hire/">Hire me</Link><Resume /></div>
            </section>
          </div>
        </section>

        <nav className="climb-dock" aria-label="About page sections" hidden={deck.atFooter}>
          {sections.map(([id, label]) => <a key={id} href={`#${id}`} aria-current={deck.section === id ? 'location' : undefined}>
            {label}{id === 'experience' && deck.section === id && <span className="climb-dock-year"> {deck.year}</span>}
          </a>)}
        </nav>
      </main>
    </>
  );
}
