import {
  aboutChapters, aboutClouds, aboutCopy, aboutDate, aboutPortrait, getAboutContent, studyAxis, studyBar, tidyCase,
} from '../src/patchbay/aboutContent.js';
import { cloudPath, skyClouds } from '../src/patchbay/skyContent.js';
import { contributionLabel } from '../src/lib/github/calendar.js';
import { BLOG_NAME } from '../src/lib/content/urls.js';
import { resume } from './patchbay-static.mjs';
import { renderStaticSky } from './static-sky.mjs';

const arrow = '<span aria-hidden="true">↗</span>';
const external = 'target="_blank" rel="noreferrer"';

function clouds(layer) {
  const images = aboutClouds[layer].map(name => {
    const { width, height } = skyClouds.find(cloud => cloud.name === name);
    return `<img src="${cloudPath(name)}" width="${width}" height="${height}" alt="" decoding="async">`;
  }).join('');
  return `<div class="air-clouds air-clouds-${layer}" aria-hidden="true">${images}</div>`;
}

export function renderAbout(portfolio, githubContributions, posts, esc) {
  const { study, internships, papers, projects, skills, activity, notes } = getAboutContent(portfolio, githubContributions, posts);
  const certificate = item => item?.driveLink
    ? `<a class="air-link" aria-label="View certificate: ${esc(item.title)}" href="${esc(item.driveLink)}" ${external}>View certificate ${arrow}</a>` : '';
  const chapter = (id, body) => `
    <div id="${id}" class="air-anchor"></div>
    <section class="air-chapter air-${id}" aria-labelledby="air-${id}-title" data-chapter="${id}"><div class="air-sheet"><div class="air-wrap">
      <header class="air-chapter-head"><h2 id="air-${id}-title">${esc(aboutChapters[id].title)}</h2><p>${esc(aboutChapters[id].line)}</p></header>
      ${body}
    </div></div></section>`;

  const spans = study.map(({ span, date, title, detail }) => `
    <li style="${Object.entries(studyBar(span)).map(entry => entry.join(':')).join(';')}"${span[1] ? '' : ' data-open=""'}><i aria-hidden="true"></i>
      <div><p class="air-meta">${esc(tidyCase(date))}</p><h3>${esc(title)}</h3><p>${esc(detail)}</p></div></li>`).join('');
  const awards = papers.map(paper => `
    <li class="air-paper" data-label="${esc(paper.label)}"><p class="air-paper-label">${esc(paper.label)}</p>
      <h4>${esc(paper.title)}</h4><p>${esc(paper.desc)}</p>${certificate(paper)}</li>`).join('');
  const jobs = internships.map(job => `
    <li><p class="air-meta">${esc(tidyCase(job.date))}</p><h3>${esc(job.title)}</h3><div><p>${esc(job.detail)}</p>${certificate(job.certificate)}</div></li>`).join('');
  const builds = projects.map(project => `
    <li><a href="/work/${esc(project.slug)}/"><img src="${esc(project.image)}" alt="" width="120" height="82" loading="lazy" decoding="async">
      <strong>${esc(project.title)}</strong><span class="air-meta">${esc(tidyCase(project.category))} · ${esc(project.year)}</span>${arrow}</a></li>`).join('');
  const calendar = activity.weeks.map((week, index) => `<div${index < activity.weeks.length - 26 ? ' data-older=""' : ''}>${week.map(day =>
    `<span data-level="${day.level ?? ''}" title="${esc(contributionLabel(day))}"></span>`).join('')}</div>`).join('');

  return `
    <main class="air-page">
      <section id="take-off" class="air-stage" aria-labelledby="air-name">
        <div class="air-view" data-static-about-sky data-weather="sunlight" data-motion="off">
          ${renderStaticSky()}
          ${clouds('far')}
          <div class="air-slot"><img src="${esc(aboutPortrait.src)}" width="${aboutPortrait.width}" height="${aboutPortrait.height}" alt="${esc(aboutPortrait.alt)}" fetchpriority="high" decoding="async"></div>
          ${clouds('near')}
          <div class="air-copy">
            <div class="climb-strip"><span>About</span><span>Ahmedabad, India</span><i aria-hidden="true"></i><span data-static-about-weather>Sky: Daylight</span></div>
            <h1 id="air-name"><span>Abrar</span> <span>Akhunji</span></h1>
            <div class="air-intro"><p class="air-role">AI <span class="climb-serif">&amp;</span> full-stack engineer</p><p>${esc(aboutCopy.intro)}</p></div>
            <div class="air-actions"><a class="air-button air-button-solid" href="${esc(resume)}">View résumé ${arrow}</a><a class="air-button" href="/contact/">Get in touch</a></div>
          </div>
        </div>
      </section>
      <div class="air-chapters">
        ${chapter('study', `
          <div class="air-years"><ol class="air-axis" aria-hidden="true">${studyAxis.map(year => `<li>${year}</li>`).join('')}</ol><ol class="air-spans">${spans}</ol></div>
          <div class="air-papers" id="papers"><h3>Awards <span class="climb-serif">&amp;</span> certificates</h3><ul>${awards}</ul></div>`)}
        ${chapter('experience', `<ol class="air-jobs">${jobs}</ol>`)}
        ${chapter('builds', `
          <div class="air-builds-list"><ul>${builds}</ul></div>
          <div class="air-tools"><h3>Tools <span class="climb-serif">&amp;</span> skills</h3>
            <dl>${skills.map(({ t, d }) => `<div><dt>${esc(t)}</dt><dd>${esc(d)}</dd></div>`).join('')}</dl></div>`)}
        ${chapter('now', `
          <div class="air-statement">${aboutCopy.work.map(text => `<p>${esc(text)}</p>`).join('')}</div>
          <section class="air-activity" aria-label="GitHub contributions">
            <div class="air-row-title"><div><h3>${esc(activity.total.toLocaleString('en'))} contributions</h3>
              ${activity.firstDate ? `<p class="air-meta">GitHub · ${aboutDate(activity.firstDate)} to ${aboutDate(activity.lastDate)}<span class="air-recent"> · last 26 weeks shown</span></p>` : ''}
            </div><a class="air-link" href="${esc(activity.profileUrl)}">GitHub profile ${arrow}</a></div>
            <div class="air-calendar" role="img" aria-label="GitHub contribution calendar">${calendar}</div>
          </section>
          <section class="air-notes">
            <div class="air-row-title"><h3>${esc(BLOG_NAME)}</h3><a class="air-link" href="/blog/">All posts ${arrow}</a></div>
            <ul>${notes.map(note => `<li><a href="${esc(note.href)}"><time class="air-meta" datetime="${esc(note.date)}">${esc(aboutDate(note.date))}</time><strong>${esc(note.title)}</strong></a></li>`).join('')}</ul>
          </section>`)}
      </div>
    </main>`;
}
