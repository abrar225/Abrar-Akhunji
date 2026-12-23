import {
  enquiryHref, engagementHref, flightCopy, flightHeadline, privateTechNote, processFolds, serviceProof,
} from '../src/patchbay/flightContent.js';
import { foldAxes, restingPlane, sheetMarkup } from '../src/patchbay/paperPlane.js';
import { cloudPath, skyClouds } from '../src/patchbay/skyContent.js';
import portfolio from '../src/data/portfolio.json' with { type: 'json' };
import { renderStaticSky } from './static-sky.mjs';

function cloud(name, className) {
  const { width, height } = skyClouds.find(item => item.name === name);
  return `<img class="${className}" src="${cloudPath(name)}" width="${width}" height="${height}" alt="" loading="lazy" decoding="async">`;
}

export function renderHire(data, esc) {
  const heading = (id, title, line) => `<header class="fly-heading"><h2 id="${id}" tabindex="-1">${title}</h2><p>${esc(line)}</p></header>`;
  const headline = flightHeadline(data.headline).map((line, index) => `<span>${index ? ' ' : ''}${esc(line)}</span>`).join('');

  const services = data.services.map(service => {
    const id = `flight-service-${esc(service.id)}`;
    return `
      <article class="fly-service" aria-labelledby="${id}">
        <div class="fly-service-copy">
          <h3 id="${id}">${esc(service.title)}</h3><p class="fly-summary">${esc(service.summary)}</p>
          <ul class="fly-outcomes">${service.outcomes.map(outcome => `<li>${esc(outcome)}</li>`).join('')}</ul>
          <p class="fly-tech">${esc(service.tech.join(', '))}</p>
          ${privateTechNote(service) ? `<p class="fly-tech">${esc(privateTechNote(service))}</p>` : ''}
        </div>
        <ul class="fly-proofs" aria-label="Projects for ${esc(service.title)}">${serviceProof(service, portfolio.projects).map(({ title, href, image }) => `
          <li><a href="${esc(href)}"><img src="${esc(image)}" alt="" width="600" height="410" loading="lazy" decoding="async"><span>${esc(title)}</span></a></li>`).join('')}
        </ul>
      </article>`;
  }).join('');

  const steps = data.process.map(({ title, description }, index) => `
    <li><svg class="fly-fold"${processFolds[index] ? '' : ' data-flat="true"'} viewBox="-100 -100 200 200" aria-hidden="true" focusable="false">${sheetMarkup(processFolds[index], foldAxes(processFolds[index]), 58)}</svg>
      <h3>${esc(title)}</h3><p>${esc(description)}</p></li>`).join('');

  const passes = data.engagements.map(({ title, description }) => `
    <li><a class="fly-pass" href="${esc(engagementHref(title))}">
      <span class="fly-pass-body"><strong>${esc(title)}</strong><span>${esc(description)}</span></span>
      <span class="fly-pass-stub">Ask about this <span aria-hidden="true">↗</span></span></a></li>`).join('');

  return `
  <main class="patch-hire flight-page">
    <section id="take-off" class="fly-hero" data-static-hire-sky data-weather="sunlight" data-motion="off" data-season="spring">
      ${renderStaticSky()}
      <svg class="fly-parked" viewBox="-100 -100 200 200" aria-hidden="true" focusable="false">${sheetMarkup(1, restingPlane, 48)}</svg>
      <div class="fly-wrap">
        <div class="climb-strip flight-strip"><span>Work with me</span><span class="inner-sky-location">Ahmedabad, India</span><i aria-hidden="true"></i><span data-static-hire-weather>Sky: Daylight</span></div>
        <h1>${headline}</h1>
        <div class="fly-brief"><p>${esc(data.intro)}</p><p class="fly-availability">${esc(data.availability)}</p>
          <div class="fly-actions"><a class="fly-button fly-button-solid" href="/contact/">Start a conversation</a><a class="fly-button" href="/work/">See selected work</a></div>
        </div>
      </div>
      ${cloud('bank', 'fly-hero-cloud')}
    </section>
    <section id="capabilities" class="fly-section fly-wrap" aria-labelledby="services-heading">
      ${heading('services-heading', 'What I build', flightCopy.capabilities)}${services}
      ${cloud('tower', 'fly-cloud fly-cloud-a')}${cloud('bank', 'fly-cloud fly-cloud-b')}
    </section>
    <section id="process" class="fly-section fly-wrap" aria-labelledby="process-heading">
      ${heading('process-heading', 'How it runs', flightCopy.process)}
      <ol class="fly-steps">${steps}</ol>${cloud('puff', 'fly-cloud fly-cloud-c')}
    </section>
    <section id="engagements" class="fly-section fly-wrap" aria-labelledby="engagements-heading">
      ${heading('engagements-heading', 'Ways to work together', flightCopy.engagements)}<ul class="fly-passes">${passes}</ul>
    </section>
    <section id="coverage" class="fly-section fly-wrap" aria-labelledby="locations-heading">
      ${heading('locations-heading', 'Where I work', flightCopy.coverage)}
      <ul class="fly-cities">${data.locations.map(({ city, note }) => `<li><i class="fly-mark fly-city-mark"></i><h3>${esc(city)}</h3><p>${esc(note)}</p></li>`).join('')}</ul>
      <p class="fly-timezone">${esc(flightCopy.timezone)}</p>${cloud('bank', 'fly-cloud fly-cloud-d')}
    </section>
    <section id="questions" class="fly-section fly-wrap fly-questions" aria-labelledby="faq-heading">
      <div class="fly-landing">${heading('faq-heading', 'Before you write', flightCopy.questions)}
        <div class="fly-actions"><a class="fly-button fly-button-solid" href="/contact/">Write to me</a><a class="fly-button" href="${esc(enquiryHref(data.email))}">${esc(data.email)}</a></div>
      </div>
      <div class="fly-faq">${data.faq.map(({ question, answer }, index) => `
        <details${index ? '' : ' open'}><summary>${esc(question)}<span aria-hidden="true"></span></summary><p>${esc(answer)}</p></details>`).join('')}
      </div>
    </section>
  </main>`;
}
