import {
  contactIntro, contactMailto, contactSchemaWithoutTelephone, contactSocial, contactTopics, letterCopy, letterEndpoint,
} from '../src/patchbay/contactContent.js';
import { cloudPath } from '../src/patchbay/skyContent.js';

export function contactBaseWithoutTelephone(html) {
  return html.replace(/(<script\b[^>]*type=["']application\/ld\+json["'][^>]*>)([\s\S]*?)(<\/script>)/gi,
    (_match, open, text, close) => `${open}${contactSchemaWithoutTelephone(text)}${close}`);
}

export function renderContact(services, esc) {
  const [mailbox, domain] = services.email.split('@').map(esc);
  const field = (name, label, control) => `<div class="post-field post-field-${name}"><label for="letter-${name}">${esc(label)}</label>${control}</div>`;

  return `
  <main class="post-page" data-static-contact-sky data-weather="sunlight" data-season="spring" data-motion="off">
    <div class="sky-backdrop" aria-hidden="true"><div class="sky-stars"></div><div class="sky-rain-still"></div></div>
    <img class="post-cloud post-cloud-a" src="${cloudPath('bank')}" width="1000" height="333" alt="" decoding="async">
    <img class="post-cloud post-cloud-b" src="${cloudPath('tower')}" width="860" height="579" alt="" decoding="async">
    <div class="post-wrap">
      <div class="climb-strip"><span>Contact</span><span class="inner-sky-location">Ahmedabad, India</span><i aria-hidden="true"></i><span data-static-contact-weather>Sky: Daylight</span></div>
      <div class="post-grid">
        <div class="post-lead">
          <h1>Let’s talk.</h1><p class="post-intro">${esc(contactIntro)}</p>
          <div class="post-email"><a href="${esc(contactMailto(services.email))}">${mailbox}<wbr>@${domain}</a></div>
          <ul class="post-links">${contactSocial.map(([name, url]) => `<li><a href="${esc(url)}" target="_blank" rel="noreferrer">${esc(name)}<span class="sr-only"> (opens in a new tab)</span></a></li>`).join('')}
            <li><a href="/hire/">Ways to work together <span aria-hidden="true">↗</span></a></li></ul>
        </div>
        <section class="post-letter" data-state="writing" aria-labelledby="letter-heading"><div class="post-paper">
          <div class="post-stamp" aria-hidden="true"><img src="/assets/v5/about/abrar-portrait-small.webp" width="540" height="960" alt="" decoding="async"></div>
          <h2 id="letter-heading">${esc(letterCopy.greeting)}</h2>
          <form method="post" action="${letterEndpoint}">
            <fieldset class="post-topics"><legend>${esc(letterCopy.topic)}</legend>${contactTopics.map(topic =>
              `<label><input type="radio" name="topic" value="${esc(topic.slug)}"><span>${esc(topic.title)}</span></label>`).join('')}</fieldset>
            ${field('message', letterCopy.message, '<textarea id="letter-message" name="message" rows="5" minlength="10" maxlength="5000" required></textarea>')}
            <p class="post-hint">${esc(letterCopy.hint)}</p>
            <div class="post-pair">
              ${field('name', letterCopy.name, '<input id="letter-name" name="name" autocomplete="name" maxlength="100" required>')}
              ${field('email', letterCopy.email, '<input id="letter-email" name="email" type="email" autocomplete="email" maxlength="254" required>')}
            </div>
            <div class="post-trap" aria-hidden="true"><label>Website<input name="website" tabindex="-1" autocomplete="off"></label></div>
            <div class="post-send"><button type="submit">${esc(letterCopy.send)}</button><p id="letter-returned" class="post-target">${esc(letterCopy.returned)}</p></div>
          </form>
        </div></section>
      </div>
      <p id="letter-sent" class="post-target post-target-sent">${esc(letterCopy.sentTitle)} ${esc(letterCopy.sent)}</p>
    </div>
  </main>`;
}
