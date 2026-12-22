import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ArrowUpRight, Brain, Check, Eye, Layers, Sparkles } from 'lucide-react';
import {
  enquiryHref, engagementHref, flightCopy, flightHeadline, flightLaunchPath, flightMapMarkup,
  flightSections, planeMarkup, processWaypointY, staticProcessGeometry,
} from '../src/patchbay/flightContent.js';
import { cloudPath, skyClouds } from '../src/patchbay/skyContent.js';
import { renderStaticSky } from './static-sky.mjs';

const icons = { brain: Brain, eye: Eye, sparkles: Sparkles, layers: Layers };
const number = value => String(value).padStart(2, '0');
const icon = (Component, size) => renderToStaticMarkup(createElement(Component, { size, 'aria-hidden': true }));

function cloud(name, className, lazy = false) {
  const { width, height } = skyClouds.find(item => item.name === name);
  return `<img class="${className}" src="${cloudPath(name)}" width="${width}" height="${height}" alt="" decoding="async"${lazy ? ' loading="lazy"' : ''}>`;
}

function plane(className) {
  return `<svg${className ? ` class="${className}"` : ''} viewBox="0 0 128 108" aria-hidden="true" focusable="false">${planeMarkup}</svg>`;
}

function renderStaticRoute(steps, esc) {
  const still = staticProcessGeometry(steps.length);
  return `
    <div class="flight-route" data-motion="off" data-still>
      <svg class="flight-route-static" viewBox="0 0 1280 220" preserveAspectRatio="none" aria-hidden="true">
        <path class="flight-route-flown" d="${still.path}"/>
        ${still.plane ? `<g class="flight-route-plane" transform="${still.plane}">${planeMarkup}</g>` : ''}
      </svg>
      <ol class="flight-process-stops" role="list" style="--flight-step-count:${steps.length}">
        ${steps.map((step, index) => `
        <li class="flight-process-stop" style="--waypoint-y:${processWaypointY[index % processWaypointY.length]}px">
          <span class="flight-process-marker" aria-hidden="true">${number(index + 1)}</span>
          ${index === steps.length - 1 ? plane('flight-route-static-phone') : ''}
          <article class="flight-process-card">
            <p class="flight-step-number" aria-hidden="true">${number(index + 1)}</p>
            <h3>${esc(step.title)}</h3><p>${esc(step.description)}</p>
          </article>
        </li>`).join('')}
      </ol>
    </div>`;
}

function renderStaticMap() {
  return `
    <figure class="flight-map" aria-hidden="true">
      <svg viewBox="0 0 1150 340" focusable="false">${flightMapMarkup}</svg>
      <figcaption>Schematic, not to scale.</figcaption>
    </figure>`;
}

export function renderHire(data, escapeHtml) {
  const esc = escapeHtml;
  const headline = flightHeadline(data.headline).map((line, index) =>
    `<span>${index ? ' ' : ''}${line.endsWith('.') ? `${esc(line.slice(0, -1))}<em>.</em>` : esc(line).replaceAll('full-stack', '<span class="flight-nowrap">full-stack</span>')}</span>`).join('');
  const email = esc(enquiryHref(data.email));
  const arrow = icon(ArrowUpRight, 17);
  const sectionHeading = (id, index, count, headingId, title) => `
    <header>
      <p class="flight-label">${number(index)} — ${esc(flightSections.find(([section]) => section === id)[1])} (${count})</p>
      <h2 id="${headingId}" class="flight-section-title" tabindex="-1">${title}</h2>
    </header>`;

  return `
  <main class="patch-hire flight-page">
    <section id="take-off" class="flight-hero climb-grid" data-static-hire-sky data-weather="sunlight" data-motion="off" data-season="spring">
      ${renderStaticSky()}
      <div class="flight-wrap">
        <div class="climb-strip flight-strip"><span>Work with me</span><span class="inner-sky-location">Ahmedabad, India</span><i aria-hidden="true"></i><span data-static-hire-weather>Sky: Daylight</span></div>
        <div class="flight-hero-copy">
          <h1>${headline}</h1>
          <p class="flight-intro">${esc(data.intro)}</p>
          <p class="flight-availability"><span class="flight-label">Availability</span><span>${esc(data.availability)}</span></p>
          <div class="flight-actions">
            <a class="flight-button flight-primary bg-accent" href="${email}">Start a conversation ${arrow}</a>
            <a class="flight-button" href="/work/">See selected work ${arrow}</a>
          </div>
        </div>
        <div class="flight-hero-art" aria-hidden="true">
          <i class="flight-orbit"></i>
          <svg class="flight-trail" viewBox="0 0 516 560" aria-hidden="true"><path d="${flightLaunchPath}"/></svg>
          ${cloud('tower', 'flight-tower')}
          ${cloud('bank', 'flight-bank')}
          <div class="flight-launch">${plane('flight-hero-plane')}</div>
        </div>
      </div>
    </section>

    <div class="flight-body">
      <section id="capabilities" class="flight-section" aria-labelledby="services-heading">
        ${sectionHeading('capabilities', 1, data.services.length, 'services-heading', 'What I build')}
        <ul class="flight-tickets">
          ${data.services.map(service => `
          <li class="flight-ticket" tabindex="0" aria-labelledby="flight-service-${esc(service.id)}">
            <div class="flight-ticket-head"><span class="flight-label">${esc(service.id)}</span>${icon(icons[service.icon] || Layers, 25)}</div>
            <h3 id="flight-service-${esc(service.id)}">${esc(service.title)}</h3>
            <p>${esc(service.summary)}</p>
            <ul class="flight-outcomes">${service.outcomes.map(outcome => `<li>${icon(Check, 15)}${esc(outcome)}</li>`).join('')}</ul>
            <p class="flight-tech">${esc(service.tech.join(' · '))}</p>
          </li>`).join('')}
        </ul>
      </section>

      <section id="process" class="flight-section flight-process" aria-labelledby="process-heading">
        <p class="flight-label">02 — Process (${data.process.length})</p>
        <h2 id="process-heading" class="flight-section-title" tabindex="-1">How an engagement runs</h2>
        ${renderStaticRoute(data.process, esc)}
      </section>

      <section id="engagements" class="flight-section" aria-labelledby="engagements-heading">
        ${sectionHeading('engagements', 3, data.engagements.length, 'engagements-heading', 'Ways to work together')}
        <ul class="flight-passes">
          ${data.engagements.map((item, index) => `
          <li class="flight-pass">
            <div class="flight-pass-main">
              <p class="flight-label">${number(index + 1)}</p><h3>${esc(item.title)}</h3><p>${esc(item.description)}</p>
              <a href="${esc(engagementHref(item.title))}">Ask about this ${icon(ArrowUpRight, 16)}<span class="sr-only"> ${esc(item.title)}</span></a>
            </div>
            <div class="flight-pass-stub" aria-hidden="true">${plane()}</div>
          </li>`).join('')}
        </ul>
      </section>

      <section id="coverage" class="flight-section" aria-labelledby="locations-heading">
        ${sectionHeading('coverage', 4, data.locations.length, 'locations-heading', 'Where I work')}
        <p class="flight-coverage-copy">${esc(flightCopy.coverage)}</p>
        ${renderStaticMap()}
        <ul class="flight-cities">${data.locations.map(location => `<li tabindex="0" data-place="${esc(location.city)}"><h3>${esc(location.city)}</h3><p>${esc(location.note)}</p></li>`).join('')}</ul>
        <p class="flight-timezone">${esc(flightCopy.timezone)}</p>
      </section>

      <section id="questions" class="flight-section" aria-labelledby="faq-heading">
        ${sectionHeading('questions', 5, data.faq.length, 'faq-heading', 'Before you email')}
        <div class="flight-faq">
          ${data.faq.map((item, index) => `
          <details${index === 0 ? ' open' : ''}>
            <summary>${esc(item.question)}<span aria-hidden="true">+</span></summary>
            <div class="flight-answer"><p>${esc(item.answer)}</p></div>
          </details>`).join('')}
        </div>
      </section>
    </div>

    <section id="landing" class="flight-landing" aria-labelledby="flight-landing-heading">
      ${cloud('bank', 'flight-landing-bank', true)}
      <div class="flight-wrap">
        <p class="flight-landing-kicker">${esc(flightCopy.landingKicker)}</p>
        <h2 id="flight-landing-heading">${esc(flightCopy.landingTitle)}</h2>
        <p>${esc(flightCopy.landingCopy)}</p>
        <div class="flight-actions">
          <div class="flight-email">${plane('flight-landing-plane')}<a class="flight-button flight-primary bg-accent" href="${email}">${esc(data.email)}</a></div>
          <a class="flight-button" href="/contact/">Contact page ${arrow}</a>
        </div>
      </div>
    </section>
  </main>`;
}
