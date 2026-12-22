import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ArrowUpRight, Mail } from 'lucide-react';
import {
  contactBrief, contactDraftPrompt, contactIntro, contactMailto, contactPlayedKey, contactSchemaWithoutTelephone,
  contactSocial, contactTopics,
} from '../src/patchbay/contactContent.js';
import { cloudPath, skyClouds } from '../src/patchbay/skyContent.js';

const icon = (Component, size) => renderToStaticMarkup(createElement(Component, { size, 'aria-hidden': true }));

function bootContact(playedKey) {
  const root = document.documentElement;
  const motion = window.matchMedia('(prefers-reduced-motion: no-preference)');
  if (!motion.matches || location.hash || document.hidden
    || performance.getEntriesByType('navigation')[0]?.type === 'back_forward') return;

  try {
    if (sessionStorage.getItem(playedKey) === '1'
      || JSON.parse(sessionStorage.getItem('patchbay-sky'))?.paused === true) return;
  } catch {
    return;
  }

  root.dataset.crew = 'pending';
  const observer = new MutationObserver(() => {
    if (root.dataset.crew !== 'pending') settle();
  });
  observer.observe(root, { attributes: true, attributeFilter: ['data-crew'] });
  const timer = window.setTimeout(settle, 2500);
  document.addEventListener('keydown', onKey, true);
  document.addEventListener('visibilitychange', onVisibility);

  function settle() {
    if (root.dataset.crew === 'pending') root.dataset.crew = 'settled';
    window.clearTimeout(timer);
    observer.disconnect();
    document.removeEventListener('keydown', onKey, true);
    document.removeEventListener('visibilitychange', onVisibility);
  }

  function onKey(event) {
    if (event.key === 'Tab' || event.key === 'Escape') settle();
  }

  function onVisibility() {
    if (document.hidden) settle();
  }
}

export const contactBoot = `<script>(${bootContact})(${JSON.stringify(contactPlayedKey)})</script>
<style>@media (scripting: enabled) and (prefers-reduced-motion: no-preference) {
  html[data-crew="pending"] :is(.patch-static-contact, .patch-shell[data-sky-motion="on"]) .crew-main [data-block] > .fill { opacity: 0; pointer-events: none; }
}</style>`;

export function contactBaseWithoutTelephone(html) {
  return html.replace(/(<script\b[^>]*type=["']application\/ld\+json["'][^>]*>)([\s\S]*?)(<\/script>)/gi,
    (_match, open, text, close) => `${open}${contactSchemaWithoutTelephone(text)}${close}`);
}

export function renderContact(services, escapeHtml) {
  const esc = escapeHtml;
  const arrow = icon(ArrowUpRight, 17);
  const bank = skyClouds.find(({ name }) => name === 'bank');
  const email = esc(services.email);
  const domainEnd = services.email.lastIndexOf('.') + 1;
  const address = `${esc(services.email.slice(0, domainEnd))}<wbr>${esc(services.email.slice(domainEnd))}`;
  const mailto = esc(contactMailto(services.email));
  const block = (name, className, content, tag = 'div') => `
        <${tag} class="${className}" data-block data-name="${esc(name)}"><div class="fill">${content}</div></${tag}>`;

  return `
  <div class="crew-page"><main class="crew-main">
    <section id="hello" class="crew-lead climb-grid" data-static-contact-sky data-weather="sunlight" data-season="spring" data-motion="off" aria-labelledby="crew-heading">
      <div class="sky-backdrop" aria-hidden="true"><div class="sky-stars"></div><div class="sky-rain-still"></div></div>
      <img class="crew-cloud" src="${cloudPath(bank.name)}" width="${bank.width}" height="${bank.height}" alt="" decoding="async">
      <div class="crew-wrap">
        <div class="climb-strip crew-strip"><span>Contact</span><span class="inner-sky-location">Ahmedabad, India</span><i aria-hidden="true"></i><span data-static-contact-weather>Sky: Daylight</span></div>
        ${block('the headline', 'crew-headline', '<h1 id="crew-heading">Let’s talk.</h1>')}
        <div class="crew-lead-grid">
          ${block('the intro paragraph', 'crew-intro', `<p>${esc(contactIntro)}</p>`)}
          ${block('the email panel', 'crew-email', `
            <h2 id="direct-email" class="crew-label">${icon(Mail, 15)} Direct email</h2>
            <span class="crew-address">${address}</span>
            <div class="crew-actions"><a class="crew-button crew-primary" href="${mailto}">Open in mail app ${arrow}</a></div>`)}
          <div class="crew-clocks">
            ${block('the Ahmedabad clock', 'crew-clock', '<p class="crew-label">Ahmedabad</p><p class="crew-clock-zone">IST · UTC+5:30</p>')}
          </div>
          ${block('the Hire link', 'crew-hire', `<a href="/hire/">Ways to work together ${arrow}</a>`)}
        </div>
      </div>
    </section>

    <div class="crew-body paper-grid">
      <section id="brief" class="crew-brief crew-wrap" aria-labelledby="crew-topic-heading">
        <div class="crew-brief-copy">
          ${block('the brief heading', 'crew-brief-title', '<p class="crew-label">Brief the crew</p><h2 id="crew-topic-heading">What brings you here?</h2>')}
          ${block('the brief instructions', 'crew-brief-description', `<p>${esc(contactBrief)}</p>`)}
        </div>
        <div class="crew-compose">
          <div class="crew-topics">
            ${contactTopics.map(topic => block(`the ${topic.title} topic`, 'crew-chip', `
              <a class="crew-chip-control" data-topic="${esc(topic.slug)}" href="${esc(contactMailto(services.email, topic))}"><strong>${esc(topic.title)}</strong><span>${esc(topic.line)}</span></a>`)).join('')}
          </div>
          ${block('the draft card', 'crew-draft', `
            <div class="crew-draft-header"><p>To ${email}</p></div>
            <div class="crew-draft-inner"><p class="crew-draft-placeholder">${esc(contactDraftPrompt)}</p>
              <div class="crew-actions"><a class="crew-button crew-primary" href="${mailto}">Open in my mail app ${arrow}</a></div>
            </div>`)}
        </div>
      </section>

      <section id="elsewhere" class="crew-directory crew-wrap" aria-label="Profiles and locations">
        <section class="crew-social" aria-labelledby="crew-social-heading">
          ${block('the profiles heading', 'crew-directory-title', '<h2 id="crew-social-heading">Find me elsewhere</h2>')}
          <ul class="crew-social-list" role="list">
            ${contactSocial.map(([name, url]) => block(`the ${name} link`, 'crew-social-row', `
              <a href="${esc(url)}" target="_blank" rel="noreferrer">${esc(name)}<span class="crew-sr-only"> (opens in a new tab)</span>${arrow}</a>`, 'li')).join('')}
          </ul>
        </section>
        <section class="crew-locations" aria-labelledby="crew-locations-heading">
          ${block('the locations heading', 'crew-directory-title', '<h2 id="crew-locations-heading">Where I work</h2>')}
          <ul class="crew-city-list" role="list">
            ${services.locations.map(({ city, note }) => block(`the ${city} card`, 'crew-city', `<h3>${esc(city)}</h3><p>${esc(note)}</p>`, 'li')).join('')}
          </ul>
        </section>
      </section>
    </div>
  </main></div>`;
}
