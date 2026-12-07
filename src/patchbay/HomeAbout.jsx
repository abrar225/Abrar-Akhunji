import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import portfolio from '../data/portfolio.json';
import activity from '../data/github-contributions.json';
import {
  homeAbout, homeAboutGreeting, homeAboutLocation, homeAboutName, homeAboutRole, homeAboutTools, homePortrait, homeSnapshots,
} from './homeContent';
import './sky-about.css';

const snapshots = homeSnapshots(portfolio.projects);

export default function HomeAbout() {
  return <section id="about-me" className="home-chapter home-about" aria-labelledby="home-about-title">
    <div className="about-sky" aria-hidden="true" />
    <div className="patch-wide about-spread">
      <header className="about-hello" data-home-reveal="">
        <h2 id="home-about-title"><span>{homeAboutGreeting}</span>{' '}{homeAboutName}</h2>
        <p>{homeAboutRole}</p>
      </header>
      <figure className="about-portrait">
        <div className="about-portrait-frame" data-home-reveal="">
          <img {...homePortrait} loading="lazy" decoding="async" />
        </div>
        <figcaption>{homeAboutLocation}</figcaption>
      </figure>
      <div className="about-notes">
        <div className="about-bio">
          <p>{homeAbout}</p>
          <Link className="home-text-link" to="/about/">Background &amp; experience <ArrowUpRight size={15} aria-hidden="true" /></Link>
          <div id="activity" className="about-activity">
            <a className="home-text-link" href={activity.profileUrl}>GitHub activity <ArrowUpRight size={15} aria-hidden="true" /></a>
            <p>{activity.totalContributions.toLocaleString('en')} contributions</p>
            <p><time dateTime={activity.days[0].date}>{activity.days[0].date}</time> to <time dateTime={activity.days.at(-1).date}>{activity.days.at(-1).date}</time></p>
          </div>
        </div>
        <div id="experience" className="about-experience">
          <h3>Experience</h3>
          {portfolio.experience.map(({ role, date, desc }) => <details key={role} name="home-experience">
            <summary><span>{date}</span><strong>{role}</strong></summary>
            <p>{desc}</p>
          </details>)}
        </div>
        <div className="about-studies">
          <h3>Education</h3>
          <ul>{portfolio.education.map(({ degree, school }) => <li key={degree}><strong>{degree}</strong><p>{school}</p></li>)}</ul>
          <h3>Tools</h3>
          <p className="about-tools">{homeAboutTools.join(' / ')}</p>
        </div>
      </div>
      <div className="about-projects">
        <h3 id="about-projects-title">Project snapshots</h3>
        <ul className="about-snapshots" aria-labelledby="about-projects-title">
          {snapshots.map(({ title, href, ...image }, index) => <li key={href} data-home-reveal="" style={{ '--reveal-order': index }}>
            <Link to={href} className="about-snapshot">
              <img {...image} alt="" loading="lazy" decoding="async" />
              <span>{title}<ArrowUpRight size={16} aria-hidden="true" /></span>
            </Link>
          </li>)}
        </ul>
      </div>
    </div>
  </section>;
}
