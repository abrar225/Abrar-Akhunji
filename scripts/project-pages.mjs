import { cloudPath, defaultSkyProject, orderSkyProjects, skyBio, skyCardPosition, skyClouds, skyName } from '../src/patchbay/skyContent.js';
import {
  homeAbout, homeAboutGreeting, homeAboutLocation, homeAboutName, homeAboutRole, deskRecords, homePortrait, homeSnapshots,
} from '../src/patchbay/homeContent.js';
import { writingEntries, writingIntro, writingTitle } from '../src/patchbay/writingContent.js';
import { skyLabels } from '../src/patchbay/skyWeather.js';

const esc = (v = '') => String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const link = p => `/work/${p.slug}/`;
const shell = body => `<main class="patch-wide patch-static-project">${body}</main>`;
const syncHero = `<script>(() => {
  const home = document.currentScript.parentElement;
  const shell = home.closest('.patch-shell');
  const hero = home.querySelector('.sky-hero');
  hero.dataset.weather = shell.dataset.skyScene;
  hero.dataset.season = shell.dataset.skySeason;
  hero.querySelector('.sky-static-weather').textContent = ${JSON.stringify(skyLabels)}[shell.dataset.skyScene];
})()</script>`;
export function renderWork(projects) {
 const current = projects[0];
 const links = projects.map(project => `<li><a href="${esc(link(project))}">${esc(project.title)}</a></li>`).join('');
 return `<main class="patch-work-page" data-view="still"><div class="work-viewport">
   <section class="work-stage" aria-labelledby="work-title" data-motion="off">
     <header class="work-lead"><h1 id="work-title">Work</h1><p>Local AI, developer tools, native software, and the web.</p></header>
     <div class="work-still-art"><img src="${esc(current.image)}" alt="${esc(current.imageAlt)}" width="900" height="600" fetchpriority="high" decoding="async"></div>
     <div class="work-spotlight"><div class="work-project-copy"><p class="work-card-meta">${esc(current.category)} · ${esc(current.status)}</p>
       <h2>${esc(current.title)}</h2><p class="work-card-summary">${esc(current.summary)}</p></div>
       <a class="work-spotlight-link" href="${esc(link(current))}">View case study <span aria-hidden="true">↗</span></a></div>
     <details class="work-static-projects"><summary>Choose project</summary><ul aria-label="Project case studies">${links}</ul></details>
   </section></div></main>`;
}
export function renderProject(p) {
 return shell(`<a class="text-link" href="/work/">Back to all work</a><header class="case-header"><p class="project-category">${esc(p.category)} / ${esc(p.status)}</p><h1>${esc(p.title)}</h1><p class="case-lead">${esc(p.summary)}</p><div class="button-row">${p.demo?`<a class="button-primary" href="${esc(p.demo)}">View project</a>`:''}${p.github?`<a class="button-secondary" href="${esc(p.github)}">Source on GitHub</a>`:''}</div></header><figure class="case-preview"><img src="${esc(p.image)}" alt="${esc(p.imageAlt)}" width="1200" height="750"><figcaption>Actual project interface / ${esc(p.status)}</figcaption></figure><div class="case-body"><section><h2>The problem.</h2><p>${esc(p.problem)}</p></section><section><h2>My contribution.</h2><p>${esc(p.contribution)}</p></section><section><h2>How the parts connect.</h2><ol class="case-layers">${p.layers.map(l=>`<li><h3>${esc(l.title)}</h3><p>${esc(l.detail)}</p></li>`).join('')}</ol></section><section><h2>The decisions.</h2>${p.decisions.map(d=>`<article class="decision"><h3>${esc(d.title)}</h3><p>${esc(d.detail)}</p></article>`).join('')}</section><section><h2>Build, test, deliver.</h2>${p.evidence.map(e=>`<article class="decision">${e.url?`<a href="${esc(e.url)}">${esc(e.label)}</a>`:`<h3>${esc(e.label)}</h3>`}<p>${esc(e.detail)}</p></article>`).join('')}</section><section><h2>What to keep in mind.</h2>${p.limitations.map(l=>`<p>${esc(l)}</p>`).join('')}</section></div>`);
}

function renderDeskIndex(portfolio, github) {
 const snapshots = `<ul class="about-snapshots" aria-label="Project snapshots">
        ${homeSnapshots(portfolio.projects).map(({ title, href, src, width, height }) => `<li><a class="about-snapshot" href="${esc(href)}">
          <img src="${esc(src)}" width="${width}" height="${height}" alt="" loading="lazy" decoding="async">
          <span>${esc(title)}<span aria-hidden="true">↗</span></span>
        </a></li>`).join('')}
      </ul>`;
 return deskRecords(portfolio, github).map(({ id, title, items, subtitle, url }) => {
   const rows = items.map(({ title, desc, date, href, driveLink }) => {
     const label = `${date ? `<span class="desk-date">${esc(date)}</span>` : ''}<strong>${esc(title)}</strong>`;
     if (id === 'experience') return `<li><details name="home-experience"><summary>${label}</summary><p>${esc(desc)}</p></details></li>`;
     const body = label + `<p>${esc(desc)}</p>`;
     return href || driveLink
       ? `<li><a href="${esc(href || driveLink)}">${body}<span aria-hidden="true">↗</span></a></li>`
       : `<li><div>${body}</div></li>`;
   }).join('');
   return `<section id="${id}" class="desk-record about-${id}" tabindex="-1">
      <header><h3>${url ? `<a href="${esc(url)}">${esc(title)} ↗</a>` : esc(title)}</h3>
        ${subtitle ? `<span>${esc(subtitle)}</span>` : ''}
        <a class="desk-return" href="#about-me" aria-label="Back to introduction">↑</a></header>
      ${id === 'projects' ? snapshots : ''}
      <ul class="desk-entries">${rows}</ul>
    </section>`;
 }).join('');
}

export function renderBuildHome(portfolio, posts, github) {
 const projects = orderSkyProjects(portfolio.projects);
 const center = projects.findIndex(project => project.slug === defaultSkyProject);
 const [firstName, lastName] = skyName.split(' ');
 const cards = projects.map((project, index) => {
   const style = Object.entries(skyCardPosition(index - center)).map(([key, value]) => `${key}:${value}`).join(';');
   return `<li style="${style}"><a class="sky-project-card" href="${esc(link(project))}">
     <div class="sky-project-image"><img src="${esc(project.image)}" alt="" width="640" height="480" loading="${index < 5 ? 'eager' : 'lazy'}" decoding="async"></div>
     <div class="sky-project-caption"><div><h3>${esc(project.title)}</h3><p>${esc(project.status)}</p></div><span aria-hidden="true">↗</span></div>
   </a></li>`;
 }).join('');
 const clouds = skyClouds.map(({ name, width, height }, index) =>
   `<img class="sky-cloud sky-cloud-${index + 1}" src="${cloudPath(name)}" width="${width}" height="${height}" alt="" decoding="async">`).join('');
 return `<main id="main-content" class="sky-static-main">
  <section id="home" class="sky-hero" aria-labelledby="patch-name" data-weather="sunlight" data-season="spring" data-motion="off">
    <div class="sky-backdrop" aria-hidden="true"><div class="sky-rain-color"></div><div class="sky-night-color"></div><div class="sky-haze"></div><div class="sky-sun"></div><div class="sky-moon"></div><div class="sky-stars"></div><div class="sky-clouds">${clouds}</div><div class="sky-rain-still"></div></div>
    <div class="sky-content">
      <header class="sky-identity">
        <div class="sky-name-stage">
          <div class="sky-name-mask"><h1 id="patch-name"><span>${firstName}</span> <span>${lastName}</span></h1></div>
          <div class="sky-forms" aria-hidden="true"><i class="sky-form sky-form-ring"></i><i class="sky-form sky-form-pebble"></i><i class="sky-form sky-form-lens"></i></div>
        </div>
        <p class="sky-role">AI <span>&amp;</span> full-stack engineer</p><p class="sky-bio">${skyBio}</p><p class="sky-location">Ahmedabad, India</p>
      </header>
      <section class="sky-projects" aria-labelledby="sky-projects-title">
        <div class="sky-projects-head"><h2 id="sky-projects-title">Selected work</h2></div>
        <ul class="sky-project-list" tabindex="0" aria-label="Project case studies">${cards}</ul>
      </section>
      <p class="sky-static-weather">Daylight</p>
    </div>
  </section>
  ${syncHero}
  <section id="writing" class="home-chapter home-writing" aria-labelledby="writing-title"><div class="patch-wide writing-board">
    <header class="writing-heading"><h2 id="writing-title">${esc(writingTitle)}</h2><p>${esc(writingIntro)}</p></header>
    <div class="writing-collage">
      <div class="writing-sketch" aria-hidden="true"></div><div class="writing-thread" aria-hidden="true"></div>
      <ol class="home-articles" role="list">${writingEntries(posts).map(({ href, title, heroImage, date, dateLabel, readingTime }) => `<li>
        <a class="home-article" href="${esc(href)}">
          <div class="writing-cover">${heroImage ? `<img src="${esc(heroImage)}" alt="" loading="lazy" decoding="async">` : ''}</div>
          <div class="home-article-copy">
            <p class="writing-meta"><time datetime="${esc(date)}">${esc(dateLabel)}</time><span>${esc(readingTime)} min read</span></p>
            <h3>${esc(title)}</h3><span class="writing-arrow" aria-hidden="true">↗</span>
          </div>
        </a>
      </li>`).join('')}</ol>
    </div>
    <div class="writing-folder"><div class="writing-folder-back" aria-hidden="true"></div><div class="writing-folder-middle" aria-hidden="true"></div>
      <a class="writing-archive" href="/blog/">All writing <span aria-hidden="true">↗</span></a></div>
  </div></section>
  <section id="about-me" class="home-chapter home-about" aria-labelledby="home-about-title">
    <div class="about-sky" aria-hidden="true"></div>
    <header class="static-about-intro">
      <div><h2 id="home-about-title"><span>${esc(homeAboutGreeting)}</span> ${esc(homeAboutName)}</h2>
        <p>${esc(homeAboutRole)} · ${esc(homeAboutLocation)}</p></div>
      <img src="${homePortrait.src}" srcset="${esc(homePortrait.srcSet)}" sizes="${esc(homePortrait.sizes)}" alt="${esc(homePortrait.alt)}" width="${homePortrait.width}" height="${homePortrait.height}" loading="lazy" decoding="async">
    </header>
    <a class="patch-wide home-text-link" href="/setup/">My Setup ↗</a>
    <details class="patch-wide static-records"><summary>Experience, education and projects</summary><div class="about-spread">
      <div class="about-bio"><p>${esc(homeAbout)}</p>
        <a class="home-text-link" href="/about/">Background &amp; experience <span aria-hidden="true">↗</span></a>
      </div>
      ${renderDeskIndex(portfolio, github)}
    </div></details>
  </section>
 </main>`;
}
