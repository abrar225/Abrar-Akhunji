import { useRef } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Brain, Check, Eye, Layers, Pause, Play, Sparkles } from 'lucide-react';
import SEO from '../components/SEO';
import { PERSON_ID, LOCATIONS, absoluteUrl, hirePath } from '../lib/content/urls.js';
import data from '../data/services.json';
import { ChapterDock } from '../patchbay/InnerSky';
import { FlightTakeoff, Plane } from '../patchbay/FlightSky';
import HireProcess from '../patchbay/HireProcess';
import { engagementHref, enquiryHref, flightCopy, flightHeadline, flightMapMarkup, flightSections } from '../patchbay/flightContent';
import { cloudPath } from '../patchbay/skyContent';
import { useFlightSections } from '../patchbay/useFlightSections';

const icons = { brain: Brain, eye: Eye, sparkles: Sparkles, layers: Layers };
const number = index => String(index + 1).padStart(2, '0');
const emailLink = enquiryHref(data.email);

function FlightHeading({ index, count, id, children }) {
  return <header>
    <p className="flight-label">{number(index)} — {flightSections[index][1]} ({count})</p>
    <h2 id={id} className="flight-section-title" tabIndex={-1}>{children}</h2>
  </header>;
}

export default function Hire({ sky }) {
  const page = useRef(null);
  const dock = useFlightSections(page, sky.motion);
  const canonical = absoluteUrl(hirePath());

  const schemas = [{
    '@context': 'https://schema.org',
    '@type': 'ProfessionalService',
    '@id': `${canonical}#service`,
    name: 'Abrar Akhunji — AI/ML & Full-Stack Engineering',
    url: canonical,
    description: data.intro,
    provider: { '@id': PERSON_ID },
    areaServed: LOCATIONS.map((city) => ({ '@type': 'City', name: city })),
    availableLanguage: ['English', 'Hindi', 'Gujarati'],
    email: data.email,
    ...(data.telephone ? { telephone: data.telephone } : {}),
    hasOfferCatalog: {
      '@type': 'OfferCatalog',
      name: 'Engineering services',
      itemListElement: data.services.map((service) => ({
        '@type': 'Offer',
        itemOffered: {
          '@type': 'Service',
          name: service.title,
          description: service.summary,
        },
      })),
    },
  }, {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: data.faq.map((item) => ({
      '@type': 'Question',
      name: item.question,
      acceptedAnswer: { '@type': 'Answer', text: item.answer },
    })),
  }, {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://abrarakhunji.com/' },
      { '@type': 'ListItem', position: 2, name: 'Work with me', item: canonical },
    ],
  }];

  return (
    <main ref={page} className="patch-hire flight-page">
      <SEO
        title="Hire an AI/ML & Full-Stack Engineer in Ahmedabad | Abrar Akhunji"
        description="Hire Abrar Akhunji for AI/ML engineering, computer vision, LLM systems and full-stack product builds. Based in Ahmedabad, available in Gandhinagar, Bangalore and remotely."
        path={hirePath()}
        type="website"
        schema={schemas}
        keywords={[
          'hire AI engineer Ahmedabad',
          'computer vision engineer India',
          'LLM engineer Gandhinagar',
          'full-stack developer Bangalore',
          'AI consultant Ahmedabad',
        ]}
      />

      <FlightTakeoff sky={sky}>
        <div className="flight-hero-copy">
          <h1>{flightHeadline(data.headline).map((line, index) => <span key={line}>
            {index > 0 && ' '}
            {line.endsWith('.') ? <>{line.slice(0, -1)}<em>.</em></> : line.split(/(full-stack)/).map((part, position) =>
              part === 'full-stack' ? <span className="flight-nowrap" key={position}>{part}</span> : part)}
          </span>)}</h1>
          <p className="flight-intro">{data.intro}</p>
          <p className="flight-availability"><span className="flight-label">Availability</span><span>{data.availability}</span></p>
          <div className="flight-actions">
            <a className="flight-button flight-primary bg-accent" href={emailLink}>Start a conversation <ArrowUpRight size={17} aria-hidden="true" /></a>
            <Link className="flight-button" to="/work/">See selected work <ArrowUpRight size={17} aria-hidden="true" /></Link>
          </div>
        </div>
      </FlightTakeoff>
      <div className="flight-body">
        <section id="capabilities" className="flight-section" aria-labelledby="services-heading">
          <FlightHeading index={0} count={data.services.length} id="services-heading">What I build</FlightHeading>
          <ul className="flight-tickets">
            {data.services.map(({ id, icon, title, summary, outcomes, tech }, index) => {
              const Icon = icons[icon] || Layers;
              return <li className="flight-ticket" key={id} tabIndex={0} aria-labelledby={`flight-service-${id}`}
                style={{ '--flight-print-index': index % 2 }}>
                <div className="flight-ticket-head"><span className="flight-label">{id}</span><Icon size={25} aria-hidden="true" /></div>
                <h3 id={`flight-service-${id}`}>{title}</h3><p>{summary}</p>
                <ul className="flight-outcomes">{outcomes.map(outcome => <li key={outcome}><Check size={15} aria-hidden="true" />{outcome}</li>)}</ul>
                <p className="flight-tech">{tech.join(' · ')}</p>
              </li>;
            })}
          </ul>
        </section>

        <HireProcess steps={data.process} motion={sky.motion} />

        <section id="engagements" className="flight-section" aria-labelledby="engagements-heading">
          <FlightHeading index={2} count={data.engagements.length} id="engagements-heading">Ways to work together</FlightHeading>
          <ul className="flight-passes">
            {data.engagements.map(({ title, description }, index) => <li className="flight-pass" key={title} style={{ '--flight-print-index': index % 3 }}>
              <div className="flight-pass-main"><p className="flight-label">{number(index)}</p>
                <h3>{title}</h3><p>{description}</p>
                <Link to={engagementHref(title)}>Ask about this <ArrowUpRight size={16} aria-hidden="true" /><span className="sr-only"> {title}</span></Link>
              </div>
              <div className="flight-pass-stub" aria-hidden="true"><Plane /></div>
            </li>)}
          </ul>
        </section>

        <section id="coverage" className="flight-section" aria-labelledby="locations-heading">
          <FlightHeading index={3} count={data.locations.length} id="locations-heading">Where I work</FlightHeading>
          <p className="flight-coverage-copy">{flightCopy.coverage}</p>
          <figure className="flight-map" aria-hidden="true">
            <svg viewBox="0 0 1150 340" focusable="false" dangerouslySetInnerHTML={{ __html: flightMapMarkup }} />
            <figcaption>Schematic, not to scale.</figcaption>
          </figure>
          <ul className="flight-cities">{data.locations.map(({ city, note }) => <li key={city} data-place={city} tabIndex={0}>
            <h3>{city}</h3><p>{note}</p>
          </li>)}</ul>
          <p className="flight-timezone">{flightCopy.timezone}</p>
        </section>

        <section id="questions" className="flight-section" aria-labelledby="faq-heading">
          <FlightHeading index={4} count={data.faq.length} id="faq-heading">Before you email</FlightHeading>
          <div className="flight-faq">
            {data.faq.map(({ question, answer }, index) => <details key={question} open={index === 0}>
              <summary>{question}<span aria-hidden="true">+</span></summary>
              <div className="flight-answer"><p>{answer}</p></div>
            </details>)}
          </div>
        </section>
      </div>

      <section id="landing" className="flight-landing" aria-labelledby="flight-landing-heading">
        <img className="flight-landing-bank" src={cloudPath('bank')} width="1000" height="333" alt="" loading="lazy" decoding="async" />
        <div className="flight-wrap">
          <p className="flight-landing-kicker">{flightCopy.landingKicker}</p>
          <h2 id="flight-landing-heading">{flightCopy.landingTitle}</h2>
          <p>{flightCopy.landingCopy}</p>
          <div className="flight-actions">
            <div className="flight-email"><Plane className="flight-landing-plane" /><a className="flight-button flight-primary bg-accent" href={emailLink}>{data.email}</a></div>
            <Link to="/contact/" className="flight-button">Contact page <ArrowUpRight size={17} aria-hidden="true" /></Link>
          </div>
        </div>
      </section>

      <ChapterDock className="flight-dock" label="Hire page sections" chapters={flightSections} active={dock.active}
        hidden={dock.hidden} onNavigate={dock.navigate} renderLabel={(_, title, index) => <>
          <span className="flight-dock-number" aria-hidden="true">{number(index)}</span><span className="flight-dock-word">{title}</span>
        </>}>
        {!sky.reduced && <button type="button" aria-label={sky.paused ? 'Resume motion' : 'Pause motion'} onClick={() => sky.changePreference('paused', !sky.paused)}>
          {sky.paused ? <Play size={15} aria-hidden="true" /> : <Pause size={15} aria-hidden="true" />}
        </button>}
      </ChapterDock>
    </main>
  );
}
