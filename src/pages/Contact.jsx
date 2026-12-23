import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import SEO from '../components/SEO';
import { PERSON_ID, absoluteUrl, contactPath } from '../lib/content/urls.js';
import services from '../data/services.json';
import { SkyMasthead } from '../patchbay/InnerSky';
import SkyBackdrop from '../patchbay/SkyBackdrop';
import { useSkyMotion } from '../patchbay/useSkyMotion';
import { cloudPath } from '../patchbay/skyContent';
import ContactClocks from '../patchbay/ContactClocks';
import SignaturePad from '../patchbay/SignaturePad';
import { flyLetter } from '../patchbay/letterFlight';
import {
  contactIntro, contactMailto, contactSchemaWithoutTelephone, contactSocial, contactTopics, letterCopy, letterEndpoint, letterErrors,
} from '../patchbay/contactContent';
import { checkLetter, deliverLetter } from '../patchbay/letterDelivery';

const postmarkDate = new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' });

function CopyEmail() {
  const [message, setMessage] = useState('');
  async function copy() {
    try {
      await navigator.clipboard.writeText(services.email);
      setMessage('Copied.');
    } catch { setMessage('Couldn’t copy. Select the address instead.'); }
  }
  return <><button type="button" className="post-copy" onClick={copy}>Copy address</button>
    <span className="post-copied" role="status">{message}</span></>;
}

function Stamp({ topic }) {
  return <div className="post-stamp" data-topic={topic} aria-hidden="true">
    <img src="/assets/v5/about/abrar-portrait-small.webp" width="540" height="960" alt="" decoding="async" />
    <svg key={topic} className="post-mark" viewBox="0 0 190 100">
      <circle cx="50" cy="50" r="45" /><circle cx="50" cy="50" r="33" />
      <text x="50" y="47">{postmarkDate.format(new Date())}</text><text x="50" y="61">Ahmedabad</text>
      {[26, 38, 50, 62, 74].map(y => <path key={y} d={`M98 ${y}q11-9 22 0t22 0 22 0 22 0`} />)}
    </svg>
  </div>;
}

function Field({ name, label, error, as: Tag = 'input', ...props }) {
  return <div className={`post-field post-field-${name}`}>
    <label htmlFor={`letter-${name}`}>{label}</label>
    <Tag id={`letter-${name}`} name={name} required aria-invalid={error ? true : undefined}
      aria-describedby={error ? `letter-${name}-error` : undefined} {...props} />
    {error && <p id={`letter-${name}-error`} className="post-error">{error}</p>}
  </div>;
}

function Letter({ motion }) {
  const { search } = useLocation();
  const asked = contactTopics.find(({ slug }) => slug === new URLSearchParams(search).get('topic'))?.slug ?? '';
  const form = useRef(null);
  const paper = useRef(null);
  const sky = useRef(null);
  const signature = useRef(null);
  const flight = useRef(null);
  const ending = useRef(null);
  const [slug, setSlug] = useState(asked);
  const [state, setState] = useState('writing');
  const [errors, setErrors] = useState({});
  const [problem, setProblem] = useState(null);
  const topic = contactTopics.find(item => item.slug === slug);

  useEffect(() => () => flight.current?.stop(), []);
  useEffect(() => { if (state === 'sent') ending.current.focus({ preventScroll: true }); }, [state]);

  function show(found) {
    setErrors(found);
    const first = ['message', 'name', 'email'].find(name => found[name]);
    if (first) form.current.elements[first].focus();
  }

  async function send(event) {
    event.preventDefault();
    if (state !== 'writing') return;
    const fields = Object.fromEntries(new FormData(form.current));
    const found = checkLetter(fields);
    setProblem(null);
    if (Object.keys(found).length) return show(found);
    setErrors({});
    setState('sending');
    const request = deliverLetter({ ...fields, signature: signature.current.image() });
    if (motion) flight.current = flyLetter({ canvas: sky.current, letter: paper.current });
    const result = await request;
    if (flight.current) {
      const landing = result.sent ? flight.current.leave() : flight.current.comeBack();
      if (await landing === 'stopped') return;
      flight.current = null;
    }
    if (result.sent) {
      form.current.reset();
      signature.current.clear();
      return setState('sent');
    }
    setState('writing');
    if (result.errors) requestAnimationFrame(() => show(result.errors));
    else setProblem({ text: letterErrors[result.problem], href: contactMailto(services.email, topic, fields) });
  }

  function writeAnother() {
    setState('writing');
    setSlug('');
    requestAnimationFrame(() => form.current.elements.message.focus());
  }

  return <section className="post-letter" data-state={state} aria-labelledby="letter-heading">
    <div className="post-paper" ref={paper} inert={state !== 'writing'}>
      <Stamp topic={slug} />
      <h2 id="letter-heading">{letterCopy.greeting}</h2>
      <form ref={form} method="post" action={letterEndpoint} onSubmit={send} noValidate
        onInput={event => errors[event.target.name] && setErrors({ ...errors, [event.target.name]: undefined })}>
        <fieldset className="post-topics">
          <legend>{letterCopy.topic}</legend>
          {contactTopics.map(item => <label key={item.slug}>
            <input type="radio" name="topic" value={item.slug} checked={slug === item.slug} onChange={() => setSlug(item.slug)} />
            <span>{item.title}</span>
          </label>)}
        </fieldset>
        <Field name="message" as="textarea" label={letterCopy.message} rows={5} maxLength={5000} error={errors.message} />
        <p className="post-hint">{topic?.hint ?? letterCopy.hint}</p>
        <div className="post-pair">
          <Field name="name" label={letterCopy.name} autoComplete="name" maxLength={100} error={errors.name} />
          <Field name="email" type="email" label={letterCopy.email} autoComplete="email" maxLength={254} error={errors.email} />
        </div>
        <SignaturePad ref={signature} label={letterCopy.signature} />
        <div className="post-trap" aria-hidden="true"><label>Website<input name="website" tabIndex={-1} autoComplete="off" /></label></div>
        <div className="post-send">
          <button type="submit">{letterCopy.send}</button>
          <div role="alert">{problem && <p>{problem.text} <a href={problem.href}>Open my mail app</a></p>}</div>
          <p id="letter-returned" className="post-target">{letterCopy.returned}</p>
        </div>
      </form>
    </div>
    <p className="post-sending" role="status">{state === 'sending' ? letterCopy.sending : ''}</p>
    {state === 'sent' && <div className="post-sent">
      <h2 ref={ending} tabIndex={-1}>{letterCopy.sentTitle}</h2>
      <p>{letterCopy.sent}</p>
      <button type="button" className="post-again" onClick={writeAnother}>Write another</button>
    </div>}
    <canvas ref={sky} className="post-flight" hidden aria-hidden="true" />
  </section>;
}

export default function Contact({ sky }) {
  const location = useLocation();
  const lead = useRef(null);
  const canvas = useRef(null);
  useSkyMotion(lead, canvas, null, sky.motion, sky.scene);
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

  return <main className="post-page" ref={lead} data-weather={sky.scene} data-season={sky.season.toLowerCase()} data-motion={sky.motion ? 'on' : 'off'}>
    <SEO title="Contact Abrar Akhunji | AI & Full-Stack Engineer"
      description="Contact Abrar Akhunji for AI/ML engineering engagements, full-stack contracts, technical architecture reviews, or full-time roles."
      path={contactPath()} schema={schemas} keywords={['Contact Abrar Akhunji', 'hire AI engineer', 'contact ML consultant Ahmedabad']} />
    <SkyBackdrop canvas={canvas} weatherOnly />
    <img className="post-cloud post-cloud-a" src={cloudPath('bank')} alt="" width="1000" height="333" decoding="async" />
    <img className="post-cloud post-cloud-b" src={cloudPath('tower')} alt="" width="860" height="579" decoding="async" />
    <div className="post-wrap">
      <SkyMasthead label="Contact" scene={sky.scene} />
      <div className="post-grid">
        <div className="post-lead">
          <h1>Let’s talk.</h1>
          <p className="post-intro">{contactIntro}</p>
          <div className="post-email">
            <a href={contactMailto(services.email)}>{services.email.split('@')[0]}<wbr />@{services.email.split('@')[1]}</a>
            <CopyEmail />
          </div>
          <ContactClocks />
          <ul className="post-links">
            {contactSocial.map(([name, url]) => <li key={name}><a href={url} target="_blank" rel="noreferrer">{name}<span className="sr-only"> (opens in a new tab)</span></a></li>)}
            <li><Link to="/hire/">Ways to work together <ArrowUpRight size={16} aria-hidden="true" /></Link></li>
          </ul>
        </div>
        <Letter key={location.search} motion={sky.motion} />
      </div>
      <p id="letter-sent" className="post-target post-target-sent">{letterCopy.sentTitle} {letterCopy.sent}</p>
    </div>
  </main>;
}
