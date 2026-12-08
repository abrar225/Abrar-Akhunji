import { aboutCopy, aboutDate, aboutPortrait, getAboutContent } from '../src/patchbay/aboutContent.js';
import { cloudPath, skyClouds } from '../src/patchbay/skyContent.js';
import { contributionLabel } from '../src/lib/github/calendar.js';
import { BLOG_NAME } from '../src/lib/content/urls.js';
import { resume } from './patchbay-static.mjs';
import { renderStaticSky } from './static-sky.mjs';

function cloud(name, className, lazy = true) {
  const { width, height } = skyClouds.find(cloud => cloud.name === name);
  return `<img class="${className}" src="${cloudPath(name)}" width="${width}" height="${height}" alt=""${lazy ? ' loading="lazy"' : ''} decoding="async">`;
}

export function renderAbout(portfolio, githubContributions, posts, escapeHtml) {
  const { timeline, papers, projects, skills, activity, notes } = getAboutContent(portfolio, githubContributions, posts);
  const esc = escapeHtml;
  const external = 'target="_blank" rel="noreferrer"';
  const cutout = `src="${esc(aboutPortrait.src)}" width="${aboutPortrait.width}" height="${aboutPortrait.height}" decoding="async"`;

  const milestones = timeline.map(({ id, year, label, date, title, detail, certificate }) => `
    <li id="${esc(id)}" class="climb-milestone" data-year="${year}">
      <article class="climb-card">
        <p class="climb-tab" data-type="${label === 'Internship' ? 'internship' : 'education'}">${esc(label)}</p>
        <p class="climb-date">${esc(date)}</p>
        <h3>${esc(title)}</h3><p>${esc(detail)}</p>
        ${certificate ? `<div class="climb-stub">
          ${certificate.driveLink
            ? `<a href="${esc(certificate.driveLink)}" ${external}>Certificate: ${esc(certificate.title)}<span aria-hidden="true">↗</span></a>`
            : `<strong>Certificate: ${esc(certificate.title)}</strong>`}
          <p class="climb-date">${esc(certificate.desc)}</p>
        </div>` : ''}
      </article>
    </li>`).join('');

  const certificates = papers.map(({ label, title, desc, driveLink }, index) => `
    <li class="climb-paper-slot">
      <article class="climb-paper" aria-labelledby="climb-paper-${index}">
        <p class="climb-paper-top" data-paper-label="${esc(label)}">${esc(label)}<span aria-hidden="true"></span></p>
        <h3 id="climb-paper-${index}">${esc(title)}</h3><p>${esc(desc)}</p>
        ${driveLink ? `<a class="climb-paper-link" aria-label="View certificate: ${esc(title)}" href="${esc(driveLink)}" ${external}>View certificate <span aria-hidden="true">↗</span></a>` : ''}
      </article>
    </li>`).join('');

  const calendar = activity.weeks.map((week, index) => `
    <div class="climb-calendar-week"${index < activity.weeks.length - 26 ? ' data-older' : ''} style="--week:${index}">${week.map(day =>
      `<span data-level="${day.level ?? ''}" title="${esc(contributionLabel(day))}"></span>`).join('')}</div>`).join('');

  return `
    <main class="about-climb">
      <section id="take-off" class="climb-hero climb-grid" data-static-about-sky data-weather="sunlight" data-motion="off">
        ${renderStaticSky()}
        <div class="climb-wrap climb-hero-inner">
          <div class="climb-strip"><span>About</span><span>Ahmedabad, India</span><i aria-hidden="true"></i><span data-static-about-weather>Sky: Daylight</span></div>
          <div class="climb-identity">
            <h1><span>Abrar</span> <span>Akhunji</span></h1>
            <p class="climb-role">AI <span class="climb-serif">&amp;</span> full-stack engineer</p>
            <p class="climb-intro">${esc(aboutCopy.intro)}</p>
            <div class="climb-actions">
              <a class="climb-button climb-primary" href="${esc(resume)}">View résumé <span aria-hidden="true">↗</span></a>
              <a class="climb-button" href="/contact/">Get in touch</a>
            </div>
          </div>
          <div class="climb-portrait">
            <i class="climb-circle" aria-hidden="true"></i>
            ${cloud('tower', 'climb-shoulder', false)}
            <div class="climb-figure-layer"><img class="climb-figure" ${cutout} alt="${esc(aboutPortrait.alt)}" fetchpriority="high"></div>
            ${cloud('puff', 'climb-feet', false)}
          </div>
          <a class="climb-hint climb-date" href="#experience">↑ Scroll to climb</a>
        </div>
      </section>
      <div class="climb-ascent">
        <div class="climb-ascent-atmosphere" aria-hidden="true">
          <div class="climb-ascent-weather" data-static-about-sky data-weather="sunlight"><div class="sky-rain-still"></div></div>
        </div>
        <section id="experience" class="climb-experience">
          <div class="climb-scenery" aria-hidden="true">
            ${['bank', 'puff', 'bank', 'tower', 'bank'].map(kind => cloud(kind, 'climb-stage-cloud')).join('')}
          </div>
          <div class="climb-wrap">
            <div class="climb-heading"><p class="climb-label">The climb</p><h2>Study and work,<br>since 2020.</h2></div>
            <div class="climb-story">
              <div class="climb-sticky-figure" aria-hidden="true"><img ${cutout} alt="" loading="lazy"></div>
              <ol class="climb-timeline">${milestones}</ol>
            </div>
          </div>
        </section>
        <section id="papers" class="climb-papers" aria-labelledby="climb-papers-title">
          <div class="climb-wrap">
            <header class="climb-papers-heading"><div><p class="climb-label">Loose papers</p><h2 id="climb-papers-title">Awards <span class="climb-serif">&amp;</span> certificates</h2></div></header>
            <ul class="climb-paper-field" data-gravity="off">${certificates}</ul>
          </div>
        </section>
      </div>
      <div class="climb-break" aria-hidden="true">${cloud('bank', 'climb-break-cloud')}${cloud('tower', 'climb-break-cloud')}${cloud('bank', 'climb-break-cloud')}</div>
      <section id="now" class="climb-now">
        <div class="sky-stars" aria-hidden="true"></div>
        <div class="climb-wrap">
          <div class="climb-now-celestial" aria-hidden="true"></div>
          <div class="climb-now-title"><p class="climb-label">Above the clouds</p><h2>What I work on <span>(now)</span></h2></div>
          <div class="climb-now-copy">${aboutCopy.work.map(paragraph => `<p>${esc(paragraph)}</p>`).join('')}</div>
          <section class="climb-projects">
            <div class="climb-section-title"><h3>Current projects</h3><a href="/work/">All work <span aria-hidden="true">↗</span></a></div>
            <div class="climb-project-grid">${projects.map(project => `<a class="climb-project" href="/work/${esc(project.slug)}/">
              <img src="${esc(project.image)}" alt="${esc(project.imageAlt)}" width="1200" height="833" loading="lazy" decoding="async">
              <div><strong>${esc(project.title)}</strong><p class="climb-date">${esc(project.category)} · ${esc(project.year)}</p><span aria-hidden="true">↗</span></div>
            </a>`).join('')}</div>
          </section>
          <section class="climb-skills">
            <h3>Tools <span class="climb-serif">&amp;</span> skills</h3>
            <dl>${skills.map(({ t, d }) => `<div><dt class="climb-label">${esc(t)}</dt><dd>${esc(d)}</dd></div>`).join('')}</dl>
          </section>
          <section class="climb-activity" aria-label="GitHub contributions">
            <div class="climb-section-title"><div><h3>${esc(activity.total.toLocaleString('en'))} contributions</h3>
              ${activity.firstDate ? `<p class="climb-date">GitHub · ${aboutDate(activity.firstDate)} to ${aboutDate(activity.lastDate)}<span class="climb-calendar-recent"> · last 26 weeks shown</span></p>` : ''}
            </div><a href="${esc(activity.profileUrl)}">GitHub profile <span aria-hidden="true">↗</span></a></div>
            <div class="climb-calendar" role="img" aria-label="GitHub contribution calendar">${calendar}</div>
          </section>
          <section class="climb-writing">
            <div class="climb-section-title"><h3>${esc(BLOG_NAME)}</h3><a href="/blog/">All posts <span aria-hidden="true">↗</span></a></div>
            <ul>${notes.map(note => `<li><time class="climb-date" datetime="${esc(note.date)}">${esc(aboutDate(note.date))}</time><a href="${esc(note.href)}">${esc(note.title)}</a></li>`).join('')}</ul>
          </section>
          <section class="climb-landing">
            <div><p class="climb-label">Landing</p><h2>Let’s talk.</h2></div>
            <div class="climb-actions">
              <a class="climb-button climb-primary" href="/contact/">Get in touch</a>
              <a class="climb-button" href="/hire/">Hire me</a>
              <a class="climb-button" href="${esc(resume)}">View résumé <span aria-hidden="true">↗</span></a>
            </div>
          </section>
        </div>
      </section>
    </main>`;
}
