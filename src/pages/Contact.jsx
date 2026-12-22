import { Link, useLocation, useNavigationType } from 'react-router-dom';
import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { ArrowUpRight, Mail } from 'lucide-react';
import SEO from '../components/SEO';
import { PERSON_ID, absoluteUrl, contactPath } from '../lib/content/urls.js';
import services from '../data/services.json';
import { SkyMasthead } from '../patchbay/InnerSky';
import SkyBackdrop from '../patchbay/SkyBackdrop';
import { useSkyMotion } from '../patchbay/useSkyMotion';
import { cloudPath } from '../patchbay/skyContent';
import { CrewBlock, CrewControls, TypedText } from '../patchbay/ContactCrew';
import { useCrew } from '../patchbay/useCrew';
import ContactClocks from '../patchbay/ContactClocks';
import { contactBrief, contactDraftPrompt, contactIntro, contactMailto, contactSchemaWithoutTelephone, contactSocial, contactTopics } from '../patchbay/contactContent';

const copyMessages = {
  email: ['Email address copied.', 'Couldn’t copy. You can select the address or open it in your mail app.'],
  draft: ['Draft copied.', 'Couldn’t copy. Select the text above, or open it in your mail app.'],
};

function useCopy(kind) {
  const [message, setMessage] = useState('');
  const request = useRef(0);
  useLayoutEffect(() => () => { request.current += 1; }, []);

  function clear() {
    request.current += 1;
    setMessage('');
  }
  async function copy(text) {
    const current = ++request.current;
    let index = 0;
    try { await navigator.clipboard.writeText(text); }
    catch { index = 1; }
    if (request.current === current) setMessage(copyMessages[kind][index]);
  }
  return { message, copy, clear };
}

function MailAction({ href, children }) {
  return <a className="crew-button crew-primary" href={href}>{children}<ArrowUpRight size={16} aria-hidden="true" /></a>;
}

function EmailPanel({ boot }) {
  const email = useCopy('email');
  const dot = services.email.lastIndexOf('.');
  return <CrewBlock boot={boot} order={4} name="the email panel" code="<EmailPanel />" kind="card" agent="Zephyr" className="crew-email">
    <h2 id="direct-email" className="crew-label"><Mail size={15} aria-hidden="true" /> Direct email</h2>
    <span className="crew-address">{services.email.slice(0, dot + 1)}<wbr />{services.email.slice(dot + 1)}</span>
    <div className="crew-actions">
      <MailAction href={contactMailto(services.email)}>Open in mail app</MailAction>
      <button type="button" className="crew-button" onClick={() => email.copy(services.email)}>Copy email</button>
    </div>
    <p className="crew-status" role="status">{email.message}</p>
  </CrewBlock>;
}

function ContactLead({ sky, boot }) {
  const lead = useRef(null);
  const canvas = useRef(null);
  const rainy = sky.scene === 'rainy' || sky.scene === 'rainy-night';
  useSkyMotion(lead, canvas, null, rainy && sky.motion, sky.scene);

  return <section ref={lead} id="hello" className="crew-lead climb-grid" aria-labelledby="crew-heading" data-crew-section=""
    data-weather={sky.scene} data-season={sky.season.toLowerCase()} data-motion={sky.motion ? 'on' : 'off'}>
    <SkyBackdrop canvas={rainy ? canvas : undefined} weatherOnly />
    <img className="crew-cloud" src={cloudPath('bank')} alt="" width="1000" height="333" decoding="async" />
    <div className="crew-wrap">
      <SkyMasthead label="Contact" scene={sky.scene} className="crew-strip" />
      <CrewBlock boot={boot} order={1} name="the headline" code="<h1>" kind="heading" agent="Cirrus" className="crew-headline">
        <TypedText as="h1" id="crew-heading">Let’s talk.</TypedText>
      </CrewBlock>
      <div className="crew-lead-grid">
        <CrewBlock boot={boot} order={2} name="the intro paragraph" code="<p>" className="crew-intro"><p>{contactIntro}</p></CrewBlock>
        <EmailPanel boot={boot} />
        <ContactClocks boot={boot} />
        <CrewBlock boot={boot} order={3} name="the Hire link" code={'<Link to="/hire/" />'} className="crew-hire">
          <Link to="/hire/">Ways to work together <ArrowUpRight size={17} aria-hidden="true" /></Link>
        </CrewBlock>
      </div>
    </div>
  </section>;
}

function TopicChip({ topic, index, boot, chosen, onChoose, activeIndex }) {
  return <CrewBlock boot={boot} order={9 + index} name={`the ${topic.title} topic`} kind="chip"
    code={`<TopicChip topic="${topic.slug}" />`} className="crew-chip">
    <button className="crew-chip-control" type="button" role="radio" data-topic={topic.slug} aria-checked={chosen}
      tabIndex={index === activeIndex ? 0 : -1} onClick={() => onChoose(index)}>
      <strong>{topic.title}</strong><span>{topic.line}</span>
    </button>
  </CrewBlock>;
}

function ContactBrief({ boot, engine, search, announcement, onDraftDone }) {
  const compose = useRef(null);
  const pendingTopic = useRef(null);
  const lastSearch = useRef(search);
  const [choice, setChoice] = useState(null);
  const copy = useCopy('draft');
  const slug = choice?.search === search ? choice.slug : new URLSearchParams(search).get('topic');
  const selectedIndex = contactTopics.findIndex(item => item.slug === slug);
  const selected = contactTopics[selectedIndex];

  useLayoutEffect(() => {
    if (lastSearch.current !== search) {
      pendingTopic.current = null;
      engine.current?.cancelDraft();
      lastSearch.current = search;
    }
    if (!pendingTopic.current) return;
    const { chip, title } = pendingTopic.current;
    pendingTopic.current = null;
    const draft = compose.current.querySelector('.crew-draft');
    if (!engine.current?.draft(chip, draft, title)) onDraftDone(title);
  }, [choice, engine, onDraftDone, search]);

  function choose(index, focus = false) {
    const topic = contactTopics[index];
    const button = compose.current.querySelector(`[data-topic="${topic.slug}"]`);
    if (focus) button.focus({ preventScroll: true });
    if (selectedIndex === index) return;
    engine.current?.cancelDraft();
    pendingTopic.current = { chip: button.closest('[data-block]'), title: topic.title };
    copy.clear();
    onDraftDone('');
    setChoice({ search, slug: topic.slug });
  }

  function arrowTopic(event) {
    const directions = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
    const direction = directions[event.key];
    if (!direction) return;
    event.preventDefault();
    const current = Math.max(0, contactTopics.findIndex(topic => topic.slug === event.target.dataset.topic));
    choose((current + direction + contactTopics.length) % contactTopics.length, true);
  }

  return <section id="brief" className="crew-brief crew-wrap" data-crew-section="" aria-labelledby="crew-topic-heading">
    <div className="crew-brief-copy">
      <CrewBlock boot={boot} order={7} name="the brief heading" code="<h2>" kind="heading" className="crew-brief-title">
        <p className="crew-label">Brief the crew</p><TypedText as="h2" id="crew-topic-heading">What brings you here?</TypedText>
      </CrewBlock>
      <CrewBlock boot={boot} order={8} name="the brief instructions" code="<p>" className="crew-brief-description"><p>{contactBrief}</p></CrewBlock>
    </div>
    <div className="crew-compose" ref={compose}>
      <div className="crew-topics" role="radiogroup" aria-labelledby="crew-topic-heading" onKeyDown={arrowTopic}>
        {contactTopics.map((topic, index) => <TopicChip key={topic.slug} topic={topic} index={index} boot={boot}
          chosen={selectedIndex === index} activeIndex={Math.max(0, selectedIndex)} onChoose={choose} />)}
      </div>
      <CrewBlock boot={boot} order={13} name="the draft card" code="<CrewBlock>" kind="card" agent="Mistral" className="crew-draft">
        <div className="crew-draft-header">
          <p>To {services.email}</p>
          {selected && <p>Subject <TypedText as="span">{selected.subject}</TypedText></p>}
        </div>
        <div className="crew-draft-inner">
          {selected ? <TypedText as="p" className="crew-draft-body">{selected.body}</TypedText>
            : <p className="crew-draft-placeholder">{contactDraftPrompt}</p>}
          <div className="crew-actions">
            <MailAction href={contactMailto(services.email, selected)}>Open in my mail app</MailAction>
            <button type="button" className="crew-button" disabled={!selected}
              onClick={() => copy.copy(`Subject: ${selected.subject}\n\n${selected.body}`)}>Copy draft</button>
          </div>
          <p className="crew-status" role="status">{copy.message || (announcement ? `Draft written for ${announcement}.` : '')}</p>
        </div>
      </CrewBlock>
    </div>
  </section>;
}

function ContactDirectory({ boot }) {
  return <section id="elsewhere" className="crew-directory crew-wrap" data-crew-section="" aria-label="Profiles and locations">
    <section className="crew-social" aria-labelledby="crew-social-heading">
      <CrewBlock boot={boot} order={14} name="the profiles heading" code="<h2>" kind="heading" className="crew-directory-title">
        <TypedText as="h2" id="crew-social-heading">Find me elsewhere</TypedText>
      </CrewBlock>
      <ul className="crew-social-list">{contactSocial.map(([name, url], index) =>
        <CrewBlock as="li" key={name} boot={boot} order={15 + index} name={`the ${name} link`} code={`<a href="${url}" />`} className="crew-social-row">
          <a href={url} target="_blank" rel="noreferrer">{name}<span className="crew-sr-only"> (opens in a new tab)</span>
            <ArrowUpRight size={17} aria-hidden="true" /></a>
        </CrewBlock>)}</ul>
    </section>
    <section className="crew-locations" aria-labelledby="crew-locations-heading">
      <CrewBlock boot={boot} order={19} name="the locations heading" code="<h2>" kind="heading" className="crew-directory-title">
        <TypedText as="h2" id="crew-locations-heading">Where I work</TypedText>
      </CrewBlock>
      <ul className="crew-city-list">{services.locations.map(({ city, note }, index) =>
        <CrewBlock as="li" key={city} boot={boot} order={20 + index} name={`the ${city} card`} code="<li>" kind="card" className="crew-city">
          <h3>{city}</h3><p>{note}</p>
        </CrewBlock>)}</ul>
    </section>
  </section>;
}

export default function Contact({ sky }) {
  const location = useLocation();
  const navigation = useNavigationType();
  const main = useRef(null);
  const cursors = useRef(null);
  const [announcement, setAnnouncement] = useState('');
  const onDraftDone = useCallback(title => setAnnouncement(title), []);
  const crew = useCrew({ root: main, layer: cursors, sky, location, navigation, onDraftDone });
  const { boot } = crew;
  useLayoutEffect(() => {
    const changed = [];
    for (const script of document.head.querySelectorAll('script[type="application/ld+json"]:not([data-rh])')) {
      const original = script.textContent;
      const scrubbed = contactSchemaWithoutTelephone(original);
      if (scrubbed !== original) {
        changed.push({ script, original });
        script.textContent = scrubbed;
      }
    }
    return () => { for (const { script, original } of changed) script.textContent = original; };
  }, []);
  const canonical = absoluteUrl(contactPath());
  const schemas = [{
    '@context': 'https://schema.org',
    '@type': 'ContactPage',
    '@id': `${canonical}#contact`,
    name: 'Contact Abrar Akhunji — Engineering & Inquiries',
    url: canonical,
    description: 'Get in touch with Abrar Akhunji for AI/ML engineering, consulting, full-stack systems and technical partnerships.',
    mainEntity: { '@id': PERSON_ID },
  }, {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://abrarakhunji.com/' },
      { '@type': 'ListItem', position: 2, name: 'Contact', item: canonical },
    ],
  }];

  return <div className="crew-page">
    <SEO title="Contact Abrar Akhunji | AI & Full-Stack Engineer"
      description="Contact Abrar Akhunji for AI/ML engineering engagements, full-stack contracts, technical architecture reviews, or full-time roles."
      path={contactPath()} schema={schemas} keywords={['Contact Abrar Akhunji', 'hire AI engineer', 'contact ML consultant Ahmedabad']} />
    <main ref={main} className="crew-main" data-crew-mode={sky.motion ? crew.mode : undefined} aria-busy={crew.isBuilding && sky.motion ? 'true' : undefined}>
      <ContactLead sky={sky} boot={boot} />
      <div className="crew-body paper-grid">
        <ContactBrief boot={boot} engine={crew.engine} search={location.search} announcement={announcement} onDraftDone={onDraftDone} />
        <ContactDirectory boot={boot} />
      </div>
    </main>
    <div ref={cursors} className="crew-cursors" aria-hidden="true" />
    <CrewControls crew={crew} sky={sky} />
  </div>;
}
